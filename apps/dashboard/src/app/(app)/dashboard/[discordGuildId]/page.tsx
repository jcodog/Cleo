import type { Metadata } from "next"

import { DiscordGuildWorkspacePageShell } from "@/features/discord-guild-workspace"
import { getConvexAuthToken } from "@/lib/convex-auth"

export const metadata: Metadata = {
  title: "Server overview",
}

type DiscordGuildWorkspacePageProps = {
  params: Promise<{
    discordGuildId: string
  }>
}

export default async function DiscordGuildWorkspacePage({
  params,
}: DiscordGuildWorkspacePageProps) {
  const { discordGuildId } = await params
  await getConvexAuthToken()

  return <DiscordGuildWorkspacePageShell discordGuildId={discordGuildId} />
}
