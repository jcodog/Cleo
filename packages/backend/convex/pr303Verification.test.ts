import assert from "node:assert/strict"
import { test } from "node:test"
import { convexTest } from "convex-test"
import schema from "./schema"
import { api, internal } from "./_generated/api"
import { requireDiscordGuildManager } from "./lib/auth"
import { ConvexError } from "convex/values"

process.env.CLEO_OFFICIAL_GUILD_ID = "999999999999999999"
process.env.CLEO_COMMUNITY_ROLES_ENABLED = "true"
process.env.TWITCH_CLIENT_ID = "test-client"
process.env.TWITCH_BOT_USER_ID = "111"
process.env.TWITCH_CHAT_PRESENCE_ENABLED = "true"

const modules = {
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./communityRoles.ts": () => import("./communityRoles"),
  "./communityRecognition.ts": () => import("./communityRecognition"),
  "./discordConnections.ts": () => import("./discordConnections"),
  "./twitchChat.ts": () => import("./twitchChat"),
  "./twitchEventSub.ts": () => import("./twitchEventSub"),
}

const PARKED_ROLE_JOB_AT = Number.MAX_SAFE_INTEGER
const discordUserId = "111111111111111111"
const guildDiscordId = "333333333333333333"

async function scheduled(t: ReturnType<typeof convexTest>, name: string) {
  return (
    await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())
  ).filter((job) => job.name.endsWith(name))
}

async function drain(
  t: ReturnType<typeof convexTest>,
  name: string,
  run: (args: Record<string, unknown>) => Promise<unknown>
) {
  const seen = new Set<string>()
  for (let i = 0; i < 20; i++) {
    const jobs = await scheduled(t, name)
    const pending = jobs.filter((job) => !seen.has(job._id))
    if (!pending.length) return
    for (const job of pending) {
      seen.add(job._id)
      await run((job.args[0] ?? {}) as Record<string, unknown>)
    }
  }
  throw new Error(`${name} did not finish.`)
}

test("stale and equal-time OAuth observations cannot clear a newer gateway invalidation", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now - 10000,
      updatedAt: now,
    })
    const accountId = await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now - 10000,
      updatedAt: now,
    })
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId: guildDiscordId,
      name: "Alpha",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId,
      guildId,
      discordGuildId: guildDiscordId,
      isOwner: false,
      permissions: "32",
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildRefreshes", {
      discordUserId,
      userId,
      linkedAccountId: accountId,
      revision: 1,
      startedAt: now - 1000,
      state: "complete",
      phase: "incoming",
      offset: 0,
      guilds: [{ id: guildDiscordId, owner: false, permissions: "32" }],
      reconciliation: false,
    })
    return { userId, guildId, accountId }
  })
  await t.mutation(internal.communityRoles.enqueue, {
    guildId: guildDiscordId,
    discordUserId,
  })
  const invalidated = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.ok(invalidated?.invalidatedAt)
  const stale = await t.mutation(internal.communityRoles.refreshGuilds, {
    userId: ids.userId,
    discordUserId,
    observedAt: invalidated!.invalidatedAt! - 1,
    guilds: [{ id: guildDiscordId, owner: false, permissions: "32" }],
  })
  assert.equal(stale.state, "superseded")
  const equal = await t.mutation(internal.communityRoles.refreshGuilds, {
    userId: ids.userId,
    discordUserId,
    observedAt: invalidated!.invalidatedAt!,
    guilds: [{ id: guildDiscordId, owner: false, permissions: "32" }],
  })
  assert.equal(equal.state, "superseded")
  const kept = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(kept?.invalidatedAt, invalidated?.invalidatedAt)
  assert.equal(kept?.revision, 1)
  const membership = await t.run((ctx) =>
    ctx.db.query("discordGuildMemberships").unique()
  )
  assert.equal(membership?.canManage, true)
})

