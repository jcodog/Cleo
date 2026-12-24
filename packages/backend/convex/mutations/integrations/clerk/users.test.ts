import assert from "node:assert/strict"
import { test } from "node:test"

import { Webhook } from "svix"
import { convexTest } from "convex-test"

import { api, internal } from "../../../_generated/api"
import schema from "../../../schema"

const secret = `whsec_${Buffer.from("clerk-webhook-test-only").toString("base64")}`
process.env.CLERK_WEBHOOK_SECRET = secret
process.env.TWITCH_CHAT_PRESENCE_ENABLED = "false"

const modules = {
  "./http.ts": () => import("../../../http"),
  "./communityRoles.ts": () => import("../../../communityRoles"),
  "./mutations/dashboard/discord/guildConfigs/updateModules.ts": () =>
    import("../../dashboard/discord/guildConfigs/updateModules"),
  "./_generated/server.js": () => import("../../../_generated/server.js"),
  "./mutations/integrations/clerk/users.ts": () => import("./users"),
}

const clerkUserId = "user_returning"
const discordUserId = "123456789012345678"

const clerkUserData = {
  id: clerkUserId,
  primary_email_address_id: "email_primary",
  email_addresses: [
    {
      id: "email_primary",
      email_address: "returning@example.com",
    },
  ],
  external_accounts: [
    {
      id: "external_discord",
      provider: "oauth_discord",
      provider_user_id: discordUserId,
      username: "returning-user",
      approved_scopes: "identify guilds",
    },
  ],
  first_name: "Returning",
  last_name: "User",
  image_url: "https://example.com/avatar.png",
}

test("Clerk re-sync preserves returning-user onboarding state without duplicating records", async () => {
  const t = convexTest({ schema, modules })
  const createdAt = 1_800_000_000_000
  const onboardingCompletedAt = createdAt + 1_000

  const existingUserId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      clerkUserId,
      email: "old@example.com",
      displayName: "Old profile",
      imageUrl: null,
      role: "admin",
      status: "active",
      onboardingCompletedAt,
      onboardingVersion: 1,
      onboardingProvenance: "post-rollout",
      createdAt,
      updatedAt: createdAt,
    })
  })

  await t.mutation(
    internal.mutations.integrations.clerk.users.upsertFromWebhook,
    { data: clerkUserData }
  )
  await t.mutation(
    internal.mutations.integrations.clerk.users.upsertFromWebhook,
    { data: clerkUserData }
  )

  const stored = await t.run(async (ctx) => {
    const users = await ctx.db
      .query("users")
      .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", clerkUserId))
      .collect()

    const linkedAccounts = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_provider_and_provider_account_id", (q) =>
        q.eq("provider", "discord").eq("providerAccountId", discordUserId)
      )
      .collect()

    return { users, linkedAccounts }
  })

  assert.equal(stored.users.length, 1)
  assert.equal(stored.users[0]?._id, existingUserId)
  assert.equal(stored.users[0]?.email, "returning@example.com")
  assert.equal(stored.users[0]?.displayName, "Returning User")
  assert.equal(stored.users[0]?.role, "admin")
  assert.equal(stored.users[0]?.onboardingCompletedAt, onboardingCompletedAt)
  assert.equal(stored.users[0]?.onboardingVersion, 1)
  assert.equal(stored.users[0]?.onboardingProvenance, "post-rollout")

  assert.equal(stored.linkedAccounts.length, 1)
  assert.equal(stored.linkedAccounts[0]?.userId, existingUserId)
  assert.equal(stored.linkedAccounts[0]?.provider, "discord")
  assert.equal(stored.linkedAccounts[0]?.providerAccountId, discordUserId)
})

