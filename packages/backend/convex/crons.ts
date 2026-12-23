import { cronJobs } from "convex/server"
import { internal } from "./_generated/api"

const crons = cronJobs()
crons.interval(
  "Departed Discord guild configuration retention",
  { hours: 12 },
  internal.mutations.bot.discord.guilds.markBotLeft.sweep,
  {}
)
crons.interval(
  "Guild Premium Stripe reconciliation",
  { minutes: 5 },
  internal.premiumActions.reconcileKnown,
  {}
)
crons.interval(
  "Discord native Linked Roles reconciliation",
  { minutes: 15 },
  internal.discordConnections.reconcile,
  {}
)
crons.interval(
  "Community recognition recovery",
  { minutes: 5 },
  internal.communityRecognition.recover,
  {}
)
crons.interval(
  "Community account role reconciliation",
  { hours: 1 },
  internal.communityRoles.bootstrap,
  {}
)
crons.interval(
  "Twitch webhook receipt retention",
  { hours: 1 },
  internal.twitchEventSub.cleanupReceipts,
  {}
)
crons.interval(
  "Twitch live notification retention",
  { hours: 1 },
  internal.liveNotifications.cleanup,
  {}
)
export default crons
