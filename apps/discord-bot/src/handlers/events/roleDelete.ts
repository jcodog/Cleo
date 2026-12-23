import { enqueueCommunityMember } from "@/services/communityRoleSync"
import { Events, PermissionFlagsBits } from "discord.js"

import { Event } from "@/classes/Event"
import {
  handleDiscordGuildEvent,
  normalizeRoleDelete,
} from "@/services/guildEventLogging"

export default new Event({
  name: Events.GuildRoleDelete,
  async execute(role) {
    if (
      role.permissions.has(PermissionFlagsBits.Administrator) ||
      role.permissions.has(PermissionFlagsBits.ManageGuild)
    )
      await enqueueCommunityMember(role.guild.id)
    await handleDiscordGuildEvent(normalizeRoleDelete(role), {
      guild: role.guild,
    })
  },
})
