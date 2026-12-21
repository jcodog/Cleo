"use client"

import { useExpired } from "../app-shell/useExpired"
import { Activity, useContext, useEffect, useRef, useState } from "react"
import { GuildActionContext } from "./guildAction"
import { ConvexError } from "convex/values"
import { useAuth } from "@clerk/nextjs"
import { usePathname, useRouter } from "next/navigation"
import { api } from "@workspace/backend/convex/_generated/api.js"
import type { Id } from "@workspace/backend/convex/_generated/dataModel.js"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react"

import { getRouteDiscordGuildId } from "@/features/app-shell/routes"
import {
  DiscordVerificationContext,
  useDiscordSyncPending,
} from "../app-shell/discordSync"

import {
  BotStatusBadge,
  GuildIcon,
  IconAlertTriangle,
  IconInfoCircle,
  WorkspaceSkeleton,
  WorkspaceState,
} from "./components/workspace-ui"
import { LogsSection } from "./sections/LogsSection"
import { ModerationDrafts } from "./ModerationDrafts"
import { ModerationSection } from "./sections/ModerationSection"
import { OverviewSection } from "./sections/OverviewSection"
import { SettingsSection } from "./sections/SettingsSection"
import { PremiumGuildSection } from "./sections/PremiumGuildSection"
import { SupportSection } from "./sections/SupportSection"
import { WelcomeSection } from "./sections/WelcomeSection"
import { LiveNotificationsSection } from "./sections/LiveNotificationsSection"
import {
  DISCORD_GUILD_SECTION_TITLES,
  type DiscordGuildSection,
} from "./sections"
import type { GuildOverview } from "./types"

type DiscordGuildWorkspacePageShellProps = {
  discordGuildId: string
  section?: DiscordGuildSection
}

