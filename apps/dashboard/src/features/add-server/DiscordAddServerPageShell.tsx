"use client"
import { pollDiscordDiscovery } from "./pollDiscordDiscovery"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  IconAlertCircle,
  IconBrandDiscord,
  IconCircleCheck,
  IconClock,
  IconExternalLink,
  IconServer,
} from "@tabler/icons-react"
import { api } from "@workspace/backend/convex/_generated/api.js"
import type { Id } from "@workspace/backend/convex/_generated/dataModel.js"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
  useAction,
  useConvexAuth,
  useQuery,
} from "convex/react"
import Image from "next/image"
import { useRouter } from "next/navigation"

import {
  getNextInstallSessionExpiry,
  hasPendingInstall,
} from "./installSessionExpiry"

type InstallableGuild = {
  discordGuildId: string
  name: string
  iconUrl?: string
  iconHash?: string
  memberCount?: number
  presenceCount?: number
  isOwner?: boolean
  permissions?: string
  state:
    | "installed"
    | "installable"
    | "pending"
    | "verificationNeeded"
    | "unavailable"
    | "forbidden"
  unavailableReason?:
    | "missingManageGuildPermission"
    | "botLeft"
    | "botSyncUnavailable"
    | "verificationUnavailable"
    | "discordBotTokenUnavailable"
    | "discordApiUnavailable"
    | "discordRestDeniedAccess"
  pendingBotSync?: boolean
  installSessionId?: Id<"discordGuildInstallSessions">
  installSessionStatus?: "pending" | "bot_joined" | "configured" | "expired"
  installSessionExpiresAt?: number
  dashboardHref?: string
}

type InstallableGuildsResult =
  | { status: "verificationPending"; guilds: InstallableGuild[] }
  | {
      status: "missingDiscordIdentity"
    }
  | {
      status: "discordGuildDiscoveryUnavailable"
      reason:
        | "clerkSecretUnavailable"
        | "discordAccessTokenUnavailable"
        | "discordTokenResolutionUnavailable"
        | "discordGuildScopeUnavailable"
        | "discordApiUnavailable"
      guilds: InstallableGuild[]
    }
  | {
      status: "ready"
      guilds: InstallableGuild[]
    }

type FlowNotice = {
  tone: "default" | "destructive"
  title: string
  description: string
}

type ActiveInstall = {
  discordGuildId: string
  installSessionId: Id<"discordGuildInstallSessions">
  expiresAt: number
}

function canInstall(guild: InstallableGuild) {
  return guild.state === "installable" || guild.state === "pending"
}

