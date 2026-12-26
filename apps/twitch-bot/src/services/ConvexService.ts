import { ConvexClient } from "convex/browser"
import { makeFunctionReference } from "convex/server"
import { createHmac, randomUUID } from "node:crypto"
import { z } from "zod"
import type { EventKey } from "@workspace/shared/twitchEventSub"
import {
  timerRuntimeGroup,
  timerRuntimeState,
} from "@workspace/shared/twitchTimers"

export class ConvexActionError extends Error {
  constructor(
    readonly action: string,
    readonly kind: "http" | "backend" | "timeout" | "network",
    readonly status?: number,
    readonly backendCode?: string
  ) {
    super(
      `Convex action ${action}: ${kind}${status ? ` HTTP ${status}` : ""}${backendCode ? ` (${backendCode})` : ""}`
    )
  }
}
function safeBackendCode(value: unknown): string | undefined {
  const text = typeof value === "string" ? value : ""
  if (text.includes("Unauthorized Twitch worker.")) return "unauthorizedWorker"
  if (text.includes("Invalid event.")) return "invalidEvent"
  if (text.includes("provider unavailable")) return "providerUnavailable"
  return undefined
}
const changes = makeFunctionReference<
  "query",
  { proof: ArrayBuffer },
  { revision: number; pending: boolean }
>("twitchChat:workerChanges")

const musicEnabled = makeFunctionReference<
  "query",
  { proof: ArrayBuffer; broadcasterId: string; nonce: string },
  boolean
>("twitchMusic:workerEnabled")

export type MusicWatch = {
  broadcasterId: string
  setEnabled: (enabled: boolean) => void
}

export class ConvexService {
  watch(
    onTimers: (connected: boolean) => void,
    onPending: (pending: boolean) => void,
    onError: () => void,
    music?: MusicWatch
  ) {
    const client = new ConvexClient(new URL(this.url).origin, {
      logger: false,
      webSocketConstructor: WebSocket,
    })
    const proof = Uint8Array.from(
      createHmac("sha256", this.secret)
        .update("cleo:twitch:workerChanges:v1")
        .digest()
    ).buffer
    let revision: number | undefined
    let connected = false
    let stopMusic: (() => void) | undefined
    function clearMusic() {
      stopMusic?.()
      stopMusic = undefined
    }
    client.subscribeToConnectionState(({ isWebSocketConnected }) => {
      if (connected === isWebSocketConnected) return
      connected = isWebSocketConnected
      if (revision !== undefined) onTimers(connected)
      clearMusic()
      if (music && connected) {
        // A new query identity prevents cached opt-in from authorizing a reconnect.
        const nonce = randomUUID()
        const { broadcasterId, setEnabled } = music
        const proof = Uint8Array.from(
          createHmac("sha256", this.secret)
            .update(`cleo:twitch:music:v1:${broadcasterId}:${nonce}`)
            .digest()
        ).buffer
        let active = true
        const unsubscribe = client.onUpdate(
          musicEnabled,
          { broadcasterId, nonce, proof },
          (value) => {
            if (active) setEnabled(value === true)
          },
          () => {
            if (active) setEnabled(false)
          }
        )
        stopMusic = () => {
          active = false
          setEnabled(false)
          unsubscribe()
        }
      }
    })
    client.onUpdate(
      changes,
      { proof },
      (value) => {
        if (revision !== value.revision) onTimers(true)
        revision = value.revision
        onPending(value.pending)
      },
      () => {
        clearMusic()
        revision = undefined
        onTimers(false)
        onError()
      }
    )
    return () => {
      clearMusic()
      return client.close()
    }
  }

