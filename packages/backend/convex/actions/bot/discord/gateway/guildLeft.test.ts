import assert from "node:assert/strict"
import { test } from "node:test"

import { convexTest } from "convex-test"

import { api } from "../../../../_generated/api"
import schema from "../../../../schema"

process.env.DISCORD_BOT_CONVEX_SECRET = "test-bot-secret"

const modules = {
  "./_generated/server.js": () => import("../../../../_generated/server.js"),
  "./actions/bot/discord/gateway/guildLeft.ts": () => import("./guildLeft"),
  "./mutations/bot/discord/guilds/markBotLeft.ts": () =>
    import("../../../../mutations/bot/discord/guilds/markBotLeft"),
  "./communityRoles.ts": () => import("../../../../communityRoles"),
}

const discordGuildId = "123456789012345678"

test("guildLeft accepts a current departure and rejects a stale or duplicate leave", async () => {
  const t = convexTest({ schema, modules })
  const now = Date.now()
  await t.run((ctx) =>
    ctx.db.insert("guilds", {
      discordGuildId,
      name: "Cleo HQ",
      botInstallationVerifiedAt: now - 1000,
      botJoinedAt: now - 1000,
      createdAt: now - 1000,
      updatedAt: now - 1000,
    })
  )

  assert.equal(
    await t.action(api.actions.bot.discord.gateway.guildLeft.sync, {
      secret: "test-bot-secret",
      guild: { discordGuildId, name: "Cleo HQ", leftAt: now },
    }),
    true
  )
  assert.equal(
    await t.action(api.actions.bot.discord.gateway.guildLeft.sync, {
      secret: "test-bot-secret",
      guild: { discordGuildId, name: "Cleo HQ", leftAt: now },
    }),
    false,
    "a duplicate leave is rejected"
  )
  assert.equal(
    await t.action(api.actions.bot.discord.gateway.guildLeft.sync, {
      secret: "test-bot-secret",
      guild: { discordGuildId, leftAt: now - 1 },
    }),
    false,
    "an older leave cannot overwrite the accepted departure"
  )
  const guild = await t.run((ctx) => ctx.db.query("guilds").unique())
  assert.equal(guild?.botLeftAt, now)
})
