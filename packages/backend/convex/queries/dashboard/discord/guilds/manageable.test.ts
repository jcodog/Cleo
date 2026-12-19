import assert from "node:assert/strict"
import { test } from "node:test"

import { convexTest } from "convex-test"

import { api } from "../../../../_generated/api"
import schema from "../../../../schema"

const modules = {
  "./queries/dashboard/discord/guilds/systemLogs.ts": () =>
    import("./systemLogs"),
  "./queries/dashboard/discord/guilds/auditEvents.ts": () =>
    import("./auditEvents"),
  "./queries/dashboard/discord/guilds/directory.ts": () =>
    import("./directory"),
  "./_generated/server.js": () => import("../../../../_generated/server.js"),
  "./mutations/dashboard/discord/guilds/markOpened.ts": () =>
    import("../../../../mutations/dashboard/discord/guilds/markOpened"),
  "./queries/dashboard/discord/guilds/manageable.ts": () =>
    import("./manageable"),
}

async function setupManagers(now: number) {
  const convex = convexTest({ schema, modules })
  const firstClerkUserId = "clerk_first_manager"
  const secondClerkUserId = "clerk_second_manager"

  const { firstMembershipId, guildId, secondMembershipId } = await convex.run(
    async (ctx) => {
      const guildId = await ctx.db.insert("guilds", {
        discordGuildId: "123456789012345678",
        name: "Shared guild",
        botJoinedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      const firstUserId = await ctx.db.insert("users", {
        clerkUserId: firstClerkUserId,
        email: "first@example.com",
        role: "user",
        createdAt: now,
        updatedAt: now,
      })
      const secondUserId = await ctx.db.insert("users", {
        clerkUserId: secondClerkUserId,
        email: "second@example.com",
        role: "user",
        createdAt: now,
        updatedAt: now,
      })
      for (const [userId, providerAccountId] of [
        [firstUserId, "223456789012345678"],
        [secondUserId, "323456789012345678"],
      ] as const)
        await ctx.db.insert("linkedAccounts", {
          userId,
          provider: "discord",
          providerAccountId,
          scopes: [],
          createdAt: now,
          updatedAt: now,
        })
      const firstMembershipId = await ctx.db.insert("discordGuildMemberships", {
        guildId,
        userId: firstUserId,
        discordUserId: "223456789012345678",
        canManage: true,
        managementVerifiedAt: now,
        lastOpenedAt: 100,
        createdAt: now,
        updatedAt: now,
      })
      const secondMembershipId = await ctx.db.insert(
        "discordGuildMemberships",
        {
          guildId,
          userId: secondUserId,
          discordUserId: "323456789012345678",
          canManage: true,
          managementVerifiedAt: now,
          lastOpenedAt: 200,
          createdAt: now,
          updatedAt: now,
        }
      )

      return { firstMembershipId, guildId, secondMembershipId }
    }
  )

  return {
    convex,
    firstClerkUserId,
    secondClerkUserId,
    firstMembershipId,
    secondMembershipId,
    guildId,
  }
}

test("guild recency belongs to each manager's verified membership", async (t) => {
  const now = Date.now()
  let clock = now
  t.mock.method(Date, "now", () => clock)
  const {
    convex,
    firstClerkUserId,
    secondClerkUserId,
    firstMembershipId,
    secondMembershipId,
    guildId,
  } = await setupManagers(now)
  const firstGuilds = await convex
    .withIdentity({ subject: firstClerkUserId })
    .query(api.queries.dashboard.discord.guilds.manageable.list, {})
  const secondGuilds = await convex
    .withIdentity({ subject: secondClerkUserId })
    .query(api.queries.dashboard.discord.guilds.manageable.list, {})

  const directory = await convex
    .withIdentity({ subject: firstClerkUserId })
    .query(api.queries.dashboard.discord.guilds.directory.list, {})
  assert.equal(directory.status, "ready")
  assert.equal(directory.completeUntil, undefined)
  assert.equal(directory.clerkUserId, firstClerkUserId)
  assert.equal(directory.guilds[0]?.lastOpenedAt, 100)
  assert.equal(directory.guilds[0]?.verified, true)

  assert.equal(firstGuilds[0]?.lastOpenedAt, 100)
  assert.equal(secondGuilds[0]?.lastOpenedAt, 200)

  clock = now + 300
  await convex
    .withIdentity({ subject: firstClerkUserId })
    .mutation(api.mutations.dashboard.discord.guilds.markOpened.markOpened, {
      guildId,
    })

  const stored = await convex.run(async (ctx) => ({
    firstMembership: await ctx.db.get(firstMembershipId),
    guild: await ctx.db.get(guildId),
    secondMembership: await ctx.db.get(secondMembershipId),
  }))

  assert.equal(stored.firstMembership?.lastOpenedAt, now + 300)
  assert.equal(stored.secondMembership?.lastOpenedAt, 200)
  assert.equal(stored.guild?.lastOpenedAt, undefined)
})

test("overview returns the newest five dashboard events and logs retain the full deduplicated page", async () => {
  const now = Date.now()
  const { convex, firstClerkUserId, guildId } = await setupManagers(now)
  const discordGuildId = "123456789012345678"
  const expected = await convex.run(async (ctx) => {
    const ids = []
    for (let i = 0; i < 52; i++) {
      await ctx.db.insert("guildAuditEvents", {
        guildId,
        discordGuildId,
        source: i === 51 ? "bot-action" : "dashboard",
        eventType: "edit",
        summary: String(i),
        createdAt: now,
        occurredAt: now + i,
      })
      ids.push(
        await ctx.db.insert("errorLogs", {
          ...(i % 3 === 0 ? {} : { guildId }),
          ...(i % 3 === 1 ? {} : { discordGuildId }),
          // 32 backend rows per index, including 16 present in both.
          source: i < 48 ? "backend" : "dashboard",
          level: "error",
          message: "private",
          createdAt: now + i,
        })
      )
    }
    return ids.reverse().slice(0, 25)
  })
  const manager = convex.withIdentity({ subject: firstClerkUserId })
  const { auditEvents, systemLogs } = api.queries.dashboard.discord.guilds
  const args = { discordGuildId, source: "dashboard" } as const
  const recent = await manager.query(auditEvents.list, { ...args, limit: 5 })
  const full = await manager.query(auditEvents.list, args)
  const logs = await manager.query(systemLogs.list, { discordGuildId })
  assert.ok(
    recent.status === "ready" &&
      full.status === "ready" &&
      logs.status === "ready"
  )
  assert.equal(full.events.length, 50)
  assert.deepEqual(recent.events, full.events.slice(0, 5))
  assert.equal(recent.events[0]?.summary, "50")
  assert.deepEqual(
    logs.logs.map((log) => log.logId),
    expected
  )
  assert.deepEqual(
    await convex.query(auditEvents.list, { ...args, limit: 5 }),
    { status: "forbidden" }
  )
})

test("only a fresh complete directory confirms absence", async (t) => {
  const now = Date.now()
  let clock = now
  t.mock.method(Date, "now", () => clock)
  const { convex, firstClerkUserId, firstMembershipId } =
    await setupManagers(now)
  const manager = convex.withIdentity({ subject: firstClerkUserId })
  const list = () =>
    manager.query(api.queries.dashboard.discord.guilds.directory.list, {})
  assert.equal((await list()).completeUntil, undefined)
  await convex.run(async (ctx) => {
    const account = await ctx.db.query("linkedAccounts").first()
    assert.ok(account)
    await ctx.db.insert("discordGuildRefreshes", {
      userId: account.userId,
      discordUserId: account.providerAccountId,
      linkedAccountId: account._id,
      revision: 1,
      startedAt: now,
      state: "complete",
      phase: "incoming",
      offset: 0,
      guilds: [],
      reconciliation: false,
    })
    await ctx.db.patch(firstMembershipId, { canManage: false, revokedAt: now })
  })
  const directory = await list()
  assert.deepEqual(directory.guilds, [])
  assert.equal(directory.completeUntil, now + 300000)
  clock += 300000
  assert.equal((await list()).completeUntil, undefined)
})