function DiscordAddServerState() {
  const router = useRouter()
  const { isLoading: isConvexAuthLoading, isAuthenticated } = useConvexAuth()
  const currentUser = useQuery(api.queries.dashboard.account.currentUser.get)
  const listInstallableGuilds = useAction(
    api.actions.dashboard.discord.install.listInstallableGuilds.list
  )
  const createServerInstall = useAction(
    api.actions.dashboard.discord.install.createServerInstall.create
  )
  const completeServerInstall = useAction(
    api.actions.dashboard.discord.install.completeServerInstall.complete
  )
  const verifyInstalled = useAction(
    api.actions.dashboard.discord.guilds.verifyInstalled.verify
  )
  const [guildResult, setGuildResult] =
    useState<InstallableGuildsResult | null>(null)
  const [activeGuildId, setActiveGuildId] = useState<string | null>(null)
  const [activeInstall, setActiveInstall] = useState<ActiveInstall | null>(null)
  const [flowNotice, setNotice] = useState<FlowNotice | null>(null)

  const activeInstallSession = useQuery(
    api.queries.dashboard.discord.install.context.getInstallSessionStatus,
    activeInstall === null
      ? "skip"
      : {
          installSessionId: activeInstall.installSessionId,
        }
  )

  const sessionUnavailable = activeInstallSession?.status === "notFound"
  const notice =
    sessionUnavailable && activeGuildId === null
      ? toCompleteNotice("notFound", undefined)
      : flowNotice

  const autoCompletingInstallSessionRef =
    useRef<Id<"discordGuildInstallSessions"> | null>(null)

  const discoveryAuthState = isConvexAuthLoading
    ? "loading"
    : isAuthenticated
      ? "authenticated"
      : "unauthenticated"

  useEffect(() => {
    if (discoveryAuthState === "loading") {
      return
    }

    if (discoveryAuthState === "unauthenticated") {
      return
    }

    let cancelled = false
    const controller = new AbortController()

    pollDiscordDiscovery(
      () => listInstallableGuilds({}),
      controller.signal,
      (result) => {
        if (!cancelled) setGuildResult(result)
      }
    )
      .then((result) => {
        if (!cancelled) {
          setGuildResult(result)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGuildResult({
            status: "discordGuildDiscoveryUnavailable",
            reason: "discordApiUnavailable",
            guilds: [],
          })
          setNotice({
            tone: "destructive",
            title: "Discord servers could not be loaded",
            description:
              "The dashboard could not check Discord install state. Refresh and try again.",
          })
        }
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [discoveryAuthState, listInstallableGuilds])

  const discoveredGuilds =
    guildResult !== null && "guilds" in guildResult ? guildResult.guilds : []

  const updateInstall = useCallback(
    (
      discordGuildId: string,
      status:
        | "pendingBotSync"
        | "notInstalled"
        | "notFound"
        | "forbidden"
        | "missingDiscordIdentity"
        | "installed"
    ) => {
      if (status !== "pendingBotSync") {
        setActiveInstall((current) =>
          current?.discordGuildId === discordGuildId ? null : current
        )
      }
      setGuildResult((current) => {
        if (!current || !("guilds" in current)) return current
        if (status === "missingDiscordIdentity") return { status }
        return {
          ...current,
          guilds: current.guilds.map((guild) => {
            if (guild.discordGuildId !== discordGuildId || !canInstall(guild))
              return guild
            if (status === "pendingBotSync")
              return { ...guild, pendingBotSync: true }
            return {
              ...guild,
              pendingBotSync: false,
              state:
                status === "notFound" || status === "notInstalled"
                  ? ("installable" as const)
                  : status,
            }
          }),
        }
      })
    },
    []
  )

  const checkInstall = useCallback(
    async ({
      discordGuildId,
      installSessionId,
    }: Pick<InstallableGuild, "discordGuildId" | "installSessionId">) => {
      setActiveGuildId(discordGuildId)
      setNotice(null)
      try {
        const result = installSessionId
          ? await completeServerInstall({ installSessionId })
          : await verifyInstalled({ discordGuildId })
        if (result.status === "completed" || result.status === "installed") {
          updateInstall(discordGuildId, "installed")
          router.push(result.targetPath)
          return
        }
        if (installSessionId && result.status === "notInstalled") {
          setNotice({
            tone: "default",
            title: "Waiting for Discord approval",
            description: "Finish authorising Cleo in Discord to continue.",
          })
          return
        }
        if (
          result.status !== "botVerificationUnavailable" &&
          result.status !== "userGuildDiscoveryUnavailable"
        ) {
          updateInstall(discordGuildId, result.status)
        }
        setNotice(
          toCompleteNotice(
            result.status,
            "reason" in result ? result.reason : undefined
          )
        )
      } catch {
        setNotice({
          tone: "destructive",
          title: "Could not check installation",
          description: "Try again in a moment.",
        })
      } finally {
        setActiveGuildId(null)
      }
    },
    [completeServerInstall, verifyInstalled, router, updateInstall]
  )

  const canCompleteInstall = discoveredGuilds.some(
    (guild) =>
      guild.discordGuildId === activeInstall?.discordGuildId &&
      canInstall(guild)
  )

  useEffect(() => {
    if (
      activeGuildId !== null ||
      !canCompleteInstall ||
      !activeInstall ||
      activeInstallSession?.status !== "ready" ||
      activeInstallSession.session.status !== "bot_joined" ||
      autoCompletingInstallSessionRef.current === activeInstall.installSessionId
    )
      return

    autoCompletingInstallSessionRef.current = activeInstall.installSessionId
    void checkInstall(activeInstall)
  }, [
    activeGuildId,
    activeInstall,
    activeInstallSession,
    checkInstall,
    canCompleteInstall,
  ])

  const nextInstallSessionExpiry = getNextInstallSessionExpiry({
    activeInstallExpiresAt: activeInstall?.expiresAt,
    guilds: discoveredGuilds,
  })

  useEffect(() => {
    if (nextInstallSessionExpiry === null) {
      return
    }

    const timeoutId = window.setTimeout(
      () => {
        const now = Date.now()

        if (activeInstall && activeInstall.expiresAt <= now) {
          setActiveInstall(null)
          setNotice(toCompleteNotice("notFound", undefined))
        }
        setGuildResult((current) => {
          if (current === null || !("guilds" in current)) {
            return current
          }

          return {
            ...current,
            guilds: current.guilds.map((guild) =>
              guild.state === "pending" &&
              guild.installSessionExpiresAt !== undefined &&
              guild.installSessionExpiresAt <= now
                ? {
                    ...guild,
                    state: "installable" as const,
                    installSessionExpiresAt: undefined,
                  }
                : guild
            ),
          }
        })
      },
      Math.max(0, nextInstallSessionExpiry - Date.now()) + 1
    )

    return () => window.clearTimeout(timeoutId)
  }, [activeInstall, nextInstallSessionExpiry])

  async function startOrReopenInstall(guild: InstallableGuild) {
    if (sessionUnavailable) setActiveInstall(null)
    setActiveGuildId(guild.discordGuildId)
    setNotice(null)

    const discordWindow = window.open("", "_blank")

    if (discordWindow) {
      discordWindow.opener = null
    }

    try {
      const result = await createServerInstall({
        discordGuildId: guild.discordGuildId,
      })

      if (result.status === "created") {
        setActiveInstall({
          discordGuildId: result.discordGuildId,
          installSessionId: result.installSessionId,
          expiresAt: result.expiresAt,
        })

        if (discordWindow && !discordWindow.closed) {
          discordWindow.location.replace(result.installUrl)
        } else {
          setNotice({
            tone: "default",
            title: "Open Discord to continue",
            description:
              "Your browser did not keep the Discord window open. Use Open Discord again to continue the installation.",
          })
        }

        return
      }

      discordWindow?.close()

      if (result.status === "alreadyInstalled") {
        updateInstall(guild.discordGuildId, "installed")
        router.push(result.targetPath)
        return
      }

      if (result.status === "pendingBotSync") {
        updateInstall(guild.discordGuildId, result.status)
        setNotice(pendingSyncNotice)
        return
      }

      if (
        result.status === "forbidden" ||
        result.status === "missingDiscordIdentity"
      )
        updateInstall(guild.discordGuildId, result.status)

      setNotice(
        toCreateNotice(
          result.status,
          "reason" in result ? result.reason : undefined
        )
      )
    } catch {
      discordWindow?.close()

      setNotice({
        tone: "destructive",
        title: "Discord install could not be started",
        description:
          "Cleo could not start the Discord installation. Try again.",
      })
    } finally {
      setActiveGuildId(null)
    }
  }

  if (
    currentUser === undefined ||
    isConvexAuthLoading ||
    (discoveryAuthState === "authenticated" && guildResult === null) ||
    guildResult?.status === "verificationPending"
  ) {
    return (
      <div className="flex flex-col gap-3">
        {guildResult?.status === "verificationPending" ? (
          <p role="status">Verifying Discord server access...</p>
        ) : null}
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  }

  if (guildResult === null) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  }

  if (guildResult.status === "missingDiscordIdentity") {
    return (
      <Empty className="min-h-72">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <IconBrandDiscord aria-hidden />
          </EmptyMedia>
          <EmptyTitle>Discord account unavailable</EmptyTitle>
          <EmptyDescription>
            Cleo checked Clerk for this signed-in session, but Clerk did not
            return Discord account data for server discovery.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const guilds = guildResult.guilds.map((guild) => {
    if (!canInstall(guild)) return guild
    const active = activeInstall?.discordGuildId === guild.discordGuildId
    if (active && !sessionUnavailable) {
      return {
        ...guild,
        state: "pending" as const,
        installSessionId: activeInstall.installSessionId,
        installSessionStatus:
          activeInstallSession?.status === "ready"
            ? activeInstallSession.session.status
            : ("pending" as const),
        installSessionExpiresAt: activeInstall.expiresAt,
      }
    }
    if (guild.pendingBotSync)
      return {
        ...guild,
        state: "pending" as const,
        installSessionId:
          guild.state === "pending" && !active
            ? guild.installSessionId
            : undefined,
      }
    return active ? { ...guild, state: "installable" as const } : guild
  })
  const installFlowGuilds = guilds.filter(canInstall)
  const installedGuilds = guilds.filter((guild) => guild.state === "installed")
  const newInstallDisabled = activeGuildId !== null || hasPendingInstall(guilds)

  return (
    <div className="flex flex-col gap-4">
      {guildResult.status === "discordGuildDiscoveryUnavailable" ? (
        <Alert>
          <IconAlertCircle aria-hidden />
          <AlertTitle>Live Discord discovery unavailable</AlertTitle>
          <AlertDescription>
            {getGuildDiscoveryUnavailableCopy(guildResult.reason)}
          </AlertDescription>
        </Alert>
      ) : null}

      {notice ? (
        <Alert variant={notice.tone}>
          <IconAlertCircle aria-hidden />
          <AlertTitle>{notice.title}</AlertTitle>
          <AlertDescription>{notice.description}</AlertDescription>
        </Alert>
      ) : null}

      {installFlowGuilds.length > 0 ? (
        <GuildList
          activeGuildId={activeGuildId}
          guilds={installFlowGuilds}
          newInstallDisabled={newInstallDisabled}
          onCheckInstall={checkInstall}
          onCreateInstall={startOrReopenInstall}
          onOpenInstalled={(guild) => {
            router.push(
              guild.dashboardHref ?? `/dashboard/${guild.discordGuildId}`
            )
          }}
          onOpenInstall={startOrReopenInstall}
          title="Servers you can add"
        />
      ) : guildResult.status === "ready" ? (
        <Empty className="min-h-64 border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <IconServer aria-hidden />
            </EmptyMedia>
            <EmptyTitle>No servers to add</EmptyTitle>
            <EmptyDescription>
              Discord did not return any servers where this account has Manage
              Server permission and Cleo is not already installed.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}

      {installedGuilds.length > 0 ? (
        <GuildList
          activeGuildId={activeGuildId}
          guilds={installedGuilds}
          newInstallDisabled={false}
          onCheckInstall={noopGuildAction}
          onCreateInstall={noopGuildAction}
          onOpenInstalled={(guild) => {
            router.push(
              guild.dashboardHref ?? `/dashboard/${guild.discordGuildId}`
            )
          }}
          title="Already in dashboard"
        />
      ) : null}
    </div>
  )
}

export function DiscordAddServerPageShell() {
  return (
    <main className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <header className="flex flex-col gap-2 border-b pb-5">
        <h1 className="font-heading text-2xl font-medium">
          Add Discord Server
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Install Cleo into a Discord server where this account has Manage
          Server permission.
        </p>
      </header>

      <AuthLoading>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </AuthLoading>
      <Unauthenticated>
        <Empty className="min-h-72">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <IconBrandDiscord aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Discord sign-in required</EmptyTitle>
            <EmptyDescription>
              Sign in to install Cleo into a Discord server.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Unauthenticated>
      <Authenticated>
        <AccountInstallation />
        <DiscordAddServerState />
      </Authenticated>
    </main>
  )
}

function AccountInstallation() {
  const install = useAction(api.communityActions.installAccount)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  return (
    <section
      className="mb-6 border-b pb-6"
      aria-label="Personal Discord installation"
    >
      <h2 className="font-heading text-base font-medium">
        Add Cleo to my Discord account
      </h2>
      <p className="mt-2 mb-3 text-sm text-muted-foreground">
        Use Cleo's supported commands from your own Discord account.
      </p>
      <Button
        variant="outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError("")
          try {
            window.location.assign(await install({}))
          } catch {
            setError("Discord installation could not be started. Try again.")
          } finally {
            setBusy(false)
          }
        }}
      >
        Add to my account
      </Button>
      {error ? (
        <p role="alert" className="mt-2 text-sm">
          {error}
        </p>
      ) : null}
    </section>
  )
}

function GuildAvatar({ guild }: { guild: InstallableGuild }) {
  if (guild.iconUrl) {
    return (
      <Image
        alt=""
        className="size-9 shrink-0 rounded-md object-cover"
        height={36}
        src={guild.iconUrl}
        unoptimized
        width={36}
      />
    )
  }

  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-sm font-medium">
      {guild.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

function GuildStateBadge({ guild }: { guild: InstallableGuild }) {
  if (guild.state === "installed") {
    return <Badge variant="secondary">In dashboard</Badge>
  }

  if (guild.state === "pending") {
    if (
      guild.pendingBotSync ||
      guild.installSessionStatus === "bot_joined" ||
      guild.installSessionStatus === "configured"
    ) {
      return <Badge variant="outline">Finishing</Badge>
    }

    return <Badge variant="outline">Waiting for Discord</Badge>
  }

  return null
}

/** Present discovered guilds with new-install actions gated by the caller's availability state. */
function GuildList({
  activeGuildId,
  guilds,
  newInstallDisabled,
  onCheckInstall,
  onCreateInstall,
  onOpenInstall,
  onOpenInstalled,
  title,
}: {
  activeGuildId: string | null
  guilds: InstallableGuild[]
  newInstallDisabled: boolean
  onCheckInstall: (guild: InstallableGuild) => Promise<void>
  onCreateInstall: (guild: InstallableGuild) => Promise<void>
  onOpenInstall?: (guild: InstallableGuild) => void
  onOpenInstalled: (guild: InstallableGuild) => void
  title: string
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <header className="flex items-center justify-between gap-3 pb-3 text-sm">
        <h2 className="font-heading text-base font-medium">{title}</h2>
        <span className="text-muted-foreground">{guilds.length}</span>
      </header>
      <div className="divide-y border-y">
        {guilds.map((guild) => (
          <div
            className="flex min-w-0 items-center justify-between gap-3 px-3 py-2.5"
            key={guild.discordGuildId}
          >
            <div className="flex min-w-0 items-center gap-3">
              <GuildAvatar guild={guild} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{guild.name}</p>
                <div className="flex min-w-0 items-center gap-2">
                  <p className="truncate text-xs text-muted-foreground">
                    {guild.discordGuildId}
                  </p>
                  <GuildStateBadge guild={guild} />
                </div>
              </div>
            </div>
            <GuildAction
              activeGuildId={activeGuildId}
              guild={guild}
              newInstallDisabled={newInstallDisabled}
              onCheckInstall={() => onCheckInstall(guild)}
              onCreateInstall={() => onCreateInstall(guild)}
              onOpenInstall={
                onOpenInstall ? () => onOpenInstall(guild) : undefined
              }
              onOpenInstalled={() => onOpenInstalled(guild)}
            />
          </div>
        ))}
      </div>
    </section>
  )
}

function GuildAction({
  activeGuildId,
  guild,
  newInstallDisabled,
  onCheckInstall,
  onCreateInstall,
  onOpenInstall,
  onOpenInstalled,
}: {
  activeGuildId: string | null
  guild: InstallableGuild
  newInstallDisabled: boolean
  onCheckInstall: () => Promise<void>
  onCreateInstall: () => Promise<void>
  onOpenInstall?: () => void
  onOpenInstalled: () => void
}) {
  const isActive = activeGuildId === guild.discordGuildId

  if (guild.state === "installed") {
    return (
      <Button onClick={onOpenInstalled} size="sm" variant="outline">
        <IconCircleCheck aria-hidden data-icon="inline-start" />
        Open
      </Button>
    )
  }

  if (
    guild.state === "pending" &&
    (guild.installSessionId || guild.pendingBotSync)
  ) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        {onOpenInstall && !guild.pendingBotSync ? (
          <Button
            disabled={activeGuildId !== null}
            onClick={onOpenInstall}
            size="sm"
            variant="outline"
          >
            <IconExternalLink aria-hidden data-icon="inline-start" />
            Open Discord again
          </Button>
        ) : null}

        <Button
          disabled={activeGuildId !== null}
          onClick={onCheckInstall}
          size="sm"
          variant="outline"
        >
          <IconClock aria-hidden data-icon="inline-start" />
          {isActive ? "Checking" : "Recheck"}
        </Button>
      </div>
    )
  }

  if (guild.state === "installable") {
    return (
      <Button
        disabled={isActive || newInstallDisabled}
        onClick={onCreateInstall}
        size="sm"
      >
        <IconExternalLink aria-hidden data-icon="inline-start" />
        {isActive ? "Starting" : "Install"}
      </Button>
    )
  }

  return (
    <Button disabled size="sm" variant="outline">
      Unavailable
    </Button>
  )
}

function toCreateNotice(
  status: string,
  reason: string | undefined
): FlowNotice {
  if (status === "missingDiscordIdentity") {
    return {
      tone: "default",
      title: "Discord account unavailable",
      description:
        "Cleo checked Clerk for this signed-in session, but Clerk did not return Discord account data for server discovery.",
    }
  }

  if (status === "configUnavailable") {
    return {
      tone: "destructive",
      title: "Discord install is not configured",
      description:
        "Cleo is missing a Discord application or client ID in the backend environment.",
    }
  }

  if (status === "forbidden") {
    return {
      tone: "default",
      title: "Server access unavailable",
      description: getForbiddenReasonCopy(reason),
    }
  }

  return {
    tone: "default",
    title: "Discord guild discovery unavailable",
    description: getGuildDiscoveryReasonCopy(reason),
  }
}

const pendingSyncNotice: FlowNotice = {
  tone: "default",
  title: "Cleo is syncing",
  description:
    "Discord shows Cleo in this server. Recheck in a moment to open the dashboard.",
}

function toCompleteNotice(
  status: string,
  reason: string | undefined
): FlowNotice {
  if (status === "pendingBotSync") return pendingSyncNotice
  if (status === "forbidden" || status === "missingDiscordIdentity")
    return toCreateNotice(status, reason)

  if (status === "notInstalled") {
    return {
      tone: "default",
      title: "Cleo is not installed yet",
      description: "Select Install to add Cleo to this server through Discord.",
    }
  }

  if (status === "botVerificationUnavailable") {
    return {
      tone: "default",
      title: "Bot verification unavailable",
      description: getBotVerificationReasonCopy(reason),
    }
  }

  if (status === "userGuildDiscoveryUnavailable") {
    return {
      tone: "default",
      title: "Discord guild discovery unavailable",
      description: getGuildDiscoveryReasonCopy(reason),
    }
  }

  return {
    tone: "default",
    title: "Install session unavailable",
    description:
      "The install session is no longer active or does not belong to this Discord identity.",
  }
}

function getGuildDiscoveryUnavailableCopy(
  reason: Extract<
    InstallableGuildsResult,
    { status: "discordGuildDiscoveryUnavailable" }
  >["reason"]
) {
  switch (reason) {
    case "clerkSecretUnavailable":
      return "Server-side Clerk token resolution is not configured, so Cleo can only show servers already verified in Convex."
    case "discordAccessTokenUnavailable":
      return "Clerk did not return a Discord OAuth access token, so Cleo can only show servers already verified in Convex."
    case "discordGuildScopeUnavailable":
      return "The Discord OAuth token cannot read user guilds. Cleo can only show servers already verified in Convex."
    case "discordApiUnavailable":
      return "Discord REST guild discovery is temporarily unavailable. Cleo can still show servers already verified in Convex."
    case "discordTokenResolutionUnavailable":
      return "Cleo could not resolve the Discord OAuth token server-side, so only previously verified servers are shown."
  }
}

function getForbiddenReasonCopy(reason: string | undefined) {
  if (reason === "missingManageGuildPermission") {
    return "You need the Manage Server permission to add Cleo to this server."
  }

  return "This server is no longer available to your Discord account."
}

function getGuildDiscoveryReasonCopy(reason: string | undefined) {
  switch (reason) {
    case "clerkSecretUnavailable":
      return "Server-side Clerk token resolution is not configured."
    case "discordAccessTokenUnavailable":
      return "Clerk did not return a Discord OAuth access token for this signed-in identity."
    case "discordGuildScopeUnavailable":
      return "The Discord OAuth token cannot read user guilds."
    case "discordApiUnavailable":
      return "Discord REST guild discovery is temporarily unavailable."
    case "discordTokenResolutionUnavailable":
      return "Cleo could not resolve the Discord OAuth token server-side."
    case "discordBotTokenUnavailable":
      return "The server-side Discord bot token is not configured."
    case "discordRestDeniedAccess":
      return "Discord REST rejected the configured bot token."
    default:
      return "Discord guild discovery is unavailable."
  }
}

function getBotVerificationReasonCopy(reason: string | undefined) {
  switch (reason) {
    case "discordBotTokenUnavailable":
      return "The server-side Discord bot token is not configured."
    case "discordRestDeniedAccess":
      return "Discord REST rejected the configured bot token."
    case "discordApiUnavailable":
      return "Discord REST did not return a usable guild response for the bot token."
    default:
      return "Cleo could not verify bot access through Discord REST."
  }
}

async function noopGuildAction() {
  return undefined
}