test("invalidated Discord evidence blocks protected reads and writes without deleting the snapshot", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "manager",
      email: "manager@example.com",
      role: "user",
      createdAt: now - 10000,
      updatedAt: now,
    })
    const accountId = await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now - 10000,
      updatedAt: now,
    })
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId: guildDiscordId,
      name: "Alpha",
      createdAt: now,
      updatedAt: now,
    })
    const membershipId = await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId,
      guildId,
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildRefreshes", {
      discordUserId,
      userId,
      linkedAccountId: accountId,
      revision: 1,
      startedAt: now,
      state: "complete",
      phase: "incoming",
      offset: 0,
      guilds: [{ id: guildDiscordId, permissions: "32" }],
      reconciliation: false,
      invalidatedAt: now,
    })
    return { guildId, membershipId }
  })
  await assert.rejects(
    t.withIdentity({ subject: "manager" }).run((ctx) =>
      requireDiscordGuildManager(ctx, ids.guildId)
    ),
    (error: unknown) => {
      assert.ok(error instanceof ConvexError)
      assert.equal(error.data.code, "FORBIDDEN")
      return true
    }
  )
  const membership = await t.run((ctx) => ctx.db.get(ids.membershipId))
  assert.equal(membership?.canManage, true)
  assert.equal(membership?.managementVerifiedAt, now)
  assert.equal(
    (
      await t
        .withIdentity({ subject: "manager" })
        .query(api.communityRoles.current, {})
    )?.communityManager,
    "notEligible"
  )
})

test("gateway invalidation before the first refresh rejects stale OAuth and accepts newer evidence", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now - 10000,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now - 10000,
      updatedAt: now,
    })
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId: guildDiscordId,
      name: "Alpha",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    const membershipId = await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId,
      guildId,
      discordGuildId: guildDiscordId,
      isOwner: false,
      permissions: "8",
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    return { userId, guildId, membershipId }
  })
  await t.mutation(internal.communityRoles.enqueue, {
    guildId: guildDiscordId,
    discordUserId,
  })
  const invalidated = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.ok(invalidated?.invalidatedAt)
  assert.equal(invalidated?.revision, 0)
  await assert.rejects(
    t.withIdentity({ subject: "alice" }).run((ctx) =>
      requireDiscordGuildManager(ctx, ids.guildId)
    ),
    (error: unknown) => {
      assert.ok(error instanceof ConvexError)
      assert.equal(error.data.code, "FORBIDDEN")
      return true
    }
  )
  assert.equal(
    (
      await t.query(internal.communityRoles.eligibility, {
        discordUserId,
      })
    ).communityManager,
    "verificationNeeded"
  )
  const stale = await t.mutation(internal.communityRoles.refreshGuilds, {
    userId: ids.userId,
    discordUserId,
    observedAt: invalidated!.invalidatedAt! - 1,
    guilds: [{ id: guildDiscordId, owner: false, permissions: "8" }],
  })
  assert.equal(stale.state, "superseded")
  const equal = await t.mutation(internal.communityRoles.refreshGuilds, {
    userId: ids.userId,
    discordUserId,
    observedAt: invalidated!.invalidatedAt!,
    guilds: [{ id: guildDiscordId, owner: false, permissions: "8" }],
  })
  assert.equal(equal.state, "superseded")
  const kept = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(kept?.invalidatedAt, invalidated?.invalidatedAt)
  assert.equal(kept?.revision, 0)
  const newerAt = invalidated!.invalidatedAt! + 1
  const accepted = await t.mutation(internal.communityRoles.refreshGuilds, {
    userId: ids.userId,
    discordUserId,
    observedAt: newerAt,
    guilds: [{ id: guildDiscordId, owner: false, permissions: "8" }],
  })
  assert.equal(accepted.state, "complete")
  const restored = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(restored?.invalidatedAt, undefined)
  const membership = await t.run((ctx) => ctx.db.get(ids.membershipId))
  assert.equal(membership?.canManage, true)
  const managed = await t
    .withIdentity({ subject: "alice" })
    .run((ctx) => requireDiscordGuildManager(ctx, ids.guildId))
  assert.equal(managed._id, ids.membershipId)
  assert.equal(
    (
      await t.query(internal.communityRoles.eligibility, {
        discordUserId,
      })
    ).communityManager,
    "eligible"
  )
})

