import { ConvexError, v } from "convex/values"
import { backendEnv } from "@workspace/env/backend"
import {
  internalQuery,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server"
import type { Doc } from "./_generated/dataModel"
import { requireCurrentUser } from "./lib/auth"
import { musicAccount } from "./lib/twitchMusic"
import { verifyWorkerProof } from "./twitchChat"
import { maintainLifecycle } from "./twitchTimers"

async function linkedPilot(ctx: QueryCtx, user: Doc<"users">) {
  const accounts = await ctx.db
    .query("linkedAccounts")
    .withIndex("by_user_provider", (q) =>
      q.eq("userId", user._id).eq("provider", "twitch")
    )
    .take(2)
  return musicAccount(user, accounts)
}

export const setEnabled = mutation({
  args: { broadcasterId: v.string(), enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { broadcasterId, enabled }) => {
    const user = await requireCurrentUser(ctx)
    const account = await linkedPilot(ctx, user)
    if (!account || account.providerAccountId !== broadcasterId)
      throw new ConvexError("Song requests are unavailable for this account.")
    await ctx.db.patch(account._id, { songRequestsEnabled: enabled })
    await maintainLifecycle(ctx, user._id, false)
    return null
  },
})

async function enabledPilot(ctx: QueryCtx, clerkUserId: string) {
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", clerkUserId))
    .unique()
  const account = user && (await linkedPilot(ctx, user))
  return account?.songRequestsEnabled ? account : null
}

export const accountEnabled = internalQuery({
  args: { clerkUserId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { clerkUserId }) =>
    !!(await enabledPilot(ctx, clerkUserId)),
})

export const workerEnabled = query({
  args: { broadcasterId: v.string(), nonce: v.string(), proof: v.bytes() },
  returns: v.boolean(),
  handler: async (ctx, { broadcasterId, nonce, proof }) => {
    await verifyWorkerProof(
      proof,
      `cleo:twitch:music:v1:${broadcasterId}:${nonce}`
    )
    const clerkUserId = backendEnv.TWITCH_MUSIC_PILOT_CLERK_USER_ID
    if (
      !clerkUserId ||
      broadcasterId !== backendEnv.TWITCH_MUSIC_PILOT_BROADCASTER_ID
    )
      return false
    const account = await enabledPilot(ctx, clerkUserId)
    if (!account) return false
    for (const key of ["streamOnline", "streamOffline"] as const) {
      const consumer = `timer:${account.userId}:${key}`
      const member = await ctx.db
        .query("twitchEventConsumers")
        .withIndex("by_consumer", (q) => q.eq("consumer", consumer))
        .unique()
      const sub = member && (await ctx.db.get(member.subscription))
      if (
        sub?.status !== "ready" ||
        sub.key !== key ||
        sub.broadcasterId !== broadcasterId ||
        !sub.consumers.includes(consumer)
      )
        return false
    }
    return true
  },
})
