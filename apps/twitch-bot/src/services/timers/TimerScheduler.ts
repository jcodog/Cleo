import {
  TIMER_REFRESH_MS,
  TIMER_CONFIG_TTL_MS,
  timerDeadline,
  timerMessage,
  type TimerRuntimeGroup,
} from "@workspace/shared/twitchTimers"
import type { Logger } from "@workspace/logger"
import type { ConvexService } from "../ConvexService"
import type { TwitchApiService } from "../TwitchApiService"
import type { TwitchAuthService } from "../TwitchAuthService"
import { ChatBackpressure } from "../ChatSendQueue"
import { TwitchFailure } from "../TwitchApiService"
import { ChatActivity } from "./ChatActivity"

type Entry = {
  group: TimerRuntimeGroup
  baseline: number
  dueAt: number
  diagnostic?: string
  diagnosedAt: number
  executionId?: string
}
type Session = {
  id: string
  startedAt: number
  activatedAt: number
  observedAt: number
}
type Settlement = {
  entry: Entry
  executionId: string
  sent: boolean
  definite: boolean
  state: Parameters<ConvexService["diagnoseTimer"]>[2]
  retryAt: number
  context: { group: TimerRuntimeGroup; session: Session }
}
const CLAIM_RETRY_MS = 5 * 60_000
const PREPARED_FRESH_MS = 2_000

export class TimerScheduler {
  private readonly groups = new Map<string, Entry>()
  private readonly activeGroups = new Map<string, Entry>()
  private readonly broadcasters = new Map<string, Entry[]>()
  private musicPilot?: string
  private musicPending = false
  private readonly sessions = new Map<string, Session>()
  private readonly generations = new Map<string, number>()
  private readonly events = new Map<string, number>()
  private readonly settlements = new Map<string, Settlement>()
  private readonly lifecycleWork = new Set<Promise<void>>()
  private watermark?: number
  private scan?: { since?: number; cursor?: string; startedAt?: number }
  private overflowed = false
  private rescan = false
  private refreshedAt = 0
  private connected = true
  private dirty = true

  // An older in-flight snapshot cannot satisfy a new gap in stream delivery.
  catchUp(id: string) {
    if (!this.hasBroadcaster(id)) return
    this.generations.set(id, (this.generations.get(id) ?? 0) + 1)
    if (this.broadcasters.has(id)) this.reconcileRetry.set(id, 0)
    else this.reconcileRetry.delete(id)
    if (id === this.musicPilot) this.musicPending = true
  }

