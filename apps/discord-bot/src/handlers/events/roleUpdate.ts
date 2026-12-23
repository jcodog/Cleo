import { Events } from "discord.js"
import { Event } from "@/classes/Event"
import { enqueueCommunityMember } from "@/services/communityRoleSync"

export default new Event({
  name: Events.GuildRoleUpdate,
  async execute(before, after) {
    if (before.permissions.bitfield !== after.permissions.bitfield)
      await enqueueCommunityMember(after.guild.id)
  },
})
