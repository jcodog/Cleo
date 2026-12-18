import { ConvexError, v } from "convex/values"

import { backendEnv } from "@workspace/env/backend"
import { internal } from "../../../../_generated/api"
import { internalAction, internalMutation } from "../../../../_generated/server"
import { fetchDiscordBotGuilds } from "../../../../lib/discordRest"
import { setEventConsumer } from "../../../../lib/twitchConsumers"
import { applyGuildMetricsTransition } from "../../../../lib/staffDiscordMetrics"

const MAX_EVENT_CLOCK_SKEW_MS = 5 * 60 * 1000
const RETENTION_MS = 24 * 60 * 60 * 1000

export const mark = internalMutation({
  args: {
    discordGuildId: v.string(),
    name: v.optional(v.string()),
    leftAt: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const guild = await ctx.db
      .query("guilds")
      .withIndex("by_discord_guild_id", (q) =>
        q.eq("discordGuildId", args.discordGuildId)
      )
      .unique()

    if (!guild || guild.botLeftAt !== undefined) {
      return null
    }

    const now = Date.now()
    const leftAt = normalizeLeftAt(args.leftAt, now)
    const latestPresenceAt = Math.max(
      guild.botJoinedAt ?? 0,
      guild.botInstallationVerifiedAt ?? 0,
      guild.lastSyncedAt ?? 0
    )

    if (leftAt <= latestPresenceAt) {
      return null
    }

    await applyGuildMetricsTransition(
      ctx,
      guild,
      { botLeftAt: leftAt, memberCount: guild.memberCount },
      now
    )

    await ctx.db.patch(guild._id, {
      ...(args.name !== undefined ? { name: args.name } : {}),
      botLeftAt: leftAt,
      staffMetricsTracked: true,
      lastSyncedAt: leftAt,
      updatedAt: now,
    })

    // Only a new GuildDelete event starts retention. READY omissions and
    // historical botLeftAt rows are not proof of a continuous absence.
    await ctx.scheduler.runAt(
      Math.max(now, leftAt) + RETENTION_MS,
      internal.mutations.bot.discord.guilds.markBotLeft.confirmAbsence,
      { guildId: guild._id, discordGuildId: guild.discordGuildId, leftAt }
    )

    return null
  },
})

const departure = {
  guildId: v.id("guilds"),
  discordGuildId: v.string(),
  leftAt: v.number(),
}

export const confirmAbsence = internalAction({
  args: departure,
  returns: v.null(),
  handler: async (ctx, args) => {
    const token = backendEnv.DISCORD_BOT_TOKEN
    if (!token || Date.now() < args.leftAt + RETENTION_MS) return null
    const result = await fetchDiscordBotGuilds(token)
    if (
      result.status === "ready" &&
      !result.guilds.some(
        (guild) => guild.discordGuildId === args.discordGuildId
      )
    ) {
      await ctx.runMutation(
        internal.mutations.bot.discord.guilds.markBotLeft.purgeConfig,
        args
      )
    }
    return null
  },
})

export const purgeConfig = internalMutation({
  args: departure,
  returns: v.null(),
  handler: async (ctx, { guildId, discordGuildId, leftAt }) => {
    const guild = await ctx.db.get(guildId)
    if (
      guild?.discordGuildId !== discordGuildId ||
      guild.botLeftAt !== leftAt ||
      Date.now() < leftAt + RETENTION_MS
    )
      return null

    for (const table of [
      "guildConfigs",
      "guildSupportConfigs",
      "guildLiveNotificationConfigs",
    ] as const) {
      const config = await ctx.db
        .query(table)
        .withIndex("by_guild_id", (q) => q.eq("guildId", guildId))
        .unique()
      if (config) await ctx.db.delete(config._id)
    }
    const policy = await ctx.db
      .query("discordModerationPolicies")
      .withIndex("by_scope", (q) => q.eq("scopeId", discordGuildId))
      .unique()
    if (policy) await ctx.db.delete(policy._id)
    const preference = await ctx.db
      .query("communityPreferences")
      .withIndex("by_guild", (q) => q.eq("guildId", guildId))
      .unique()
    if (preference) await ctx.db.delete(preference._id)
    await setEventConsumer(ctx, {
      consumer: `guild:${guildId}`,
      key: "streamOnline",
      enabled: false,
      callback: "",
      botId: "",
    })
    return null
  },
})

function normalizeLeftAt(leftAt: number | undefined, now: number): number {
  if (leftAt === undefined) {
    return now
  }

  if (
    !Number.isSafeInteger(leftAt) ||
    leftAt < 0 ||
    leftAt > now + MAX_EVENT_CLOCK_SKEW_MS
  ) {
    throw new ConvexError({
      code: "INVALID_DISCORD_GUILD_EVENT_TIMESTAMP",
      message:
        "leftAt must be a valid non-future Discord guild event timestamp.",
    })
  }

  return leftAt
}
