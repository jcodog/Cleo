import { createServer, type Server } from "node:http"
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto"
import { z } from "zod"
import { serializeLogError, type Logger } from "@workspace/logger"
import { routes, type EventSubRouter } from "./EventSubRouter"
import type { ConvexService } from "../ConvexService"
import type { ChatActivity } from "../timers/ChatActivity"
import { eventDefinitions } from "@workspace/shared/twitchEventSub"

export const MAX_WEBHOOK_BYTES = 65536
const envelope = z.object({
  subscription: z.object({
    id: z.string().min(1).max(512),
    type: z.string(),
    version: z.string(),
    status: z.string().optional(),
    condition: z.record(z.string(), z.string()),
  }),
  challenge: z.string().min(1).max(4096).optional(),
  event: z.unknown().optional(),
})
export class TwitchWebhookServer {
  private server?: Server
  private readonly pending = new Set<Promise<unknown>>()
  private stopping = false
  private recovering = false
  get isListening(): boolean {
    return this.server?.listening === true
  }
  constructor(
    private readonly secret: string,
    private readonly convex: Pick<
      ConvexService,
      "reserve" | "subscriptionState" | "begin" | "finish" | "pendingEvents"
    >,
    private readonly router: Pick<EventSubRouter, "dispatch">,
    private readonly logger: Logger,
    private readonly activity?: ChatActivity,
    private readonly botId?: string,
    private readonly lifecycle?: (
      broadcasterId: string,
      online: boolean,
      eventAt: number,
      stream?: { id: string; startedAt: number }
    ) => Promise<void>,
    private readonly subscriptionVerified?: (broadcasterId: string) => void
  ) {}
  async handle(request: Request, now = Date.now()): Promise<Response> {
    if (this.stopping) return new Response(null, { status: 503 })
    if (
      request.method === "GET" &&
      new URL(request.url).pathname === "/healthz"
    )
      return new Response("ok")
    if (
      request.method !== "POST" ||
      new URL(request.url).pathname !== "/eventsub"
    )
      return new Response(null, { status: 404 })
    const messageId = request.headers.get("Twitch-Eventsub-Message-Id") ?? ""
    const timestamp =
      request.headers.get("Twitch-Eventsub-Message-Timestamp") ?? ""
    const signature =
      request.headers.get("Twitch-Eventsub-Message-Signature") ?? ""
    const time = Date.parse(timestamp)
    if (
      !messageId ||
      messageId.length > 512 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(timestamp) ||
      !Number.isFinite(time) ||
      time < now - 600000 ||
      time > now + 60000 ||
      !/^sha256=[a-f0-9]{64}$/.test(signature)
    )
      return new Response(null, { status: 403 })
    let raw: Uint8Array
    try {
      raw = await boundedBody(request)
    } catch {
      return new Response(null, { status: 413 })
    }
    const expected = createHmac("sha256", this.secret)
      .update(messageId + timestamp)
      .update(raw)
      .digest()
    if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex")))
      return new Response(null, { status: 403 })
    try {
      let text: string
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(raw)
      } catch {
        return new Response(null, { status: 400 })
      }
      const value = envelope.parse(JSON.parse(text))
      const route = routes.find(
        (route) =>
          route.type === value.subscription.type &&
          route.version === value.subscription.version
      )
      if (!route) return new Response(null, { status: 400 })
      const type = request.headers.get("Twitch-Eventsub-Message-Type")
      if (type === "notification" && route.key === "chatMessage") {
        // Count metadata only after signature, time and condition validation.
        const parsed = route.parse(value.event)
        if (
          parsed.broadcasterId !==
          value.subscription.condition.broadcaster_user_id
        )
          return new Response(null, { status: 400 })
        const event = eventDefinitions.chatMessage.parse(value.event)
        if (this.botId && value.subscription.condition.user_id !== this.botId)
          return new Response(null, { status: 400 })
        // Delayed deliveries cannot make a quiet channel look active now.
        if (time > now - 5 * 60_000)
          this.activity?.observe(
            parsed.broadcasterId,
            event.chatter_user_id,
            event.message_id,
            time,
            now
          )
        if (time > now - 30000) {
          if (this.pending.size >= 256)
            return new Response(null, { status: 503 })
          const moderation = this.router
            .dispatch(parsed, route.key, messageId)
            .catch(() => this.logger.warn("Chat moderation unavailable"))
          this.track(moderation)
        }
        return new Response(null, { status: 204 })
      }
      if (this.pending.size >= 256) return new Response(null, { status: 503 })
      if (type === "webhook_callback_verification") {
        if (!value.challenge) return new Response(null, { status: 400 })
        const broadcaster = value.subscription.condition.broadcaster_user_id
        if (
          broadcaster &&
          (route.key === "streamOnline" || route.key === "streamOffline")
        )
          this.subscriptionVerified?.(broadcaster)
        const task = this.convex
          .subscriptionState(
            value.subscription.id,
            false,
            route.key,
            value.subscription.condition.broadcaster_user_id ??
              value.subscription.condition.to_broadcaster_user_id
          )
          .catch(() => {
            this.logger.warn("EventSub verification status unavailable", {
              subscription: value.subscription.id,
            })
          })
          .finally(() => this.pending.delete(task))
        this.pending.add(task)
        return new Response(value.challenge, {
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      }
      if (type === "revocation") {
        const work = this.convex.subscriptionState(
          value.subscription.id,
          true,
          route.key,
          value.subscription.condition.broadcaster_user_id ??
            value.subscription.condition.to_broadcaster_user_id,
          value.subscription.status
        )
        this.track(work)
        await work
        this.logger.warn("EventSub revoked", {
          type: route.type,
          subscription: value.subscription.id,
        })
        return new Response(null, { status: 204 })
      }
      if (type !== "notification") return new Response(null, { status: 400 })
      const parsed = route.parse(value.event)
      const conditionId =
        value.subscription.condition.broadcaster_user_id ??
        value.subscription.condition.to_broadcaster_user_id
      if (conditionId !== parsed.broadcasterId)
        return new Response(null, { status: 400 })
      if (route.key === "streamOnline" || route.key === "streamOffline") {
        const lifecycle = this.lifecycle?.(
          parsed.broadcasterId,
          route.key === "streamOnline",
          time,
          parsed.stream
        )
        if (lifecycle) this.track(lifecycle)
        if (route.key === "streamOffline")
          return new Response(null, { status: 204 })
      }
      this.logger.info("EventSub received", {
        type: route.type,
      })
      const work = (async () => {
        if (route.key === "streamOnline") {
          await this.router.dispatch(parsed, route.key, messageId)
          this.logger.info("Convex stream.online action accepted", {
            messageId,
          })
        } else {
          const receipt = await this.convex.reserve(
            messageId,
            route.key,
            parsed.broadcasterId,
            JSON.stringify(value.event)
          )
          if (receipt.kind === "pending")
            this.track(
              this.dispatchPending(
                parsed,
                route.key,
                messageId,
                receipt.template
              )
            )
        }
        return new Response(null, { status: 204 })
      })()
      this.track(work)
      return await work
    } catch (error) {
      if (!(error instanceof z.ZodError) && !(error instanceof SyntaxError))
        this.logger.error("EventSub backend action failed", {
          error: serializeLogError(error),
        })
      return new Response(null, {
        status:
          error instanceof z.ZodError || error instanceof SyntaxError
            ? 400
            : 503,
      })
    }
  }
  private track<T>(work: Promise<T>): void {
    this.pending.add(work)
    void work.then(
      () => this.pending.delete(work),
      () => this.pending.delete(work)
    )
  }
  private async dispatchPending(
    parsed: ReturnType<(typeof routes)[number]["parse"]>,
    key: (typeof routes)[number]["key"],
    messageId: string,
    template?: string,
    retry = 0
  ): Promise<void> {
    const attempt = randomUUID()
    let started = false
    let considered = false
    let completed = false
    try {
      await this.router.dispatch(parsed, key, messageId, template, async () => {
        considered = true
        started = await this.convex.begin(messageId, attempt)
        return started
      })
      // Handlers that deliberately suppress output still settle their receipt.
      if (!considered) started = await this.convex.begin(messageId, attempt)
      completed = true
      if (started) await this.convex.finish(messageId, attempt, true)
    } catch (error) {
      if (started)
        await this.convex.finish(messageId, attempt, completed).catch(() => {})
      this.logger.error("Event dispatch failed", {
        messageId,
        type: key,
        error: serializeLogError(error),
      })
      // Before send reservation the durable pending payload is recoverable.
      // After reservation an ambiguous POST is terminal and never replayed.
      if (!started && retry < 2) {
        try {
          const receipt = await this.convex.reserve(
            messageId,
            key,
            parsed.broadcasterId
          )
          if (receipt.kind === "pending")
            await this.dispatchPending(
              parsed,
              key,
              messageId,
              receipt.template,
              retry + 1
            )
        } catch (failure) {
          this.logger.error("Event retry deferred until recovery", {
            messageId,
            error: serializeLogError(failure),
          })
        }
      }
    }
  }
  async recoverPending(): Promise<void> {
    if (this.stopping || this.recovering) return
    this.recovering = true
    try {
      let cursor: string | undefined
      do {
        const page = await this.convex.pendingEvents(cursor)
        if (this.stopping) return
        await Promise.all(
          page.events.map(async (event) => {
            const route = routes.find((route) => route.key === event.key)
            if (!route) return
            const parsed = route.parse(JSON.parse(event.eventJson))
            const receipt = await this.convex.reserve(
              event.messageId,
              route.key,
              parsed.broadcasterId,
              event.eventJson
            )
            if (receipt.kind === "pending") {
              const task = this.dispatchPending(
                parsed,
                route.key,
                event.messageId,
                receipt.template
              )
              this.track(task)
              await task
            }
          })
        )
        cursor = page.cursor ?? undefined
      } while (cursor && !this.stopping)
    } finally {
      this.recovering = false
    }
  }
  async start(port: number, host = "127.0.0.1"): Promise<void> {
    this.server = createServer(async (incoming, outgoing) => {
      try {
        const chunks: Buffer[] = []
        let size = 0
        for await (const chunk of incoming.iterator({
          destroyOnReturn: false,
        })) {
          size += chunk.length
          if (size > MAX_WEBHOOK_BYTES) {
            outgoing.shouldKeepAlive = false
            incoming.pause()
            outgoing
              .writeHead(413, { Connection: "close" })
              .end(() => incoming.destroy())
            return
          }
          chunks.push(chunk)
        }
        const headers = new Headers()
        for (const [name, value] of Object.entries(incoming.headers))
          if (typeof value === "string") headers.set(name, value)
        const body = Buffer.concat(chunks)
        const request = new Request(`http://localhost${incoming.url}`, {
          method: incoming.method,
          headers,
          ...(incoming.method === "POST" ? { body } : {}),
        })
        const response = await this.handle(request)
        outgoing
          .writeHead(
            response.status,
            Object.fromEntries(response.headers.entries())
          )
          .end(Buffer.from(await response.arrayBuffer()))
      } catch {
        outgoing.writeHead(503).end()
      }
    })
    this.server.requestTimeout = 10000
    this.server.headersTimeout = 5000
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject)
      this.server!.listen(port, host, resolve)
    })
    this.logger.info("Twitch webhook listener ready", { host, port })
  }
  async stop(): Promise<void> {
    this.stopAccepting()
    this.server?.closeAllConnections()
    if (this.server?.listening)
      await new Promise<void>((resolve, reject) =>
        this.server!.close((error) => (error ? reject(error) : resolve()))
      )
    await this.drain()
  }
  async drain(): Promise<void> {
    await Promise.all(this.pending)
  }
  stopAccepting(): void {
    this.stopping = true
  }
}
export async function boundedBody(request: Request): Promise<Uint8Array> {
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const result = await reader.read()
      if (result.done) break
      size += result.value.byteLength
      if (size > MAX_WEBHOOK_BYTES) {
        await reader.cancel()
        throw new Error("Body too large.")
      }
      chunks.push(result.value)
    }
  } finally {
    reader.releaseLock()
  }
  const body = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.length
  }
  return body
}