test("Clerk re-sync updates an existing Discord account and adds a new provider", async () => {
  const t = convexTest({ schema, modules })
  const now = 1_800_000_000_000

  const userId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("users", {
      clerkUserId,
      email: "returning@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })

    await ctx.db.insert("linkedAccounts", {
      userId: id,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: ["identify"],
      username: "old-discord-name",
      createdAt: now,
      updatedAt: now,
    })

    return id
  })

  await t.mutation(
    internal.mutations.integrations.clerk.users.upsertFromWebhook,
    {
      data: {
        ...clerkUserData,
        external_accounts: [
          {
            id: "external_discord",
            provider: "oauth_discord",
            provider_user_id: discordUserId,
            username: "current-discord-name",
            approved_scopes: "identify guilds",
          },
          {
            id: "external_twitch",
            provider: "oauth_twitch",
            provider_user_id: "twitch-user-id",
            username: "twitch-name",
            approved_scopes: "user:read:email",
          },
        ],
      },
    }
  )

  const linkedAccounts = await t.run(async (ctx) => {
    return await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_id", (q) => q.eq("userId", userId))
      .collect()
  })

  assert.equal(linkedAccounts.length, 2)
  assert.deepEqual(
    linkedAccounts
      .map((account) => ({
        provider: account.provider,
        providerAccountId: account.providerAccountId,
        username: account.username,
      }))
      .sort((left, right) => left.provider.localeCompare(right.provider)),
    [
      {
        provider: "discord",
        providerAccountId: discordUserId,
        username: "current-discord-name",
      },
      {
        provider: "twitch",
        providerAccountId: "twitch-user-id",
        username: "twitch-name",
      },
    ]
  )
})

test("signed Clerk conflict preserves the Discord owner and processes unrelated updates", async () => {
  const t = convexTest({ schema, modules })
  const now = Date.now()
  const discordGuildId = "333333333333333333"
  const owner = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "original",
      email: "original@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: ["identify"],
      createdAt: now,
      updatedAt: now,
    })
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId,
      name: "Private",
      botJoinedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordGuildMemberships", {
      userId,
      discordUserId,
      guildId,
      canManage: true,
      managementVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("discordRoleConnections", {
      userId,
      discordUserId,
      encryptedTokens: "original-tokens",
      expiresAt: now + 3600000,
      revision: 2,
      updatedAt: now,
    })
    return userId
  })
  const discordState = () =>
    t.run(async (ctx) => ({
      binding: await ctx.db
        .query("linkedAccounts")
        .withIndex("by_provider_and_provider_account_id", (q) =>
          q.eq("provider", "discord").eq("providerAccountId", discordUserId)
        )
        .unique(),
      memberships: await ctx.db.query("discordGuildMemberships").collect(),
      connections: await ctx.db.query("discordRoleConnections").collect(),
      jobs: await ctx.db.query("communityRoleJobs").collect(),
      scheduled: await ctx.db.system.query("_scheduled_functions").collect(),
      configs: await ctx.db.query("guildConfigs").collect(),
    }))
  const before = await discordState()
  assert.equal(before.binding?.userId, owner)
  const body = JSON.stringify({
    type: "user.updated",
    data: {
      ...clerkUserData,
      external_accounts: [
        ...clerkUserData.external_accounts,
        { provider: "oauth_github", provider_user_id: "github-id" },
      ],
    },
  })
  const timestamp = new Date()
  const headers = {
    "svix-id": "msg_conflict",
    "svix-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
    "svix-signature": new Webhook(secret).sign("msg_conflict", timestamp, body),
  }
  for (let delivery = 0; delivery < 2; delivery++) {
    const response = await t.fetch("/clerk-users-webhook", {
      method: "POST",
      headers,
      body,
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await discordState(), before)
  }
  const github = await t.run((ctx) =>
    ctx.db
      .query("linkedAccounts")
      .withIndex("by_provider_and_provider_account_id", (q) =>
        q.eq("provider", "github").eq("providerAccountId", "github-id")
      )
      .unique()
  )
  assert.ok(github)
  assert.equal(
    (await t.run((ctx) => ctx.db.get(github.userId)))?.clerkUserId,
    clerkUserId
  )
  const claimant = t.withIdentity({ subject: clerkUserId })
  await assert.rejects(
    claimant.query(internal.communityRoles.account, {}),
    /Verified Discord identity required/
  )
  await assert.rejects(
    claimant.mutation(internal.communityRoles.refreshGuilds, {
      userId: github.userId,
      discordUserId,
      observedAt: Date.now(),
      guilds: [{ id: discordGuildId, permissions: "8" }],
    }),
    /Discord identity changed/
  )
  await assert.rejects(
    claimant.mutation(
      api.mutations.dashboard.discord.guildConfigs.updateModules.update,
      { discordGuildId, modules: { welcomeEnabled: true } }
    ),
    /FORBIDDEN|Verified Discord guild management/
  )
  assert.deepEqual(await discordState(), before)
  const original = t.withIdentity({ subject: "original" })
  assert.equal(
    (await original.query(internal.communityRoles.account, {})).discord.userId,
    owner
  )
})