test("per-guild evidence is judged against the invalidation watermark", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const otherGuildDiscordId = "444444444444444444"
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now - 10000,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now - 10000,
      updatedAt: now,
    })
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId: guildDiscordId,
      name: "Alpha",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    const otherGuildId = await ctx.db.insert("guilds", {
      discordGuildId: otherGuildDiscordId,
      name: "Beta",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    const membershipId = await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId,
      guildId,
      discordGuildId: guildDiscordId,
      isOwner: false,
      permissions: "32",
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    const otherMembershipId = await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId,
      guildId: otherGuildId,
      discordGuildId: otherGuildDiscordId,
      isOwner: false,
      permissions: "32",
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    return {
      guildId,
      otherGuildId,
      membershipId,
      otherMembershipId,
    }
  })
  await t.mutation(internal.communityRoles.enqueue, {
    guildId: guildDiscordId,
    discordUserId,
  })
  const placeholder = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(placeholder?.startedAt, 0)
  assert.equal(placeholder?.state, "failed")
  assert.ok(placeholder?.invalidatedAt)
  const watermark = now - 1
  await t.run(async (ctx) => {
    await ctx.db.patch(placeholder!._id, { invalidatedAt: watermark })
    await ctx.db.patch(ids.otherMembershipId, {
      managementVerifiedAt: watermark,
    })
  })
  const asAlice = t.withIdentity({ subject: "alice" })
  const forbidden = (guildId: typeof ids.guildId) =>
    assert.rejects(
      asAlice.run((ctx) => requireDiscordGuildManager(ctx, guildId)),
      (error: unknown) => {
        assert.ok(error instanceof ConvexError)
        assert.equal(error.data.code, "FORBIDDEN")
        return true
      }
    )
  await t.run((ctx) =>
    ctx.db.patch(ids.membershipId, { managementVerifiedAt: watermark - 1 })
  )
  await forbidden(ids.guildId)
  await t.run((ctx) =>
    ctx.db.patch(ids.membershipId, { managementVerifiedAt: watermark })
  )
  await forbidden(ids.guildId)
  await t.run((ctx) =>
    ctx.db.patch(ids.membershipId, { managementVerifiedAt: Date.now() })
  )
  const restored = await asAlice.run((ctx) =>
    requireDiscordGuildManager(ctx, ids.guildId)
  )
  assert.equal(restored._id, ids.membershipId)
  await forbidden(ids.otherGuildId)
  const kept = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(kept?.invalidatedAt, watermark)
  assert.equal(kept?.startedAt, 0)
  assert.equal(kept?.state, "failed")
  assert.equal(kept?.revision, 0)
  const other = await t.run((ctx) => ctx.db.get(ids.otherMembershipId))
  assert.equal(other?.canManage, true)
  assert.equal(other?.managementVerifiedAt, watermark)
})

