import { Events } from "discord.js"
import { Event } from "@/classes/Event"
import { enqueueCommunityMember } from "@/services/communityRoleSync"

export default new Event({
  name: Events.GuildUpdate,
  async execute(before, after) {
    if (before.ownerId === after.ownerId) return
    await enqueueCommunityMember(after.id, before.ownerId)
    if (after.ownerId !== before.ownerId)
      await enqueueCommunityMember(after.id, after.ownerId)
  },
})
