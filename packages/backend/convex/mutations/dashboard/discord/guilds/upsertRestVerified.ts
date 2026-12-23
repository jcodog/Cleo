import { v } from "convex/values"

import type { Doc, Id } from "../../../../_generated/dataModel"
import {
  internalMutation,
  type MutationCtx,
} from "../../../../_generated/server"
import { discordVerificationSource } from "../../../../dbTables/shared"
import { insertDashboardGuildAuditEvent } from "../../../../lib/guildAudit"
import {
  currentDiscordAccount,
  discordGuildRefresh,
  getMembershipFreshness,
} from "../../../../lib/discordGuildMemberships"
import { guildDoc } from "../../../../lib/validators"
import { applyGuildMetricsTransition } from "../../../../lib/staffDiscordMetrics"

const maybeString = v.optional(v.string())
const maybeNumber = v.optional(v.number())

export const upsert = internalMutation({
  args: {
    discordGuildId: v.string(),
    name: v.string(),
    description: maybeString,
    iconUrl: maybeString,
    iconHash: maybeString,
    ownerDiscordId: maybeString,
    memberCount: maybeNumber,
    presenceCount: maybeNumber,
    userId: v.id("users"),
    discordUserId: v.string(),
    isOwner: v.optional(v.boolean()),
    canManage: v.boolean(),
    managementVerifiedAt: v.number(),
    managementVerificationSource: discordVerificationSource,
    permissions: maybeString,
    lastSyncedAt: v.number(),
  },
  returns: v.union(guildDoc, v.null()),
  handler: async (ctx, args) => {
    const now = Date.now()
    const active = await getActiveGuild(ctx, args.discordGuildId)
    if (!active) return null
    const user = await ctx.db.get(args.userId)

    if (!user) {
      throw new Error("User not found.")
    }

    const account = await currentDiscordAccount(ctx, args.userId)
    const observedAt = args.managementVerifiedAt
    if (
      user.status === "disabled" ||
      !account ||
      account.providerAccountId !== args.discordUserId ||
      observedAt < account.createdAt
    )
      return null

    // A completed snapshot can omit a guild without updating its membership.
    // Neither that observation nor a Gateway invalidation can lose a tie.
    const refresh = await discordGuildRefresh(ctx, args.discordUserId)
    if (
      refresh &&
      (observedAt <= refresh.startedAt ||
        (refresh.invalidatedAt !== undefined &&
          observedAt <= refresh.invalidatedAt))
    )
      return null

    if (!(await upsertMembership(ctx, active._id, args, now))) return null
    const guild = await updateActiveGuild(ctx, active, args, now)
    if (!guild) throw new Error("Active guild disappeared during verification.")
    await ensureGuildConfig(ctx, guild._id, now)
    await completeMatchingInstallSessions(ctx, args, now)
    await insertDashboardGuildAuditEvent(ctx, {
      guild,
      user,
      eventType: "dashboard.server_install.rest_verified",
      summary: "Dashboard verified Cleo install through Discord REST",
      metadata: {
        discordGuildId: args.discordGuildId,
        verificationSource: "discord-rest",
      },
      occurredAt: args.managementVerifiedAt,
    })

    return guild
  },
})

async function getActiveGuild(ctx: MutationCtx, discordGuildId: string) {
  const existing = await ctx.db
    .query("guilds")
    .withIndex("by_discord_guild_id", (q) =>
      q.eq("discordGuildId", discordGuildId)
    )
    .unique()

  // REST can refresh metadata and permissions only for an active Gateway guild.
  if (
    !existing ||
    existing.botLeftAt !== undefined ||
    (existing.botJoinedAt === undefined &&
      existing.botInstallationVerifiedAt === undefined)
  )
    return null

  return existing
}

