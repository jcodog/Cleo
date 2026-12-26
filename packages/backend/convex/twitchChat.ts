import { ConvexError, v } from "convex/values"
import { backendEnv } from "@workspace/env/backend"
import { announcementKeys } from "@workspace/shared/twitchEventSub"
import {
  internalMutation,
  internalQuery,
  query,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import { requireCurrentUser } from "./lib/auth"
import { setEventConsumer } from "./lib/twitchConsumers"
import { userDoc, linkedAccountDoc } from "./lib/validators"
import { chatRevoked } from "./lib/twitchRevocation"
import { subscriptionStatus } from "./dbTables/twitchEventSub"
import { queueRoleSync } from "./lib/cleoRoleEligibility"
const accountFields = {
  user: v.union(userDoc, v.null()),
  discord: v.array(linkedAccountDoc),
  twitch: v.array(linkedAccountDoc),
}

async function chatState(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  dashboard?: { broadcasterId?: string }
) {
  const membership = await ctx.db
    .query("twitchEventConsumers")
    .withIndex("by_consumer", (q) => q.eq("consumer", `chat:${userId}`))
    .first()
  const row = membership ? await ctx.db.get(membership.subscription) : null
  if (dashboard && row) {
    // Older clients send no broadcaster ID. Verify ownership from the current link.
    const linked = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", userId).eq("provider", "twitch")
      )
      .take(2)
    if (
      linked.length !== 1 ||
      linked[0]?.providerAccountId !== row.broadcasterId
    )
      return "notConnected" as const
  }
  if (
    dashboard?.broadcasterId &&
    row?.broadcasterId !== dashboard.broadcasterId
  )
    return "notConnected" as const
  return row && chatRevoked(row)
    ? "revoked"
    : (row?.status ?? ("notConnected" as const))
}

export async function chatAccount(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">
) {
  const user = await ctx.db.get(userId)
  const accounts = await ctx.db
    .query("linkedAccounts")
    .withIndex("by_user_id", (q) => q.eq("userId", userId))
    .collect()
  return {
    user,
    discord: accounts.filter((a) => a.provider === "discord"),
    twitch: accounts.filter((a) => a.provider === "twitch"),
  }
}
export function chatEvidence(
  account: Awaited<ReturnType<typeof chatAccount>>
): string {
  // A preference edit does not change the identity or scopes of an in-flight timer.
  const twitch = account.twitch.map(
    ({ songRequestsEnabled: _private, ...link }) => link
  )
  return JSON.stringify([account.user, account.discord, twitch])
}
function getRuntime(ctx: QueryCtx | MutationCtx) {
  return ctx.db
    .query("twitchBotRuntime")
    .withIndex("by_key", (q) => q.eq("key", "chat-v1"))
    .unique()
}

function isRuntimeReady(runtime: Doc<"twitchBotRuntime"> | null) {
  return (
    !!runtime &&
    runtime.clientId === backendEnv.TWITCH_CLIENT_ID &&
    runtime.botId === backendEnv.TWITCH_BOT_USER_ID &&
    runtime.updatedAt > Date.now() - 90000
  )
}
export async function runtimeReady(ctx: QueryCtx | MutationCtx) {
  return isRuntimeReady(await getRuntime(ctx))
}

export const context = internalQuery({
  args: { userId: v.id("users") },
  returns: v.object({
    ...accountFields,
    evidence: v.string(),
    runtimeReady: v.boolean(),
    chatState: v.union(subscriptionStatus, v.literal("notConnected")),
  }),
  handler: async (ctx, { userId }) => {
    const account = await chatAccount(ctx, userId)
    return {
      ...account,
      evidence: chatEvidence(account),
      runtimeReady: await runtimeReady(ctx),
      chatState: await chatState(ctx, userId),
    }
  },
})
export const contextForConsumer = internalQuery({
  args: { consumer: v.string() },
  returns: v.union(
    v.null(),
    v.object({ ...accountFields, runtimeReady: v.boolean() })
  ),
  handler: async (ctx, { consumer }) => {
    if (!consumer.startsWith("chat:")) return null
    const userId = ctx.db.normalizeId("users", consumer.slice(5))
    if (!userId) return null
    return {
      ...(await chatAccount(ctx, userId)),
      runtimeReady: await runtimeReady(ctx),
    }
  },
})
export async function verifyWorkerProof(proof: ArrayBuffer, scope: string) {
  const secret = backendEnv.TWITCH_WORKER_SECRET
  if (!secret) throw new ConvexError("Unauthorized Twitch worker.")
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  )
  if (!(await crypto.subtle.verify("HMAC", key, proof, encoder.encode(scope))))
    throw new ConvexError("Unauthorized Twitch worker.")
}