/** Gate protected server sections on backend authority without bouncing a guild deep link. */
export function DiscordGuildWorkspacePageShell({
  discordGuildId,
  section = "overview",
}: DiscordGuildWorkspacePageShellProps) {
  const setDrafts = useContext(ModerationDrafts)?.[1]
  const pending = useDiscordSyncPending()
  const { discordUserId, retry: retryVerification } = useContext(
    DiscordVerificationContext
  )
  const { isLoaded, sessionId, userId } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const { isAuthenticated, isLoading } = useConvexAuth()
  const authenticated =
    isLoaded && userId && sessionId && isAuthenticated && !isLoading
  const overviewResult = useQuery(
    api.queries.dashboard.discord.guilds.overview.get,
    authenticated ? { discordGuildId } : "skip"
  )
  const directory = useQuery(
    api.queries.dashboard.discord.guilds.directory.list,
    authenticated ? {} : "skip"
  )

  const markOpened = useMutation(
    api.mutations.dashboard.discord.guilds.markOpened.markOpened
  )
  const markedGuildIdsRef = useRef(new Set<Id<"guilds">>())

  const routeGuildId = getRouteDiscordGuildId(pathname)
  const currentDirectory =
    userId && directory?.clerkUserId === userId ? directory : undefined
  const completeUntil = currentDirectory?.completeUntil
  const directoryExpired = useExpired(completeUntil)
  const completeDirectory = !!completeUntil && !directoryExpired
  const displayGuild = currentDirectory?.guilds.find(
    (guild) => guild.discordGuildId === routeGuildId
  )
  const verifiedAt =
    overviewResult && "overview" in overviewResult
      ? overviewResult.overview.membership.managementVerifiedAt
      : undefined
  const shownOverview =
    authenticated &&
    discordGuildId === routeGuildId &&
    directory &&
    (directory.clerkUserId === userId || directory.clerkUserId === null) &&
    overviewResult &&
    (!("overview" in overviewResult) ||
      (currentDirectory &&
        verifiedAt &&
        (overviewResult.status === "botLeft" || displayGuild?.verified) &&
        overviewResult.overview.discordGuildId === routeGuildId))
      ? overviewResult
      : undefined
  const accessKey =
    userId && sessionId && routeGuildId
      ? `${userId}:${sessionId}:${discordUserId}:${routeGuildId}`
      : null
  const hasVerifiedAccess =
    shownOverview?.status === "ready" || shownOverview?.status === "botLeft"
  const confirmedDeparture =
    shownOverview?.status === "botLeft" && shownOverview.gatewayConfirmed
  const verifiedAccess = useRef<string | null>(null)
  useEffect(() => {
    if (verifiedAccess.current !== accessKey) verifiedAccess.current = null
    if (!isAuthenticated || !accessKey) return

    const clearDraft = () =>
      setDrafts?.((drafts) =>
        drafts[discordGuildId] === undefined
          ? drafts
          : { ...drafts, [discordGuildId]: undefined }
      )
    if (confirmedDeparture) clearDraft()

    if (
      hasVerifiedAccess ||
      (currentDirectory?.status === "ready" && displayGuild?.verified)
    ) {
      verifiedAccess.current = accessKey
    } else if (
      !pending &&
      currentDirectory?.status === "ready" &&
      (shownOverview?.status === "forbidden" ||
        shownOverview?.status === "notFound")
    ) {
      if (completeDirectory) clearDraft()
      if (verifiedAccess.current === accessKey) {
        verifiedAccess.current = null
        router.replace("/dashboard/servers?notice=access-changed")
      }
    }
  }, [
    pending,
    setDrafts,
    discordGuildId,
    accessKey,
    completeDirectory,
    currentDirectory?.status,
    displayGuild?.verified,
    confirmedDeparture,
    hasVerifiedAccess,
    isAuthenticated,
    shownOverview?.status,
    router,
  ])

  useEffect(() => {
    if (!isAuthenticated || shownOverview?.status !== "ready") {
      return
    }

    const guildId = shownOverview.overview.guildId

    if (markedGuildIdsRef.current.has(guildId)) {
      return
    }

    markedGuildIdsRef.current.add(guildId)

    void markOpened({ guildId }).catch(() => {
      markedGuildIdsRef.current.delete(guildId)
    })
  }, [isAuthenticated, markOpened, shownOverview])

  const temporaryGap =
    authenticated &&
    discordGuildId === routeGuildId &&
    displayGuild &&
    (shownOverview?.status === "forbidden" ||
      (overviewResult?.status === "ready" &&
        overviewResult.overview.discordGuildId === routeGuildId)) &&
    (currentDirectory?.status === "expired" ||
      currentDirectory?.status === "unavailable" ||
      currentDirectory?.status === "pending")
  if (hasVerifiedAccess || temporaryGap) {
    return (
      <WorkspaceReadyView
        key={`${accessKey}:${section}`}
        isBotLeft={shownOverview?.status === "botLeft"}
        overview={hasVerifiedAccess ? shownOverview.overview : undefined}
        section={section}
        expired={currentDirectory?.status === "expired"}
        pending={pending || currentDirectory?.status === "pending"}
      />
    )
  }

  const resolved =
    authenticated &&
    discordGuildId === routeGuildId &&
    directory &&
    (currentDirectory || directory.clerkUserId === null) &&
    !pending &&
    directory.status !== "pending"
  if (
    resolved &&
    !shownOverview &&
    overviewResult &&
    "overview" in overviewResult &&
    overviewResult.overview.discordGuildId === routeGuildId
  ) {
    return (
      <WorkspaceState
        icon={IconAlertTriangle}
        title="Verification unavailable"
        description="Cleo couldn’t confirm this server in your Discord directory."
        retry={retryVerification}
      />
    )
  }

  if (!shownOverview || pending || currentDirectory?.status === "pending") {
    return (
      <WorkspaceSkeleton
        name={displayGuild?.name}
        iconUrl={displayGuild?.iconUrl}
        title={DISCORD_GUILD_SECTION_TITLES[section]}
      />
    )
  }

  if (shownOverview.status === "notFound") {
    return (
      <WorkspaceState
        description="This Discord server has not been synced to Cleo yet."
        icon={IconInfoCircle}
        title="Server Not Found"
      />
    )
  }

  if (shownOverview.status === "forbidden") {
    const state =
      directory?.status === "unavailable" && directory.clerkUserId === null
        ? "unavailable"
        : (currentDirectory?.status ?? "ready")
    const titles = {
      pending: "Checking Discord access",
      expired: "Server unavailable",
      unavailable: "Verification unavailable",
      missingDiscord: "Connect Discord",
      ready: "Access not available",
    }
    const descriptions = {
      pending: "Server tools are currently unavailable.",
      expired: "Cleo couldn’t load this server right now.",
      unavailable: "Cleo couldn't confirm your Discord permissions right now.",
      missingDiscord:
        "Connect your Discord identity in your Cleo account before opening this server.",
      ready:
        "Your signed-in Discord identity does not have management access for this server.",
    }
    return (
      <WorkspaceState
        description={descriptions[state]}
        icon={IconAlertTriangle}
        title={titles[state]}
        retry={
          state === "expired" || state === "unavailable"
            ? retryVerification
            : undefined
        }
      />
    )
  }

  return null
}

