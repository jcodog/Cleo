import type { Metadata } from "next"
import { notFound } from "next/navigation"

import {
  DiscordGuildWorkspacePageShell,
  type DiscordGuildSection,
} from "@/features/discord-guild-workspace"
import { DISCORD_GUILD_SECTIONS } from "@/features/discord-guild-workspace/sections"
import { DISCORD_GUILD_SECTION_TITLES } from "@/features/discord-guild-workspace/sections"
import { getConvexAuthToken } from "@/lib/convex-auth"

const DISCORD_SECTIONS = new Set<string>(DISCORD_GUILD_SECTIONS)

type DiscordGuildSectionPageProps = {
  params: Promise<{
    discordGuildId: string
    section: string
  }>
}

const SECTION_TITLES: Record<string, string> = DISCORD_GUILD_SECTION_TITLES

export async function generateMetadata({
  params,
}: DiscordGuildSectionPageProps): Promise<Metadata> {
  const { section } = await params

  return {
    title: SECTION_TITLES[section] ?? "Discord server",
  }
}

export default async function DiscordGuildSectionPage({
  params,
}: DiscordGuildSectionPageProps) {
  const { discordGuildId, section } = await params

  if (!DISCORD_SECTIONS.has(section)) {
    notFound()
  }

  await getConvexAuthToken()

  return (
    <DiscordGuildWorkspacePageShell
      discordGuildId={discordGuildId}
      section={section as DiscordGuildSection}
    />
  )
}
