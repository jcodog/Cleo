"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { useAction, useConvexAuth, useQuery } from "convex/react"
import {
  DiscordSyncContext,
  DiscordVerificationContext,
  type DashboardDiscordSyncStatus,
} from "./discordSync"
import { usePathname } from "next/navigation"
import { getRouteDiscordGuildId } from "./routes"
import { Button } from "@workspace/ui/components/button"

export type { DashboardDiscordSyncStatus } from "./discordSync"

/** Own synchronization by session and identity, independent of reactive progress renders. */
export function DashboardDiscordHydrator({
  children,
  onStatusChange,
  retryToken = 0,
}: {
  children?: React.ReactNode
  onStatusChange?: (status: DashboardDiscordSyncStatus) => void
  retryToken?: number
}) {
  const pathname = usePathname()
  const identity = useQuery(api.queries.dashboard.account.discordIdentity.get)
  const progress = useQuery(api.communityRoles.refreshProgress)
  const [refreshTick, setRefreshTick] = useState(0)

  const { isLoaded, isSignedIn, userId, sessionId } = useAuth()
  const { isLoading: isConvexAuthLoading, isAuthenticated } = useConvexAuth()
  const syncLinkedAccounts = useAction(
    api.actions.dashboard.account.syncLinkedAccounts.sync
  )
  const syncDashboardGuilds = useAction(
    api.actions.dashboard.discord.guilds.syncDashboardGuilds.sync
  )
  const guildId = getRouteDiscordGuildId(pathname)
  const isDiscordPage =
    !!guildId ||
    pathname === "/dashboard" ||
    pathname === "/dashboard/servers" ||
    pathname === "/onboarding"
  const onboarding = !!onStatusChange
  const verificationEntry = guildId ?? "directory"
  const queriesReady = identity !== undefined && progress !== undefined
  const discordUserId = identity?.providerAccountId ?? "unlinked"
  const currentProgress = useEffectEvent(() => progress)
  const syncKey = `cleo:dashboard-discord-sync:${userId}:${sessionId}:${discordUserId}`
  const retry = () => {
    try {
      sessionStorage.removeItem(syncKey)
    } catch {
      /* Storage is optional. */
    }
    setRefreshTick((value) => value + 1)
  }
  const scope =
    isDiscordPage &&
    isLoaded &&
    isSignedIn &&
    isAuthenticated &&
    !isConvexAuthLoading &&
    queriesReady &&
    userId &&
    sessionId
      ? JSON.stringify([
          userId,
          sessionId,
          discordUserId,
          verificationEntry,
          refreshTick,
          retryToken,
        ])
      : null
  const [sync, setSync] = useState<{
    scope: string
    status: "ready" | "error" | "waiting" | "timedOut"
    previous?: typeof progress
  } | null>(null)
  if (!scope && sync) setSync(null)
  const status = !scope
    ? "idle"
    : sync?.scope === scope && sync.status !== "waiting"
      ? sync.status === "timedOut"
        ? "error"
        : sync.status
      : "syncing"
  const reportStatus = useEffectEvent((status: DashboardDiscordSyncStatus) =>
    onStatusChange?.(status)
  )

  useEffect(() => {
    if (!scope) {
      reportStatus("idle")
      return
    }
    const settle = (status: "ready" | "error") => {
      setSync({ scope, status })
      reportStatus(status)
    }

    let cachedAt = 0
    try {
      cachedAt = Number(sessionStorage.getItem(syncKey))
    } catch {
      /* Storage is optional. */
    }
    const controller = new AbortController()
    const observation = currentProgress()
    if (
      observation?.state === "complete" &&
      cachedAt > 0 &&
      observation.observedAt >= cachedAt &&
      observation.observedAt > Date.now() - 300000 &&
      observation.observedAt <= Date.now()
    ) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) settle("ready")
      })
      return () => controller.abort()
    }
    reportStatus("syncing")
    if (observation?.state === "pending" && !refreshTick && !retryToken) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) setSync({ scope, status: "waiting" })
      })
      return () => controller.abort()
    }

    void syncLinkedAccounts({})
      .then((result) => {
        if (controller.signal.aborted) return
        if (result.status !== "ready") {
          throw new Error("Linked account synchronisation is unavailable.")
        }

        return syncDashboardGuilds({})
      })
      .then((result) => {
        if (controller.signal.aborted || !result) return
        if (result.status === "ready") {
          try {
            sessionStorage.setItem(syncKey, String(result.verifiedAt))
          } catch {
            /* Storage is optional. */
          }
          settle("ready")
          return
        }

        if (result.status === "verificationPending") {
          setSync({
            scope,
            status: "waiting",
            previous: observation,
          })
          return
        }

        if (!onboarding && result.status === "missingDiscordIdentity") {
          settle("ready")
          return
        }
        throw new Error("Discord server synchronisation is unavailable.")
      })
      .catch(() => {
        if (controller.signal.aborted) return
        settle("error")
      })
    return () => controller.abort()
  }, [
    scope,
    onboarding,
    syncDashboardGuilds,
    syncLinkedAccounts,
    syncKey,
    refreshTick,
    retryToken,
  ])

  // Discord continues queued verification on the backend. Watch the existing
  // progress subscription rather than calling the action again while it runs.
  useEffect(() => {
    if (
      !scope ||
      sync?.scope !== scope ||
      (sync.status !== "waiting" && sync.status !== "timedOut")
    )
      return
    if (
      !progress ||
      progress.state === "pending" ||
      (progress.state === sync.previous?.state &&
        "observedAt" in progress &&
        "observedAt" in sync.previous &&
        progress.observedAt === sync.previous.observedAt &&
        progress.ticket.id === sync.previous.ticket.id &&
        progress.ticket.revision === sync.previous.ticket.revision)
    ) {
      if (sync.status === "timedOut") return
      const timeout = setTimeout(() => {
        setSync({ ...sync, status: "timedOut" })
        reportStatus("error")
      }, 20_000)
      return () => clearTimeout(timeout)
    }
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      if (progress.state === "complete") {
        try {
          sessionStorage.setItem(syncKey, String(progress.observedAt))
        } catch {
          /* Storage is optional. */
        }
      }
      const status = progress.state === "complete" ? "ready" : "error"
      setSync({ scope, status })
      reportStatus(status)
    })
    return () => {
      cancelled = true
    }
  }, [progress, scope, sync, syncKey])

  if (onStatusChange) return null
  return (
    <DiscordSyncContext value={status}>
      {!guildId && status === "error" && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"
        >
          Discord server verification is unavailable. Access remains restricted
          until verification completes.
          <Button variant="outline" size="sm" onClick={retry}>
            Retry verification
          </Button>
        </div>
      )}
      <DiscordVerificationContext
        value={{
          discordUserId,
          retry: status === "ready" || status === "error" ? retry : undefined,
        }}
      >
        {children}
      </DiscordVerificationContext>
    </DiscordSyncContext>
  )
}
