import assert from "node:assert/strict"
import { test } from "node:test"
import { convexTest } from "convex-test"
import schema from "./schema"
import { internal } from "./_generated/api"

const modules = {
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./discordConnections.ts": () => import("./discordConnections"),
}

async function scheduled(t: ReturnType<typeof convexTest>, name: string) {
  return (
    await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())
  ).filter((job) => job.name.endsWith(name))
}

async function drainReconcile(t: ReturnType<typeof convexTest>) {
  const seen = new Set<string>()
  for (let i = 0; i < 10; i++) {
    const next = (await scheduled(t, "discordConnections:reconcile")).filter(
      (job) => !seen.has(job._id)
    )
    if (!next.length) return
    for (const job of next) {
      seen.add(job._id)
      await t.mutation(
        internal.discordConnections.reconcile,
        (job.args[0] ?? {}) as { cursor?: string }
      )
    }
  }
  throw new Error("Linked Roles recovery pagination did not finish.")
}

async function insertDueConnections(
  t: ReturnType<typeof convexTest>,
  count: number,
  leaseUntil = 0
) {
  const now = Date.now()
  return t.run(async (ctx) => {
    const ids = []
    for (let i = 0; i < count; i++) {
      const userId = await ctx.db.insert("users", {
        clerkUserId: `user_${i}`,
        email: `user_${i}@example.com`,
        role: "user",
        createdAt: now,
        updatedAt: now,
      })
      ids.push(
        await ctx.db.insert("discordRoleConnections", {
          userId,
          discordUserId: String(100000000000000000n + BigInt(i)),
          encryptedTokens: "fixture",
          expiresAt: now + 3600000,
          revision: 1,
          leaseUntil,
          updatedAt: 0,
        })
      )
    }
    return ids
  })
}

