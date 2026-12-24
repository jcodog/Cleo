import { Events } from "discord.js"
import { Event } from "@/classes/Event"
import { enqueueCommunityMember } from "@/services/communityRoleSync"

export default new Event({
  name: Events.GuildMemberUpdate,
  async execute(before, after) {
    if (before.partial || !before.roles.cache.equals(after.roles.cache))
      await enqueueCommunityMember(after.guild.id, after.id)
  },
})
