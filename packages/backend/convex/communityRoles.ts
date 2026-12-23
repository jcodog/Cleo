import { v } from "convex/values"
import type { Doc } from "./_generated/dataModel"
import { backendEnv } from "@workspace/env/backend"
import { query, internalQuery, internalMutation } from "./_generated/server"
import { requireCurrentUser, getCurrentUser } from "./lib/auth"
import { roleEligibility, queueRoleSync } from "./lib/cleoRoleEligibility"
import { internal } from "./_generated/api"
import { userDoc, linkedAccountDoc } from "./lib/validators"
import { discordGuildEvidence } from "./dbTables/discordGuildMemberships"
import {
  currentDiscordAccount,
  discordGuildRefresh,
} from "./lib/discordGuildMemberships"
import { reconcileDiscordGuildRefresh } from "./lib/discordGuildRefresh"
import {
  refreshTicket,
  refreshLifecycle,
  guildRefreshLifecycle,
  isAuthorityReduction,
  rolePublicationState,
} from "./lib/discordRefreshLifecycle"

const MAX_VERIFICATION_ATTEMPTS = 5
// Outside the supported epoch range; only a new revision makes this job due again.
const PARKED_ROLE_JOB_AT = Number.MAX_SAFE_INTEGER

const status = v.union(
  v.literal("eligible"),
  v.literal("notEligible"),
  v.literal("verificationNeeded"),
  v.literal("unavailable")
)
export const eligibilityValidator = v.object({
  member: status,
  personalPremium: status,
  creatorPro: status,
  discordBotUser: status,
  twitchBotUser: status,
  communityOwner: status,
  premiumCommunityOwner: status,
  communityManager: status,
  premiumCommunityManager: status,
  premiumSupporter: status,
})
export const eligibility = internalQuery({
  args: { discordUserId: v.string() },
  returns: eligibilityValidator,
  handler: (ctx, args) => roleEligibility(ctx, args.discordUserId),
})
export const current = query({
  args: {},
  returns: v.union(eligibilityValidator, v.null()),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx)
    const accounts = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", user._id).eq("provider", "discord")
      )
      .take(2)
    return accounts.length === 1 && accounts[0]
      ? roleEligibility(ctx, accounts[0].providerAccountId)
      : null
  },
})
export const account = internalQuery({
  args: { userId: v.optional(v.id("users")) },
  returns: v.object({ user: userDoc, discord: linkedAccountDoc }),
  handler: async (ctx, args) => {
    const user = args.userId
      ? await ctx.db.get(args.userId)
      : await requireCurrentUser(ctx)
    if (!user || user.status === "disabled")
      throw new Error("Active account required.")
    const accounts = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", user._id).eq("provider", "discord")
      )
      .take(2)
    if (accounts.length !== 1 || !accounts[0])
      throw new Error("Verified Discord identity required.")
    return { user, discord: accounts[0] }
  },
})
export const enqueue = internalMutation({
  args: {
    discordUserId: v.optional(v.string()),
    guildId: v.optional(v.string()),
    cursor: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!args.guildId) {
      if (args.discordUserId) await queueRoleSync(ctx, args.discordUserId)
      return null
    }
    // Gateway events invalidate evidence. Only the verified OAuth read can
    // grant access, so delayed or duplicate events cannot restore permissions.
    const guild = await ctx.db
      .query("guilds")
      .withIndex("by_discord_guild_id", (q) =>
        q.eq("discordGuildId", args.guildId!)
      )
      .unique()
    if (!guild) return null
    const invalidate = async (
      discordUserId: string,
      membership: Doc<"discordGuildMemberships"> | null
    ) => {
      if (args.discordUserId && !membership) {
        await queueRoleSync(ctx, discordUserId)
        return
      }
      const refresh = await discordGuildRefresh(ctx, discordUserId)
      const listed = !!refresh?.guilds.some(
        (entry) => entry.id === args.guildId
      )
      const alreadyReduced =
        (!membership ||
          membership.revokedAt !== undefined ||
          membership.canManage === false) &&
        !listed
      if (alreadyReduced) {
        const job = await ctx.db
          .query("communityRoleJobs")
          .withIndex("by_user", (q) => q.eq("discordUserId", discordUserId))
          .unique()
        if (!refresh || !job || job.nextAt === PARKED_ROLE_JOB_AT)
          await queueRoleSync(ctx, discordUserId)
        return
      }
      if (
        membership &&
        membership.revokedAt === undefined &&
        (membership.canManage !== false ||
          membership.managementVerifiedAt !== 0)
      )
        await ctx.db.patch(membership._id, {
          canManage: false,
          managementVerifiedAt: 0,
          updatedAt: Date.now(),
        })
      if (listed && refresh)
        await ctx.db.patch(refresh._id, {
          guilds: refresh.guilds.filter((entry) => entry.id !== args.guildId),
        })
      await queueRoleSync(ctx, discordUserId)
      const userId = membership?.userId ?? refresh?.userId
      if (userId) {
        const connection = await ctx.db
          .query("discordRoleConnections")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .unique()
        if (
          connection &&
          connection.revokedAt === undefined &&
          connection.updatedAt !== 0
        )
          await ctx.db.patch(connection._id, { updatedAt: 0 })
        await ctx.scheduler.runAfter(
          100,
          internal.communityActions.publishLinkedRoles,
          { userId }
        )
      }
    }
    if (args.discordUserId) {
      const membership = await ctx.db
        .query("discordGuildMemberships")
        .withIndex("by_guild_id_and_discord_user_id", (q) =>
          q.eq("guildId", guild._id).eq("discordUserId", args.discordUserId!)
        )
        .unique()
      await invalidate(args.discordUserId, membership)
    } else {
      const page = await ctx.db
        .query("discordGuildMemberships")
        .withIndex("by_guild_id_and_discord_user_id", (q) =>
          q.eq("guildId", guild._id)
        )
        .paginate({ cursor: args.cursor ?? null, numItems: 25 })
      for (const membership of page.page)
        if (membership.revokedAt === undefined)
          await invalidate(membership.discordUserId, membership)
      if (!page.isDone)
        await ctx.scheduler.runAfter(0, internal.communityRoles.enqueue, {
          guildId: args.guildId,
          cursor: page.continueCursor,
        })
    }
    return null
  },
})
const claimedFields = {
  id: v.id("communityRoleJobs"),
  discordUserId: v.string(),
  revision: v.number(),
  leaseUntil: v.number(),
}
export const roleJob = v.object({
  ...claimedFields,
  eligibility: eligibilityValidator,
})
export const claim = internalMutation({
  args: { worker: v.string() },
  returns: v.array(v.object(claimedFields)),
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("communityRoleJobs")
      .withIndex("by_due", (q) => q.lte("nextAt", Date.now()))
      .take(5)
    const claimed = []
    for (const row of rows) {
      if (row.leaseUntil > Date.now()) continue
      await ctx.db.patch(row._id, {
        worker: args.worker,
        leaseUntil: Date.now() + 120000,
        attemptedRevision: row.revision,
        nextAt: Date.now() + 120000,
      })
      claimed.push({
        id: row._id,
        discordUserId: row.discordUserId,
        revision: row.revision,
        leaseUntil: Date.now() + 120000,
      })
    }
    return claimed
  },
})
export const dispatch = internalMutation({
  args: {
    worker: v.string(),
    jobs: v.array(
      v.object({ id: v.id("communityRoleJobs"), revision: v.number() })
    ),
  },
  returns: v.array(roleJob),
  handler: async (ctx, args) => {
    if (args.jobs.length > 5) throw new Error("Role batch exceeds limit.")
    const ready = []
    for (const job of args.jobs) {
      const row = await ctx.db.get(job.id)
      if (
        !row ||
        row.worker !== args.worker ||
        row.attemptedRevision !== job.revision ||
        row.leaseUntil === 0
      )
        continue
      if (row.revision !== job.revision || row.leaseUntil <= Date.now()) {
        await ctx.db.patch(row._id, { leaseUntil: 0, nextAt: Date.now() })
        continue
      }
      const leaseUntil = Date.now() + 60000
      const publication = await rolePublicationState(ctx, row.discordUserId)
      if (publication.account && publication.lifecycle?.state !== "complete") {
        const pending = publication.lifecycle?.state === "pending"
        const attempts = row.attempts + (pending ? 0 : 1)
        await ctx.db.patch(row._id, {
          leaseUntil: 0,
          attempts,
          nextAt: pending
            ? Date.now() + 30000
            : attempts >= MAX_VERIFICATION_ATTEMPTS
              ? PARKED_ROLE_JOB_AT
              : Date.now() + 30000 * 2 ** Math.min(attempts - 1, 3),
        })
        continue
      }
      const eligibility = await roleEligibility(ctx, row.discordUserId)
      const snapshot =
        publication.lifecycle?.state === "complete"
          ? publication.lifecycle
          : null
      const testGrant = publication.account
        ? await ctx.db
            .query("communityRoleTestGrants")
            .withIndex("by_user", (q) =>
              q.eq("userId", publication.account!.userId)
            )
            .order("desc")
            .first()
        : null
      const grantExpiresAt =
        testGrant &&
        testGrant.revokedAt === undefined &&
        testGrant.linkedAccountId === publication.account?._id &&
        testGrant.discordUserId === row.discordUserId &&
        testGrant.expiresAt > Date.now()
          ? testGrant.expiresAt
          : Infinity
      const installation = await ctx.db
        .query("discordUserInstallations")
        .withIndex("by_discord_user", (q) =>
          q.eq("discordUserId", row.discordUserId)
        )
        .unique()
      const installExpiresAt =
        installation?.state === "active" && installation.expiresAt > Date.now()
          ? installation.expiresAt
          : Infinity
      const recoverAt = Math.min(grantExpiresAt, installExpiresAt)
      await ctx.db.patch(row._id, {
        leaseUntil,
        nextAt: leaseUntil,
        attemptedAccountId: publication.account?._id,
        attemptedRefreshId: snapshot?.ticket.id,
        attemptedRefreshRevision: snapshot?.ticket.revision,
        recoverAt: Number.isFinite(recoverAt) ? recoverAt : undefined,
        authorityUntil: snapshot
          ? Math.min(snapshot.observedAt + 300000, grantExpiresAt)
          : undefined,
      })
      ready.push({
        ...job,
        discordUserId: row.discordUserId,
        leaseUntil,
        eligibility,
      })
    }
    return ready
  },
})
export const settle = internalMutation({
  args: {
    id: v.id("communityRoleJobs"),
    worker: v.string(),
    revision: v.number(),
    success: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id)
    if (
      !row ||
      row.worker !== args.worker ||
      row.attemptedRevision !== args.revision ||
      row.leaseUntil <= Date.now()
    )
      return null
    const successfulRevision = args.success && row.revision === args.revision
    const now = Date.now()
    // Authority still expires at dispatch. Successful jobs park until a real
    // change or a scheduled grant/install expiry.
    const needsPublication =
      successfulRevision && row.lastSuccessfulRevision !== args.revision
    await ctx.db.patch(row._id, {
      leaseUntil: 0,
      attempts:
        row.revision !== args.revision || args.success ? 0 : row.attempts + 1,
      nextAt:
        row.revision !== args.revision
          ? Date.now()
          : args.success
            ? row.recoverAt !== undefined &&
              Number.isFinite(row.recoverAt) &&
              row.recoverAt > now
              ? row.recoverAt
              : PARKED_ROLE_JOB_AT
            : Date.now() +
              Math.min(300000, 1000 * 2 ** Math.min(row.attempts, 8)),
      ...(successfulRevision ? { lastSuccessfulRevision: args.revision } : {}),
    })
    if (needsPublication) {
      const account = await ctx.db
        .query("linkedAccounts")
        .withIndex("by_provider_and_provider_account_id", (q) =>
          q.eq("provider", "discord").eq("providerAccountId", row.discordUserId)
        )
        .first()
      if (account) {
        const connection = await ctx.db
          .query("discordRoleConnections")
          .withIndex("by_user", (q) => q.eq("userId", account.userId))
          .unique()
        if (
          connection &&
          connection.revokedAt === undefined &&
          connection.updatedAt !== 0
        )
          await ctx.db.patch(connection._id, { updatedAt: 0 })
        await ctx.scheduler.runAfter(
          0,
          internal.communityActions.publishLinkedRoles,
          { userId: account.userId }
        )
      }
    }
    return null
  },
})
export const bootstrap = internalMutation({
  args: { cursor: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (backendEnv.CLEO_COMMUNITY_ROLES_ENABLED !== "true") return null
    const page = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_provider_and_provider_account_id", (q) =>
        q.eq("provider", "discord")
      )
      .paginate({ cursor: args.cursor ?? null, numItems: 100 })
    for (const account of page.page)
      await queueRoleSync(ctx, account.providerAccountId, "bootstrap")
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.communityRoles.bootstrap, {
        cursor: page.continueCursor,
      })
    return null
  },
})
export const forDiscord = internalQuery({
  args: { discordUserId: v.string() },
  returns: v.union(
    v.object({ user: userDoc, discord: linkedAccountDoc }),
    v.null()
  ),
  handler: async (ctx, args) => {
    const accounts = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_provider_and_provider_account_id", (q) =>
        q.eq("provider", "discord").eq("providerAccountId", args.discordUserId)
      )
      .take(2)
    const discord = accounts.length === 1 ? accounts[0] : undefined
    const user = discord ? await ctx.db.get(discord.userId) : null
    return discord &&
      user &&
      user.status !== "disabled" &&
      (await currentDiscordAccount(ctx, user._id))?._id === discord._id
      ? { user, discord }
      : null
  },
})
export const refreshGuilds = internalMutation({
  args: {
    userId: v.id("users"),
    discordUserId: v.string(),
    reconciliation: v.optional(v.boolean()),
    observedAt: v.number(),
    guilds: v.array(discordGuildEvidence),
  },
  returns: refreshLifecycle,
  handler: async (ctx, args) => {
    if (
      args.guilds.length > 1000 ||
      new Set(args.guilds.map((guild) => guild.id)).size !== args.guilds.length
    )
      throw new Error("Membership batch exceeds bounds or contains duplicates.")
    const account = await currentDiscordAccount(ctx, args.userId)
    if (!account || account.providerAccountId !== args.discordUserId)
      throw new Error("Discord identity changed.")
    const previous = await discordGuildRefresh(ctx, args.discordUserId)
    const observedAt = args.observedAt
    if (
      !Number.isSafeInteger(observedAt) ||
      observedAt > Date.now() + 5000 ||
      observedAt <= Date.now() - 300000 ||
      observedAt < account.createdAt
    )
      throw new Error("Discord membership verification expired or changed.")
    if (previous && previous.startedAt > observedAt)
      return { state: "superseded" as const }
    if (
      previous &&
      previous.startedAt === observedAt &&
      previous.linkedAccountId === account._id &&
      previous.userId === args.userId
    ) {
      if (JSON.stringify(previous.guilds) === JSON.stringify(args.guilds))
        return (await guildRefreshLifecycle(ctx, args))!
      if (!isAuthorityReduction(previous.guilds, args.guilds))
        return { state: "superseded" as const }
    }
    const revision = (previous?.revision ?? 0) + 1
    const value = {
      userId: args.userId,
      discordUserId: args.discordUserId,
      linkedAccountId: account._id,
      revision,
      startedAt: observedAt,
      state: "pending" as const,
      phase: "existing" as const,
      cursor: undefined,
      offset: 0,
      guilds: args.guilds,
      reconciliation: args.reconciliation ?? false,
    }
    const id =
      previous?._id ?? (await ctx.db.insert("discordGuildRefreshes", value))
    if (previous) await ctx.db.patch(id, value)
    await queueRoleSync(ctx, args.discordUserId)
    await reconcileDiscordGuildRefresh(ctx, id, revision)
    return (await guildRefreshLifecycle(ctx, {
      ...args,
      ticket: { id, revision },
    }))!
  },
})
export const continueGuildRefresh = internalMutation({
  args: { id: v.id("discordGuildRefreshes"), revision: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await reconcileDiscordGuildRefresh(ctx, args.id, args.revision)
    return null
  },
})
export const refreshStatus = internalQuery({
  args: {
    userId: v.id("users"),
    discordUserId: v.string(),
    ticket: v.optional(refreshTicket),
  },
  returns: v.union(refreshLifecycle, v.null()),
  handler: guildRefreshLifecycle,
})
export const refreshProgress = query({
  args: {},
  returns: v.union(refreshLifecycle, v.null()),
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx)
    if (!user || user.status === "disabled") return null
    const account = await currentDiscordAccount(ctx, user._id)
    return account
      ? guildRefreshLifecycle(ctx, {
          userId: user._id,
          discordUserId: account.providerAccountId,
        })
      : null
  },
})
export const validateRoleJob = internalQuery({
  args: {
    id: v.id("communityRoleJobs"),
    worker: v.string(),
    revision: v.number(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id)
    if (
      !row ||
      row.worker !== args.worker ||
      row.revision !== args.revision ||
      row.attemptedRevision !== args.revision ||
      row.leaseUntil <= Date.now() ||
      (row.authorityUntil !== undefined && row.authorityUntil <= Date.now())
    )
      return false
    const current = await rolePublicationState(
      ctx,
      row.discordUserId,
      row.attemptedRefreshId !== undefined &&
        row.attemptedRefreshRevision !== undefined
        ? { id: row.attemptedRefreshId, revision: row.attemptedRefreshRevision }
        : undefined
    )
    return (
      current.account?._id === row.attemptedAccountId &&
      (!current.account || current.lifecycle?.state === "complete")
    )
  },
})
export const publication = internalQuery({
  args: {
    userId: v.id("users"),
    discordUserId: v.string(),
    ticket: v.optional(refreshTicket),
    connectionRevision: v.number(),
  },
  returns: v.union(eligibilityValidator, v.null()),
  handler: async (ctx, args) => {
    const connection = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique()
    if (
      !connection ||
      connection.revokedAt !== undefined ||
      connection.revision !== args.connectionRevision ||
      connection.discordUserId !== args.discordUserId ||
      (connection.leaseUntil ?? 0) <= Date.now()
    )
      return null
    const current = await rolePublicationState(
      ctx,
      args.discordUserId,
      args.ticket
    )
    if (
      current.account?.userId !== args.userId ||
      current.lifecycle?.state !== "complete"
    )
      return null
    return roleEligibility(ctx, args.discordUserId)
  },
})
