import { ConvexError, v } from "convex/values"

import { backendEnv } from "@workspace/env/backend"
import { internal } from "../../../../_generated/api"
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "../../../../_generated/server"
import { checkDepartedGuild } from "../../../../lib/discordRest"
import { setEventConsumer } from "../../../../lib/twitchConsumers"
import { applyGuildMetricsTransition } from "../../../../lib/staffDiscordMetrics"

const MAX_EVENT_CLOCK_SKEW_MS = 5 * 60 * 1000
const RETENTION_MS = 24 * 60 * 60 * 1000

export const mark = internalMutation({
  args: {
    discordGuildId: v.string(),
    name: v.optional(v.string()),
    leftAt: v.number(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const guild = await ctx.db
      .query("guilds")
      .withIndex("by_discord_guild_id", (q) =>
        q.eq("discordGuildId", args.discordGuildId)
      )
      .unique()

    const now = Date.now()
    const leftAt = normalizeLeftAt(args.leftAt, now)
    const name = args.name?.trim()
    const knownName = name && name !== args.discordGuildId ? name : undefined
    const departure = {
      botLeftAt: leftAt,
      pendingCleanupAt: Math.max(now, leftAt) + RETENTION_MS,
      staffMetricsTracked: true,
      lastSyncedAt: leftAt,
      updatedAt: now,
    }

    // GuildDelete may reach Convex before the first GuildCreate.
    if (!guild) {
      await ctx.db.insert("guilds", {
        discordGuildId: args.discordGuildId,
        name: knownName ?? "Unknown server",
        createdAt: now,
        ...departure,
      })
      if (args.discordGuildId !== backendEnv.CLEO_OFFICIAL_GUILD_ID)
        await ctx.scheduler.runAfter(0, internal.communityRoles.enqueue, {
          guildId: args.discordGuildId,
          transition: "leave",
          transitionAt: leftAt,
        })
      return true
    }

    // Redelivery keeps its timestamp. A newer leave may have overtaken a rejoin.
    if (
      leftAt <=
      Math.max(
        guild.botLeftAt ?? 0,
        guild.botJoinedAt ?? 0,
        guild.botInstallationVerifiedAt ?? 0
      )
    )
      return false

    await applyGuildMetricsTransition(
      ctx,
      guild,
      { botLeftAt: leftAt, memberCount: guild.memberCount },
      now
    )

    await ctx.db.patch(guild._id, {
      ...(knownName ? { name: knownName } : {}),
      ...departure,
    })

    if (args.discordGuildId !== backendEnv.CLEO_OFFICIAL_GUILD_ID)
      await ctx.scheduler.runAfter(0, internal.communityRoles.enqueue, {
        guildId: args.discordGuildId,
        transition: "leave",
        transitionAt: leftAt,
      })

    return true
  },
})

const departure = {
  guildId: v.id("guilds"),
  discordGuildId: v.string(),
  leftAt: v.number(),
  pendingCleanupAt: v.number(),
}

export const due = internalQuery({
  args: { cursor: v.union(v.string(), v.null()), cutoff: v.number() },
  returns: v.object({
    departures: v.array(v.object(departure)),
    next: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, { cursor, cutoff }) => {
    const page = await ctx.db
      .query("guilds")
      .withIndex("by_pending_cleanup", (q) =>
        q.gte("pendingCleanupAt", 0).lte("pendingCleanupAt", cutoff)
      )
      .paginate({ cursor, numItems: 20 })
    return {
      departures: page.page.flatMap(
        ({ _id, discordGuildId, botLeftAt, pendingCleanupAt }) =>
          botLeftAt === undefined || pendingCleanupAt === undefined
            ? []
            : [
                {
                  guildId: _id,
                  discordGuildId,
                  leftAt: botLeftAt,
                  pendingCleanupAt,
                },
              ]
      ),
      next: page.isDone ? null : page.continueCursor,
    }
  },
})

export const sweep = internalAction({
  args: { cursor: v.optional(v.string()), cutoff: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { cursor, cutoff = Date.now() }) => {
    const token = backendEnv.DISCORD_BOT_TOKEN
    if (!token) return null
    const cleanup = internal.mutations.bot.discord.guilds.markBotLeft
    const { departures, next } = await ctx.runQuery(cleanup.due, {
      cursor: cursor ?? null,
      cutoff,
    })
    for (const row of departures) {
      const status = await checkDepartedGuild(row.discordGuildId, token)
      if (status === "absent") await ctx.runMutation(cleanup.finish, row)
    }
    // Advance past inconclusive checks. Their markers stay due for the next sweep.
    if (next !== null)
      await ctx.scheduler.runAfter(0, cleanup.sweep, { cursor: next, cutoff })
    return null
  },
})

export const finish = internalMutation({
  args: departure,
  returns: v.null(),
  handler: async (
    ctx,
    { guildId, discordGuildId, leftAt, pendingCleanupAt }
  ) => {
    const guild = await ctx.db.get(guildId)
    const now = Date.now()
    if (
      guild?.discordGuildId !== discordGuildId ||
      guild.botLeftAt !== leftAt ||
      guild.pendingCleanupAt !== pendingCleanupAt ||
      now < pendingCleanupAt ||
      now < leftAt + RETENTION_MS
    )
      return null

    await ctx.db.patch(guildId, {
      pendingCleanupAt: undefined,
      cleanedUpForLeftAt: leftAt,
    })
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
    const subscriptions = await setEventConsumer(ctx, {
      consumer: `guild:${guildId}`,
      key: "streamOnline",
      enabled: false,
      callback: "",
      botId: "",
    })
    for (const subscription of subscriptions) {
      await ctx.scheduler.runAfter(
        0,
        internal.twitchEventSubActions.reconcile,
        {
          subscription,
        }
      )
    }
    return null
  },
})

function normalizeLeftAt(leftAt: number, now: number): number {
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
