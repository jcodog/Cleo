import assert from "node:assert/strict"
import { test } from "node:test"
import { convexTest } from "convex-test"
import schema from "./schema"
import { internal } from "./_generated/api"

process.env.CLEO_OFFICIAL_GUILD_ID = "999999999999999999"
process.env.CLEO_COMMUNITY_ROLES_ENABLED = "true"

const modules = {
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./communityRoles.ts": () => import("./communityRoles"),
}

const PARKED_ROLE_JOB_AT = Number.MAX_SAFE_INTEGER
const ownerId = "111111111111111111"
const managerId = "222222222222222222"
const strangerId = "333333333333333333"
const guildA = "444444444444444444"
const guildB = "555555555555555555"

async function fixture() {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "owner",
      email: "owner@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    const managerUserId = await ctx.db.insert("users", {
      clerkUserId: "manager",
      email: "manager@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    const accountId = await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: ownerId,
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId: managerUserId,
      provider: "discord",
      providerAccountId: managerId,
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    const firstGuild = await ctx.db.insert("guilds", {
      discordGuildId: guildA,
      name: "Alpha",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    const secondGuild = await ctx.db.insert("guilds", {
      discordGuildId: guildB,
      name: "Beta",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId: ownerId,
      guildId: firstGuild,
      discordGuildId: guildA,
      isOwner: true,
      permissions: "8",
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId: ownerId,
      guildId: secondGuild,
      discordGuildId: guildB,
      isOwner: false,
      permissions: "8",
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildMemberships", {
      userId: managerUserId,
      discordUserId: managerId,
      guildId: firstGuild,
      discordGuildId: guildA,
      isOwner: false,
      permissions: "8",
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildRefreshes", {
      discordUserId: ownerId,
      userId,
      linkedAccountId: accountId,
      revision: 1,
      startedAt: now,
      state: "complete",
      phase: "incoming",
      offset: 0,
      guilds: [
        { id: guildA, owner: true, permissions: "8" },
        { id: guildB, owner: false, permissions: "8" },
      ],
      reconciliation: false,
    })
    await ctx.db.insert("communityRoleJobs", {
      discordUserId: ownerId,
      revision: 3,
      leaseUntil: 0,
      attempts: 5,
      nextAt: PARKED_ROLE_JOB_AT,
    })
    await ctx.db.insert("discordRoleConnections", {
      userId,
      discordUserId: ownerId,
      encryptedTokens: "fixture",
      expiresAt: now + 3600000,
      revision: 1,
      updatedAt: now,
    })
    return { userId, firstGuild, secondGuild }
  })
  return { t, ...ids }
}

test("guild permission invalidation stays on the named guild and wakes a parked job", async () => {
  const f = await fixture()
  await f.t.mutation(internal.communityRoles.enqueue, {
    guildId: guildA,
    discordUserId: ownerId,
  })
  const memberships = await f.t.run((ctx) =>
    ctx.db.query("discordGuildMemberships").collect()
  )
  const alpha = memberships.find(
    (row) => row.discordUserId === ownerId && row.guildId === f.firstGuild
  )
  const beta = memberships.find(
    (row) => row.discordUserId === ownerId && row.guildId === f.secondGuild
  )
  const manager = memberships.find((row) => row.discordUserId === managerId)
  assert.equal(alpha?.canManage, true)
  assert.equal(beta?.canManage, true)
  assert.equal(manager?.canManage, true)
  const refresh = await f.t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.deepEqual(
    refresh?.guilds.map((guild) => guild.id),
    [guildA, guildB]
  )
  assert.equal(refresh?.state, "complete")
  assert.ok((refresh?.invalidatedAt ?? 0) > 0)
  assert.equal(refresh?.offset, 0)
  const job = await f.t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", ownerId))
      .unique()
  )
  assert.equal(job?.revision, 4)
  assert.ok((job?.nextAt ?? PARKED_ROLE_JOB_AT) < PARKED_ROLE_JOB_AT)
  await f.t.mutation(internal.communityRoles.enqueue, {
    guildId: guildA,
    discordUserId: ownerId,
  })
  const duplicate = await f.t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", ownerId))
      .unique()
  )
  assert.equal(duplicate?.revision, 4)
})