test("delayed join work matches the accepted transition and cannot invalidate newer evidence", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const joinedAt = now - 5000
  const laterJoin = now - 1000
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now - 20000,
      updatedAt: now,
    })
    const accountId = await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now - 20000,
      updatedAt: now,
    })
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId: guildDiscordId,
      name: "Alpha",
      botInstallationVerifiedAt: laterJoin,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId,
      guildId,
      canManage: true,
      permissions: "8",
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildRefreshes", {
      discordUserId,
      userId,
      linkedAccountId: accountId,
      revision: 2,
      startedAt: now - 500,
      state: "complete",
      phase: "incoming",
      offset: 0,
      guilds: [{ id: guildDiscordId, permissions: "32" }],
      reconciliation: false,
    })
    await ctx.db.insert("communityRoleJobs", {
      discordUserId,
      revision: 1,
      leaseUntil: 0,
      attempts: 0,
      nextAt: PARKED_ROLE_JOB_AT,
    })
    return { guildId }
  })
  await t.mutation(internal.communityRoles.enqueue, {
    guildId: guildDiscordId,
    transition: "join",
    transitionAt: joinedAt,
  })
  const skipped = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(skipped?.invalidatedAt, undefined)
  assert.equal(
    (
      await t.run((ctx) =>
        ctx.db
          .query("communityRoleJobs")
          .withIndex("by_user", (q) => q.eq("discordUserId", discordUserId))
          .unique()
      )
    )?.revision,
    1
  )
  await t.run((ctx) =>
    ctx.db.patch(ids.guildId, { botInstallationVerifiedAt: joinedAt })
  )
  await t.mutation(internal.communityRoles.enqueue, {
    guildId: guildDiscordId,
    transition: "join",
    transitionAt: joinedAt,
  })
  const accepted = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(accepted?.invalidatedAt, joinedAt)
  assert.ok((accepted?.startedAt ?? 0) > joinedAt)
  const user = await t.run((ctx) => ctx.db.query("users").unique())
  const lifecycle = await t.query(internal.communityRoles.refreshStatus, {
    userId: user!._id,
    discordUserId,
  })
  assert.equal(lifecycle?.state, "complete")
  const managed = await t
    .withIdentity({ subject: "alice" })
    .run((ctx) => requireDiscordGuildManager(ctx, ids.guildId))
  assert.equal(managed.canManage, true)
  assert.equal(
    (
      await t.query(internal.communityRoles.eligibility, {
        discordUserId,
      })
    ).communityManager,
    "eligible"
  )
  await t.run((ctx) =>
    ctx.db.patch(ids.guildId, {
      botLeftAt: joinedAt + 10,
      botInstallationVerifiedAt: undefined,
    })
  )
  await t.mutation(internal.communityRoles.enqueue, {
    guildId: guildDiscordId,
    transition: "leave",
    transitionAt: joinedAt,
  })
  const afterLeave = await t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(afterLeave?.invalidatedAt, joinedAt)
})

test("healthy Twitch accounts park and recover only on grant or install expiry", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const grantExpiry = now + 120000
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      status: "active",
      createdAt: now - 10000,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now - 10000,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "twitch",
      providerAccountId: "222",
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    const subscription = await ctx.db.insert("twitchEventSubscriptions", {
      identity: "chat",
      key: "chatMessage",
      broadcasterId: "222",
      condition: {},
      callback: "https://test.example/eventsub",
      consumers: [`chat:${userId}`],
      revision: 1,
      status: "ready",
      updatedAt: now,
    })
    await ctx.db.insert("twitchEventConsumers", {
      consumer: `chat:${userId}`,
      subscription,
    })
    await ctx.db.insert("twitchBotRuntime", {
      key: "chat-v1",
      clientId: "test-client",
      botId: "111",
      updatedAt: now,
    })
    const accountId = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", userId).eq("provider", "discord")
      )
      .unique()
    await ctx.db.insert("discordGuildRefreshes", {
      discordUserId,
      userId,
      linkedAccountId: accountId!._id,
      revision: 1,
      startedAt: now,
      state: "complete",
      phase: "incoming",
      offset: 0,
      guilds: [],
      reconciliation: false,
    })
    await ctx.db.insert("communityRoleJobs", {
      discordUserId,
      revision: 1,
      leaseUntil: 0,
      attempts: 0,
      nextAt: now,
    })
    return { userId }
  })
  const claimed = await t.mutation(internal.communityRoles.claim, {
    worker: "roles",
  })
  assert.equal(claimed.length, 1)
  const dispatched = await t.mutation(internal.communityRoles.dispatch, {
    worker: "roles",
    jobs: claimed.map((job) => ({ id: job.id, revision: job.revision })),
  })
  assert.equal(dispatched[0]?.eligibility.twitchBotUser, "eligible")
  const leased = await t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", discordUserId))
      .unique()
  )
  assert.equal(leased?.recoverAt, undefined)
  await t.mutation(internal.communityRoles.settle, {
    id: claimed[0]!.id,
    worker: "roles",
    revision: claimed[0]!.revision,
    success: true,
  })
  const parked = await t.run((ctx) => ctx.db.get(claimed[0]!.id))
  assert.equal(parked?.nextAt, PARKED_ROLE_JOB_AT)
  await t.run(async (ctx) => {
    const runtime = await ctx.db.query("twitchBotRuntime").unique()
    await ctx.db.patch(runtime!._id, { updatedAt: Date.now() })
  })
  const stillParked = await t.run((ctx) => ctx.db.get(claimed[0]!.id))
  assert.equal(stillParked?.nextAt, PARKED_ROLE_JOB_AT)
  await t.run(async (ctx) => {
    await ctx.db.insert("communityRoleTestGrants", {
      userId: ids.userId,
      discordUserId,
      linkedAccountId: (
        await ctx.db
          .query("linkedAccounts")
          .withIndex("by_user_provider", (q) =>
            q.eq("userId", ids.userId).eq("provider", "discord")
          )
          .unique()
      )!._id,
      roles: ["member"],
      reason: "fixture",
      grantedBy: ids.userId,
      createdAt: now,
      expiresAt: grantExpiry,
    })
    await ctx.db.patch(claimed[0]!.id, {
      nextAt: Date.now(),
      leaseUntil: 0,
    })
  })
  const again = await t.mutation(internal.communityRoles.claim, {
    worker: "roles",
  })
  await t.mutation(internal.communityRoles.dispatch, {
    worker: "roles",
    jobs: again.map((job) => ({ id: job.id, revision: job.revision })),
  })
  const recovering = await t.run((ctx) => ctx.db.get(again[0]!.id))
  assert.equal(recovering?.recoverAt, grantExpiry)
})

