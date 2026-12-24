import { v } from "convex/values"
import type { Id } from "../../../../_generated/dataModel"
import {
  internalMutation,
  type MutationCtx,
} from "../../../../_generated/server"
import { internal } from "../../../../_generated/api"
import { backendEnv } from "@workspace/env/backend"
import { applyGuildMetricsTransition } from "../../../../lib/staffDiscordMetrics"

async function scheduleJoinInvalidation(
  ctx: MutationCtx,
  discordGuildId: string,
  transitionAt: number
) {
  if (discordGuildId === backendEnv.CLEO_OFFICIAL_GUILD_ID) return
  await ctx.scheduler.runAfter(0, internal.communityRoles.enqueue, {
    guildId: discordGuildId,
    transition: "join",
    transitionAt,
  })
}

export const upsert = internalMutation({
  args: {
    discordGuildId: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    iconUrl: v.optional(v.string()),
    iconHash: v.optional(v.string()),
    ownerDiscordId: v.optional(v.string()),
    memberCount: v.optional(v.number()),
    presenceCount: v.optional(v.number()),
    botJoinedAt: v.optional(v.number()),
    lastSyncedAt: v.number(),
  },
  returns: v.union(v.id("guilds"), v.null()),
  handler: async (ctx, args): Promise<Id<"guilds"> | null> => {
    const now = Date.now()
    const incomingSyncedAt = args.lastSyncedAt

    const existing = await ctx.db
      .query("guilds")
      .withIndex("by_discord_guild_id", (q) =>
        q.eq("discordGuildId", args.discordGuildId)
      )
      .unique()

    if (existing) {
      if (
        incomingSyncedAt <=
        Math.max(
          existing.botLeftAt ?? 0,
          existing.botInstallationVerifiedAt ?? 0
        )
      ) {
        return null
      }

      // READY can deliver newer metadata before GuildCreate finishes the install.
      if (
        existing.lastSyncedAt !== undefined &&
        incomingSyncedAt <= existing.lastSyncedAt
      ) {
        if (existing.botLeftAt !== undefined) return null
        await ctx.db.patch(existing._id, {
          botInstallationVerifiedAt: incomingSyncedAt,
          ...(existing.botJoinedAt === undefined &&
          args.botJoinedAt !== undefined
            ? { botJoinedAt: args.botJoinedAt }
            : {}),
          updatedAt: now,
        })
        await scheduleJoinInvalidation(
          ctx,
          args.discordGuildId,
          incomingSyncedAt
        )
        return existing._id
      }

      const nextMemberCount = args.memberCount ?? existing.memberCount
      const nextState = {
        botLeftAt: undefined,
        memberCount: nextMemberCount,
      }

      await applyGuildMetricsTransition(ctx, existing, nextState, now)

      await ctx.db.patch(existing._id, {
        name: args.name,
        ...(args.description !== undefined
          ? { description: args.description }
          : {}),
        ...(args.iconUrl !== undefined ? { iconUrl: args.iconUrl } : {}),
        ...(args.iconHash !== undefined ? { iconHash: args.iconHash } : {}),
        ...(args.ownerDiscordId !== undefined
          ? { ownerDiscordId: args.ownerDiscordId }
          : {}),
        ...(args.memberCount !== undefined
          ? { memberCount: args.memberCount }
          : {}),
        ...(args.presenceCount !== undefined
          ? { presenceCount: args.presenceCount }
          : {}),
        ...(args.botJoinedAt !== undefined
          ? { botJoinedAt: args.botJoinedAt }
          : {}),
        botLeftAt: undefined,
        pendingCleanupAt: undefined,
        cleanedUpForLeftAt: undefined,
        staffMetricsTracked: true,
        botInstallationVerifiedAt: incomingSyncedAt,
        lastSyncedAt: incomingSyncedAt,
        updatedAt: now,
      })

      await scheduleJoinInvalidation(
        ctx,
        args.discordGuildId,
        incomingSyncedAt
      )
      return existing._id
    }

    const insertedGuild = {
      discordGuildId: args.discordGuildId,
      name: args.name,
      ...(args.description !== undefined
        ? { description: args.description }
        : {}),
      ...(args.iconUrl !== undefined ? { iconUrl: args.iconUrl } : {}),
      ...(args.iconHash !== undefined ? { iconHash: args.iconHash } : {}),
      ...(args.ownerDiscordId !== undefined
        ? { ownerDiscordId: args.ownerDiscordId }
        : {}),
      ...(args.memberCount !== undefined
        ? { memberCount: args.memberCount }
        : {}),
      ...(args.presenceCount !== undefined
        ? { presenceCount: args.presenceCount }
        : {}),
      ...(args.botJoinedAt !== undefined
        ? { botJoinedAt: args.botJoinedAt }
        : {}),
      staffMetricsTracked: true,
      botInstallationVerifiedAt: incomingSyncedAt,
      lastSyncedAt: incomingSyncedAt,
      createdAt: now,
      updatedAt: now,
    }

    const guildId = await ctx.db.insert("guilds", insertedGuild)

    await applyGuildMetricsTransition(
      ctx,
      null,
      {
        botLeftAt: undefined,
        memberCount: args.memberCount,
      },
      now
    )

    await scheduleJoinInvalidation(ctx, args.discordGuildId, incomingSyncedAt)
    return guildId
  },
})
