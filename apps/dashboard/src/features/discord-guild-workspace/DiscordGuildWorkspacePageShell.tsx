"use client"

import { useExpired } from "../app-shell/useExpired"
import {
  Activity,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { GuildActionContext } from "./guildAction"
import { ConvexError } from "convex/values"
import { useAuth } from "@clerk/nextjs"
import {
  usePathname,
  useRouter,
  useSelectedLayoutSegment,
} from "next/navigation"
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
  DiscordSyncContext,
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
  DISCORD_GUILD_SECTIONS,
  DISCORD_GUILD_SECTION_TITLES,
  type DiscordGuildSection,
} from "./sections"
import { liveDisplayCache } from "./sections/useLiveNotifications"
import type { GuildOverview } from "./types"

export function GuildWorkspaceLayout({
  discordGuildId,
  children,
}: {
  discordGuildId: string
  children: React.ReactNode
}) {
  const segment = useSelectedLayoutSegment() ?? "overview"
  const section = DISCORD_GUILD_SECTIONS.find((value) => value === segment)
  return (
    <>
      {section && (
        <DiscordGuildWorkspacePageShell
          discordGuildId={discordGuildId}
          section={section}
        />
      )}
      {children}
    </>
  )
}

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
  const sync = useContext(DiscordSyncContext)
  const pending = sync === "idle" || sync === "syncing"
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
      (confirmedDeparture || !displayGuild) &&
      userId &&
      sessionId &&
      currentDirectory
    )
      liveDisplayCache.invalidate(userId, sessionId, discordGuildId)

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
    displayGuild,
    currentDirectory,
    userId,
    sessionId,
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

  const directoryPending =
    currentDirectory?.status === "pending" && sync !== "error"
  const temporaryGap =
    authenticated &&
    discordGuildId === routeGuildId &&
    (displayGuild ||
      currentDirectory?.status === "pending" ||
      currentDirectory?.status === "unavailable") &&
    (overviewResult === undefined ||
      shownOverview?.status === "forbidden" ||
      (overviewResult?.status === "ready" &&
        overviewResult.overview.discordGuildId === routeGuildId)) &&
    (currentDirectory?.status === "expired" ||
      currentDirectory?.status === "unavailable" ||
      currentDirectory?.status === "pending")
  if (hasVerifiedAccess || temporaryGap) {
    return (
      <WorkspaceReadyView
        key={confirmedDeparture ? `${accessKey}:departed` : accessKey}
        onManagementLoss={() => {
          if (!userId || !sessionId) return
          liveDisplayCache.invalidate(userId, sessionId, discordGuildId)
          setDrafts?.((drafts) => ({ ...drafts, [discordGuildId]: undefined }))
          router.replace("/dashboard/servers")
        }}
        retry={retryVerification}
        directoryStatus={currentDirectory?.status}
        isBotLeft={shownOverview?.status === "botLeft"}
        overview={hasVerifiedAccess ? shownOverview.overview : undefined}
        section={section}
        pending={pending || directoryPending || !overviewResult}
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

  if (!shownOverview || pending || directoryPending) {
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

function verificationError() {
  return new ConvexError(
    "Cleo couldn't check your Discord permissions. Try again."
  )
}

function useGuildAction({
  section,
  isBotLeft,
  visible,
  directoryStatus,
  verifiedAt,
  onManagementLoss,
}: {
  section: DiscordGuildSection
  isBotLeft: boolean
  visible: boolean
  directoryStatus?: string
  verifiedAt?: number
  onManagementLoss: () => void
}) {
  const refresh = useAction(api.communityActions.refreshEligibility)
  const progress = useQuery(api.communityRoles.refreshProgress)
  const checking = useRef<Promise<void> | null>(null)
  const scope = useRef<AbortController | null>(null)
  useLayoutEffect(() => {
    const controller = new AbortController()
    checking.current = null
    scope.current = controller
    return () => controller.abort()
  }, [section, isBotLeft])

  // Completing the action can mean a queued refresh. Release the original
  // request only when the subscribed overview confirms this guild again.
  const [delayed, setDelayed] = useState(false)
  const [waiting, setWaiting] = useState<{
    signal: AbortSignal
    before: typeof progress
    finish: (error?: Error) => void
  }>()
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setDelayed(true), 20_000)
    return () => clearTimeout(timer)
  }, [waiting])
  useLayoutEffect(() => {
    if (!waiting) return
    if (
      progress?.state === "complete" &&
      directoryStatus === "ready" &&
      verifiedAt &&
      verifiedAt > Date.now() - 300000
    )
      waiting.finish()
    else if (
      (progress !== waiting.before &&
        (progress?.state === "failed" || progress?.state === "expired")) ||
      (delayed &&
        progress?.state !== "pending" &&
        directoryStatus !== "pending")
    )
      waiting.finish(verificationError())
  }, [waiting, directoryStatus, verifiedAt, progress, delayed])

  async function verify(signal: AbortSignal) {
    try {
      if (progress?.state !== "pending") await refresh({})
      signal.throwIfAborted()
      await new Promise<void>((resolve, reject) => {
        const abort = () => finish(signal.reason)
        function finish(error?: Error) {
          signal.removeEventListener("abort", abort)
          if (error) reject(error)
          else resolve()
        }
        signal.addEventListener("abort", abort)
        setDelayed(false)
        setWaiting({ signal, before: progress, finish })
      })
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof ConvexError) throw error
      throw verificationError()
    } finally {
      if (scope.current?.signal === signal) checking.current = null
      setWaiting((current) =>
        current?.signal === signal ? undefined : current
      )
    }
  }

  async function run<T>(request: () => Promise<T>) {
    const signal = scope.current?.signal
    if (!signal || signal.aborted || !visible || isBotLeft)
      throw new DOMException("Unavailable", "AbortError")
    if (
      progress?.state === "pending" ||
      directoryStatus !== "ready" ||
      !verifiedAt ||
      verifiedAt <= Date.now() - 300000
    ) {
      checking.current ??= verify(signal)
      await checking.current
    }
    signal.throwIfAborted()
    try {
      return await request()
    } catch (error) {
      if (
        error instanceof ConvexError &&
        error.data?.code === "MANAGEMENT_LOST" &&
        !signal.aborted
      ) {
        scope.current?.abort()
        onManagementLoss()
      }
      throw error
    }
  }
  return { run, delayed: !!waiting && delayed }
}