async function updateActiveGuild(
  ctx: MutationCtx,
  existing: Doc<"guilds">,
  args: {
    name: string
    description?: string
    iconUrl?: string
    iconHash?: string
    ownerDiscordId?: string
    memberCount?: number
    presenceCount?: number
  },
  now: number
): Promise<Doc<"guilds"> | null> {
  await applyGuildMetricsTransition(
    ctx,
    existing,
    { botLeftAt: undefined, memberCount: args.memberCount },
    now
  )

  await ctx.db.patch(existing._id, {
    name: args.name,
    description: args.description,
    iconUrl: args.iconUrl,
    iconHash: args.iconHash,
    ownerDiscordId: args.ownerDiscordId,
    memberCount: args.memberCount,
    presenceCount: args.presenceCount,
    staffMetricsTracked: true,
    updatedAt: now,
  })

  return await ctx.db.get(existing._id)
}

async function upsertMembership(
  ctx: MutationCtx,
  guildId: Id<"guilds">,
  args: {
    userId: Id<"users">
    discordUserId: string
    isOwner?: boolean
    canManage: boolean
    managementVerifiedAt: number
    managementVerificationSource: "discord-bot" | "discord-oauth" | "manual"
    permissions?: string
    lastSyncedAt: number
  },
  now: number
) {
  const existing = await ctx.db
    .query("discordGuildMemberships")
    .withIndex("by_guild_id_and_discord_user_id", (q) =>
      q.eq("guildId", guildId).eq("discordUserId", args.discordUserId)
    )
    .unique()

  if (
    existing &&
    ((existing.userId !== undefined && existing.userId !== args.userId) ||
      args.managementVerifiedAt <= getMembershipFreshness(existing) ||
      (existing.revokedAt !== undefined &&
        args.managementVerifiedAt <= existing.revokedAt))
  )
    return false

  const value = {
    guildId,
    userId: args.userId,
    discordUserId: args.discordUserId,
    ...(args.isOwner !== undefined ? { isOwner: args.isOwner } : {}),
    canManage: args.canManage,
    managementVerifiedAt: args.managementVerifiedAt,
    managementVerificationSource: args.managementVerificationSource,
    ...(args.permissions !== undefined
      ? { permissions: args.permissions }
      : {}),
    lastSyncedAt: args.lastSyncedAt,
    updatedAt: now,
  }

  if (existing) {
    await ctx.db.patch(existing._id, {
      ...value,
      revokedAt: undefined,
    })
    return true
  }

  await ctx.db.insert("discordGuildMemberships", {
    ...value,
    createdAt: now,
  })
  return true
}

async function ensureGuildConfig(
  ctx: MutationCtx,
  guildId: Id<"guilds">,
  now: number
) {
  const existing = await ctx.db
    .query("guildConfigs")
    .withIndex("by_guild_id", (q) => q.eq("guildId", guildId))
    .unique()

  if (existing) {
    return
  }

  await ctx.db.insert("guildConfigs", {
    guildId,
    aiEnabled: false,
    moderationEnabled: false,
    welcomeEnabled: false,
    loggingEnabled: false,
    createdAt: now,
    updatedAt: now,
  })
}

async function completeMatchingInstallSessions(
  ctx: MutationCtx,
  args: {
    userId: Id<"users">
    discordUserId: string
    discordGuildId: string
  },
  now: number
) {
  const sessions = (
    await Promise.all(
      (["pending", "bot_joined"] as const).map(async (status) => {
        return await ctx.db
          .query("discordGuildInstallSessions")
          .withIndex("by_guild_user_discord_user_status_expires_at", (q) =>
            q
              .eq("discordGuildId", args.discordGuildId)
              .eq("userId", args.userId)
              .eq("discordUserId", args.discordUserId)
              .eq("status", status)
              .gt("expiresAt", now)
          )
          .collect()
      })
    )
  ).flat()

  for (const session of sessions) {
    await ctx.db.patch(session._id, {
      status: "configured",
      completedAt: now,
      updatedAt: now,
    })
  }
}
