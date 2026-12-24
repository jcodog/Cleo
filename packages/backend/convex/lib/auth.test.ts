import assert from "node:assert/strict"
import { test } from "node:test"
import { ConvexError } from "convex/values"
import { convexTest, type TestConvex } from "convex-test"

import type { Id } from "../_generated/dataModel"
import schema from "../schema"
import {
  requireAdmin,
  requireConfigurableDiscordGuild,
  requireCurrentUser,
  requireDiscordGuildManager,
  requireStaff,
} from "./auth"

type Role = "user" | "staff" | "admin" | "superadmin"
const modules = {
  "./_generated/server.js": () => import("../_generated/server.js"),
}

test("current-user authorization rejects unauthenticated and disabled users", async () => {
  const t = convexTest({ schema, modules })

  await assertConvexError(
    t.run(async (ctx) => await requireCurrentUser(ctx)),
    "UNAUTHORIZED"
  )
  await assertConvexError(
    t
      .withIdentity({ subject: "missing-user" })
      .run(async (ctx) => await requireCurrentUser(ctx)),
    "UNAUTHORIZED"
  )

  await seedUser(t, "disabled-user", "user", "disabled")
  await assertConvexError(
    t
      .withIdentity({ subject: "disabled-user" })
      .run(async (ctx) => await requireCurrentUser(ctx)),
    "USER_DISABLED"
  )
})

test("staff and admin authorization enforce the role hierarchy", async () => {
  const t = convexTest({ schema, modules })
  const roles: Role[] = ["user", "staff", "admin", "superadmin"]

  for (const role of roles) {
    await seedUser(t, `role-${role}`, role)
  }

  for (const role of roles) {
    const asRole = t.withIdentity({ subject: `role-${role}` })

    if (role === "user") {
      await assertConvexError(
        asRole.run(async (ctx) => await requireStaff(ctx)),
        "FORBIDDEN"
      )
    } else {
      const user = await asRole.run(async (ctx) => await requireStaff(ctx))
      assert.equal(user.role, role)
    }

    if (role === "admin" || role === "superadmin") {
      const user = await asRole.run(async (ctx) => await requireAdmin(ctx))
      assert.equal(user.role, role)
    } else {
      await assertConvexError(
        asRole.run(async (ctx) => await requireAdmin(ctx)),
        "FORBIDDEN"
      )
    }
  }
})

test("guild management accepts only a current direct verified membership", async () => {
  const t = convexTest({ schema, modules })
  const userId = await seedUser(t, "direct-manager", "user")
  const asManager = t.withIdentity({ subject: "direct-manager" })
  await seedDiscordAccount(t, userId, "discord-direct-valid")

  const validGuildId = await seedGuild(t, "direct-valid")
  const validMembershipId = await seedMembership(t, {
    guildId: validGuildId,
    userId,
    discordUserId: "discord-direct-valid",
    canManage: true,
    managementVerifiedAt: Date.now(),
  })
  const valid = await asManager.run(
    async (ctx) => await requireDiscordGuildManager(ctx, validGuildId)
  )
  assert.equal(valid._id, validMembershipId)

  const refreshId = await t.run(async (ctx) => {
    const account = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", userId).eq("provider", "discord")
      )
      .unique()
    assert.ok(account)
    return ctx.db.insert("discordGuildRefreshes", {
      discordUserId: "discord-direct-valid",
      userId,
      linkedAccountId: account._id,
      revision: 1,
      startedAt: Date.now(),
      state: "complete",
      phase: "incoming",
      offset: 0,
      guilds: [],
      reconciliation: false,
      invalidatedAt: Date.now(),
    })
  })
  await assertConvexError(
    asManager.run(
      async (ctx) => await requireDiscordGuildManager(ctx, validGuildId)
    ),
    "FORBIDDEN"
  )
  const retained = await t.run((ctx) => ctx.db.get(validMembershipId))
  assert.equal(retained?.canManage, true)
  await t.run((ctx) =>
    ctx.db.patch(refreshId, {
      startedAt: Date.now(),
      invalidatedAt: Date.now() - 1000,
      state: "complete",
    })
  )
  const stillManaged = await asManager.run(
    async (ctx) => await requireDiscordGuildManager(ctx, validGuildId)
  )
  assert.equal(stillManaged._id, validMembershipId)
  await t.run((ctx) => ctx.db.delete(refreshId))

  const rejectedMemberships = [
    {
      suffix: "cannot-manage",
      canManage: false,
      managementVerifiedAt: Date.now(),
    },
    { suffix: "unverified", canManage: true },
    {
      suffix: "revoked",
      canManage: true,
      managementVerifiedAt: Date.now(),
      revokedAt: 2,
    },
  ]

  for (const { suffix, ...membership } of rejectedMemberships) {
    const guildId = await seedGuild(t, suffix)
    await seedMembership(t, {
      guildId,
      userId,
      discordUserId: "discord-direct-valid",
      ...membership,
    })
    await assertConvexError(
      asManager.run(
        async (ctx) => await requireDiscordGuildManager(ctx, guildId)
      ),
      "FORBIDDEN"
    )
  }
})