function WorkspaceReadyView({
  isBotLeft,
  overview: live,
  onManagementLoss,
  section,
  retry,
  directoryStatus,
  pending,
}: {
  isBotLeft: boolean
  onManagementLoss: () => void
  overview?: GuildOverview
  section: DiscordGuildSection
  retry?: () => void
  directoryStatus?: string
  pending: boolean
}) {
  const [previous, setPrevious] = useState(live)
  if (live && previous !== live) setPrevious(live)
  const overview = live ?? previous
  const visible =
    !!live || (directoryStatus === "expired" && !!previous && !pending)
  // Only retain sections with editable drafts. Hidden activities suspend subscriptions.
  const [visited, setVisited] = useState<DiscordGuildSection[]>([])
  const editor =
    section === "logs" ||
    section === "welcome" ||
    section === "moderation" ||
    section === "live-notifications"
  if (editor && !visited.includes(section)) setVisited([...visited, section])
  const sections = editor ? visited : [...visited, section]

  const { run, delayed } = useGuildAction({
    section,
    isBotLeft,
    visible,
    directoryStatus,
    verifiedAt: live?.membership.managementVerifiedAt,
    onManagementLoss,
  })
  const pageTitle = DISCORD_GUILD_SECTION_TITLES[section]

  return (
    <>
      {!visible &&
        (pending && !delayed ? (
          <WorkspaceSkeleton title={pageTitle} />
        ) : (
          <WorkspaceState
            retry={retry}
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

              {sections.map((value) => (
                <Activity
                  key={value}
                  mode={section === value ? "visible" : "hidden"}
                >
                  <WorkspaceSection
                    isBotLeft={isBotLeft}
                    overview={overview}
                    section={value}
                  />
                </Activity>
              ))}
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

function WorkspaceSection({
  isBotLeft,
  overview,
  section,
}: {
  isBotLeft: boolean
  overview: GuildOverview
  section: DiscordGuildSection
}) {
  switch (section) {
    case "live-notifications":
      return (
        <LiveNotificationsSection isBotLeft={isBotLeft} overview={overview} />
      )
    case "overview":
      return <OverviewSection isBotLeft={isBotLeft} overview={overview} />
    case "welcome":
      return <WelcomeSection isBotLeft={isBotLeft} overview={overview} />
    case "moderation":
      return <ModerationSection isBotLeft={isBotLeft} overview={overview} />
    case "support":
      return <SupportSection isBotLeft={isBotLeft} overview={overview} />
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
