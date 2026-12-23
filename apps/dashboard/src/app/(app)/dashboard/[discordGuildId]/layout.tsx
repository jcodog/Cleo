import { auth } from "@clerk/nextjs/server"
import { GuildWorkspaceLayout } from "@/features/discord-guild-workspace/DiscordGuildWorkspacePageShell"

export default async function GuildLayout({
  children,
  params,
}: LayoutProps<"/dashboard/[discordGuildId]">) {
  await auth.protect()
  const { discordGuildId } = await params
  return (
    <GuildWorkspaceLayout discordGuildId={discordGuildId}>
      {children}
    </GuildWorkspaceLayout>
  )
}
