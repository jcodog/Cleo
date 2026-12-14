import assert from "node:assert/strict"
import { test } from "node:test"
import { makeFunctionReference } from "convex/server"
import { convexTest } from "convex-test"
import { api, internal } from "./_generated/api"
import schema from "./schema"
import { getClerkLinkedProvider } from "./lib/clerkProviders"

const modules = {
  "./twitchChat.ts": () => import("./twitchChat"),
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./queries/dashboard/twitch/connection.ts": () =>
    import("./queries/dashboard/twitch/connection"),
  "./mutations/integrations/clerk/users.ts": () =>
    import("./mutations/integrations/clerk/users"),
}
const connection = makeFunctionReference<"query">(
  "queries/dashboard/twitch/connection:get"
)
const sync = makeFunctionReference<"mutation">(
  "mutations/integrations/clerk/users:upsertFromWebhook"
)

test("Twitch connection projects only public Clerk-verified metadata and bootstrap permission", async () => {
  const t = convexTest({ schema, modules })
  assert.equal(getClerkLinkedProvider("oauth_twitch"), "twitch")
  const data = {
    id: "test-user",
    email_addresses: [{ id: "email", email_address: "test@example.com" }],
    primary_email_address_id: "email",
    external_accounts: [
      {
        id: "test-external",
        provider: "oauth_twitch",
        provider_user_id: "222",
        username: "test-broadcaster",
        image_url: "https://test.example/avatar",
        approved_scopes: "channel:bot",
      },
    ],
  }
  const userId = await t.mutation(sync, { data })
  const user = t.withIdentity({ subject: "test-user" })
  const linked = await user.query(connection, {})
  assert.equal(linked.providerAccountId, "222")
  const { evidence } = await t.query(internal.twitchChat.context, { userId })
  await t.mutation(internal.twitchChat.save, {
    userId,
    evidence,
    authorization: "ready",
    broadcasterId: "222",
  })
  const confirmed = await user.query(api.twitchChat.status, {})
  assert.ok(confirmed.lastVerifiedAt)
  await t.mutation(internal.twitchChat.save, {
    userId,
    evidence,
    authorization: "unavailable",
  })
  const failed = await user.query(api.twitchChat.status, {})
  assert.equal(failed.authorization, "unavailable")
  assert.equal(failed.lastVerifiedAt, confirmed.checkedAt)
  await t.mutation(internal.twitchChat.save, {
    userId,
    evidence,
    authorization: "missingPermission",
  })
  assert.equal(
    (await user.query(api.twitchChat.status, {})).lastVerifiedAt,
    undefined
  )
  assert.equal(linked.username, "test-broadcaster")
  assert.equal(linked.hasBootstrapPermission, true)
  assert.deepEqual(
    Object.keys(linked).sort(),
    [
      "avatarUrl",
      "clerkUserId",
      "displayName",
      "hasBootstrapPermission",
      "providerAccountId",
      "syncedAt",
      "username",
    ].sort()
  )
  await t.mutation(sync, {
    data: {
      ...data,
      external_accounts: [
        { ...data.external_accounts[0], approved_scopes: "openid" },
      ],
    },
  })
  assert.equal((await user.query(connection, {})).hasBootstrapPermission, false)
  const verify = async (broadcasterId: string) => {
    const { evidence } = await t.query(internal.twitchChat.context, { userId })
    await t.mutation(internal.twitchChat.save, {
      userId,
      evidence,
      authorization: "ready",
      broadcasterId,
    })
    assert.ok((await user.query(api.twitchChat.status, {})).lastVerifiedAt)
  }
  const assertCleared = async () => {
    const row = await t.run((ctx) =>
      ctx.db.query("twitchChatConnections").unique()
    )
    assert.equal(row?.authorization, "needsLink")
    assert.equal(row?.verifiedAccountId, undefined)
    assert.equal(row?.lastVerifiedAt, undefined)
  }
  await t.mutation(sync, { data })
  await verify("222")
  await t.mutation(sync, {
    data: {
      ...data,
      external_accounts: [
        { ...data.external_accounts[0], provider_user_id: "333" },
      ],
    },
  })
  await assertCleared()
  await verify("333")
  await t.mutation(sync, { data: { ...data, external_accounts: [] } })
  await assertCleared()
  await t.run(async (ctx) => {
    await ctx.db.patch(userId, { status: "disabled" })
  })
  await assert.rejects(user.query(connection, {}), /disabled/)
  await assert.rejects(t.query(connection, {}), /signed in/)
})

test("Twitch unlink removes stale linked metadata", async () => {
  const t = convexTest({ schema, modules })
  const data = {
    id: "test-user",
    email_addresses: [{ id: "email", email_address: "test@example.com" }],
    external_accounts: [],
  }
  await t.mutation(sync, { data })
  const user = t.withIdentity({ subject: "test-user" })
  assert.equal(await user.query(connection, {}), null)
  await t.mutation(sync, {
    data: {
      ...data,
      external_accounts: [
        {
          id: "test-external",
          provider: "oauth_twitch",
          provider_user_id: "222",
          approved_scopes: "channel:bot",
        },
      ],
    },
  })
  await t.mutation(sync, { data })
  assert.equal(await user.query(connection, {}), null)
})
