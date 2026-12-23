import { v } from "convex/values"
import {
  refreshTicket,
  guildRefreshLifecycle,
} from "./lib/discordRefreshLifecycle"
import { internalMutation, internalQuery, query } from "./_generated/server"
import { internal } from "./_generated/api"
import { queueRoleSync } from "./lib/cleoRoleEligibility"
import { roleConnectionDoc } from "./lib/communityValidators"
import { currentDiscordAccount } from "./lib/discordGuildMemberships"
import { requireCurrentUser } from "./lib/auth"
const purpose = v.union(v.literal("install"), v.literal("roles"))
const PUBLICATION_LEASE_MS = 60000
const QUEUED_PUBLICATION_MS = 300000
function publicationInFlight(leaseUntil: number | undefined, now: number) {
  return (leaseUntil ?? 0) > now
}
function publicationQueued(leaseUntil: number | undefined, now: number) {
  return (leaseUntil ?? 0) < 0 && -(leaseUntil ?? 0) > now
}
export const status = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      provider: v.union(v.literal("clerk"), v.literal("direct")),
      metadataPublished: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx)
    const account = await currentDiscordAccount(ctx, user._id)
    const row = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique()
    if (
      !row ||
      row.revokedAt !== undefined ||
      row.discordUserId !== account?.providerAccountId
    )
      return null
    return {
      provider:
        row.tokenSource === "clerk" ? ("clerk" as const) : ("direct" as const),
      metadataPublished: row.publishedMetadata !== undefined,
    }
  },
})
export const connectClerk = internalMutation({
  args: {
    userId: v.id("users"),
    discordUserId: v.string(),
    expiresAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const account = await currentDiscordAccount(ctx, args.userId)
    const user = await ctx.db.get(args.userId)
    if (
      !user ||
      user.status === "disabled" ||
      account?.providerAccountId !== args.discordUserId
    )
      throw new Error("Discord identity changed.")
    const existing = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    if (
      existing?.tokenSource === "clerk" &&
      existing.discordUserId === args.discordUserId &&
      existing.revokedAt === undefined
    ) {
      if (existing.publishedMetadata === undefined && existing.updatedAt !== 0)
        await ctx.db.patch(existing._id, { updatedAt: 0 })
      return null
    }
    if (existing && publicationInFlight(existing.leaseUntil, Date.now()))
      throw new Error("Linked Roles are updating. Try again shortly.")
    const value = {
      ...args,
      tokenSource: "clerk" as const,
      encryptedTokens: "",
      publishedMetadata: undefined,
      revokedAt: undefined,
      leaseUntil: 0,
      revision: (existing?.revision ?? 0) + 1,
      updatedAt: 0,
      authorizedAt: Date.now(),
    }
    if (existing) await ctx.db.patch(existing._id, value)
    else await ctx.db.insert("discordRoleConnections", value)
    return null
  },
})
export const begin = internalMutation({
  args: {
    userId: v.id("users"),
    discordUserId: v.string(),
    stateHash: v.string(),
    purpose,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const old = await ctx.db
      .query("discordConnectionSessions")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .take(20)
    for (const row of old) await ctx.db.delete(row._id)
    await ctx.db.insert("discordConnectionSessions", {
      ...args,
      consumed: false,
      expiresAt: Date.now() + 300000,
    })
    return null
  },
})
export const consume = internalMutation({
  args: { userId: v.id("users"), stateHash: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("discordConnectionSessions")
      .withIndex("by_state", (q) => q.eq("stateHash", args.stateHash))
      .unique()
    if (
      !row ||
      row.userId !== args.userId ||
      row.purpose !== "roles" ||
      row.consumed ||
      row.expiresAt <= Date.now()
    )
      throw new Error("Invalid or expired Discord verification state.")
    const linked = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", row.userId).eq("provider", "discord")
      )
      .take(2)
    if (
      linked.length !== 1 ||
      linked[0]?.providerAccountId !== row.discordUserId
    )
      throw new Error("Discord identity changed. Start verification again.")
    await ctx.db.patch(row._id, { consumed: true })
    return row.discordUserId
  },
})
export const storeTokens = internalMutation({
  args: {
    userId: v.id("users"),
    discordUserId: v.string(),
    encryptedTokens: v.string(),
    expiresAt: v.number(),
    expectedRevision: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const current = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    const linked = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", args.userId).eq("provider", "discord")
      )
      .take(2)
    if (
      linked.length !== 1 ||
      linked[0]?.providerAccountId !== args.discordUserId ||
      (args.expectedRevision !== undefined &&
        current?.revision !== args.expectedRevision)
    )
      throw new Error("Discord connection changed.")
    const value = {
      userId: args.userId,
      discordUserId: args.discordUserId,
      encryptedTokens: args.encryptedTokens,
      tokenSource: undefined,
      publishedMetadata:
        args.expectedRevision === undefined
          ? undefined
          : current?.publishedMetadata,
      expiresAt: args.expiresAt,
      revision: (current?.revision ?? 0) + 1,
      leaseUntil:
        args.expectedRevision === undefined ? 0 : (current?.leaseUntil ?? 0),
      updatedAt:
        args.expectedRevision === undefined ? 0 : (current?.updatedAt ?? 0),
      revokedAt: undefined,
      authorizedAt:
        args.expectedRevision === undefined
          ? Date.now()
          : current?.authorizedAt,
    }
    if (current) await ctx.db.patch(current._id, value)
    else await ctx.db.insert("discordRoleConnections", value)
    await queueRoleSync(ctx, args.discordUserId)
    return null
  },
})
export const connection = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(roleConnectionDoc, v.null()),
  handler: async (ctx, args) =>
    ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique(),
})
export const revoke = internalMutation({
  args: { userId: v.id("users"), expectedRevision: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const current = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    if (
      current &&
      (args.expectedRevision === undefined ||
        current.revision === args.expectedRevision)
    ) {
      await ctx.db.patch(current._id, {
        encryptedTokens: "",
        revokedAt: Date.now(),
        revision: current.revision + 1,
        leaseUntil: 0,
      })
      await queueRoleSync(ctx, current.discordUserId)
    }
    return null
  },
})
export const lease = internalMutation({
  args: { userId: v.id("users"), expectedRevision: v.optional(v.number()) },
  returns: v.union(roleConnectionDoc, v.null()),
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    if (
      !row ||
      row.revokedAt !== undefined ||
      publicationInFlight(row.leaseUntil, Date.now()) ||
      (args.expectedRevision !== undefined &&
        row.revision !== args.expectedRevision)
    )
      return null
    await ctx.db.patch(row._id, {
      leaseUntil: Date.now() + PUBLICATION_LEASE_MS,
      updatedAt: 0,
    })
    return {
      ...row,
      leaseUntil: Date.now() + PUBLICATION_LEASE_MS,
      updatedAt: 0,
    }
  },
})
export const release = internalMutation({
  args: { userId: v.id("users"), revision: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    if (row?.revision === args.revision)
      await ctx.db.patch(row._id, {
        leaseUntil: 0,
        ...(row.publishedMetadata === undefined || row.updatedAt === 0
          ? { updatedAt: 0 }
          : {}),
      })
    return null
  },
})
export const published = internalMutation({
  args: {
    userId: v.id("users"),
    expectedRevision: v.number(),
    metadata: v.string(),
    ticket: v.optional(refreshTicket),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    if (
      row &&
      row.revokedAt === undefined &&
      row.revision === args.expectedRevision &&
      publicationInFlight(row.leaseUntil, Date.now())
    ) {
      const current = await guildRefreshLifecycle(ctx, {
        userId: args.userId,
        discordUserId: row.discordUserId,
        ticket: args.ticket,
      })
      if (current?.state === "complete")
        await ctx.db.patch(row._id, {
          publishedMetadata: args.metadata,
          updatedAt: Date.now(),
        })
    }
    return null
  },
})
export const markPending = internalMutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    if (row && row.revokedAt === undefined && row.updatedAt !== 0)
      await ctx.db.patch(row._id, { updatedAt: 0 })
    return null
  },
})
export const grantForDiscord = internalMutation({
  args: {
    discordUserId: v.string(),
    authorized: v.boolean(),
    evidenceAt: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const accounts = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_provider_and_provider_account_id", (q) =>
        q.eq("provider", "discord").eq("providerAccountId", args.discordUserId)
      )
      .take(2)
    if (accounts.length !== 1 || !accounts[0]) return null
    const row = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", accounts[0]!.userId))
      .unique()
    if (!row || row.discordUserId !== args.discordUserId) return null
    const now = Date.now()
    const evidenceAt = args.evidenceAt ?? now
    if (!args.authorized) {
      if (row.authorizedAt !== undefined && evidenceAt < row.authorizedAt)
        return null
      if (row.revokedAt === undefined) {
        await ctx.db.patch(row._id, {
          encryptedTokens: "",
          revokedAt: now,
          revision: row.revision + 1,
          leaseUntil: 0,
        })
        await queueRoleSync(ctx, row.discordUserId)
      }
      return null
    }
    if (row.authorizedAt !== undefined && evidenceAt < row.authorizedAt)
      return null
    if (row.revokedAt !== undefined) return null
    if (
      publicationInFlight(row.leaseUntil, now) ||
      publicationQueued(row.leaseUntil, now)
    ) {
      await ctx.db.patch(row._id, {
        authorizedAt: evidenceAt,
        ...(row.updatedAt !== 0 ? { updatedAt: 0 } : {}),
      })
      return null
    }
    await ctx.db.patch(row._id, {
      updatedAt: 0,
      leaseUntil: -(now + QUEUED_PUBLICATION_MS),
      authorizedAt: evidenceAt,
    })
    await ctx.scheduler.runAfter(
      0,
      internal.communityActions.publishLinkedRoles,
      { userId: row.userId }
    )
    return null
  },
})
const UNPUBLISHED_ROLLOUT_KEY = "linked-roles-unpublished-rollout"
export const reconcile = internalMutation({
  args: {
    cursor: v.optional(v.string()),
    rollout: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const now = Date.now()
    const rolledOut = await ctx.db
      .query("integrationReceipts")
      .withIndex("by_provider_key", (q) =>
        q.eq("provider", "discord").eq("key", UNPUBLISHED_ROLLOUT_KEY)
      )
      .unique()
    if (!rolledOut || args.rollout) {
      const page = await ctx.db
        .query("discordRoleConnections")
        .withIndex("by_active_due", (q) => q.eq("revokedAt", undefined))
        .paginate({ cursor: args.cursor ?? null, numItems: 100 })
      for (const row of page.page) {
        if (row.publishedMetadata === undefined && row.updatedAt !== 0)
          await ctx.db.patch(row._id, { updatedAt: 0 })
      }
      if (!page.isDone)
        await ctx.scheduler.runAfter(0, internal.discordConnections.reconcile, {
          cursor: page.continueCursor,
          rollout: true,
        })
      else {
        if (!rolledOut)
          await ctx.db.insert("integrationReceipts", {
            provider: "discord",
            key: UNPUBLISHED_ROLLOUT_KEY,
            createdAt: now,
          })
        await ctx.scheduler.runAfter(
          0,
          internal.discordConnections.reconcile,
          {}
        )
      }
      return null
    }
    const page = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_active_due", (q) =>
        q.eq("revokedAt", undefined).lte("updatedAt", 0)
      )
      .paginate({ cursor: args.cursor ?? null, numItems: 100 })
    for (const row of page.page) {
      if (
        publicationInFlight(row.leaseUntil, now) ||
        publicationQueued(row.leaseUntil, now)
      )
        continue
      await ctx.db.patch(row._id, {
        leaseUntil: -(now + QUEUED_PUBLICATION_MS),
      })
      await ctx.scheduler.runAfter(
        0,
        internal.communityActions.publishLinkedRoles,
        { userId: row.userId }
      )
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.discordConnections.reconcile, {
        cursor: page.continueCursor,
      })
    return null
  },
})
export const installation = internalMutation({
  args: {
    discordUserId: v.string(),
    state: v.union(
      v.literal("active"),
      v.literal("uncertain"),
      v.literal("revoked")
    ),
    evidenceAt: v.number(),
    eventKey: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("discordUserInstallations")
      .withIndex("by_discord_user", (q) =>
        q.eq("discordUserId", args.discordUserId)
      )
      .unique()
    if (
      args.evidenceAt > Date.now() + 5000 ||
      (row &&
        (row.evidenceAt > args.evidenceAt ||
          (row.evidenceAt === args.evidenceAt &&
            !(row.state === "active" && args.state !== "active"))))
    )
      return null
    const receipt = await ctx.db
      .query("integrationReceipts")
      .withIndex("by_provider_key", (q) =>
        q.eq("provider", "discord").eq("key", args.eventKey)
      )
      .unique()
    if (receipt) return null
    await ctx.db.insert("integrationReceipts", {
      provider: "discord",
      key: args.eventKey,
      createdAt: Date.now(),
    })
    const value = { ...args, expiresAt: args.evidenceAt + 86400000 }
    if (row) await ctx.db.patch(row._id, value)
    else await ctx.db.insert("discordUserInstallations", value)
    await queueRoleSync(ctx, args.discordUserId)
    return null
  },
})
