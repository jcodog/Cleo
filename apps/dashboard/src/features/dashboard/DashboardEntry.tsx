"use client"

import { useExpired } from "../app-shell/useExpired"
import { useDiscordSyncPending } from "../app-shell/discordSync"
import { useEffect } from "react"
import { useAuth } from "@clerk/nextjs"
import { useConvexAuth, useQuery } from "convex/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { useAppShellStore } from "@/components/stores/app-shell-store"
import { getDashboardGuildSelection } from "@/features/app-shell/dashboardGuildSelection"
import type { FunctionReturnType } from "convex/server"
import { WorkspaceSkeleton } from "@/features/discord-guild-workspace/components/workspace-ui"

type DirectorySnapshot = {
  resolvedAt: number
  value: FunctionReturnType<
    typeof api.queries.dashboard.discord.guilds.directory.list
  >
}

/** Resume only after the current account's server verification has completed. */
export function DashboardEntry({
  initialDirectory,
}: { initialDirectory?: DirectorySnapshot } = {}) {
  const { userId, isLoaded } = useAuth()
  const { isAuthenticated, isLoading } = useConvexAuth()
  const pending = useDiscordSyncPending()
  const router = useRouter()
  const liveDirectory = useQuery(
    api.queries.dashboard.discord.guilds.directory.list,
    isAuthenticated ? {} : "skip"
  )
  const directory =
    liveDirectory ??
    (initialDirectory && initialDirectory.value.clerkUserId === userId
      ? initialDirectory.value
      : undefined)
  const storedDiscordGuildId = useAppShellStore((state) =>
    state.selectionClerkUserId === userId
      ? state.selectedDiscordGuildId
      : undefined
  )
  const selection = getDashboardGuildSelection({
    manageableGuilds: directory?.guilds.filter((guild) => guild.verified),
    routeDiscordGuildId: undefined,
    storedDiscordGuildId,
  })
  const verifiedAt = directory?.guilds.find(
    (guild) => guild.discordGuildId === selection.activeDiscordGuildId
  )?.verifiedAt
  const deadline = verifiedAt === undefined ? undefined : verifiedAt + 300000
  const expired = useExpired(deadline)
  useEffect(() => {
    if (liveDirectory === undefined) {
      const snapshotAge = initialDirectory
        ? Date.now() - initialDirectory.resolvedAt
        : Infinity
      if (snapshotAge < 0 || snapshotAge >= 15000) return
    }
    if (
      (deadline !== undefined && deadline <= Date.now()) ||
      (pending && directory?.status !== "ready") ||
      !isLoaded ||
      !userId ||
      isLoading ||
      !isAuthenticated ||
      directory?.clerkUserId !== userId
    )
      return
    if (directory.status === "ready" || directory.status === "missingDiscord") {
      router.replace(selection.safeDashboardPath)
    }
  }, [
    deadline,
    selection.safeDashboardPath,
    pending,
    directory,
    liveDirectory,
    initialDirectory,
    isAuthenticated,
    isLoaded,
    isLoading,
    router,
    userId,
  ])
  const displayGuild =
    directory && directory.clerkUserId === userId
      ? directory.guilds.find(
          (guild) => guild.discordGuildId === storedDiscordGuildId
        )
      : undefined
  const unavailable =
    expired ||
    directory?.status === "unavailable" ||
    directory?.status === "expired"
  if (
    unavailable &&
    !pending &&
    isLoaded &&
    userId &&
    isAuthenticated &&
    !isLoading &&
    liveDirectory &&
    (liveDirectory.clerkUserId === null || liveDirectory.clerkUserId === userId)
  )
    return (
      <div className="mx-auto w-full max-w-7xl space-y-2 px-4 py-6 md:px-6">
        <p role="alert" className="text-sm text-muted-foreground">
          {expired || directory?.status === "expired"
            ? "Discord verification expired."
            : "Cleo couldn’t verify Discord access right now."}
        </p>
        <Link
          href="/dashboard/servers"
          className="text-sm underline underline-offset-4"
        >
          Open server directory
        </Link>
      </div>
    )

  return (
    <WorkspaceSkeleton
      name={displayGuild?.name}
      iconUrl={displayGuild?.iconUrl}
    />
  )
}