test("guild management falls back through a linked Discord account", async () => {
  const t = convexTest({ schema, modules })
  const missingDiscordUserId = await seedUser(t, "no-discord", "user")
  const missingDiscordGuildId = await seedGuild(t, "no-discord")
  await t.run(async (ctx) => {
    await ctx.db.insert("linkedAccounts", {
      userId: missingDiscordUserId,
      provider: "kick",
      providerAccountId: "kick-user",
      scopes: [],
      createdAt: 1,
      updatedAt: 1,
    })
  })
  await assertConvexError(
    t
      .withIdentity({ subject: "no-discord" })
      .run(
        async (ctx) =>
          await requireDiscordGuildManager(ctx, missingDiscordGuildId)
      ),
    "FORBIDDEN"
  )

  const linkedUserId = await seedUser(t, "linked-manager", "user")
  await seedDiscordAccount(t, linkedUserId, "discord-linked")
  const deniedGuildId = await seedGuild(t, "linked-denied")
  await seedMembership(t, {
    guildId: deniedGuildId,
    discordUserId: "discord-linked",
    canManage: false,
    managementVerifiedAt: Date.now(),
  })
  const asLinkedManager = t.withIdentity({ subject: "linked-manager" })
  await assertConvexError(
    asLinkedManager.run(
      async (ctx) => await requireDiscordGuildManager(ctx, deniedGuildId)
    ),
    "FORBIDDEN"
  )

  const allowedGuildId = await seedGuild(t, "linked-allowed")
  const membershipId = await seedMembership(t, {
    guildId: allowedGuildId,
    discordUserId: "discord-linked",
    canManage: true,
    managementVerifiedAt: Date.now(),
  })
  const membership = await asLinkedManager.run(
    async (ctx) => await requireDiscordGuildManager(ctx, allowedGuildId)
  )
  assert.equal(membership._id, membershipId)
})

test("bot departure is disclosed only to a guild manager", async () => {
  const t = convexTest({ schema, modules })
  const managerId = await seedUser(t, "departed-manager", "user")
  const strangerId = await seedUser(t, "departed-stranger", "user")
  await seedUser(t, "departed-unlinked", "user")
  await seedDiscordAccount(t, managerId, "discord-departed-manager")
  await seedDiscordAccount(t, strangerId, "discord-departed-stranger")
  const guildId = await t.run((ctx) =>
    ctx.db.insert("guilds", {
      discordGuildId: "guild-departed",
      name: "Departed",
      botLeftAt: 10,
      createdAt: 1,
      updatedAt: 10,
    })
  )
  await seedMembership(t, {
    guildId,
    userId: managerId,
    discordUserId: "discord-departed-manager",
    canManage: true,
    managementVerifiedAt: 1,
  })
  await seedMembership(t, {
    guildId,
    userId: strangerId,
    discordUserId: "discord-departed-stranger",
    canManage: false,
    managementVerifiedAt: 1,
  })
  await assertConvexError(
    t
      .withIdentity({ subject: "departed-stranger" })
      .run((ctx) => requireConfigurableDiscordGuild(ctx, "guild-departed")),
    "FORBIDDEN"
  )
  await assertConvexError(
    t
      .withIdentity({ subject: "departed-unlinked" })
      .run((ctx) => requireConfigurableDiscordGuild(ctx, "guild-departed")),
    "FORBIDDEN"
  )
  await assert.rejects(
    t
      .withIdentity({ subject: "departed-manager" })
      .run((ctx) => requireConfigurableDiscordGuild(ctx, "guild-departed")),
    (error: unknown) => {
      assert.ok(error instanceof ConvexError)
      assert.equal(error.data.code, "BOT_LEFT")
      return true
    }
  )
})

test("relinking Discord requires membership evidence from the current account link", async () => {
  const t = convexTest({ schema, modules })
  const userId = await seedUser(t, "relinked-manager", "user")
  const guildId = await seedGuild(t, "relinked")
  const now = Date.now()
  const membershipId = await seedMembership(t, {
    guildId,
    userId,
    discordUserId: "discord-relinked",
    canManage: true,
    managementVerifiedAt: now - 1000,
  })
  await t.run((ctx) =>
    ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: "discord-relinked",
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
  )
  const manager = t.withIdentity({ subject: "relinked-manager" })
  await assertConvexError(
    manager.run((ctx) => requireDiscordGuildManager(ctx, guildId)),
    "FORBIDDEN"
  )
  await t.run((ctx) =>
    ctx.db.patch(membershipId, { managementVerifiedAt: now })
  )
  assert.equal(
    (await manager.run((ctx) => requireDiscordGuildManager(ctx, guildId)))._id,
    membershipId
  )
})

async function assertConvexError(
  promise: Promise<unknown>,
  code: "UNAUTHORIZED" | "USER_DISABLED" | "FORBIDDEN" | "BOT_LEFT"
) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ConvexError)
    assert.equal(error.data.code, code)
    return true
  })
}

async function seedUser(
  t: TestConvex<typeof schema>,
  clerkUserId: string,
  role: Role,
  status: "active" | "disabled" = "active"
) {
  return await t.run(
    async (ctx) =>
      await ctx.db.insert("users", {
        clerkUserId,
        email: `${clerkUserId}@example.com`,
        role,
        status,
        createdAt: 1,
        updatedAt: 1,
      })
  )
}

async function seedGuild(t: TestConvex<typeof schema>, suffix: string) {
  return await t.run(
    async (ctx) =>
      await ctx.db.insert("guilds", {
        discordGuildId: `guild-${suffix}`,
        name: `Guild ${suffix}`,
        createdAt: 1,
        updatedAt: 1,
      })
  )
}

async function seedDiscordAccount(
  t: TestConvex<typeof schema>,
  userId: Id<"users">,
  providerAccountId: string
) {
  await t.run(async (ctx) => {
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId,
      scopes: [],
      createdAt: 1,
      updatedAt: 1,
    })
  })
}

async function seedMembership(
  t: TestConvex<typeof schema>,
  membership: {
    guildId: Id<"guilds">
    userId?: Id<"users">
    discordUserId: string
    canManage: boolean
    managementVerifiedAt?: number
    revokedAt?: number
  }
) {
  return await t.run(
    async (ctx) =>
      await ctx.db.insert("discordGuildMemberships", {
        ...membership,
        createdAt: 1,
        updatedAt: 1,
      })
  )
}