test("a supplied user without membership in that guild does not reduce other guilds", async () => {
  const f = await fixture()
  await f.t.mutation(internal.communityRoles.enqueue, {
    guildId: guildA,
    discordUserId: strangerId,
  })
  const memberships = await f.t.run((ctx) =>
    ctx.db.query("discordGuildMemberships").collect()
  )
  assert.ok(memberships.every((row) => row.canManage === true))
  const job = await f.t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", strangerId))
      .unique()
  )
  assert.equal(job?.revision, 1)
})

test("guild-only invalidation reduces that guild's members and wakes a missing refresh", async () => {
  const f = await fixture()
  await f.t.run(async (ctx) => {
    const refresh = await ctx.db.query("discordGuildRefreshes").unique()
    if (refresh) await ctx.db.delete(refresh._id)
  })
  await f.t.mutation(internal.communityRoles.enqueue, { guildId: guildA })
  const memberships = await f.t.run((ctx) =>
    ctx.db.query("discordGuildMemberships").collect()
  )
  assert.equal(
    memberships.find(
      (row) => row.discordUserId === ownerId && row.guildId === f.firstGuild
    )?.canManage,
    true
  )
  assert.equal(
    memberships.find((row) => row.discordUserId === managerId)?.canManage,
    true
  )
  assert.equal(
    memberships.find(
      (row) => row.discordUserId === ownerId && row.guildId === f.secondGuild
    )?.canManage,
    true
  )
  const ownerJob = await f.t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", ownerId))
      .unique()
  )
  const managerJob = await f.t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", managerId))
      .unique()
  )
  assert.ok(ownerJob)
  assert.ok(managerJob)
  const ownerRefresh = await f.t.run((ctx) =>
    ctx.db
      .query("discordGuildRefreshes")
      .withIndex("by_discord_user", (q) => q.eq("discordUserId", ownerId))
      .unique()
  )
  const managerRefresh = await f.t.run((ctx) =>
    ctx.db
      .query("discordGuildRefreshes")
      .withIndex("by_discord_user", (q) => q.eq("discordUserId", managerId))
      .unique()
  )
  assert.ok((ownerRefresh?.invalidatedAt ?? 0) > 0)
  assert.ok((managerRefresh?.invalidatedAt ?? 0) > 0)
})

test("pending refresh keeps its guild snapshot and offset during invalidation", async () => {
  const f = await fixture()
  await f.t.run(async (ctx) => {
    const refresh = await ctx.db.query("discordGuildRefreshes").unique()
    if (!refresh) throw new Error("missing refresh")
    await ctx.db.patch(refresh._id, {
      state: "pending",
      phase: "incoming",
      offset: 50,
    })
  })
  await f.t.mutation(internal.communityRoles.enqueue, {
    guildId: guildA,
    discordUserId: ownerId,
  })
  const refresh = await f.t.run((ctx) =>
    ctx.db.query("discordGuildRefreshes").unique()
  )
  assert.equal(refresh?.state, "pending")
  assert.equal(refresh?.offset, 50)
  assert.deepEqual(
    refresh?.guilds.map((guild) => guild.id),
    [guildA, guildB]
  )
  assert.ok((refresh?.invalidatedAt ?? 0) > 0)
})

test("an elapsed recovery deadline stays due after a successful settlement", async () => {
  const f = await fixture()
  const now = Date.now()
  await f.t.run(async (ctx) => {
    const job = await ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", ownerId))
      .unique()
    if (!job) throw new Error("missing job")
    await ctx.db.patch(job._id, {
      worker: "owner-shard",
      leaseUntil: now + 60000,
      attemptedRevision: job.revision,
      recoverAt: now - 1,
      nextAt: now + 60000,
    })
  })
  const job = await f.t.run((ctx) =>
    ctx.db
      .query("communityRoleJobs")
      .withIndex("by_user", (q) => q.eq("discordUserId", ownerId))
      .unique()
  )
  await f.t.mutation(internal.communityRoles.settle, {
    id: job!._id,
    worker: "owner-shard",
    revision: job!.revision,
    success: true,
  })
  const settled = await f.t.run((ctx) => ctx.db.get(job!._id))
  assert.ok((settled?.nextAt ?? Number.MAX_SAFE_INTEGER) <= Date.now())
})

test("an unknown guild is a no-op", async () => {
  const f = await fixture()
  await f.t.mutation(internal.communityRoles.enqueue, {
    guildId: "666666666666666666",
    discordUserId: ownerId,
  })
  const memberships = await f.t.run((ctx) =>
    ctx.db.query("discordGuildMemberships").collect()
  )
  assert.ok(memberships.every((row) => row.canManage === true))
})