// A scoped proof keeps the worker secret out of subscription arguments.
// The signal conveys no message, channel, receipt or account data.
export const workerChanges = query({
  args: { proof: v.bytes() },
  returns: v.object({ revision: v.number(), pending: v.boolean() }),
  handler: async (ctx, { proof }) => {
    await verifyWorkerProof(proof, "cleo:twitch:workerChanges:v1")
    const change = await ctx.db.query("twitchTimerChanges").unique()
    const receipt = await ctx.db
      .query("twitchWebhookReceipts")
      .withIndex("by_state", (q) => q.eq("state", "pending"))
      .first()
    return { revision: change?.revision ?? 0, pending: !!receipt }
  },
})

export const reportReadiness = internalMutation({
  args: { clientId: v.string(), botId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (
      args.clientId !== backendEnv.TWITCH_CLIENT_ID ||
      args.botId !== backendEnv.TWITCH_BOT_USER_ID
    )
      throw new ConvexError("Twitch runtime identity mismatch.")
    const row = await ctx.db
      .query("twitchBotRuntime")
      .withIndex("by_key", (q) => q.eq("key", "chat-v1"))
      .unique()
    const now = Date.now()
    const restored = !row || row.updatedAt <= now - 90000
    const value = { key: "chat-v1" as const, ...args, updatedAt: now }
    if (row) await ctx.db.patch(row._id, value)
    else await ctx.db.insert("twitchBotRuntime", value)
    await ctx.scheduler.runAfter(90000, internal.twitchChat.expireRuntime, {
      updatedAt: now,
    })
    if (restored)
      await ctx.scheduler.runAfter(0, internal.twitchChat.wakeTwitchRoles, {})
    return null
  },
})
export const expireRuntime = internalMutation({
  args: { updatedAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await getRuntime(ctx)
    if (!row || row.updatedAt !== args.updatedAt) return null
    if (isRuntimeReady(row)) {
      await ctx.scheduler.runAfter(
        Math.max(1, row.updatedAt + 90000 - Date.now()),
        internal.twitchChat.expireRuntime,
        { updatedAt: row.updatedAt }
      )
      return null
    }
    await ctx.scheduler.runAfter(0, internal.twitchChat.wakeTwitchRoles, {})
    return null
  },
})
export const wakeTwitchRoles = internalMutation({
  args: { cursor: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("twitchEventConsumers")
      .withIndex("by_consumer", (q) =>
        q.gte("consumer", "chat:").lt("consumer", "chat;")
      )
      .paginate({ cursor: args.cursor ?? null, numItems: 50 })
    for (const membership of page.page) {
      if (!membership.consumer.startsWith("chat:")) continue
      const userId = ctx.db.normalizeId("users", membership.consumer.slice(5))
      if (!userId) continue
      const discord = await ctx.db
        .query("linkedAccounts")
        .withIndex("by_user_provider", (q) =>
          q.eq("userId", userId).eq("provider", "discord")
        )
        .take(2)
      if (discord.length === 1 && discord[0])
        await queueRoleSync(ctx, discord[0].providerAccountId)
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.twitchChat.wakeTwitchRoles, {
        cursor: page.continueCursor,
      })
    return null
  },
})
export const wakeChatRoles = internalMutation({
  args: {
    subscription: v.id("twitchEventSubscriptions"),
    cursor: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("twitchEventConsumers")
      .withIndex("by_subscription", (q) =>
        q.eq("subscription", args.subscription)
      )
      .paginate({ cursor: args.cursor ?? null, numItems: 25 })
    for (const membership of page.page) {
      if (!membership.consumer.startsWith("chat:")) continue
      const userId = ctx.db.normalizeId("users", membership.consumer.slice(5))
      if (!userId) continue
      const discord = await ctx.db
        .query("linkedAccounts")
        .withIndex("by_user_provider", (q) =>
          q.eq("userId", userId).eq("provider", "discord")
        )
        .take(2)
      if (discord.length === 1 && discord[0])
        await queueRoleSync(ctx, discord[0].providerAccountId)
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.twitchChat.wakeChatRoles, {
        subscription: args.subscription,
        cursor: page.continueCursor,
      })
    return null
  },
})
export const save = internalMutation({
  args: {
    userId: v.id("users"),
    evidence: v.string(),
    broadcasterId: v.optional(v.string()),
    authorization: v.string(),
  },
  returns: v.array(v.id("twitchEventSubscriptions")),
  handler: async (ctx, args) => {
    const account = await chatAccount(ctx, args.userId)
    if (chatEvidence(account) !== args.evidence) return []
    const previous = await ctx.db
      .query("twitchChatConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    const unavailable = ["unavailable", "configurationUnavailable"].includes(
      args.authorization
    )
    const linked = account.twitch.length === 1 ? account.twitch[0] : undefined
    const verified =
      args.authorization === "ready" &&
      linked &&
      linked.providerAccountId === args.broadcasterId
    const checkedAt = Date.now()
    const diagnostic = {
      userId: args.userId,
      authorization: args.authorization,
      checkedAt,
      verifiedAccountId: verified ? linked._id : undefined,
      lastVerifiedAt: verified ? checkedAt : undefined,
    }
    if (unavailable && linked && previous?.verifiedAccountId === linked._id) {
      diagnostic.verifiedAccountId = linked._id
      diagnostic.lastVerifiedAt = previous.lastVerifiedAt
    }
    if (previous) await ctx.db.patch(previous._id, diagnostic)
    else await ctx.db.insert("twitchChatConnections", diagnostic)
    if (unavailable) return []
    const enabled = !!args.broadcasterId && account.user?.status !== "disabled"
    if (
      enabled &&
      (backendEnv.TWITCH_CHAT_PRESENCE_ENABLED !== "true" ||
        !(await runtimeReady(ctx)))
    )
      return []
    const touched = await setEventConsumer(ctx, {
      consumer: `chat:${args.userId}`,
      key: "chatMessage",
      enabled,
      broadcasterId: args.broadcasterId,
      callback: backendEnv.TWITCH_EVENTSUB_CALLBACK_URL ?? "",
      botId: backendEnv.TWITCH_BOT_USER_ID ?? "",
    })
    const memberships = await ctx.db
      .query("twitchEventConsumers")
      .withIndex("by_consumer", (q) => q.eq("consumer", `chat:${args.userId}`))
      .collect()
    for (const membership of memberships) {
      const row = await ctx.db.get(membership.subscription)
      if (!row || chatRevoked(row)) continue
      touched.push(row._id)
    }
    for (const discord of account.discord)
      await queueRoleSync(ctx, discord.providerAccountId)
    return [...new Set(touched)]
  },
})