/** Retain the selected server context and warn when its bot installation has ended. */
function WorkspaceReadyView({
  isBotLeft,
  overview: live,
  section,
  expired,
  pending,
}: {
  isBotLeft: boolean
  overview?: GuildOverview
  section: DiscordGuildSection
  expired: boolean
  pending: boolean
}) {
  const refresh = useAction(api.communityActions.refreshEligibility)
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  // Expiry alone preserves an already open editor. Its next request still
  // has to pass the server guard after a fresh membership read.
  const [previous, setPrevious] = useState(live)
  if (live && previous !== live) setPrevious(live)
  const overview = live ?? previous
  const visible = !!live || (expired && !!previous)
  async function run<T>(request: () => Promise<T>) {
    if (!visible || isBotLeft)
      throw new DOMException("Unavailable", "AbortError")
    const verifiedAt = live?.membership.managementVerifiedAt
    if (!verifiedAt || verifiedAt + 300000 <= Date.now()) {
      try {
        await refresh({})
      } catch (error) {
        if (error instanceof ConvexError) throw error
        throw new ConvexError(
          "Cleo couldn't check your Discord permissions. Try again."
        )
      }
      if (!active.current)
        throw new DOMException("Workspace changed", "AbortError")
    }
    return request()
  }
  const pageTitle = DISCORD_GUILD_SECTION_TITLES[section]

  return (
    <>
      {!visible &&
        (pending ? (
          <WorkspaceSkeleton title={pageTitle} />
        ) : (
          <WorkspaceState
            title="Verification unavailable"
            description="Cleo couldn’t load this server right now."
            icon={IconAlertTriangle}
          />
        ))}
      {overview && (
        <Activity mode={visible ? "visible" : "hidden"}>
          <GuildActionContext value={run}>
            <main className="mx-auto flex min-h-0 w-full max-w-6xl min-w-0 flex-1 flex-col gap-8 py-4 wrap-anywhere md:px-4 md:py-8">
              <WorkspaceHeader
                isBotLeft={isBotLeft}
                overview={overview}
                title={pageTitle}
                guildFirst={section !== "moderation" && section !== "logs"}
              />

              {isBotLeft ? (
                <Alert variant="destructive">
                  <IconAlertTriangle aria-hidden />
                  <AlertTitle>Bot Not Present</AlertTitle>
                  <AlertDescription>
                    Cleo is no longer in this Discord server. Add Cleo again
                    before changing configuration.
                  </AlertDescription>
                </Alert>
              ) : null}

              <WorkspaceSection
                isBotLeft={isBotLeft}
                overview={overview}
                section={section}
              />
            </main>
          </GuildActionContext>
        </Activity>
      )}
    </>
  )
}

/** Identify the current guild and section independently of the sidebar's saved selection. */
function WorkspaceHeader({
  isBotLeft,
  overview,
  title,
  guildFirst,
}: {
  guildFirst: boolean
  isBotLeft: boolean
  overview: GuildOverview
  title: string
}) {
  return (
    <header className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <GuildIcon iconUrl={overview.iconUrl} name={overview.name} />
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold">
            {guildFirst ? overview.name : title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {guildFirst ? title : overview.name}
          </p>
        </div>
      </div>
      <BotStatusBadge isBotLeft={isBotLeft} overview={overview} />
    </header>
  )
}

/** Key section state by guild so drafts cannot carry into a different server. */
function WorkspaceSection({
  isBotLeft,
  overview,
  section,
}: {
  isBotLeft: boolean
  overview: GuildOverview
  section: DiscordGuildSection
}) {
  const sectionKey = `${overview.discordGuildId}:${section}:${
    overview.guildConfig?.updatedAt ?? "no-config"
  }`

  switch (section) {
    case "live-notifications":
      return (
        <LiveNotificationsSection
          key={sectionKey}
          isBotLeft={isBotLeft}
          overview={overview}
        />
      )
    case "overview":
      return <OverviewSection isBotLeft={isBotLeft} overview={overview} />
    case "welcome":
      return (
        <WelcomeSection
          key={sectionKey}
          isBotLeft={isBotLeft}
          overview={overview}
        />
      )
    case "moderation":
      return (
        <ModerationSection
          key={sectionKey}
          isBotLeft={isBotLeft}
          overview={overview}
        />
      )
    case "support":
      return (
        <SupportSection
          key={sectionKey}
          isBotLeft={isBotLeft}
          overview={overview}
        />
      )
    case "logs":
      return (
        <LogsSection
          discordGuildId={overview.discordGuildId}
          isBotLeft={isBotLeft}
          overview={overview}
        />
      )
    case "premium":
      return <PremiumGuildSection overview={overview} />
    case "settings":
      return <SettingsSection discordGuildId={overview.discordGuildId} />
  }
}
