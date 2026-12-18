"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { useAction, useConvexAuth, useQuery } from "convex/react"
import {
  DiscordSyncContext,
  type DashboardDiscordSyncStatus,
} from "./discordSync"
import { pollDiscordDiscovery } from "../add-server/pollDiscordDiscovery"
import { usePathname } from "next/navigation"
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
  const isDiscordPage =
    pathname.startsWith("/dashboard") || pathname === "/onboarding"
  const onboarding = !!onStatusChange
  const queriesReady = identity !== undefined && progress !== undefined
  const discordUserId = identity?.providerAccountId ?? "unlinked"
  const currentProgress = useEffectEvent(() => progress)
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
          refreshTick,
          retryToken,
        ])
      : null
  const [sync, setSync] = useState<{
    scope: string
    status: DashboardDiscordSyncStatus
  } | null>(null)
  if (!scope && sync) setSync(null)
  const status = !scope
    ? "idle"
    : sync?.scope === scope
      ? sync.status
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

    const syncKey = `cleo:dashboard-discord-sync:${userId}:${sessionId}:${discordUserId}`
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
      observation.observedAt === cachedAt &&
      cachedAt > Date.now() - 300000 &&
      cachedAt <= Date.now()
    ) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) settle("ready")
      })
      const timer = setTimeout(
        () => setRefreshTick((value) => value + 1),
        Math.max(1, cachedAt + 300000 - Date.now())
      )
      return () => {
        controller.abort()
        clearTimeout(timer)
      }
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    reportStatus("syncing")

    void syncLinkedAccounts({})
      .then((result) => {
        if (controller.signal.aborted) return
        if (result.status !== "ready") {
          throw new Error("Linked account synchronisation is unavailable.")
        }

        return pollDiscordDiscovery(
          () => syncDashboardGuilds({}),
          controller.signal
        )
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
          timer = setTimeout(
            () => setRefreshTick((value) => value + 1),
            Math.max(1000, result.verifiedAt + 300000 - Date.now())
          )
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
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [
    scope,
    onboarding,
    syncDashboardGuilds,
    syncLinkedAccounts,
    userId,
    sessionId,
    discordUserId,
  ])

  if (onStatusChange) return null
  return (
    <DiscordSyncContext value={status}>
      {status === "error" && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"
        >
          Discord server verification is unavailable. Access remains restricted
          until verification completes.
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setRefreshTick((value) => value + 1)
            }}
          >
            Retry verification
          </Button>
        </div>
      )}
      {children}
    </DiscordSyncContext>
  )
}