test("connecting to ready wakes chat role jobs on both EventSub settlement paths", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    const subscription = await ctx.db.insert("twitchEventSubscriptions", {
      identity: "chat",
      key: "chatMessage",
      broadcasterId: "222",
      condition: {},
      callback: "https://test.example/eventsub",
      consumers: [`chat:${userId}`],
      revision: 1,
      status: "connecting",
      lease: "lease",
      subscriptionId: "sub-1",
      updatedAt: now,
    })
    await ctx.db.insert("twitchEventConsumers", {
      consumer: `chat:${userId}`,
      subscription,
    })
    await ctx.db.insert("communityRoleJobs", {
      discordUserId,
      revision: 1,
      leaseUntil: 0,
      attempts: 0,
      nextAt: PARKED_ROLE_JOB_AT,
    })
    return { subscription }
  })
  await t.mutation(internal.twitchEventSub.settle, {
    subscription: ids.subscription,
    lease: "lease",
    revision: 1,
    status: "ready",
    subscriptionId: "sub-1",
  })
  await drain(t, "twitchChat:wakeChatRoles", (args) =>
    t.mutation(
      internal.twitchChat.wakeChatRoles,
      args as { subscription: typeof ids.subscription; cursor?: string }
    )
  )
  const woken = await t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", discordUserId))
      .unique()
  )
  assert.equal(woken?.revision, 2)
  assert.ok((woken?.nextAt ?? PARKED_ROLE_JOB_AT) < PARKED_ROLE_JOB_AT)
  await t.run(async (ctx) => {
    await ctx.db.patch(ids.subscription, {
      status: "connecting",
      lease: undefined,
    })
    await ctx.db.patch(woken!._id, {
      revision: 2,
      nextAt: PARKED_ROLE_JOB_AT,
    })
  })
  await t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: "sub-1",
    revoked: false,
    confirmed: true,
  })
  await drain(t, "twitchChat:wakeChatRoles", (args) =>
    t.mutation(
      internal.twitchChat.wakeChatRoles,
      args as { subscription: typeof ids.subscription; cursor?: string }
    )
  )
  const confirmed = await t.run((ctx) => ctx.db.get(woken!._id))
  assert.equal(confirmed?.revision, 3)
})

