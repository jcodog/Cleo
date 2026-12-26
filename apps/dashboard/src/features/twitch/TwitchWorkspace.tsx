"use client"

import { useAuth, useClerk, useReverification, useUser } from "@clerk/nextjs"
import { IconBrandTwitch, IconChevronRight } from "@tabler/icons-react"
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { createStore } from "zustand/vanilla"
import { useExpired } from "../app-shell/useExpired"
import { useEffect, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { api } from "@workspace/backend/convex/_generated/api.js"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { toast } from "@workspace/ui/components/sonner"
import { Switch } from "@workspace/ui/components/switch"
import { Spinner } from "@workspace/ui/components/spinner"
import { ChatAnnouncements } from "./ChatAnnouncements"
import { ChatConnection } from "./ChatConnection"
import {
  type EventKey,
  type AnnouncementKey,
} from "@workspace/shared/twitchEventSub"

import {
  beginTwitchLink,
  getTwitchLinkState,
  isTwitchProvider,
} from "./linking"

const labels = {
  notConnected: "Not connected",
  connected: "Connected",
  missingPermission: "Missing required permission",
  reconnectRequired: "Reconnect required",
}

// One display snapshot per tab. Never use it to enable controls or subscribe.
type Connection = NonNullable<
  FunctionReturnType<typeof api.queries.dashboard.twitch.connection.get>
>
type Chat = FunctionReturnType<typeof api.twitchChat.status>
type Snapshot = {
  scope: string
  connection: Connection
  connectionUntil: number
  chat?: Chat
  chatUntil?: number
}
const storageKey = "cleo:twitch-display:v2"
const displayLifetime = 90000
const lastConfirmed = createStore<Snapshot | undefined>(() => {
  try {
    const stored = sessionStorage.getItem(storageKey)
    if (!stored) return
    const snapshot: Snapshot = JSON.parse(stored)
    const remaining = snapshot.connectionUntil - Date.now()
    if (
      remaining > 0 &&
      remaining <= displayLifetime &&
      snapshot.connection?.hasBootstrapPermission
    )
      return snapshot
  } catch {
    // Session storage is optional.
  }
})
lastConfirmed.subscribe((snapshot) => {
  try {
    if (snapshot) sessionStorage.setItem(storageKey, JSON.stringify(snapshot))
    else sessionStorage.removeItem(storageKey)
  } catch {
    // Keep the in-memory display when storage is blocked.
  }
})

export function TwitchWorkspace({
  view = "overview",
}: { view?: "overview" | "alerts" } = {}) {
  const clerk = useClerk()
  const { user, isLoaded } = useUser()
  const { sessionId } = useAuth()
  const { isAuthenticated, isLoading } = useConvexAuth()
  const liveAccount = user?.externalAccounts.find((account) =>
    isTwitchProvider(account.provider)
  )
  const state = getTwitchLinkState(user?.externalAccounts ?? [])
  const broadcasterId = liveAccount?.providerUserId
  const scope =
    isLoaded &&
    user &&
    sessionId &&
    broadcasterId &&
    state === "connected" &&
    (isAuthenticated || isLoading)
      ? JSON.stringify([sessionId, user.id, liveAccount.id, broadcasterId])
      : null
  const live = useQuery(
    api.queries.dashboard.twitch.connection.get,
    isAuthenticated && user ? {} : "skip"
  )
  const matching =
    live &&
    (live.clerkUserId === undefined || live.clerkUserId === user?.id) &&
    live.providerAccountId === broadcasterId
      ? live
      : null
  const canConfigure = !!(
    scope &&
    isAuthenticated &&
    matching?.hasBootstrapPermission
  )
  const chat = useQuery(
    api.twitchChat.status,
    view === "overview" && canConfigure && broadcasterId ? {} : "skip"
  )
  const currentChat =
    canConfigure &&
    chat &&
    (chat.clerkUserId === undefined || chat.clerkUserId === user?.id)
      ? chat
      : undefined
  const snapshot = useSyncExternalStore(
    lastConfirmed.subscribe,
    lastConfirmed.getState,
    () => undefined
  )
  const expired = useExpired(snapshot?.connectionUntil)
  const chatExpired = useExpired(snapshot?.chatUntil)
  const cached =
    scope && snapshot?.scope === scope && !expired ? snapshot : undefined
  const refreshing = live === undefined || !isAuthenticated
  const matchingConnection = refreshing ? cached?.connection : matching
  const displayChat =
    currentChat ??
    (!chatExpired && cached?.chatUntil && (refreshing || canConfigure) && !chat
      ? cached.chat
      : undefined)
  useEffect(() => {
    if (!isLoaded) return
    if (!scope || (!refreshing && !canConfigure)) {
      lastConfirmed.setState(undefined, true)
    } else if (matching && canConfigure) {
      lastConfirmed.setState((previous) => {
        const now = Date.now()
        // Legacy status lacks the current-link ownership check.
        const verifiedChat = currentChat?.clerkUserId ? currentChat : undefined
        const prior =
          !chat &&
          previous?.scope === scope &&
          previous.chatUntil &&
          previous.chatUntil > now
            ? previous
            : undefined
        return {
          scope,
          connection: { ...matching, songRequestsEnabled: undefined },
          chat: verifiedChat ?? prior?.chat,
          connectionUntil: now + displayLifetime,
          chatUntil: verifiedChat ? now + displayLifetime : prior?.chatUntil,
        }
      }, true)
    } else if (lastConfirmed.getState()?.scope !== scope) {
      lastConfirmed.setState(undefined, true)
    }
  }, [isLoaded, scope, refreshing, canConfigure, matching, chat, currentChat])
  const sync = useAction(api.actions.dashboard.account.syncLinkedAccounts.sync)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [desiredScopes, setDesiredScopes] = useState<AnnouncementKey[]>([])
  const connect = useReverification(async (keys: readonly EventKey[] = []) => {
    if (!user) throw new Error("Sign in before linking Twitch.")
    return beginTwitchLink(user, window.location.origin, keys)
  })

  if (!isLoaded || !user || (refreshing && !matchingConnection)) {
    return (
      <>
        {view === "overview" && <h1 className="sr-only">Twitch overview</h1>}
        {isLoaded && !user ? (
          <p>Sign in to connect Twitch.</p>
        ) : (
          <Skeleton className="h-32 w-full" />
        )}
      </>
    )
  }
  const synced =
    state === "connected" && !!matchingConnection?.hasBootstrapPermission
  async function link(keys: readonly EventKey[] = []) {
    setBusy(true)
    setError(null)
    try {
      window.location.assign(
        await connect([...new Set([...desiredScopes, ...keys])])
      )
    } catch {
      setError(
        "Twitch connection could not start. Try again, or check whether Twitch is enabled for this account."
      )
      setBusy(false)
    }
  }
  async function synchronize() {
    setBusy(true)
    setError(null)
    try {
      await user?.reload()
      const result = await sync({})
      if (result.status !== "ready")
        setError("The account provider is unavailable. Try syncing again.")
    } catch {
      setError("Cleo could not verify the connection. Try again.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <section
      aria-label="Twitch connection"
      className="flex min-w-0 flex-col gap-6 wrap-anywhere"
    >
      {(refreshing || busy) && (
        <p role="status" className="text-sm text-muted-foreground">
          Refreshing Twitch connection…
        </p>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertTitle>Provider unavailable</AlertTitle>
          <AlertDescription>
            {error}
            {synced && " Showing the last confirmed connection."}
          </AlertDescription>
        </Alert>
      )}
      {view === "overview" && (
        <>
          <div className="flex flex-wrap items-center gap-4 border-b pb-5">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar size="lg">
                <AvatarImage
                  src={
                    state !== "notConnected"
                      ? matchingConnection?.avatarUrl
                      : undefined
                  }
                  alt=""
                />
                <AvatarFallback>
                  <IconBrandTwitch aria-hidden="true" />
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col gap-1">
                <h1 className="font-heading text-3xl font-semibold">
                  {state !== "notConnected"
                    ? (matchingConnection?.displayName ??
                      matchingConnection?.username ??
                      "Twitch account")
                    : "Connect your Twitch channel"}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {synced
                    ? "Twitch broadcaster"
                    : "Link your broadcaster account so Cleo can join your chat."}
                </p>
              </div>
            </div>
            <span className="text-sm text-muted-foreground">
              {state === "connected" && !synced
                ? "Sync required"
                : labels[state]}
            </span>
          </div>
          <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:gap-14">
            {synced && (
              <ChatConnection
                key={scope}
                status={displayChat}
                refreshing={!currentChat || busy}
              />
            )}
            {synced && (
              <ChatTools
                connection={canConfigure && !refreshing ? matching : null}
              />
            )}
            <section className="flex min-w-0 flex-col gap-4 xl:col-start-1">
              <h2 className="font-heading text-xl font-medium">
                Account details
              </h2>
              <div className="flex flex-col items-start gap-3">
                {state === "missingPermission" && (
                  <p className="text-sm text-muted-foreground">
                    Reconnect to approve Cleo's chat bot permission.
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="outline"
                    onClick={() => clerk.openUserProfile()}
                    disabled={busy || refreshing}
                  >
                    Manage account
                  </Button>
                  <Button onClick={() => link()} disabled={busy || refreshing}>
                    {busy ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <IconBrandTwitch data-icon="inline-start" />
                    )}
                    {state === "notConnected"
                      ? "Connect Twitch"
                      : "Reconnect Twitch"}
                  </Button>
                  {state !== "notConnected" && (
                    <Button
                      variant="outline"
                      onClick={synchronize}
                      disabled={busy || refreshing}
                    >
                      Sync connection
                    </Button>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  Your Discord sign-in stays the same. Sync after granting
                  Twitch permissions.
                </p>
              </div>
              <dl className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="text-muted-foreground">Account sync</dt>
                <dd>
                  {synced
                    ? "Linked account synchronized"
                    : "Account not synced"}
                </dd>
                <dt className="text-muted-foreground">
                  Broadcaster permissions
                </dt>
                <dd className="break-words">
                  {liveAccount?.approvedScopes || "No permissions granted"}
                </dd>
                <dt className="text-muted-foreground">Last synchronized</dt>
                <dd>
                  {matchingConnection?.syncedAt
                    ? new Date(matchingConnection.syncedAt).toLocaleString()
                    : "Not yet synchronized"}
                </dd>
              </dl>
            </section>
            {!synced && <ChatTools connection={null} />}
          </div>
        </>
      )}
      {view === "alerts" && canConfigure && (
        <ChatAnnouncements
          approvedScopes={liveAccount?.approvedScopes
            .split(/\s+/)
            .filter(Boolean)}
          onPermissionRequired={(key) =>
            setDesiredScopes((current) => [...new Set([...current, key])])
          }
          onReconnect={(key) => void link([key])}
        />
      )}
      {view === "alerts" && !refreshing && !canConfigure && (
        <p className="text-sm text-muted-foreground">
          Connect and sync your broadcaster in the{" "}
          <Link href="/twitch" className="text-primary underline">
            Twitch overview
          </Link>{" "}
          before configuring alerts.
        </p>
      )}
    </section>
  )
}

function ChatTools({ connection }: { connection: Connection | null }) {
  return (
    <nav
      aria-label="Twitch workspace"
      className="min-w-0 text-sm xl:col-start-2 xl:row-start-1"
    >
      <h2 className="mb-2 font-heading text-xl font-medium">Chat tools</h2>
      <Link
        prefetch={false}
        href="/twitch/timers"
        className="flex items-center justify-between gap-3 border-b py-4 hover:text-primary"
      >
        <span>
          <span className="font-medium">Configure chatbot timers</span>
          <span className="mt-1 block text-muted-foreground">
            Rotate messages while you’re live.
          </span>
        </span>
        <IconChevronRight aria-hidden className="size-4 shrink-0" />
      </Link>
      <Link
        prefetch={false}
        href="/twitch/alerts"
        className="flex items-center justify-between gap-3 border-b py-4 hover:text-primary"
      >
        <span>
          <span className="font-medium">Configure chat alerts</span>
          <span className="mt-1 block text-muted-foreground">
            Choose which events Cleo announces.
          </span>
        </span>
        <IconChevronRight aria-hidden className="size-4 shrink-0" />
      </Link>
      {connection?.songRequestsEnabled !== undefined && (
        <SongRequests
          key={connection.providerAccountId}
          broadcasterId={connection.providerAccountId}
          enabled={connection.songRequestsEnabled}
        />
      )}
    </nav>
  )
}

function SongRequests({
  broadcasterId,
  enabled,
}: {
  broadcasterId: string
  enabled: boolean
}) {
  const save = useMutation(api.twitchMusic.setEnabled)
  const [saving, setSaving] = useState(false)

  async function change(next: boolean) {
    setSaving(true)
    try {
      await save({ broadcasterId, enabled: next })
      toast.success(next ? "Song requests enabled." : "Song requests disabled.")
    } catch {
      toast.error("Could not save song requests. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="song-requests" className="font-medium">
            Song requests
          </label>
          <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
            Private beta
          </span>
        </div>
        <p
          id="song-requests-description"
          className="mt-1 text-muted-foreground"
        >
          Let chat add songs to your Spotify queue only while you are live.
          Requires a linked Spotify account and active playback.
        </p>
      </div>
      <Switch
        id="song-requests"
        aria-describedby="song-requests-description"
        checked={enabled}
        disabled={saving}
        onCheckedChange={change}
      />
    </div>
  )
}