// Clerk invalidates authority atomically; provider cleanup runs in bounded transactions.
export async function removeTwitchConsumers(
  ctx: MutationCtx,
  userId: Id<"users">
) {
  const diagnostic = await ctx.db
    .query("twitchChatConnections")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique()
  if (diagnostic)
    await ctx.db.patch(diagnostic._id, {
      authorization: "needsLink",
      verifiedAccountId: undefined,
      lastVerifiedAt: undefined,
      checkedAt: Date.now(),
    })
  const account = await chatAccount(ctx, userId)
  for (const twitch of account.twitch) {
    const existing = await ctx.db
      .query("twitchEventSubscriptions")
      .withIndex("by_broadcaster", (q) =>
        q.eq("broadcasterId", twitch.providerAccountId)
      )
      .first()
    if (!existing) continue
    await ctx.scheduler.runAfter(0, internal.twitchChat.cleanup, {
      userId,
      broadcasterId: twitch.providerAccountId,
      discordIds: account.discord.map((a) => a.providerAccountId),
    })
  }
}
const cleanupArgs = {
  userId: v.id("users"),
  broadcasterId: v.string(),
  discordIds: v.array(v.string()),
  cursor: v.optional(v.string()),
}
export const cleanup = internalMutation({
  args: cleanupArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("twitchEventSubscriptions")
      .withIndex("by_broadcaster", (q) =>
        q.eq("broadcasterId", args.broadcasterId)
      )
      .paginate({ numItems: 5, cursor: args.cursor ?? null })
    for (const row of page.page)
      await ctx.scheduler.runAfter(0, internal.twitchChat.cleanupMembers, {
        userId: args.userId,
        broadcasterId: args.broadcasterId,
        discordIds: args.discordIds,
        subscription: row._id,
      })
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.twitchChat.cleanup, {
        ...args,
        cursor: page.continueCursor,
      })
    return null
  },
})
export const cleanupMembers = internalMutation({
  args: { ...cleanupArgs, subscription: v.id("twitchEventSubscriptions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.subscription)
    if (!row) return null
    const account = await chatAccount(ctx, args.userId)
    // A fresh link to the same broadcaster supersedes an older cleanup request.
    if (
      account.user &&
      account.user.status !== "disabled" &&
      account.twitch.some((a) => a.providerAccountId === args.broadcasterId)
    )
      return null
    const page = await ctx.db
      .query("twitchEventConsumers")
      .withIndex("by_subscription", (q) => q.eq("subscription", row._id))
      .paginate({ numItems: 25, cursor: args.cursor ?? null })
    const personal = new Set([
      `timer:${args.userId}:streamOnline`,
      `timer:${args.userId}:streamOffline`,
      `chat:${args.userId}`,
      ...announcementKeys.map((key) => `announcement:${args.userId}:${key}`),
    ])
    const removed = new Set<string>()
    for (const membership of page.page) {
      let remove = personal.has(membership.consumer)
      if (
        row.key === "streamOnline" &&
        membership.consumer.startsWith("guild:")
      ) {
        const guildId = ctx.db.normalizeId(
          "guilds",
          membership.consumer.slice(6)
        )
        const guild = guildId ? await ctx.db.get(guildId) : null
        remove =
          !!guild?.ownerDiscordId &&
          args.discordIds.includes(guild.ownerDiscordId)
      }
      if (remove) {
        removed.add(membership.consumer)
        await ctx.db.delete(membership._id)
      }
    }
    if (removed.size) {
      await ctx.db.patch(row._id, {
        consumers: row.consumers.filter((c) => !removed.has(c)),
        revision: row.revision + 1,
        updatedAt: Date.now(),
      })
      await ctx.scheduler.runAfter(
        0,
        internal.twitchEventSubActions.reconcile,
        { subscription: row._id }
      )
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.twitchChat.cleanupMembers, {
        ...args,
        cursor: page.continueCursor,
      })
    return null
  },
})
export const eligiblePage = internalQuery({
  args: { cursor: v.optional(v.string()) },
  returns: v.object({
    userIds: v.array(v.id("users")),
    cursor: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_provider_and_provider_account_id", (q) =>
        q.eq("provider", "twitch")
      )
      .paginate({ numItems: 25, cursor: args.cursor ?? null })
    return {
      userIds: [...new Set(page.page.map((a) => a.userId))],
      cursor: page.isDone ? null : page.continueCursor,
    }
  },
})
export const status = query({
  args: { broadcasterId: v.optional(v.string()) },
  returns: v.object({
    activated: v.boolean(),
    botReady: v.boolean(),
    botValidUntil: v.number(),
    chat: v.union(subscriptionStatus, v.literal("notConnected")),
    authorization: v.string(),
    checkedAt: v.optional(v.number()),
    lastVerifiedAt: v.optional(v.number()),
    clerkUserId: v.string(),
  }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const diagnostic = await ctx.db
      .query("twitchChatConnections")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique()
    const runtime = await getRuntime(ctx)
    return {
      activated: backendEnv.TWITCH_CHAT_PRESENCE_ENABLED === "true",
      botReady: isRuntimeReady(runtime),
      botValidUntil: runtime ? runtime.updatedAt + 90000 : 0,
      clerkUserId: user.clerkUserId,
      lastVerifiedAt: diagnostic?.lastVerifiedAt,
      chat: await chatState(ctx, user._id, args),
      authorization: diagnostic?.authorization ?? "unverified",
      checkedAt: diagnostic?.checkedAt,
    }
  },
})
