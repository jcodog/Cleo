import { ConvexError } from "convex/values"
import type { UserIdentity } from "convex/server"

import type { Doc } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"
import {
  currentDiscordAccount,
  discordGuildRefresh,
  isFreshDiscordMembership,
} from "./discordGuildMemberships"

type AuthCtx = QueryCtx | MutationCtx

export async function getCurrentIdentity(
  ctx: AuthCtx
): Promise<UserIdentity | null> {
  return await ctx.auth.getUserIdentity()
}

export async function getCurrentUser(
  ctx: AuthCtx
): Promise<Doc<"users"> | null> {
  const identity = await getCurrentIdentity(ctx)

  if (!identity) {
    return null
  }

  return await ctx.db
    .query("users")
    .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", identity.subject))
    .unique()
}

export async function requireCurrentUser(ctx: AuthCtx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx)

  if (!user) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "You must be signed in.",
    })
  }

  if (user.status === "disabled") {
    throw new ConvexError({
      code: "USER_DISABLED",
      message: "This account is disabled.",
    })
  }

  return user
}

export async function requireStaff(ctx: AuthCtx): Promise<Doc<"users">> {
  const user = await requireCurrentUser(ctx)

  if (!["staff", "admin", "superadmin"].includes(user.role)) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Staff access is required.",
    })
  }

  return user
}

export async function requireAdmin(ctx: AuthCtx): Promise<Doc<"users">> {
  const user = await requireCurrentUser(ctx)

  if (!["admin", "superadmin"].includes(user.role)) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Admin access is required.",
    })
  }

  return user
}

export async function requireDiscordGuildManager(
  ctx: AuthCtx,
  guildId: Doc<"guilds">["_id"]
): Promise<Doc<"discordGuildMemberships">> {
  const user = await requireCurrentUser(ctx)

  const discordAccount = await currentDiscordAccount(ctx, user._id)

  if (!discordAccount) {
    throwForbiddenGuildAccess()
  }

  const membership = await ctx.db
    .query("discordGuildMemberships")
    .withIndex("by_guild_id_and_discord_user_id", (q) =>
      q
        .eq("guildId", guildId)
        .eq("discordUserId", discordAccount.providerAccountId)
    )
    .unique()

  const refresh = await discordGuildRefresh(
    ctx,
    discordAccount.providerAccountId
  )
  if (
    !membership?.canManage ||
    !isFreshDiscordMembership(membership, discordAccount, refresh, Date.now())
  ) {
    throwForbiddenGuildAccess()
  }

  return membership
}

function throwForbiddenGuildAccess(): never {
  throw new ConvexError({
    code: "FORBIDDEN",
    message:
      "Verified Discord guild management access is required. Refresh your Discord server permissions.",
  })
}

export async function requireConfigurableDiscordGuild(
  ctx: MutationCtx,
  discordGuildId: string
): Promise<Doc<"guilds">> {
  const guild = await ctx.db
    .query("guilds")
    .withIndex("by_discord_guild_id", (q) =>
      q.eq("discordGuildId", discordGuildId)
    )
    .unique()

  if (!guild) {
    throw new ConvexError({
      code: "GUILD_NOT_FOUND",
      message: "Discord server was not found.",
    })
  }

  const user = await requireCurrentUser(ctx)

  if (guild.botLeftAt !== undefined) {
    const discordAccount = await currentDiscordAccount(ctx, user._id)
    if (!discordAccount) throwForbiddenGuildAccess()
    const membership = await ctx.db
      .query("discordGuildMemberships")
      .withIndex("by_guild_id_and_discord_user_id", (q) =>
        q
          .eq("guildId", guild._id)
          .eq("discordUserId", discordAccount.providerAccountId)
      )
      .unique()
    if (!membership?.canManage || membership.revokedAt !== undefined)
      throwForbiddenGuildAccess()
    throw new ConvexError({
      code: "BOT_LEFT",
      message: "Cleo is not currently in this Discord server.",
    })
  }

  await requireDiscordGuildManager(ctx, guild._id)

  if (
    guild.botJoinedAt === undefined &&
    guild.botInstallationVerifiedAt === undefined
  ) {
    throw new ConvexError({
      code: "BOT_SYNC_PENDING",
      message: "Wait for Cleo to finish syncing this server.",
    })
  }

  return guild
}
