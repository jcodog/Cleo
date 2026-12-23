import { Events, PermissionFlagsBits } from "discord.js"
import { Event } from "@/classes/Event"
import { enqueueCommunityMember } from "@/services/communityRoleSync"

const management =
  PermissionFlagsBits.Administrator | PermissionFlagsBits.ManageGuild

export default new Event({
  name: Events.GuildRoleUpdate,
  async execute(before, after) {
    if (
      (before.permissions.bitfield & management) ===
      (after.permissions.bitfield & management)
    )
      return
    await enqueueCommunityMember(after.guild.id)
  },
})
