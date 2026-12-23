import { Events, PermissionFlagsBits } from "discord.js"
import { Event } from "@/classes/Event"
import { enqueueCommunityMember } from "@/services/communityRoleSync"

const administrator = PermissionFlagsBits.Administrator

export default new Event({
  name: Events.GuildRoleUpdate,
  async execute(before, after) {
    if (
      (before.permissions.bitfield & administrator) ===
      (after.permissions.bitfield & administrator)
    )
      return
    for (const member of after.members.values())
      await enqueueCommunityMember(after.guild.id, member.id)
  },
})