test("legacy worker heartbeats and queued expiry jobs do not write or awaken role jobs", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "twitch",
      providerAccountId: "222",
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    const subscription = await ctx.db.insert("twitchEventSubscriptions", {
      identity: "chat",
      key: "chatMessage",
      broadcasterId: "222",
      condition: {},
      callback: "https://test.example/eventsub",
      consumers: [`chat:${userId}`],
      revision: 1,
      status: "ready",
      updatedAt: now,
    })
    await ctx.db.insert("twitchEventConsumers", {
      consumer: `chat:${userId}`,
      subscription,
    })
    await ctx.db.insert("communityRoleJobs", {
      discordUserId,
      revision: 1,
      leaseUntil: 0,
      attempts: 0,
      nextAt: PARKED_ROLE_JOB_AT,
    })
    const unrelatedUserId = await ctx.db.insert("users", {
      clerkUserId: "bob",
      email: "bob@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId: unrelatedUserId,
      provider: "discord",
      providerAccountId: "444444444444444444",
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId: unrelatedUserId,
      provider: "twitch",
      providerAccountId: "555",
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("communityRoleJobs", {
      discordUserId: "444444444444444444",
      revision: 1,
      leaseUntil: 0,
      attempts: 0,
      nextAt: PARKED_ROLE_JOB_AT,
    })
    await ctx.db.insert("twitchBotRuntime", {
      key: "chat-v1",
      clientId: "test-client",
      botId: "111",
      updatedAt: now - 100000,
    })
  })
  await t.mutation(internal.twitchChat.reportReadiness, {
    clientId: "test-client",
    botId: "111",
  })
  await drain(t, "twitchChat:wakeTwitchRoles", (args) =>
    t.mutation(
      internal.twitchChat.wakeTwitchRoles,
      args as { cursor?: string }
    )
  )
  const unchanged = await t.run((ctx) => ctx.db.query("twitchBotRuntime").unique())
  assert.equal(unchanged?.updatedAt, now - 100000)
  const restored = await t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", discordUserId))
      .unique()
  )
  assert.equal(restored?.revision, 1)
  const unrelated = await t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) =>
        q.eq("discordUserId", "444444444444444444")
      )
      .unique()
  )
  assert.equal(unrelated?.revision, 1)
  assert.equal(unrelated?.nextAt, PARKED_ROLE_JOB_AT)
  await t.run((ctx) =>
    ctx.db.patch(restored!._id, { nextAt: PARKED_ROLE_JOB_AT })
  )
  await t.mutation(internal.twitchChat.reportReadiness, {
    clientId: "test-client",
    botId: "111",
  })
  const healthy = await t.run((ctx) => ctx.db.get(restored!._id))
  assert.equal(healthy?.revision, 1)
  assert.equal(healthy?.nextAt, PARKED_ROLE_JOB_AT)
  const expiredAt = Date.now() - 90000
  await t.run(async (ctx) => {
    const runtime = await ctx.db.query("twitchBotRuntime").unique()
    await ctx.db.patch(runtime!._id, { updatedAt: expiredAt })
  })
  await t.mutation(internal.twitchChat.expireRuntime, {
    updatedAt: expiredAt,
  })
  await drain(t, "twitchChat:wakeTwitchRoles", (args) =>
    t.mutation(
      internal.twitchChat.wakeTwitchRoles,
      args as { cursor?: string }
    )
  )
  const expired = await t.run((ctx) => ctx.db.get(restored!._id))
  assert.equal(expired?.revision, 1)
  assert.equal((await scheduled(t, "twitchChat:expireRuntime")).length, 0)
  assert.equal((await scheduled(t, "twitchChat:wakeTwitchRoles")).length, 0)
  const unrelatedAfterExpiry = await t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) =>
        q.eq("discordUserId", "444444444444444444")
      )
      .unique()
  )
  assert.equal(unrelatedAfterExpiry?.revision, 1)
  assert.equal(unrelatedAfterExpiry?.nextAt, PARKED_ROLE_JOB_AT)
})

