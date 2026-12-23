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
    if (role.permissions.has(PermissionFlagsBits.Administrator))
      for (const member of role.members.values())
        await enqueueCommunityMember(role.guild.id, member.id)
    await handleDiscordGuildEvent(normalizeRoleDelete(role), {
      guild: role.guild,
    })
  },
})