  configurationChanged(connected = true) {
    if (connected && !this.connected) {
      // Re-establish provider state once after reconnect, never on a healthy tick.
      const ids = new Set(this.broadcasters.keys())
      if (this.musicPilot) ids.add(this.musicPilot)
      for (const id of ids) this.catchUp(id)
    }
    this.connected = connected
    this.dirty = true
  }
  private reconciliation?: Promise<void>
  private readonly reconcileRetry = new Map<string, number>()
  private timer?: ReturnType<typeof setTimeout>
  private work?: Promise<void>
  private stopped = false
  constructor(
    private readonly convex: Pick<
      ConvexService,
      | "timerPage"
      | "claimTimer"
      | "beginTimer"
      | "settleTimer"
      | "diagnoseTimer"
      | "timerSession"
    >,
    private readonly api: Pick<
      TwitchApiService,
      "liveBroadcasters" | "sendChatMessage"
    >,
    private readonly auth: Pick<TwitchAuthService, "appToken">,
    readonly activity: ChatActivity,
    private readonly logger: Logger,
    private readonly signal: AbortSignal,
    private readonly now = Date.now
  ) {}
  start(): void {
    this.schedule(0)
  }
  private schedule(ms: number): void {
    if (this.stopped || this.signal.aborted) return
    this.timer = setTimeout(() => {
      this.work = this.tick()
        .catch(() => this.logger.warn("Timer scheduler unavailable"))
        .finally(() => this.schedule(TIMER_REFRESH_MS))
    }, ms)
    this.timer.unref()
  }
  // The listener verifies HMAC, schema and event time before calling this.
  lifecycle(
    broadcasterId: string,
    online: boolean,
    eventAt: number,
    stream?: Pick<Session, "id" | "startedAt">
  ): Promise<void> {
    const receivedAt = this.now()
    const observedAt = Math.min(eventAt, receivedAt)
    const session = this.sessions.get(broadcasterId)
    const pilot = broadcasterId === this.musicPilot
    const signed = pilot && online ? stream : undefined
    if (
      this.stopped ||
      !this.hasBroadcaster(broadcasterId) ||
      eventAt > receivedAt + 60_000 ||
      eventAt <= (this.events.get(broadcasterId) ?? 0) ||
      observedAt < (session?.observedAt ?? 0) ||
      eventAt < (session?.startedAt ?? 0) ||
      (signed &&
        (signed.startedAt > eventAt ||
          (session &&
            signed.id !== session.id &&
            signed.startedAt <= session.startedAt) ||
          (!session &&
            signed.startedAt < (this.events.get(broadcasterId) ?? 0))))
    )
      return Promise.resolve()
    this.events.set(broadcasterId, eventAt)
    const generation = (this.generations.get(broadcasterId) ?? 0) + 1
    this.generations.set(broadcasterId, generation)
    if (pilot) {
      this.musicPending = false
      this.reconcileRetry.delete(broadcasterId)
      if (signed && session?.id === signed.id) {
        session.observedAt = observedAt
        return Promise.resolve()
      }
      this.deactivate(broadcasterId)
      if (!this.broadcasters.has(broadcasterId)) {
        if (signed) this.activate(broadcasterId, signed, observedAt)
        return Promise.resolve()
      }
    } else if (!online) this.deactivate(broadcasterId)
    const current = () =>
      !this.stopped &&
      this.generations.get(broadcasterId) === generation &&
      this.events.get(broadcasterId) === eventAt &&
      observedAt >= (this.sessions.get(broadcasterId)?.observedAt ?? 0)
    const work =
      // Keep the existing Helix reconciliation for timer-only broadcasters.
      // A shared pilot persists the signed transition through the same timer fence.
      (
        !pilot && (online || eventAt > receivedAt)
          ? this.reconcile([broadcasterId], eventAt).then(() => {
              if (this.reconcileRetry.has(broadcasterId) && current())
                this.deactivate(broadcasterId)
            })
          : this.convex
              .timerSession(broadcasterId, receivedAt, signed, eventAt)
              .then((accepted) => {
                if (!current()) return
                if (!accepted) {
                  this.reconcileRetry.set(broadcasterId, this.now() + 30_000)
                  return
                }
                this.reconcileRetry.delete(broadcasterId)
                if (signed) this.activate(broadcasterId, signed, observedAt)
              })
      )
        .catch(() => {
          if (!current()) return
          this.deactivate(broadcasterId)
          this.reconcileRetry.set(broadcasterId, this.now() + 30_000)
          this.logger.warn("Timer stream lifecycle unavailable")
        })
        .finally(() => this.lifecycleWork.delete(work))
    this.lifecycleWork.add(work)
    return work
  }
  // Music shares live evidence, but never creates timer activity or durable sessions.
  setMusicPilot(id: string | undefined) {
    if (id === this.musicPilot) return
    const previous = this.musicPilot
    this.musicPilot = id
    this.musicPending = !!id
    if (previous && !this.broadcasters.has(previous)) {
      this.reconcileRetry.delete(previous)
      this.deactivate(previous)
      this.generations.set(previous, (this.generations.get(previous) ?? 0) + 1)
    }
  }

