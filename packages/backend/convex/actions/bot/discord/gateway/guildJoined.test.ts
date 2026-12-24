import assert from "node:assert/strict"
import { test } from "node:test"

import { convexTest } from "convex-test"

import { api } from "../../../../_generated/api"
import schema from "../../../../schema"

process.env.DISCORD_BOT_CONVEX_SECRET = "test-bot-secret"

const modules = {
  "./_generated/server.js": () => import("../../../../_generated/server.js"),

  "./actions/bot/discord/gateway/syncReady.ts": () => import("./syncReady"),
  "./mutations/bot/discord/guilds/syncReadyBatch.ts": () =>
    import("../../../../mutations/bot/discord/guilds/syncReadyBatch"),
  "./actions/bot/discord/gateway/guildJoined.ts": () => import("./guildJoined"),

  "./mutations/bot/discord/guilds/upsertFromGateway.ts": () =>
    import("../../../../mutations/bot/discord/guilds/upsertFromGateway"),

  "./mutations/bot/discord/guildConfigs/ensure.ts": () =>
    import("../../../../mutations/bot/discord/guildConfigs/ensure"),

  "./mutations/dashboard/discord/installSessions/upsert.ts": () =>
    import("../../../../mutations/dashboard/discord/installSessions/upsert"),
  "./communityRoles.ts": () => import("../../../../communityRoles"),
  "./communityActions.ts": () => import("../../../../communityActions"),
  "./discordConnections.ts": () => import("../../../../discordConnections"),
}

const discordGuildId = "123456789012345678"

test("guildJoined validates the bot secret, creates guild config, and marks an active install session as bot joined", () =>
  checkGuildJoin(false))

test("guildJoined finishes installation after newer READY metadata", () =>
  checkGuildJoin(true))

async function checkGuildJoin(readyFirst: boolean) {
  const t = convexTest({ schema, modules })

  const installSessionId = await t.run(async (ctx) => {
    const now = Date.now()

    const userId = await ctx.db.insert("users", {
      clerkUserId: "clerk_test_user",
      email: "test@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })

    return await ctx.db.insert("discordGuildInstallSessions", {
      userId,
      discordUserId: "223456789012345678",
      discordGuildId,
      status: "pending",
      oauthState: "test-oauth-state",
      createdAt: now,
      updatedAt: now,
      expiresAt: now + 30 * 60 * 1000,
    })
  })

  const input = {
    guild: {
      discordGuildId,
      name: "Cleo HQ",
      memberCount: 42,
    },
    syncedAt: 2_000,
  }

  await assert.rejects(
    t.action(api.actions.bot.discord.gateway.guildJoined.sync, {
      secret: "wrong",
      ...input,
    })
  )

  if (readyFirst) {
    await t.action(api.actions.bot.discord.gateway.syncReady.sync, {
      secret: "test-bot-secret",
      guilds: [{ ...input.guild, name: "Newer name", botJoinedAt: 1900 }],
      syncedAt: 3000,
      shardScope: { shardCount: 1, shardIds: [0] },
    })
    const snapshot = await t.run((ctx) => ctx.db.query("guilds").unique())
    assert.equal(snapshot?.botInstallationVerifiedAt, undefined)
    assert.equal(snapshot?.botJoinedAt, undefined)
    assert.equal(
      (await t.run((ctx) => ctx.db.get(installSessionId)))?.status,
      "pending"
    )
  }

  assert.equal(
    await t.action(api.actions.bot.discord.gateway.guildJoined.sync, {
      secret: "test-bot-secret",
      ...input,
    }),
    true
  )
  assert.equal(
    await t.action(api.actions.bot.discord.gateway.guildJoined.sync, {
      secret: "test-bot-secret",
      ...input,
    }),
    false,
    "a duplicate or stale join is rejected"
  )

  const stored = await t.run(async (ctx) => {
    const guild = await ctx.db
      .query("guilds")
      .withIndex("by_discord_guild_id", (q) =>
        q.eq("discordGuildId", input.guild.discordGuildId)
      )
      .unique()

    const config = guild
      ? await ctx.db
          .query("guildConfigs")
          .withIndex("by_guild_id", (q) => q.eq("guildId", guild._id))
          .unique()
      : null

    const installSession = await ctx.db.get(installSessionId)

    return {
      guild,
      config,
      installSession,
    }
  })

  assert.equal(stored.guild?.name, readyFirst ? "Newer name" : "Cleo HQ")
  assert.equal(stored.guild?.lastSyncedAt, readyFirst ? 3000 : input.syncedAt)
  assert.equal(stored.guild?.botInstallationVerifiedAt, input.syncedAt)

  assert.equal(stored.config?.guildId, stored.guild?._id)

  assert.equal(stored.installSession?.status, "bot_joined")
}