test("chat readiness loss and restoration wake role jobs on settle, webhook, and acquire", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    const subscription = await ctx.db.insert("twitchEventSubscriptions", {
      identity: "chat",
      key: "chatMessage",
      broadcasterId: "222",
      condition: {},
      callback: "https://test.example/eventsub",
      consumers: [`chat:${userId}`],
      revision: 1,
      status: "ready",
      lease: "lease",
      subscriptionId: "sub-1",
      updatedAt: now,
    })
    await ctx.db.insert("twitchEventConsumers", {
      consumer: `chat:${userId}`,
      subscription,
    })
    await ctx.db.insert("communityRoleJobs", {
      discordUserId,
      revision: 1,
      leaseUntil: 0,
      attempts: 0,
      nextAt: PARKED_ROLE_JOB_AT,
    })
    return { subscription }
  })
  const job = async () =>
    t.run((ctx) =>
      ctx.db
        .query("communityRoleJobs")
        .withIndex("by_user", (q) => q.eq("discordUserId", discordUserId))
        .unique()
    )
  const seenWakes = new Set<string>()
  const drainNewWakes = async () => {
    for (let i = 0; i < 20; i++) {
      const pending = (await scheduled(t, "twitchChat:wakeChatRoles")).filter(
        (wake) => !seenWakes.has(wake._id)
      )
      if (!pending.length) return
      for (const wake of pending) {
        seenWakes.add(wake._id)
        await t.mutation(
          internal.twitchChat.wakeChatRoles,
          (wake.args[0] ?? {}) as {
            subscription: typeof ids.subscription
            cursor?: string
          }
        )
      }
    }
    throw new Error("twitchChat:wakeChatRoles did not finish.")
  }
  await t.mutation(internal.twitchEventSub.acquire, {
    subscription: ids.subscription,
    lease: "lease-2",
  })
  await drainNewWakes()
  const lostOnAcquire = await job()
  assert.equal(lostOnAcquire?.revision, 2)
  const wakesAfterAcquire = (await scheduled(t, "twitchChat:wakeChatRoles"))
    .length
  await t.run((ctx) =>
    ctx.db.patch(lostOnAcquire!._id, { nextAt: PARKED_ROLE_JOB_AT })
  )
  await t.mutation(internal.twitchEventSub.settle, {
    subscription: ids.subscription,
    lease: "lease-2",
    revision: 1,
    status: "failed",
  })
  assert.equal(
    (await scheduled(t, "twitchChat:wakeChatRoles")).length,
    wakesAfterAcquire
  )
  const failedSettle = await job()
  assert.equal(failedSettle?.revision, 2)
  assert.equal(failedSettle?.nextAt, PARKED_ROLE_JOB_AT)
  await t.run((ctx) =>
    ctx.db.patch(ids.subscription, {
      status: "connecting",
      lease: "lease-3",
    })
  )
  await t.mutation(internal.twitchEventSub.settle, {
    subscription: ids.subscription,
    lease: "lease-3",
    revision: 1,
    status: "ready",
    subscriptionId: "sub-1",
  })
  await drainNewWakes()
  const restored = await job()
  assert.equal(restored?.revision, 3)
  await t.run((ctx) =>
    ctx.db.patch(restored!._id, { nextAt: PARKED_ROLE_JOB_AT })
  )
  await t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: "sub-1",
    revoked: true,
    reason: "authorization_revoked",
  })
  await drainNewWakes()
  const revoked = await job()
  assert.equal(revoked?.revision, 4)
  await t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: "sub-1",
    revoked: true,
    reason: "authorization_revoked",
  })
  const duplicateRevoke = await job()
  assert.equal(duplicateRevoke?.revision, 4)
})

