"use client"
import { useAuth } from "@clerk/nextjs"
import { useAction, useConvex } from "convex/react"
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import { api } from "@workspace/backend/convex/_generated/api.js"
import type { FunctionReturnType } from "convex/server"
import {
  LiveNotificationsDisplayCache,
  liveDisplayKey,
  type LiveDisplay,
} from "../lib/liveNotificationsDisplayCache"
export type LiveNotificationsView = FunctionReturnType<
  typeof api.liveNotificationActions.get
>
const projectionUnavailable = Symbol("projectionUnavailable")
export const liveDisplayCache = new LiveNotificationsDisplayCache(() =>
  typeof window === "undefined" ? undefined : window.sessionStorage
)

/** Bind live status to owner evidence and recover expired management authority explicitly. */
export function useLiveNotifications(discordGuildId: string) {
  const { userId, sessionId } = useAuth()
  const client = useConvex()
  const verify = useAction(api.liveNotificationActions.get)
  const syncGuilds = useAction(
    api.actions.dashboard.discord.guilds.syncDashboardGuilds.sync
  )
  const [recovering, setRecovering] = useState(false)
  const watcher = useMemo(() => {
    // Restart the subscription when the Clerk identity changes.
    const identity = userId && sessionId
    const query = client.watchQuery(api.liveNotifications.projection, {
      discordGuildId,
    })
    return {
      subscribe: (callback: () => void) => query.onUpdate(callback),
      snapshot: () => {
        try {
          return identity ? query.localQueryResult() : undefined
        } catch {
          return projectionUnavailable
        }
      },
    }
  }, [client, discordGuildId, userId, sessionId])
  const snapshot = useSyncExternalStore(
    watcher.subscribe,
    watcher.snapshot,
    () => undefined
  )
  const projection = snapshot === projectionUnavailable ? undefined : snapshot
  const key =
    userId && sessionId && projection
      ? liveDisplayKey(userId, sessionId, discordGuildId, projection.ownerKey)
      : undefined
  const [verified, setVerified] = useState<{
    key: string
    display: LiveDisplay
  }>()
  const [failure, setFailure] = useState<string>()
  const [reloadCount, setReloadCount] = useState(0)
  const revision =
    projection && "updatedAt" in projection.config
      ? projection.config.updatedAt
      : 0
  if (snapshot === projectionUnavailable && (verified || failure)) {
    setVerified(undefined)
    setFailure(undefined)
  }
  useEffect(() => {
    if (snapshot === projectionUnavailable && userId && sessionId) {
      liveDisplayCache.invalidate(userId, sessionId, discordGuildId)
    }
  }, [snapshot, userId, sessionId, discordGuildId])
  useEffect(() => {
    if (!key) return
    let active = true
    void verify({ discordGuildId }).then(
      (view) => {
        if (
          !active ||
          view.ownerKey !== projection?.ownerKey ||
          ("updatedAt" in view.config ? view.config.updatedAt : 0) < revision
        )
          return
        // Display age uses local receipt time, independent of server clock skew.
        const verifiedAt = Date.now()
        if (
          view.source.status === "unavailable" ||
          view.source.status === "configurationUnavailable"
        ) {
          if (!liveDisplayCache.read(key))
            setVerified({
              key,
              display: {
                source: view.source,
                discordStatus: view.discordStatus,
                verifiedAt,
              },
            })
          setFailure(key)
          return
        }
        if (
          view.source.status === "ready" &&
          view.discordStatus === "unavailable" &&
          liveDisplayCache.read(key)
        ) {
          setFailure(key)
          return
        }
        liveDisplayCache.write(key, { ...view, verifiedAt })
        const display = liveDisplayCache.read(key)
        if (display) setVerified({ key, display })
        setFailure(undefined)
      },
      () => {
        if (active) setFailure(key)
      }
    )
    return () => {
      active = false
    }
  }, [verify, discordGuildId, key, projection?.ownerKey, revision, reloadCount])
  // A failed reactive permission check hides the display immediately. An owner
  // evidence change selects a new key and cannot inherit the previous source.
  const display = key
    ? (liveDisplayCache.read(key) ??
      (verified?.key === key ? verified.display : undefined))
    : undefined
  const view = projection && display ? { ...projection, ...display } : undefined
  const error =
    snapshot === projectionUnavailable || (!display && !!key && failure === key)
  return {
    view,
    error,
    displayKey: key,
    recovering,
    reload: () => {
      if (snapshot !== projectionUnavailable) {
        setReloadCount((value) => value + 1)
        return
      }
      if (recovering) return
      setRecovering(true)
      void syncGuilds({})
        .finally(() => setRecovering(false))
        .catch(() => undefined)
    },
  }
}