test("recovery pages 101 due connections once and ignores idle or leased rows", async () => {
  const t = convexTest(schema, modules)
  const due = await insertDueConnections(t, 101)
  const leased = await insertDueConnections(t, 1, Date.now() + 60000)
  const idleUser = await t.run(async (ctx) => {
    const now = Date.now()
    const userId = await ctx.db.insert("users", {
      clerkUserId: "idle",
      email: "idle@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordRoleConnections", {
      userId,
      discordUserId: "300000000000000000",
      encryptedTokens: "fixture",
      expiresAt: now + 3600000,
      revision: 1,
      publishedMetadata: "{}",
      leaseUntil: 0,
      updatedAt: now,
    })
    return userId
  })
  await t.mutation(internal.discordConnections.reconcile, {})
  await drainReconcile(t)
  const publishes = await scheduled(t, "communityActions:publishLinkedRoles")
  assert.equal(publishes.length, 101)
  const queued = await t.run((ctx) =>
    Promise.all(due.map((id) => ctx.db.get(id)))
  )
  assert.ok(queued.every((row) => (row?.leaseUntil ?? 0) < 0))
  assert.ok(queued.every((row) => row?.updatedAt === 0))
  const leasedRow = await t.run((ctx) => ctx.db.get(leased[0]!))
  assert.ok((leasedRow?.leaseUntil ?? 0) > Date.now())
  const idle = await t.run((ctx) =>
    ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", idleUser))
      .unique()
  )
  assert.equal(idle?.leaseUntil, 0)
  await t.mutation(internal.discordConnections.reconcile, {})
  await drainReconcile(t)
  assert.equal(
    (await scheduled(t, "communityActions:publishLinkedRoles")).length,
    101
  )
})

test("transient publication failure stays due and a later sweep can queue it again", async () => {
  const t = convexTest(schema, modules)
  const [id] = await insertDueConnections(t, 1)
  await t.mutation(internal.discordConnections.reconcile, {})
  await drainReconcile(t)
  const queued = await t.run((ctx) => ctx.db.get(id!))
  assert.ok((queued?.leaseUntil ?? 0) < 0)
  const leased = await t.mutation(internal.discordConnections.lease, {
    userId: queued!.userId,
    expectedRevision: 1,
  })
  assert.ok(leased)
  await t.mutation(internal.discordConnections.release, {
    userId: queued!.userId,
    revision: 1,
  })
  const failed = await t.run((ctx) => ctx.db.get(id!))
  assert.equal(failed?.leaseUntil, 0)
  assert.equal(failed?.updatedAt, 0)
  const before = (await scheduled(t, "communityActions:publishLinkedRoles"))
    .length
  await t.mutation(internal.discordConnections.reconcile, {})
  await drainReconcile(t)
  assert.equal(
    (await scheduled(t, "communityActions:publishLinkedRoles")).length,
    before + 1
  )
})

test("idle recovery does not enqueue healthy publications", async () => {
  const t = convexTest(schema, modules)
  await t.run(async (ctx) => {
    const now = Date.now()
    const userId = await ctx.db.insert("users", {
      clerkUserId: "healthy",
      email: "healthy@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordRoleConnections", {
      userId,
      discordUserId: "400000000000000000",
      encryptedTokens: "fixture",
      expiresAt: now + 3600000,
      revision: 1,
      publishedMetadata: "{}",
      leaseUntil: 0,
      updatedAt: now - 7200000,
    })
  })
  await t.mutation(internal.discordConnections.reconcile, {})
  await drainReconcile(t)
  await t.mutation(internal.discordConnections.reconcile, {})
  await drainReconcile(t)
  assert.equal(
    (await scheduled(t, "communityActions:publishLinkedRoles")).length,
    0
  )
})

test("Linked Roles grant events queue publication without treating user-install as the grant", async () => {
  const t = convexTest(schema, modules)
  const userId = await t.run(async (ctx) => {
    const now = Date.now()
    const id = await ctx.db.insert("users", {
      clerkUserId: "grant",
      email: "grant@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId: id,
      provider: "discord",
      providerAccountId: "500000000000000000",
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordRoleConnections", {
      userId: id,
      discordUserId: "500000000000000000",
      encryptedTokens: "fixture",
      expiresAt: now + 3600000,
      revision: 1,
      publishedMetadata: "{}",
      leaseUntil: 0,
      updatedAt: now,
    })
    return id
  })
  await t.mutation(internal.discordConnections.grantForDiscord, {
    discordUserId: "500000000000000000",
    authorized: true,
  })
  const pending = await t.run((ctx) =>
    ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique()
  )
  assert.equal(pending?.updatedAt, 0)
  assert.equal(pending?.revokedAt, undefined)
  assert.equal(
    (await scheduled(t, "communityActions:publishLinkedRoles")).length,
    1
  )
  await t.mutation(internal.discordConnections.grantForDiscord, {
    discordUserId: "500000000000000000",
    authorized: true,
  })
  assert.equal(
    (await scheduled(t, "communityActions:publishLinkedRoles")).length,
    1
  )
  const grantedAt = Date.now()
  await t.mutation(internal.discordConnections.grantForDiscord, {
    discordUserId: "500000000000000000",
    authorized: true,
    evidenceAt: grantedAt,
  })
  await t.mutation(internal.discordConnections.grantForDiscord, {
    discordUserId: "500000000000000000",
    authorized: false,
    evidenceAt: grantedAt - 1,
  })
  const kept = await t.run((ctx) =>
    ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique()
  )
  assert.equal(kept?.revokedAt, undefined)
  await t.mutation(internal.discordConnections.grantForDiscord, {
    discordUserId: "500000000000000000",
    authorized: false,
    evidenceAt: grantedAt + 1,
  })
  const revoked = await t.run((ctx) =>
    ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique()
  )
  assert.ok(revoked?.revokedAt)
  await t.mutation(internal.discordConnections.reconcile, {})
  assert.equal(
    (await scheduled(t, "communityActions:publishLinkedRoles")).length,
    1
  )
})

test("rollout marks legacy unpublished rows pending and leaves healthy publications idle", async () => {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const now = Date.now()
    const unpublishedUser = await ctx.db.insert("users", {
      clerkUserId: "legacy-unpublished",
      email: "legacy-unpublished@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    const healthyUser = await ctx.db.insert("users", {
      clerkUserId: "legacy-healthy",
      email: "legacy-healthy@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    return {
      unpublished: await ctx.db.insert("discordRoleConnections", {
        userId: unpublishedUser,
        discordUserId: "600000000000000000",
        encryptedTokens: "fixture",
        expiresAt: now + 3600000,
        revision: 1,
        leaseUntil: 0,
        updatedAt: now,
      }),
      healthy: await ctx.db.insert("discordRoleConnections", {
        userId: healthyUser,
        discordUserId: "700000000000000000",
        encryptedTokens: "fixture",
        expiresAt: now + 3600000,
        revision: 1,
        publishedMetadata: "{}",
        leaseUntil: 0,
        updatedAt: now - 7200000,
      }),
    }
  })
  await t.mutation(internal.discordConnections.reconcile, {})
  await drainReconcile(t)
  const unpublished = await t.run((ctx) => ctx.db.get(ids.unpublished))
  const healthy = await t.run((ctx) => ctx.db.get(ids.healthy))
  assert.equal(unpublished?.updatedAt, 0)
  assert.ok((unpublished?.leaseUntil ?? 0) < 0)
  assert.equal(healthy?.updatedAt !== 0, true)
  assert.equal(healthy?.leaseUntil, 0)
  assert.equal(
    (await scheduled(t, "communityActions:publishLinkedRoles")).length,
    1
  )
  await t.mutation(internal.discordConnections.reconcile, {})
  await drainReconcile(t)
  assert.equal(
    (await scheduled(t, "communityActions:publishLinkedRoles")).length,
    1
  )
  const healthyAgain = await t.run((ctx) => ctx.db.get(ids.healthy))
  assert.equal(healthyAgain?.leaseUntil, 0)
})