test("token rotation preserves grant time so delayed deauthorization still revokes the same grant", async () => {
  const t = convexTest(schema, modules)
  const grantedAt = Date.now() - 5000
  const userId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: grantedAt,
      updatedAt: grantedAt,
    })
    await ctx.db.insert("linkedAccounts", {
      userId: id,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: grantedAt,
      updatedAt: grantedAt,
    })
    return id
  })
  await t.mutation(internal.discordConnections.storeTokens, {
    userId,
    discordUserId,
    encryptedTokens: "grant",
    expiresAt: Date.now() + 3600000,
  })
  await t.run(async (ctx) => {
    const row = await ctx.db.query("discordRoleConnections").unique()
    await ctx.db.patch(row!._id, { authorizedAt: grantedAt })
  })
  const current = await t.query(internal.discordConnections.connection, {
    userId,
  })
  await t.mutation(internal.discordConnections.storeTokens, {
    userId,
    discordUserId,
    encryptedTokens: "rotated",
    expiresAt: Date.now() + 3600000,
    expectedRevision: current!.revision,
  })
  const rotated = await t.query(internal.discordConnections.connection, {
    userId,
  })
  assert.equal(rotated?.authorizedAt, grantedAt)
  assert.equal(rotated?.encryptedTokens, "rotated")
  await t.mutation(internal.discordConnections.grantForDiscord, {
    discordUserId,
    authorized: false,
    evidenceAt: grantedAt + 1,
  })
  const revoked = await t.query(internal.discordConnections.connection, {
    userId,
  })
  assert.ok(revoked?.revokedAt)
  await t.mutation(internal.discordConnections.storeTokens, {
    userId,
    discordUserId,
    encryptedTokens: "newer-grant",
    expiresAt: Date.now() + 3600000,
  })
  const newer = await t.query(internal.discordConnections.connection, {
    userId,
  })
  assert.ok((newer?.authorizedAt ?? 0) > grantedAt)
  await t.mutation(internal.discordConnections.grantForDiscord, {
    discordUserId,
    authorized: false,
    evidenceAt: grantedAt + 1,
  })
  const kept = await t.query(internal.discordConnections.connection, {
    userId,
  })
  assert.equal(kept?.revokedAt, undefined)
  assert.equal(kept?.encryptedTokens, "newer-grant")
})

test("consent wakes a matching announcement behind 100 unrelated waiting rows", async () => {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    const targetGuild = await ctx.db.insert("guilds", {
      discordGuildId: "444444444444444444",
      name: "Target",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    for (let i = 0; i < 100; i++) {
      const guildId = await ctx.db.insert("guilds", {
        discordGuildId: String(500000000000000000n + BigInt(i)),
        name: `Other ${i}`,
        createdAt: now,
        updatedAt: now,
      })
      const activationId = await ctx.db.insert("paidCommunityActivations", {
        subscriptionId: `sub_${i}`,
        guildId,
        userId,
        discordUserId,
        purchaserKind: "administrator",
        announce: true,
        displayRole: false,
        paidUntil: now + 3600000,
        revoked: false,
        firstPaidInvoiceId: `inv_${i}`,
        updatedAt: now,
        testMode: false,
      })
      await ctx.db.insert("communityAnnouncementOutbox", {
        activationId,
        key: `other:${i}`,
        state: "waiting",
        updatedAt: now + i,
      })
    }
    const activationId = await ctx.db.insert("paidCommunityActivations", {
      subscriptionId: "sub_target",
      guildId: targetGuild,
      userId,
      discordUserId,
      purchaserKind: "administrator",
      announce: true,
      displayRole: false,
      paidUntil: now + 3600000,
      revoked: false,
      firstPaidInvoiceId: "inv_target",
      updatedAt: now,
      testMode: false,
    })
    const waitingId = await ctx.db.insert("communityAnnouncementOutbox", {
      activationId,
      key: "target",
      state: "waiting",
      updatedAt: now + 1000,
    })
    return { targetGuild, waitingId }
  })
  await t.mutation(internal.communityRecognition.wakeWaiting, {
    guildId: ids.targetGuild,
  })
  const first = await t.run((ctx) => ctx.db.get(ids.waitingId))
  assert.equal(first?.state, "waiting")
  await drain(t, "communityRecognition:wakeWaiting", (args) =>
    t.mutation(
      internal.communityRecognition.wakeWaiting,
      args as { guildId: typeof ids.targetGuild; cursor?: string }
    )
  )
  const woken = await t.run((ctx) => ctx.db.get(ids.waitingId))
  assert.equal(woken?.state, "pending")
  const unrelated = await t.run((ctx) =>
    ctx.db
      .query("communityAnnouncementOutbox")
      .withIndex("by_state", (q) => q.eq("state", "waiting"))
      .take(100)
  )
  assert.equal(unrelated.length, 100)
})
