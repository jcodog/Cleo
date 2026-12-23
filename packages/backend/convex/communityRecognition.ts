import { internal } from "./_generated/api"
import { v } from "convex/values"
import type { Doc } from "./_generated/dataModel"
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "./_generated/server"
import { announcementDoc } from "./lib/communityValidators"
import { getGuildAccess } from "./lib/guildEntitlements"
import { backendEnv } from "@workspace/env/backend"
import { createLogger } from "@workspace/logger"

const logger = createLogger("backend.community-recognition")
async function pendingNeedsClaim(
  ctx: MutationCtx,
  row: Doc<"communityAnnouncementOutbox">
) {
  const activation = await ctx.db.get(row.activationId)
  if (
    !activation ||
    activation.testMode ||
    activation.revoked ||
    activation.paidUntil <= Date.now()
  )
    return true
  if (!activation.announce) return false
  const guild = await ctx.db.get(activation.guildId)
  if (
    !guild ||
    guild.botLeftAt !== undefined ||
    guild.discordGuildId === backendEnv.CLEO_OFFICIAL_GUILD_ID
  )
    return true
  const consent = await ctx.db
    .query("communityPreferences")
    .withIndex("by_guild", (q) => q.eq("guildId", guild._id))
    .unique()
  return !!consent?.publishIdentity
}
const payload = v.object({
  id: v.id("communityAnnouncementOutbox"),
  key: v.string(),
  discordUserId: v.string(),
  name: v.string(),
  purchaserKind: v.union(v.literal("owner"), v.literal("administrator")),
})
export const recover = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const first = (state: "pending" | "uncertain" | "sending") =>
      ctx.db
        .query("communityAnnouncementOutbox")
        .withIndex("by_state_updated", (q) => q.eq("state", state))
        .first()
    const sending = await first("sending")
    if (sending && sending.updatedAt < Date.now() - 60000)
      await ctx.scheduler.runAfter(0, internal.recognitionActions.deliver, {})
    else {
      const pending = await ctx.db
        .query("communityAnnouncementOutbox")
        .withIndex("by_state", (q) => q.eq("state", "pending"))
        .take(100)
      let parked = false
      for (const row of pending) {
        if (await pendingNeedsClaim(ctx, row)) {
          await ctx.scheduler.runAfter(
            0,
            internal.recognitionActions.deliver,
            {}
          )
          parked = false
          break
        }
        await ctx.db.patch(row._id, {
          state: "waiting",
          updatedAt: Date.now(),
        })
        parked = true
      }
      if (
        parked &&
        (await ctx.db
          .query("communityAnnouncementOutbox")
          .withIndex("by_state", (q) => q.eq("state", "pending"))
          .first())
      )
        await ctx.scheduler.runAfter(
          0,
          internal.communityRecognition.recover,
          {}
        )
    }
    if (await first("uncertain"))
      await ctx.scheduler.runAfter(0, internal.recognitionActions.reconcile, {})
    return null
  },
})
export const claim = internalMutation({
  args: { attempt: v.string() },
  returns: v.union(payload, v.null()),
  handler: async (ctx, args) => {
    const stale = await ctx.db
      .query("communityAnnouncementOutbox")
      .withIndex("by_state_updated", (q) =>
        q.eq("state", "sending").lt("updatedAt", Date.now() - 60000)
      )
      .take(20)
    for (const row of stale)
      await ctx.db.patch(row._id, {
        state: "uncertain",
        updatedAt: Date.now(),
      })
    let suppressed = 0
    for (let page = 0; page < 5; page++) {
      const pending = await ctx.db
        .query("communityAnnouncementOutbox")
        .withIndex("by_state", (q) => q.eq("state", "pending"))
        .take(100)
      if (!pending.length) return null
      let parked = false
      for (const row of pending) {
        const activation = await ctx.db.get(row.activationId)
        if (
          !activation ||
          activation.testMode ||
          activation.revoked ||
          activation.paidUntil <= Date.now()
        ) {
          if (suppressed >= 100) return null
          await ctx.db.patch(row._id, {
            state: "suppressed",
            updatedAt: Date.now(),
          })
          suppressed++
          continue
        }
        if (!activation.announce) {
          await ctx.db.patch(row._id, {
            state: "waiting",
            updatedAt: Date.now(),
          })
          parked = true
          continue
        }
        const guild = await ctx.db.get(activation.guildId)
        if (
          !guild ||
          guild.botLeftAt !== undefined ||
          guild.discordGuildId === backendEnv.CLEO_OFFICIAL_GUILD_ID
        ) {
          if (suppressed >= 100) return null
          await ctx.db.patch(row._id, {
            state: "suppressed",
            updatedAt: Date.now(),
          })
          suppressed++
          continue
        }
        const consent = await ctx.db
          .query("communityPreferences")
          .withIndex("by_guild", (q) => q.eq("guildId", guild._id))
          .unique()
        if (!consent?.publishIdentity) {
          await ctx.db.patch(row._id, {
            state: "waiting",
            updatedAt: Date.now(),
          })
          parked = true
          continue
        }
        const user = await ctx.db.get(activation.userId)
        const discord = await ctx.db
          .query("linkedAccounts")
          .withIndex("by_user_provider", (q) =>
            q.eq("userId", activation.userId).eq("provider", "discord")
          )
          .take(2)
        if (
          !user ||
          user.status === "disabled" ||
          discord.length !== 1 ||
          discord[0]?.providerAccountId !== activation.discordUserId
        ) {
          if (suppressed >= 100) return null
          await ctx.db.patch(row._id, {
            state: "suppressed",
            updatedAt: Date.now(),
          })
          suppressed++
          continue
        }
        if (
          !(
            await getGuildAccess(ctx, guild, Date.now(), {
              includeRevoked: false,
            })
          ).capabilities.length
        ) {
          if (suppressed >= 100) return null
          await ctx.db.patch(row._id, {
            state: "suppressed",
            updatedAt: Date.now(),
          })
          suppressed++
          continue
        }
        await ctx.db.patch(row._id, {
          state: "sending",
          attempt: args.attempt,
          updatedAt: Date.now(),
        })
        return {
          id: row._id,
          key: row.key,
          discordUserId: activation.discordUserId,
          name: guild.name,
          purchaserKind: activation.purchaserKind,
        }
      }
      if (!parked) return null
    }
    return null
  },
})
export const wakeWaiting = internalMutation({
  args: { guildId: v.id("guilds") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const waiting = await ctx.db
      .query("communityAnnouncementOutbox")
      .withIndex("by_state", (q) => q.eq("state", "waiting"))
      .take(100)
    let woke = false
    for (const row of waiting) {
      const activation = await ctx.db.get(row.activationId)
      if (activation?.guildId !== args.guildId) continue
      await ctx.db.patch(row._id, {
        state: "pending",
        updatedAt: Date.now(),
      })
      woke = true
    }
    if (woke)
      await ctx.scheduler.runAfter(0, internal.recognitionActions.deliver, {})
    if (
      woke &&
      (await ctx.db
        .query("communityAnnouncementOutbox")
        .withIndex("by_state", (q) => q.eq("state", "waiting"))
        .first())
    )
      await ctx.scheduler.runAfter(
        0,
        internal.communityRecognition.wakeWaiting,
        {
          guildId: args.guildId,
        }
      )
    return null
  },
})
export const settle = internalMutation({
  args: {
    id: v.id("communityAnnouncementOutbox"),
    attempt: v.string(),
    messageId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id)
    if (row?.state === "sending" && row.attempt === args.attempt)
      await ctx.db.patch(row._id, {
        state: args.messageId ? "sent" : "uncertain",
        messageId: args.messageId,
        updatedAt: Date.now(),
      })
    return null
  },
})
export const uncertain = internalQuery({
  args: {},
  returns: v.array(announcementDoc),
  handler: (ctx) =>
    ctx.db
      .query("communityAnnouncementOutbox")
      .withIndex("by_state", (q) => q.eq("state", "uncertain"))
      .take(20),
})
export const reconciled = internalMutation({
  args: {
    id: v.id("communityAnnouncementOutbox"),
    messageId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id)
    if (
      row?.state === "uncertain" ||
      (row?.state === "investigation" && args.messageId)
    ) {
      await ctx.db.patch(row._id, {
        state: args.messageId ? "sent" : "investigation",
        messageId: args.messageId,
        updatedAt: Date.now(),
      })
      if (!args.messageId)
        logger.warn("Community recognition requires investigation.", {
          outboxId: row._id,
          state: "investigation",
          outcome: "unmatched_bot_announcement",
        })
    }
    return null
  },
})

export const investigations = internalQuery({
  args: { cursor: v.optional(v.string()) },
  returns: v.object({
    count: v.number(),
    entries: v.array(
      v.object({
        id: v.id("communityAnnouncementOutbox"),
        updatedAt: v.number(),
      })
    ),
    nextCursor: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("communityAnnouncementOutbox")
      .withIndex("by_state", (q) => q.eq("state", "investigation"))
      .paginate({ cursor: args.cursor ?? null, numItems: 100 })
    return {
      count: page.page.length,
      entries: page.page.map((row) => ({
        id: row._id,
        updatedAt: row.updatedAt,
      })),
      nextCursor: page.isDone ? null : page.continueCursor,
    }
  },
})

export const investigation = internalQuery({
  args: { id: v.id("communityAnnouncementOutbox") },
  returns: v.union(
    v.object({ _id: v.id("communityAnnouncementOutbox"), key: v.string() }),
    v.null()
  ),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id)
    return row?.state === "investigation"
      ? { _id: row._id, key: row.key }
      : null
  },
})
