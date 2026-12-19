import type { Metadata } from "next"

import { DiscordGuildWorkspacePageShell } from "@/features/discord-guild-workspace"
import { auth } from "@clerk/nextjs/server"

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
  await auth.protect()

  return <DiscordGuildWorkspacePageShell discordGuildId={discordGuildId} />
}