  // Share the confirmed stream session with the closed music pilot.
  liveSession(id: string): Readonly<Session> | undefined {
    if (
      this.stopped ||
      this.signal.aborted ||
      !this.connected ||
      (id === this.musicPilot && this.musicPending) ||
      this.reconcileRetry.has(id)
    )
      return undefined
    return this.sessions.get(id)
  }
  private hasBroadcaster(id: string): boolean {
    return id === this.musicPilot || this.broadcasters.has(id)
  }
  private watch(): void {
    this.activity.watch(
      this.musicPilot && !this.broadcasters.has(this.musicPilot)
        ? [...this.sessions.keys()].filter((id) => id !== this.musicPilot)
        : this.sessions.keys()
    )
  }
  private deactivate(id: string): void {
    this.sessions.delete(id)
    for (const entry of this.broadcasters.get(id) ?? [])
      this.activeGroups.delete(entry.group.id)
    this.watch()
  }
  private activate(
    id: string,
    stream: Pick<Session, "id" | "startedAt">,
    observedAt: number
  ) {
    const session = { ...stream, activatedAt: this.now(), observedAt }
    this.sessions.set(id, session)
    this.watch()
    this.activity.reset(id, session.activatedAt)
    for (const entry of this.broadcasters.get(id) ?? []) {
      if (entry.group.streamId !== stream.id) {
        entry.group.cursor = 0
        entry.group.lastSentAt = undefined
        entry.group.lastAttemptAt = undefined
      }
      entry.group.streamId = stream.id
      entry.group.sessionStartedAt = stream.startedAt
      entry.group.sessionLive = true
      entry.baseline = 0
      entry.dueAt = timerDeadline(entry.group, session.activatedAt)
      this.activeGroups.set(entry.group.id, entry)
    }
  }
  private async reconcile(ids: string[], eventAt?: number): Promise<void> {
    const generations = new Map(ids.map((id) => [id, this.generations.get(id)]))
    const failed = (id: string) => {
      if (
        this.hasBroadcaster(id) &&
        generations.get(id) === this.generations.get(id)
      ) {
        // Timers retain their normal recovery. Standalone music gets one delayed retry.
        if (
          this.broadcasters.has(id) ||
          (this.musicPending && !this.reconcileRetry.has(id))
        )
          this.reconcileRetry.set(id, this.now() + 30_000)
        else {
          this.musicPending = false
          this.reconcileRetry.delete(id)
          this.deactivate(id)
        }
      }
    }
    let token: string
    try {
      token = await this.auth.appToken()
    } catch {
      ids.forEach(failed)
      this.logger.warn("Timer stream reconciliation unavailable")
      return
    }
    for (let offset = 0; offset < ids.length && !this.stopped; offset += 100) {
      const batch = ids.slice(offset, offset + 100)
      const observedAt = this.now()
      let live: Awaited<ReturnType<TwitchApiService["liveBroadcasters"]>>
      try {
        live = await this.api.liveBroadcasters(token, batch)
      } catch {
        batch.forEach(failed)
        this.logger.warn("Timer stream reconciliation unavailable")
        continue
      }
      let next = 0
      await Promise.all(
        Array.from({ length: Math.min(10, batch.length) }, async () => {
          while (next < batch.length && !this.stopped) {
            const id = batch[next++]!
            try {
              if (
                generations.get(id) !== this.generations.get(id) ||
                !this.hasBroadcaster(id)
              )
                continue
              if (this.now() - observedAt >= 55_000) {
                failed(id)
                continue
              }
              const stream = live.get(id)
              if (
                (this.broadcasters.has(id) &&
                  !(await this.convex.timerSession(
                    id,
                    observedAt,
                    stream,
                    eventAt
                  ))) ||
                this.now() - observedAt >= 60_000
              ) {
                failed(id)
                continue
              }
              if (
                this.stopped ||
                generations.get(id) !== this.generations.get(id)
              )
                continue
              if (id === this.musicPilot) this.musicPending = false
              this.reconcileRetry.delete(id)
              const previous = this.sessions.get(id)
              if (!stream) {
                this.deactivate(id)
                continue
              }
              if (previous?.id === stream.id) {
                previous.observedAt = observedAt
                continue
              }
              this.activate(id, stream, observedAt)
            } catch {
              failed(id)
              this.logger.warn("Timer broadcaster reconciliation unavailable")
            }
          }
        })
      )
    }
  }
  private async reconcileDue(): Promise<void> {
    if (!this.reconciliation) {
      // Drain at most one Helix batch per tick, including after a reconnect.
      const ids: string[] = []
      for (const [id, at] of this.reconcileRetry) {
        if (at <= this.now() && this.hasBroadcaster(id)) ids.push(id)
        if (ids.length === 100) break
      }
      // Include the pilot once on activation/reconnect, never in periodic timer scans.
      if (
        this.musicPilot &&
        this.musicPending &&
        (this.reconcileRetry.get(this.musicPilot) ?? 0) <= this.now() &&
        ids.length < 100 &&
        !ids.includes(this.musicPilot)
      )
        ids.push(this.musicPilot)
      if (!ids.length) return
      const work = this.reconcile(ids).finally(() => {
        this.reconciliation = undefined
      })
      this.reconciliation = work
    }
    // Yield to timer work while bounded-concurrency control-plane work continues.
    let budget: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      this.reconciliation,
      new Promise<void>((resolve) => {
        budget = setTimeout(resolve, 50)
      }),
    ]).finally(() => clearTimeout(budget))
  }
  async tick(): Promise<void> {
    if (this.stopped || this.signal.aborted) return
    await this.retrySettlements()
    if (!this.connected) return
    if (this.dirty || this.scan || this.rescan) {
      // A change during pagination must survive until the next overlapping scan.
      if (!this.scan) this.dirty = false
      try {
        await this.refresh()
      } catch {
        this.logger.warn("Timer configuration refresh unavailable")
        return
      }
    } else {
      // A live subscription keeps the local view current between edits.
      this.refreshedAt = this.now()
    }
    if (
      !this.refreshedAt ||
      this.now() - this.refreshedAt > TIMER_CONFIG_TTL_MS
    )
      return
    await this.reconcileDue()
    const selected = new Set<string>()
    const due = [...this.activeGroups.values()]
      .filter((e) => {
        if (
          e.dueAt > this.now() ||
          this.reconcileRetry.has(e.group.broadcasterId) ||
          selected.has(e.group.broadcasterId)
        )
          return false
        selected.add(e.group.broadcasterId)
        return true
      })
      .slice(0, 4)
    // Admit one timer at a time. Prepare each claim/live check after the prior
    // send completes, so four broadcasters do not share one expiring queue budget.
    // Announcements still use the shared queue while preparation is in flight.
    for (const entry of due) {
      if (
        this.stopped ||
        this.signal.aborted ||
        this.now() - this.refreshedAt > TIMER_CONFIG_TTL_MS
      )
        break
      if (
        this.activeGroups.get(entry.group.id) !== entry ||
        entry.dueAt > this.now()
      )
        continue
      this.groups.delete(entry.group.id)
      this.groups.set(entry.group.id, entry)
      this.activeGroups.delete(entry.group.id)
      this.activeGroups.set(entry.group.id, entry)
      entry.dueAt = this.now() + TIMER_REFRESH_MS
      if (
        !this.activity.eligible(
          entry.group.broadcasterId,
          entry.baseline,
          entry.group.minimumMessages,
          this.now()
        )
      ) {
        await this.diagnose(entry, "waitingForActivity")
        continue
      }
      await this.send(entry)
    }
  }
  private async refresh(): Promise<void> {
    const scan = (this.scan ??= { since: this.watermark })
    for (
      let pages = 0;
      pages < 4 && !this.stopped && !this.signal.aborted;
      pages++
    ) {
      const page = await this.convex.timerPage(
        scan.since,
        scan.cursor,
        scan.startedAt === undefined ? undefined : scan.startedAt + 120_000
      )
      if (this.stopped || this.signal.aborted) return
      if (page.groups.length > 100)
        throw new Error("Timer page capacity exceeded.")
      this.applyChanges(page.groups)
      // A page is acknowledged only after its changes and indexes are applied.
      // Each send still requires a current server claim and begin fence.
      scan.startedAt ??= page.startedAt
      scan.cursor = page.cursor ?? undefined
      this.refreshedAt = this.now()
      if (!scan.cursor) {
        this.watermark = this.rescan ? undefined : scan.startedAt
        this.scan = undefined
        if (this.rescan) {
          this.dirty = true
          this.rescan = false
          this.overflowed = false
        }
        break
      }
    }
  }
  private applyChanges(changes: TimerRuntimeGroup[]): void {
    for (const group of changes) {
      if (!group.enabled || !group.messages.length) {
        this.groups.delete(group.id)
        this.activeGroups.delete(group.id)
        if (this.overflowed && this.groups.size < 10_000) this.rescan = true
        continue
      }
      const previous = this.groups.get(group.id)
      if (
        group.sessionLive === false &&
        this.sessions.has(group.broadcasterId)
      ) {
        // A page can predate a signed online event even at the same revision.
        this.deactivate(group.broadcasterId)
        this.reconcileRetry.set(group.broadcasterId, 0)
      }
      if (
        group.broadcasterId === this.musicPilot &&
        !this.broadcasters.has(group.broadcasterId)
      ) {
        this.deactivate(group.broadcasterId)
      }
      if (
        previous &&
        previous.group.streamId !== group.streamId &&
        group.sessionLive
      ) {
        this.deactivate(group.broadcasterId)
        this.generations.set(
          group.broadcasterId,
          (this.generations.get(group.broadcasterId) ?? 0) + 1
        )
        this.reconcileRetry.set(group.broadcasterId, 0)
      }
      if (
        previous &&
        previous.group.revision === group.revision &&
        previous.group.streamId === group.streamId
      ) {
        const pending = previous.executionId
          ? this.settlements.get(previous.executionId)
          : undefined
        if (
          !pending?.sent ||
          pending.context.group.streamId !== group.streamId
        ) {
          if (
            previous.group.cursor !== group.cursor ||
            previous.group.lastSentAt !== group.lastSentAt
          )
            previous.baseline = this.activity.snapshot(
              group.broadcasterId
            ).count
          previous.group.cursor = group.cursor
          previous.group.lastSentAt = group.lastSentAt
        }
        if ((group.lastAttemptAt ?? 0) > (previous.group.lastAttemptAt ?? 0)) {
          previous.group.lastAttemptAt = group.lastAttemptAt
          previous.dueAt = Math.max(
            previous.dueAt,
            group.lastAttemptAt! + group.intervalMinutes * 60_000
          )
        }
        continue
      }
      if (!previous && this.groups.size >= 10_000) {
        if (!this.overflowed)
          this.logger.warn("Timer active configuration capacity exceeded")
        this.overflowed = true
        continue
      }
      this.groups.set(group.id, {
        group: { ...group, messages: [...group.messages] },
        baseline: this.activity.snapshot(group.broadcasterId).count,
        dueAt: timerDeadline(group, this.now()),
        diagnosedAt: 0,
      })
      if (this.sessions.has(group.broadcasterId))
        this.activeGroups.set(group.id, this.groups.get(group.id)!)
      if (
        (!previous || previous.group.revision !== group.revision) &&
        !this.sessions.has(group.broadcasterId)
      )
        this.reconcileRetry.set(group.broadcasterId, 0)
    }
    if (changes.length) {
      this.broadcasters.clear()
      for (const entry of this.groups.values()) {
        const entries = this.broadcasters.get(entry.group.broadcasterId)
        if (entries) entries.push(entry)
        else this.broadcasters.set(entry.group.broadcasterId, [entry])
      }
    }
    if (this.musicPilot && !this.broadcasters.has(this.musicPilot)) {
      if (!this.musicPending) this.reconcileRetry.delete(this.musicPilot)
      this.watch()
    }
    for (const id of this.sessions.keys())
      if (!this.hasBroadcaster(id)) this.deactivate(id)
    for (const id of this.generations.keys())
      if (!this.hasBroadcaster(id)) {
        this.generations.delete(id)
        this.events.delete(id)
        this.reconcileRetry.delete(id)
      }
    for (const id of this.reconcileRetry.keys())
      if (!this.hasBroadcaster(id)) this.reconcileRetry.delete(id)
  }
  private owns(
    entry: Entry,
    context: Settlement["context"],
    executionId: string
  ): boolean {
    return (
      !this.stopped &&
      !this.signal.aborted &&
      this.groups.get(context.group.id) === entry &&
      this.sessions.get(context.group.broadcasterId) === context.session &&
      entry.group.revision === context.group.revision &&
      entry.group.streamId === context.group.streamId &&
      entry.executionId === executionId
    )
  }
  private valid(entry: Entry, session: Session): boolean {
    return (
      !this.stopped &&
      !this.signal.aborted &&
      this.connected &&
      !this.reconcileRetry.has(entry.group.broadcasterId) &&
      this.groups.get(entry.group.id) === entry &&
      this.sessions.get(entry.group.broadcasterId) === session &&
      this.now() - this.refreshedAt <= TIMER_CONFIG_TTL_MS &&
      this.activity.eligible(
        entry.group.broadcasterId,
        entry.baseline,
        entry.group.minimumMessages,
        this.now()
      )
    )
  }
  private async send(entry: Entry): Promise<void> {
    const group = { ...entry.group, messages: [...entry.group.messages] },
      session = this.sessions.get(group.broadcasterId)!
    const context = { group, session }
    let execution: Awaited<ReturnType<ConvexService["claimTimer"]>> = null
    let outcome: "notAttempted" | "ambiguous" | "confirmed" | "rejected" =
      "notAttempted"
    let beganAt: number | undefined
    let attempted = false
    let state: Settlement["state"] = "intervalPending"
    try {
      const token = await this.auth.appToken()
      execution = await this.convex.claimTimer(
        group.id,
        group.revision,
        session.id
      )
      if (!execution) {
        if (this.valid(entry, session))
          entry.dueAt = this.now() + CLAIM_RETRY_MS
        return
      }
      entry.executionId = execution.executionId
      if (
        !this.valid(entry, session) ||
        !timerMessage.safeParse(execution.message).success ||
        execution.message !==
          group.messages[group.cursor % group.messages.length]
      ) {
        // Another worker may have advanced the cursor while this one was offline.
        this.dirty = true
        return
      }
      let sent = ""
      // Keep the same prepared lease for one aged readmission. Provider evidence
      // is refreshed outside the queue; attempted or fenced work is never replayed.
      for (let admission = 0; admission < 2; admission++) {
        if (!this.valid(entry, session) || execution.expiresAt <= this.now())
          return
        const observedAt = this.now()
        const live = (
          await this.api.liveBroadcasters(token, [group.broadcasterId])
        ).get(group.broadcasterId)
        if (!this.valid(entry, session)) return
        if (live?.id !== session.id) {
          this.deactivate(group.broadcasterId)
          this.reconcileRetry.set(group.broadcasterId, this.now() + 30_000)
          state = "waitingForStream"
          const generation = this.generations.get(group.broadcasterId)
          const accepted = await this.convex.timerSession(
            group.broadcasterId,
            observedAt,
            live
          )
          if (
            accepted &&
            !this.stopped &&
            this.hasBroadcaster(group.broadcasterId) &&
            generation === this.generations.get(group.broadcasterId)
          ) {
            this.reconcileRetry.delete(group.broadcasterId)
            if (live) this.activate(group.broadcasterId, live, observedAt)
          }
          return
        }
        state = "intervalPending"
        const preparedAt = this.now()
        let stale = false
        try {
          sent = await this.api.sendChatMessage(
            token,
            group.broadcasterId,
            execution.message,
            async () => {
              if (
                !this.valid(entry, session) ||
                execution!.expiresAt <= this.now()
              )
                return false
              if (this.now() - preparedAt >= PREPARED_FRESH_MS) {
                stale = true
                state = "queueExpired"
                return false
              }
              beganAt = this.now()
              // Only this final database fence runs at the queue slot. OAuth and
              // provider preparation stay outside. A slow fence releases the slot
              // within 500 ms and its matching definite settlement cancels late commits.
              let deadline: ReturnType<typeof setTimeout> | undefined
              const begun = await Promise.race([
                this.convex.beginTimer(
                  group.id,
                  execution!.executionId,
                  session.id
                ),
                new Promise<false>((resolve) => {
                  deadline = setTimeout(() => resolve(false), 500)
                }),
              ]).finally(() => clearTimeout(deadline))
              if (
                !begun ||
                !this.valid(entry, session) ||
                execution!.expiresAt <= this.now() ||
                this.now() - preparedAt >= PREPARED_FRESH_MS
              )
                return false
              outcome = "ambiguous"
              attempted = true
              return true
            },
            false,
            admission === 1
          )
        } catch (error) {
          if (
            admission === 0 &&
            beganAt === undefined &&
            error instanceof ChatBackpressure &&
            error.reason === "deadline"
          )
            continue
          throw error
        }
        if (sent || !stale || admission === 1) break
      }
      if (sent) {
        outcome = "confirmed"
        if (this.owns(entry, context, execution.executionId)) {
          entry.group.cursor = (group.cursor + 1) % group.messages.length
          entry.group.lastSentAt = this.now()
          entry.baseline = this.activity.snapshot(group.broadcasterId).count
        }
      }
    } catch (error) {
      state =
        error instanceof ChatBackpressure
          ? error.reason === "shutdown"
            ? "intervalPending"
            : error.reason === "deadline"
              ? "queueExpired"
              : "queueBusy"
          : error instanceof TwitchFailure && error.status === 429
            ? "rateLimited"
            : error instanceof TwitchFailure &&
                (error.status === 401 || error.status === 403)
              ? "authorizationRevoked"
              : error instanceof TwitchFailure &&
                  (error.code === "messageDropped" ||
                    error.status === 400 ||
                    error.status === 422)
                ? "failed"
                : "providerUnavailable"
      if (
        attempted &&
        error instanceof TwitchFailure &&
        (error.code === "messageDropped" ||
          (error.status !== undefined &&
            [400, 401, 403, 422, 429].includes(error.status)))
      )
        outcome = "rejected"
      if (!execution && this.valid(entry, session)) {
        entry.dueAt = this.now() + 60_000
        await this.diagnose(entry, state)
      }
    } finally {
      if (execution) {
        const settlement = {
          entry,
          executionId: execution.executionId,
          sent: outcome === "confirmed",
          definite: outcome === "notAttempted" || outcome === "rejected",
          state,
          retryAt:
            outcome === "rejected" && beganAt !== undefined
              ? beganAt + group.intervalMinutes * 60_000
              : this.now() + TIMER_REFRESH_MS,
          context,
        }
        this.settlements.set(execution.executionId, settlement)
        if (this.owns(entry, context, execution.executionId))
          entry.dueAt = Infinity
        await this.persistSettlement(settlement)
      }
    }
  }
  private async persistSettlement(settlement: Settlement): Promise<void> {
    const { entry, executionId, sent, definite } = settlement
    try {
      const nextAt = await this.convex.settleTimer(
        entry.group.id,
        executionId,
        sent,
        definite,
        settlement.state
      )
      this.settlements.delete(executionId)
      if (
        this.owns(entry, settlement.context, executionId) &&
        (sent || definite)
      ) {
        entry.executionId = undefined
        entry.dueAt = sent
          ? (nextAt ?? this.now() + entry.group.intervalMinutes * 60_000)
          : Math.max(this.now(), nextAt ?? settlement.retryAt)
      }
    } catch {
      this.logger.warn("Timer settlement pending")
    }
  }
  private async retrySettlements(): Promise<void> {
    for (const settlement of [...this.settlements.values()].slice(0, 4))
      await this.persistSettlement(settlement)
  }
  private async diagnose(
    entry: Entry,
    state: Parameters<ConvexService["diagnoseTimer"]>[2]
  ): Promise<void> {
    if (entry.diagnostic === state && this.now() - entry.diagnosedAt < 60_000)
      return
    await this.convex
      .diagnoseTimer(entry.group.id, entry.group.revision, state)
      .then(() => {
        entry.diagnostic = state
        entry.diagnosedAt = this.now()
      })
      .catch(() => {})
  }
  stopAccepting(): void {
    this.stopped = true
    clearTimeout(this.timer)
  }
  async stop(): Promise<void> {
    this.stopAccepting()
    await this.work
    await this.reconciliation
    await Promise.allSettled(this.lifecycleWork)
    await this.retrySettlements()
    this.activity.clear()
    this.groups.clear()
    this.activeGroups.clear()
    this.broadcasters.clear()
    this.sessions.clear()
  }
}