  moderationPolicy(scopeId: string, worker: string) {
    return this.action("moderationActions:runtime", {
      platform: "twitch",
      scopeId,
      worker,
    })
  }
  async moderate(
    scopeId: string,
    worker: string,
    revision: number,
    authorId: string,
    messageId: string,
    actionJSON: string
  ) {
    await this.action("moderationActions:enforceTwitch", {
      scopeId,
      worker,
      revision,
      authorId,
      messageId,
      actionJSON,
    })
  }
  async timerPage(since?: number, cursor?: string, until?: number) {
    return z
      .object({
        groups: z.array(timerRuntimeGroup),
        cursor: z.string().nullable(),
        startedAt: z.number(),
      })
      .parse(
        await this.action("twitchTimerActions:page", { since, cursor, until })
      )
  }
  async claimTimer(id: string, revision: number, streamId: string) {
    return z
      .object({
        executionId: z.string(),
        message: z.string(),
        expiresAt: z.number(),
      })
      .nullable()
      .parse(
        await this.action("twitchTimerActions:claim", {
          id,
          revision,
          streamId,
        })
      )
  }
  async settleTimer(
    id: string,
    executionId: string,
    sent: boolean,
    definite = false,
    state?: z.infer<typeof timerRuntimeState>
  ): Promise<number | null> {
    return z
      .number()
      .nullable()
      .parse(
        await this.action("twitchTimerActions:settle", {
          id,
          executionId,
          sent,
          definite,
          state,
        })
      )
  }
  async beginTimer(
    id: string,
    executionId: string,
    streamId: string
  ): Promise<boolean> {
    return z.boolean().parse(
      await this.action("twitchTimerActions:begin", {
        id,
        executionId,
        streamId,
      })
    )
  }
  async timerSession(
    broadcasterId: string,
    observedAt: number,
    stream?: { id: string; startedAt: number },
    eventAt?: number
  ): Promise<boolean> {
    return z.boolean().parse(
      await this.action("twitchTimerActions:session", {
        broadcasterId,
        observedAt,
        streamId: stream?.id,
        startedAt: stream?.startedAt,
        eventAt,
      })
    )
  }
  async diagnoseTimer(
    id: string,
    revision: number,
    state: z.infer<typeof timerRuntimeState>
  ): Promise<void> {
    await this.action("twitchTimerActions:diagnose", { id, revision, state })
  }
  constructor(
    private readonly url: string,
    private readonly secret: string,
    private readonly request: typeof fetch = fetch,
    private readonly signal?: AbortSignal
  ) {}
  async reserve(
    messageId: string,
    key: EventKey,
    broadcasterId: string,
    eventJson?: string
  ) {
    return z
      .discriminatedUnion("kind", [
        z.object({
          kind: z.literal("pending"),
          template: z.string().optional(),
        }),
        z.object({ kind: z.enum(["ignored", "terminal"]) }),
      ])
      .parse(
        await this.action("twitchEventSubActions:reserveEvent", {
          messageId,
          key,
          broadcasterId,
          eventJson,
        })
      )
  }
  async begin(messageId: string, attempt: string): Promise<boolean> {
    return z.boolean().parse(
      await this.action("twitchEventSubActions:beginDispatch", {
        messageId,
        attempt,
      })
    )
  }
  async finish(
    messageId: string,
    attempt: string,
    sent: boolean
  ): Promise<void> {
    await this.action("twitchEventSubActions:finishDispatch", {
      messageId,
      attempt,
      sent,
    })
  }
  async pendingEvents(cursor?: string) {
    return z
      .object({
        events: z.array(
          z.object({
            messageId: z.string(),
            key: z.string(),
            broadcasterId: z.string(),
            eventJson: z.string(),
          })
        ),
        cursor: z.string().nullable(),
      })
      .parse(
        await this.action("twitchEventSubActions:pendingEvents", { cursor })
      )
  }
  async streamOnline(messageId: string, event: unknown): Promise<void> {
    await this.action("liveNotificationActions:receiveOnline", {
      messageId,
      event,
    })
  }
  async subscriptionState(
    subscriptionId: string,
    revoked: boolean,
    key?: EventKey,
    broadcasterId?: string,
    reason?: string
  ): Promise<void> {
    await this.action("twitchEventSubActions:webhookState", {
      subscriptionId,
      revoked,
      key,
      broadcasterId,
      reason,
    })
  }
  async reportReadiness(clientId: string, botId: string): Promise<void> {
    await this.action("twitchChatActions:reportReadiness", { clientId, botId })
  }

  async spotifyAccessToken(broadcasterId: string): Promise<string | null> {
    return z
      .string()
      .regex(/^\S+$/)
      .nullable()
      .parse(
        await this.action("twitchMusicActions:accessToken", { broadcasterId })
      )
  }

  private async action(
    name: string,
    args: Record<string, unknown>
  ): Promise<unknown> {
    const deadline = AbortSignal.timeout(5000)
    let response: Response
    try {
      response = await this.request(new URL("/api/action", this.url), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: name,
          args: { ...args, secret: this.secret },
          format: "json",
        }),
        signal: this.signal
          ? AbortSignal.any([deadline, this.signal])
          : deadline,
        redirect: "error",
      })
    } catch {
      throw new ConvexActionError(
        name,
        deadline.aborted ? "timeout" : "network"
      )
    }
    const body: unknown = await response.json().catch(() => null)
    const result = z
      .object({
        status: z.enum(["success", "error"]),
        value: z.unknown().optional(),
        errorMessage: z.string().optional(),
      })
      .safeParse(body)
    if (!response.ok)
      throw new ConvexActionError(
        name,
        "http",
        response.status,
        result.success ? safeBackendCode(result.data.errorMessage) : undefined
      )
    if (!result.success || result.data.status !== "success")
      throw new ConvexActionError(
        name,
        "backend",
        response.status,
        result.success ? safeBackendCode(result.data.errorMessage) : undefined
      )
    return result.data.value
  }
}
