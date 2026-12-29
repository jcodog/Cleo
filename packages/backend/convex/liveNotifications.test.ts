import assert from "node:assert/strict"
import { test, afterEach, beforeEach, mock } from "node:test"
import { convexTest } from "convex-test"
import { api, internal } from "./_generated/api"
import schema from "./schema"
import { randomUUID } from "node:crypto"
import { makeFunctionReference, type FunctionArgs } from "convex/server"
import { generateKeyPair, exportJWK, SignJWT, type JWTPayload } from "jose"
import { boundedMap } from "./lib/boundedMap"
import type { TestContext } from "node:test"
import { ConvexError } from "convex/values"

process.env.CLERK_SECRET_KEY = "test-clerk-secret"
process.env.DISCORD_BOT_TOKEN = "test-discord-token"
process.env.DISCORD_BOT_CONVEX_SECRET = "test-bot-secret"
process.env.TWITCH_CHAT_OAUTH_REDIRECT_URL =
  "https://test.example/twitch/chat-consent"
process.env.TWITCH_WORKER_SECRET = "test-runtime-secret"
process.env.TWITCH_CLIENT_ID = "test-client"
process.env.TWITCH_CLIENT_SECRET = "test-client-secret"
process.env.TWITCH_BOT_USER_ID = "111"
process.env.TWITCH_EVENTSUB_CALLBACK_URL = "https://test.example/eventsub"
process.env.TWITCH_EVENTSUB_SECRET =
  "test-eventsub-secret-012345678901234567890"

const modules = {
  "./communityRoles.ts": () => import("./communityRoles"),
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./liveNotifications.ts": () => import("./liveNotifications"),
  "./liveNotificationActions.ts": () => import("./liveNotificationActions"),
  "./http.ts": () => import("./http"),
  "./twitchEventSub.ts": () => import("./twitchEventSub"),
  "./twitchEventSubActions.ts": () => import("./twitchEventSubActions"),
  "./twitchConsent.ts": () => import("./twitchConsent"),
  "./twitchConsentActions.ts": () => import("./twitchConsentActions"),
  "./actions/dashboard/account/syncLinkedAccounts.ts": () =>
    import("./actions/dashboard/account/syncLinkedAccounts"),
  "./queries/dashboard/account/linkedAccounts.ts": () =>
    import("./queries/dashboard/account/linkedAccounts"),
  "./twitchChat.ts": () => import("./twitchChat"),
  "./twitchChatActions.ts": () => import("./twitchChatActions"),
  "./mutations/integrations/clerk/users.ts": () =>
    import("./mutations/integrations/clerk/users"),
  "./queries/bot/discord/guildConfigs/runtimeConfigByDiscordId.ts": () =>
    import("./queries/bot/discord/guildConfigs/runtimeConfigByDiscordId"),
}

const signingKeys = generateKeyPair("RS256")
async function startConsent(
  f: Awaited<ReturnType<typeof fixture>>,
  scopes = ["channel:bot"]
) {
  const owner = f.t.withIdentity({ subject: "owner" })
  const url = new URL(await owner.action(api.twitchConsentActions.begin, {}))
  assert.equal(url.hostname, "id.twitch.tv")
  assert.equal(url.searchParams.get("scope"), ["openid", ...scopes].join(" "))
  assert.equal(url.searchParams.get("force_verify"), "true")
  const state = url.searchParams.get("state")!
  f.setConsentNonce(url.searchParams.get("nonce")!)
  return { state, code: "fresh-consent-code" }
}
async function renewConsent(f: Awaited<ReturnType<typeof fixture>>) {
  const args = await startConsent(f)
  await f.t
    .withIdentity({ subject: "owner" })
    .action(api.twitchConsentActions.finish, args)
  await flushImmediate(f.t)
}

async function activateChat(
  t: TestContext,
  backend: ReturnType<typeof convexTest>
) {
  const { backendEnv } = await import("@workspace/env/backend")
  const previous = Object.getOwnPropertyDescriptor(
    backendEnv,
    "TWITCH_CHAT_PRESENCE_ENABLED"
  )!
  Object.defineProperty(backendEnv, "TWITCH_CHAT_PRESENCE_ENABLED", {
    ...previous,
    value: "true",
  })
  t.after(() =>
    Object.defineProperty(backendEnv, "TWITCH_CHAT_PRESENCE_ENABLED", previous)
  )
  await backend.action(api.twitchChatActions.reportReadiness, {
    secret: "test-runtime-secret",
    clientId: "test-client",
    botId: "111",
  })
}

async function flushImmediate(backend: ReturnType<typeof convexTest>) {
  for (let n = 0; n < 20; n++) {
    // Convex's transaction timestamp can round up to one millisecond ahead.
    mock.timers.tick(1)
    await backend.finishInProgressScheduledFunctions()
  }
}

test("chat verification requires provider confirmation and transport failures repair without OAuth reconnect", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const row = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  await f.t.run((ctx) => ctx.db.patch(row._id, { status: "connecting" }))
  await f.t.action(api.twitchEventSubActions.webhookState, {
    secret: "test-runtime-secret",
    subscriptionId: row.subscriptionId!,
    revoked: false,
  })
  assert.equal(
    (await owner.query(api.twitchChat.status, {})).chat,
    "connecting"
  )
  await f.t.action(internal.twitchEventSubActions.confirmSubscription, {
    subscription: row._id,
    attempt: 0,
  })
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
  assert.equal(
    (
      await owner.query(api.twitchChat.status, {
        broadcasterId: row.broadcasterId,
      })
    ).chat,
    "ready"
  )
  assert.equal(
    (await owner.query(api.twitchChat.status, { broadcasterId: "different" }))
      .chat,
    "notConnected"
  )
  await f.t.action(api.twitchEventSubActions.webhookState, {
    secret: "test-runtime-secret",
    subscriptionId: row.subscriptionId!,
    revoked: false,
  })
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
  f.externalSubscriptions[0]!.status = "notification_failures_exceeded"
  await f.t.action(api.twitchEventSubActions.webhookState, {
    secret: "test-runtime-secret",
    subscriptionId: row.subscriptionId!,
    revoked: true,
    reason: "notification_failures_exceeded",
  })
  assert.equal(
    (await owner.query(api.twitchChat.status, {})).chat,
    "providerUnavailable"
  )
  await f.t.action(internal.twitchEventSubActions.reconcile, {
    subscription: row._id,
  })
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
  assert.equal(f.externalSubscriptions.length, 1)
  assert.equal(
    f.subscriptionRequests.filter((r) => r.method === "POST").length,
    2
  )
})

test("disabled users lose chat consumers; trusted replacement identity gets a new subscription", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const original = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  await f.t.mutation(
    internal.mutations.integrations.clerk.users.upsertFromWebhook,
    {
      data: {
        id: "owner",
        email_addresses: [{ email_address: "owner@example.com" }],
        external_accounts: [
          { provider: "oauth_discord", provider_user_id: ownerDiscordId },
          {
            provider: "oauth_twitch",
            provider_user_id: "444",
            approved_scopes: "channel:bot",
          },
        ],
      },
    }
  )
  f.setLinkedId("444")
  f.setTokenId("444")
  await flushImmediate(f.t)
  await f.t.action(internal.twitchChatActions.syncUser, {
    userId: f.ids.ownerId,
  })
  await f.t.action(internal.twitchEventSubActions.reconcile, {
    subscription: original._id,
  })
  assert.equal(f.externalSubscriptions.length, 1)
  assert.equal(f.externalSubscriptions[0]!.condition.broadcaster_user_id, "444")
  // Keep wall time fixed across commits to exercise the scheduler at high throughput.
  const deletionTime = Date.now()
  t.mock.method(Date, "now", () => deletionTime)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchEventConsumers").collect()))
      .length,
    1
  )
  await f.t.mutation(
    internal.mutations.integrations.clerk.users.deleteFromWebhook,
    { clerkUserId: "owner" }
  )
  await flushImmediate(f.t)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchEventConsumers").collect()))
      .length,
    0
  )
  await assert.rejects(
    owner.action(api.twitchChatActions.retry, {}),
    /disabled/
  )
})

test("trusted Twitch account transfer removes the previous Cleo user's consumers", async (t) => {
  const f = await fixture()
  const twitchAccountId = f.ids.twitchAccountId
  assert.ok(twitchAccountId)
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const row = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  await f.t.mutation(
    internal.mutations.integrations.clerk.users.upsertFromWebhook,
    {
      data: {
        id: "manager",
        email_addresses: [{ email_address: "manager@example.com" }],
        external_accounts: [
          { provider: "oauth_discord", provider_user_id: managerDiscordId },
          {
            provider: "oauth_twitch",
            provider_user_id: "222",
            approved_scopes: "channel:bot",
          },
        ],
      },
    }
  )
  await flushImmediate(f.t)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(twitchAccountId)))?.userId,
    f.ids.managerId
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.consumers.length,
    0
  )
  await f.t.action(internal.twitchEventSubActions.reconcile, {
    subscription: row._id,
  })
  assert.equal(f.externalSubscriptions.length, 0)
})

test("chat creation uses app credentials, exact bot condition, leases and idempotent migration across restarts", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  assert.equal(
    (await owner.query(api.twitchChat.status, {})).chat,
    "notConnected"
  )
  assert.equal(await owner.action(api.twitchChatActions.retry, {}), "ready")
  const post = f.subscriptionRequests.find((r) => r.method === "POST")
  assert.deepEqual(post?.body, {
    type: "channel.chat.message",
    version: "1",
    condition: { broadcaster_user_id: "222", user_id: "111" },
    transport: {
      method: "webhook",
      callback: "https://test.example/eventsub",
      secret: process.env.TWITCH_EVENTSUB_SECRET,
    },
  })
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
  await owner.action(api.twitchChatActions.retry, {})
  await f.t.action(internal.twitchChatActions.migrate, {})
  await f.t.action(api.twitchChatActions.reportReadiness, {
    secret: "test-runtime-secret",
    clientId: "test-client",
    botId: "111",
  })
  await owner.action(api.twitchChatActions.retry, {})
  assert.equal(
    f.subscriptionRequests.filter((r) => r.method === "POST").length,
    1
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchEventConsumers").collect()))
      .length,
    1
  )
  const rows = await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").collect()
  )
  const row = rows[0]!
  await f.t.mutation(internal.twitchEventSub.acquire, {
    subscription: row._id,
    lease: "one",
  })
  assert.equal(
    await f.t.mutation(internal.twitchEventSub.acquire, {
      subscription: row._id,
      lease: "two",
    }),
    null
  )
  await f.t.mutation(internal.twitchEventSub.settle, {
    subscription: row._id,
    lease: "one",
    revision: row.revision,
    status: "ready",
    subscriptionId: row.subscriptionId,
  })
  f.externalSubscriptions.splice(0)
  await owner.action(api.twitchChatActions.retry, {})
  assert.equal(
    f.subscriptionRequests.filter((r) => r.method === "POST").length,
    2
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchWebhookReceipts").collect()))
      .length,
    0
  )
  assert.deepEqual(
    await f.t.action(api.twitchEventSubActions.reserveEvent, {
      secret: "test-runtime-secret",
      key: "chatMessage",
      messageId: "chat-legacy",
      broadcasterId: "222",
      eventJson: "private text",
    }),
    { kind: "ignored" }
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchWebhookReceipts").collect()))
      .length,
    0
  )
})

test("dashboard chat status requires a unique link to the subscribed broadcaster", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const status = async () => (await owner.query(api.twitchChat.status, {})).chat
  assert.equal(await status(), "ready")
  const id = f.ids.twitchAccountId
  assert.ok(id)
  const duplicate = await f.t.run(async (ctx) => {
    const account = await ctx.db.get(id)
    assert.ok(account)
    return ctx.db.insert("linkedAccounts", {
      userId: account.userId,
      provider: "twitch",
      providerAccountId: "333",
      scopes: [],
      createdAt: 1,
      updatedAt: 1,
    })
  })
  assert.equal(await status(), "notConnected")
  await f.t.run((ctx) => ctx.db.delete(id))
  assert.equal(await status(), "notConnected")
  await f.t.run((ctx) => ctx.db.delete(duplicate))
  assert.equal(await status(), "notConnected")
})

test("chat activation requires valid broadcaster scopes, not a worker heartbeat", async (t) => {
  const f = await fixture()
  const owner = f.t.withIdentity({ subject: "owner" })
  assert.equal(
    await owner.action(api.twitchChatActions.retry, {}),
    "activationRequired"
  )
  assert.equal(f.subscriptionRequests.length, 0)
  await assert.rejects(
    f.t.action(api.twitchChatActions.reportReadiness, {
      secret: "wrong",
      clientId: "test-client",
      botId: "111",
    }),
    /Unauthorized/
  )
  await assert.rejects(
    f.t.action(api.twitchChatActions.reportReadiness, {
      secret: "test-runtime-secret",
      clientId: "wrong",
      botId: "111",
    }),
    /identity mismatch/
  )
  await activateChat(t, f.t)
  assert.equal((await f.t.run((ctx) => ctx.db.query("twitchBotRuntime").collect())).length, 0)
  assert.equal(await owner.action(api.twitchChatActions.retry, {}), "ready")
  const created = f.subscriptionRequests.filter((request) => request.method === "POST").length
  assert.equal(created, 1)
  await f.t.action(api.twitchChatActions.reportReadiness, {
    secret: "test-runtime-secret",
    clientId: "test-client",
    botId: "111",
  })
  f.setScopes([])
  assert.equal(
    await owner.action(api.twitchChatActions.retry, {}),
    "missingPermission"
  )
  f.setScopes(["channel:bot"])
  f.setClientId("wrong-client")
  assert.equal(await owner.action(api.twitchChatActions.retry, {}), "stale")
  f.setClientId("test-client")
  f.setTokenId("111")
  assert.equal(await owner.action(api.twitchChatActions.retry, {}), "stale")
  assert.equal(f.subscriptionRequests.filter((request) => request.method === "POST").length, created)
  await assert.rejects(f.t.action(api.twitchChatActions.retry, {}), /signed in/)
})

test("provider failure preserves chat consumers; authorization revocation blocks automatic restoration; unlink cleans up", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const row = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  f.setUnavailable()
  assert.equal(
    await owner.action(api.twitchChatActions.retry, {}),
    "unavailable"
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.consumers.length,
    1
  )
  f.setUnavailable(false)
  await f.t.action(api.twitchEventSubActions.webhookState, {
    secret: "test-runtime-secret",
    subscriptionId: row.subscriptionId!,
    revoked: true,
    reason: "authorization_revoked",
  })
  await f.t.action(internal.twitchChatActions.migrate, {})
  await owner.action(api.twitchChatActions.retry, {})
  await f.t.action(internal.twitchEventSubActions.reconcile, {
    subscription: row._id,
  })
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "revoked")
  assert.equal(
    f.subscriptionRequests.filter((r) => r.method === "POST").length,
    1
  )
  await f.t.action(api.twitchEventSubActions.webhookState, {
    secret: "test-runtime-secret",
    subscriptionId: row.subscriptionId!,
    revoked: false,
  })
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "revoked")
  await renewConsent(f)
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
  f.setSubscriptionUnavailable(true)
  await owner.action(api.twitchChatActions.retry, {})
  assert.equal(
    (await owner.query(api.twitchChat.status, {})).chat,
    "providerUnavailable"
  )
  f.setSubscriptionUnavailable(false)
  await owner.action(api.twitchChatActions.retry, {})
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
  await f.t.mutation(
    internal.mutations.integrations.clerk.users.upsertFromWebhook,
    {
      data: {
        id: "owner",
        email_addresses: [{ email_address: "owner@example.com" }],
        external_accounts: [
          { provider: "oauth_discord", provider_user_id: ownerDiscordId },
        ],
      },
    }
  )
  await flushImmediate(f.t)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.consumers.length,
    0
  )
  await f.t.action(internal.twitchEventSubActions.reconcile, {
    subscription: row._id,
  })
  assert.equal(f.externalSubscriptions.length, 0)
  assert.equal(
    (await owner.query(api.twitchChat.status, {})).chat,
    "notConnected"
  )
  assert.equal(
    (
      await f.t.run((ctx) =>
        ctx.db
          .query("linkedAccounts")
          .withIndex("by_user_provider", (q) =>
            q.eq("userId", f.ids.ownerId).eq("provider", "twitch")
          )
          .collect()
      )
    ).length,
    0
  )
})
test("explicit chat reauthorization survives provider retry before the revoked provider row is removed", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const row = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  f.externalSubscriptions[0]!.status = "authorization_revoked"
  await f.t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: row.subscriptionId!,
    revoked: true,
  })
  f.setSubscriptionUnavailable(true)
  await renewConsent(f)
  assert.equal(
    (await owner.query(api.twitchChat.status, {})).chat,
    "providerUnavailable"
  )
  f.setSubscriptionUnavailable(false)
  mock.timers.tick(30000)
  await f.t.finishInProgressScheduledFunctions()
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
  assert.equal(f.externalSubscriptions.length, 1)
  assert.equal(f.externalSubscriptions[0]!.status, "enabled")
})

for (const notification of [
  { revoked: true, reason: "authorization_revoked" },
  { revoked: true, reason: "notification_failures_exceeded" },
  { revoked: false, confirmed: true },
]) {
  test(`obsolete subscription webhook cannot replace recovered authority: ${JSON.stringify(notification)}`, async (t) => {
    const f = await revokedFixture(t)
    await renewConsent(f)
    const recovered = await f.t.run((ctx) => ctx.db.get(f.row._id))
    assert.ok(recovered?.subscriptionId)
    assert.notEqual(recovered.subscriptionId, f.row.subscriptionId)
    assert.equal(
      await f.t.query(internal.twitchConsent.authorized, {
        subscription: f.row._id,
      }),
      true
    )
    await f.t.mutation(internal.twitchEventSub.webhookState, {
      subscriptionId: f.row.subscriptionId!,
      key: "chatMessage",
      broadcasterId: "222",
      ...notification,
    })
    assert.deepEqual(await f.t.run((ctx) => ctx.db.get(f.row._id)), recovered)
    await f.t.action(internal.twitchEventSubActions.reconcile, {
      subscription: f.row._id,
    })
    assert.equal((await f.owner.query(api.twitchChat.status, {})).chat, "ready")
    assert.equal(f.externalSubscriptions[0]?.id, recovered.subscriptionId)
    f.setLinkedId(undefined)
    await f.owner.action(
      api.actions.dashboard.account.syncLinkedAccounts.sync,
      {}
    )
    await flushImmediate(f.t)
    assert.equal(f.externalSubscriptions.length, 0)
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(f.row._id)))?.subscriptionId,
      undefined
    )
  })
}

test("current subscription revocation invalidates recovered consent", async (t) => {
  const f = await revokedFixture(t)
  await renewConsent(f)
  const recovered = await f.t.run((ctx) => ctx.db.get(f.row._id))
  assert.ok(recovered?.subscriptionId)
  await f.t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: recovered.subscriptionId,
    key: "chatMessage",
    broadcasterId: "222",
    revoked: true,
    reason: "authorization_revoked",
  })
  const revoked = await f.t.run((ctx) => ctx.db.get(f.row._id))
  assert.equal(revoked?.subscriptionId, recovered.subscriptionId)
  assert.equal(revoked?.authorizationRevoked, true)
  assert.equal(revoked?.revocationVersion, recovered.revocationVersion! + 1)
  assert.equal(revoked?.consent, undefined)
  assert.equal(
    await f.t.query(internal.twitchConsent.authorized, {
      subscription: f.row._id,
    }),
    false
  )
})

for (const revoked of [false, true]) {
  test(`identity fallback accepts early chat webhook before settlement: revoked=${revoked}`, async (t) => {
    const f = await fixture()
    await activateChat(t, f.t)
    const provider = globalThis.fetch
    globalThis.fetch = async (input, init) => {
      const response = await provider(input, init)
      if (
        init?.method === "POST" &&
        String(input).includes("/eventsub/subscriptions")
      ) {
        const row = (
          await f.t.run((ctx) =>
            ctx.db.query("twitchEventSubscriptions").collect()
          )
        )[0]!
        assert.equal(row.subscriptionId, undefined)
        await f.t.mutation(internal.twitchEventSub.webhookState, {
          subscriptionId: f.externalSubscriptions[0]!.id,
          key: "chatMessage",
          broadcasterId: "222",
          revoked,
          confirmed: !revoked,
        })
      }
      return response
    }
    const owner = f.t.withIdentity({ subject: "owner" })
    await owner.action(api.twitchChatActions.retry, {})
    await flushImmediate(f.t)
    assert.equal(
      (await owner.query(api.twitchChat.status, {})).chat,
      revoked ? "revoked" : "ready"
    )
    assert.equal(f.externalSubscriptions.length, revoked ? 0 : 1)
  })
}

test("a revocation racing provider creation retires the rejected result and retains revoked authority", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const row = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  f.externalSubscriptions.splice(0)
  const provider = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const response = await provider(input, init)
    if (
      init?.method === "POST" &&
      String(input).includes("/eventsub/subscriptions")
    )
      await f.t.mutation(internal.twitchEventSub.webhookState, {
        subscriptionId: row.subscriptionId!,
        revoked: true,
      })
    return response
  }
  await f.t.action(internal.twitchEventSubActions.reconcile, {
    subscription: row._id,
  })
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "revoked")
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.subscriptionId,
    row.subscriptionId
  )
  f.setSubscriptionUnavailable(true)
  await flushImmediate(f.t)
  assert.equal(f.externalSubscriptions.length, 1)
  f.setSubscriptionUnavailable(false)
  mock.timers.tick(30000)
  await f.t.finishInProgressScheduledFunctions()
  assert.equal(f.externalSubscriptions.length, 0)
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "revoked")
})

test("provider user removal requires explicit reauthorization", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  f.externalSubscriptions[0]!.status = "user_removed"
  await owner.action(api.twitchChatActions.retry, {})
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "revoked")
  assert.equal(
    f.subscriptionRequests.filter((r) => r.method === "POST").length,
    1
  )
  await renewConsent(f)
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
})

test("a fresh trusted link supersedes queued cleanup for an unrevoked broadcaster", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  for (const linked of [false, true]) {
    await f.t.mutation(
      internal.mutations.integrations.clerk.users.upsertFromWebhook,
      {
        data: {
          id: "owner",
          email_addresses: [{ email_address: "owner@example.com" }],
          external_accounts: [
            { provider: "oauth_discord", provider_user_id: ownerDiscordId },
            ...(linked
              ? [
                  {
                    provider: "oauth_twitch",
                    provider_user_id: "222",
                    approved_scopes: "channel:bot",
                  },
                ]
              : []),
          ],
        },
      }
    )
  }
  await flushImmediate(f.t)
  assert.equal((await owner.query(api.twitchChat.status, {})).chat, "ready")
  assert.equal(f.externalSubscriptions.length, 1)
  assert.equal(
    f.subscriptionRequests.filter((r) => r.method === "POST").length,
    1
  )
})

test("unlink cleanup processes 25 memberships per transaction and preserves other owners", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const row = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  await f.t.run(async (ctx) => {
    const consumers = [...row.consumers]
    for (let n = 0; n < 60; n++) {
      const guild = await ctx.db.insert("guilds", {
        discordGuildId: `guild-${n}`,
        ownerDiscordId: n === 59 ? managerDiscordId : ownerDiscordId,
        name: "Cleanup fixture",
        createdAt: 1,
        updatedAt: 1,
      })
      const consumer = `guild:${guild}`
      consumers.push(consumer)
      await ctx.db.insert("twitchEventConsumers", {
        consumer,
        subscription: row._id,
      })
    }
    await ctx.db.patch(row._id, { consumers })
  })
  await f.t.mutation(
    internal.mutations.integrations.clerk.users.deleteFromWebhook,
    { clerkUserId: "owner" }
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.ids.ownerId)))?.status,
    "disabled"
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.consumers.length,
    61
  )
  await f.t.mutation(internal.twitchChat.cleanupMembers, {
    userId: f.ids.ownerId,
    broadcasterId: "222",
    discordIds: [ownerDiscordId],
    subscription: row._id,
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.consumers.length,
    36
  )
  await flushImmediate(f.t)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.consumers.length,
    1
  )
  assert.equal(f.externalSubscriptions.length, 1)
})

async function revokedFixture(t: TestContext) {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const row = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  f.externalSubscriptions[0]!.status = "authorization_revoked"
  await f.t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: row.subscriptionId!,
    revoked: true,
  })
  return { ...f, owner, row }
}

test("revoked consent preserves validated feature scopes and leaves Clerk credentials under Clerk ownership", async (t) => {
  const f = await revokedFixture(t)
  const scopes = [
    "user:read:email",
    "user:read:chat",
    "user:write:chat",
    "channel:bot",
    "moderator:read:followers",
    "channel:read:subscriptions",
    "bits:read",
    "channel:read:hype_train",
    "channel:read:charity",
  ]
  f.setScopes(scopes)
  f.setClerkToken("clerk-owned-feature-token")
  const account = await f.t.run((ctx) => ctx.db.get(f.ids.twitchAccountId!))
  const provider = globalThis.fetch
  const tokenGrants: string[] = []
  const validatedTokens: string[] = []
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input))
    if (url.hostname === "api.clerk.com")
      assert.equal(init?.method ?? "GET", "GET")
    if (url.pathname === "/oauth2/token")
      tokenGrants.push(
        new URLSearchParams(String(init?.body)).get("grant_type")!
      )
    if (url.pathname === "/oauth2/validate")
      validatedTokens.push(new Headers(init?.headers).get("Authorization")!)
    assert.notEqual(url.pathname, "/oauth2/revoke")
    return provider(input, init)
  }
  const args = await startConsent(f, scopes)
  await f.owner.action(api.twitchConsentActions.finish, args)
  await flushImmediate(f.t)
  assert.equal((await f.owner.query(api.twitchChat.status, {})).chat, "ready")
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.get(f.ids.twitchAccountId!)),
    account
  )
  assert.ok(tokenGrants.includes("authorization_code"))
  assert.ok(
    tokenGrants.every((grant) =>
      ["authorization_code", "client_credentials"].includes(grant)
    )
  )
  assert.ok(validatedTokens.includes("OAuth fresh-consent-token"))
  assert.ok(
    validatedTokens.filter(
      (token) => token === "OAuth clerk-owned-feature-token"
    ).length >= 2
  )
})

test("public retry, account sync and unchanged refreshed grants cannot assert renewed OAuth consent", async (t) => {
  const f = await revokedFixture(t)
  const legacyRetry = makeFunctionReference<"action", { reauthorize: boolean }>(
    "twitchChatActions:retry"
  )
  const legacySync = makeFunctionReference<
    "action",
    { reauthorizeTwitch: boolean }
  >("actions/dashboard/account/syncLinkedAccounts:sync")
  await assert.rejects(
    f.owner.action(legacyRetry, { reauthorize: true }),
    /reauthorize/
  )
  await assert.rejects(
    f.owner.action(legacySync, { reauthorizeTwitch: true }),
    /reauthorizeTwitch/
  )
  f.setClerkToken("freshly-refreshed-clerk-token")
  await f.owner.action(
    api.actions.dashboard.account.syncLinkedAccounts.sync,
    {}
  )
  await flushImmediate(f.t)
  assert.equal(await f.owner.action(api.twitchChatActions.retry, {}), "revoked")
  await f.t.action(internal.twitchChatActions.migrate, {})
  assert.equal((await f.owner.query(api.twitchChat.status, {})).chat, "revoked")
  assert.equal(
    f.subscriptionRequests.filter((r) => r.method === "POST").length,
    1
  )
  assert.equal(
    await f.t.query(internal.twitchConsent.authorized, {
      subscription: f.row._id,
    }),
    false
  )
})

const now = Math.floor(Date.now() / 1000)
for (const claims of [
  { nonce: "old-nonce" },
  { sub: "333" },
  { aud: "other-application" },
  { iss: "https://attacker.example" },
  { exp: now - 60 },
  { iat: now - 900 },
  { nonce: undefined },
]) {
  test(`consent rejects OIDC claims ${JSON.stringify(claims)}`, async (st) => {
    const f = await revokedFixture(st)
    const args = await startConsent(f)
    f.setIdClaims(claims)
    await assert.rejects(
      f.owner.action(api.twitchConsentActions.finish, args),
      /could not be verified/
    )
    assert.equal(
      (await f.owner.query(api.twitchChat.status, {})).chat,
      "revoked"
    )
    assert.equal(
      f.subscriptionRequests.filter((r) => r.method === "POST").length,
      1
    )
  })
}
test("consent rejects an invalid OIDC signature", async (st) => {
  const f = await revokedFixture(st)
  const args = await startConsent(f)
  const provider = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const response = await provider(input, init)
    if (String(input).endsWith("/keys")) {
      const other = await generateKeyPair("RS256")
      return Response.json({
        keys: [
          {
            ...(await exportJWK(other.publicKey)),
            kid: "test-consent-key",
            alg: "RS256",
            use: "sig",
          },
        ],
      })
    }
    return response
  }
  await assert.rejects(
    f.owner.action(api.twitchConsentActions.finish, args),
    /could not be verified/
  )
  assert.equal((await f.owner.query(api.twitchChat.status, {})).chat, "revoked")
})

for (const scenario of [
  "wrong-user",
  "wrong-state",
  "fake-code",
  "wrong-client",
  "missing-scope",
  "expired",
  "disabled",
  "unlinked",
  "new-revocation",
  "wrong-application-config",
]) {
  test(`consent binds authority: ${scenario}`, async (st) => {
    const f = await revokedFixture(st)
    const args = await startConsent(f)
    let actor = f.owner
    if (scenario === "wrong-user")
      actor = f.t.withIdentity({ subject: "manager" })
    if (scenario === "wrong-state") args.state = "A".repeat(43)
    if (scenario === "fake-code") args.code = "not-an-authorization-code"
    if (scenario === "wrong-client") f.setClientId("other-application")
    if (scenario === "missing-scope") f.setScopes([])
    if (scenario === "expired")
      await f.t.run(async (ctx) => {
        const p = (await ctx.db.query("twitchChatConsents").collect())[0]!
        await ctx.db.patch(p._id, { expiresAt: Date.now() - 1 })
      })
    if (scenario === "disabled")
      await f.t.run((ctx) =>
        ctx.db.patch(f.ids.ownerId, { status: "disabled" })
      )
    if (scenario === "unlinked")
      await f.t.run((ctx) => ctx.db.delete(f.ids.twitchAccountId!))
    if (scenario === "new-revocation")
      await f.t.mutation(internal.twitchEventSub.webhookState, {
        subscriptionId: f.row.subscriptionId!,
        revoked: true,
      })
    if (scenario === "wrong-application-config")
      await overrideTwitchClientId(st, "other-application")
    await assert.rejects(actor.action(api.twitchConsentActions.finish, args))
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(f.row._id)))?.authorizationRevoked,
      true
    )
    assert.equal(
      f.subscriptionRequests.filter((r) => r.method === "POST").length,
      1
    )
  })
}

test("fresh signed consent is consumed once, concurrent callbacks cannot replay and a later revocation invalidates it", async (t) => {
  const f = await revokedFixture(t)
  const args = await startConsent(f)
  const results = await Promise.allSettled([
    f.owner.action(api.twitchConsentActions.finish, args),
    f.owner.action(api.twitchConsentActions.finish, args),
  ])
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1)
  await flushImmediate(f.t)
  assert.equal((await f.owner.query(api.twitchChat.status, {})).chat, "ready")
  assert.equal(
    await f.t.query(internal.twitchConsent.authorized, {
      subscription: f.row._id,
    }),
    true
  )
  assert.equal(f.externalSubscriptions.length, 1)
  await assert.rejects(f.owner.action(api.twitchConsentActions.finish, args))
  const current = await f.t.run((ctx) => ctx.db.get(f.row._id))
  await f.t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: current!.subscriptionId!,
    revoked: true,
  })
  assert.equal(
    await f.t.query(internal.twitchConsent.authorized, {
      subscription: f.row._id,
    }),
    false
  )
  await assert.rejects(f.owner.action(api.twitchConsentActions.finish, args))
  assert.equal(await f.owner.action(api.twitchChatActions.retry, {}), "revoked")
  const stored = JSON.stringify(
    await f.t.run((ctx) => ctx.db.query("twitchChatConsents").collect())
  )
  for (const secret of [
    args.state,
    args.code,
    "fresh-consent-token",
    "id_token",
  ])
    assert.equal(stored.includes(secret), false)
})

test("unlink and provider deletion preserve the revocation barrier across trusted relinking", async (t) => {
  const f = await revokedFixture(t)
  for (const linked of [false, true]) {
    f.setLinkedId(linked ? "222" : undefined)
    await f.t.mutation(
      internal.mutations.integrations.clerk.users.upsertFromWebhook,
      {
        data: {
          id: "owner",
          email_addresses: [{ email_address: "owner@example.com" }],
          external_accounts: [
            { provider: "oauth_discord", provider_user_id: ownerDiscordId },
            ...(linked
              ? [
                  {
                    provider: "oauth_twitch",
                    provider_user_id: "222",
                    approved_scopes: "channel:bot",
                  },
                ]
              : []),
          ],
        },
      }
    )
    await flushImmediate(f.t)
  }
  assert.equal(await f.owner.action(api.twitchChatActions.retry, {}), "revoked")
  assert.equal(f.externalSubscriptions.length, 0)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.row._id)))?.authorizationRevoked,
    true
  )
})

test("consent completed near expiry receives a full bounded provider retry window", async (t) => {
  const f = await revokedFixture(t)
  const args = await startConsent(f)
  const proof = (
    await f.t.run((ctx) => ctx.db.query("twitchChatConsents").collect())
  )[0]!
  const originalExpiry = Date.now() + 5000
  await f.t.run((ctx) => ctx.db.patch(proof._id, { expiresAt: originalExpiry }))
  f.setSubscriptionUnavailable(true)
  await f.owner.action(api.twitchConsentActions.finish, args)
  const consumed = await f.t.run((ctx) => ctx.db.get(proof._id))
  assert.equal(consumed?.state, "consumed")
  assert.ok(consumed!.expiresAt > originalExpiry + 590000)
  await f.t.mutation(internal.twitchConsent.expire, { consent: proof._id })
  assert.ok(await f.t.run((ctx) => ctx.db.get(proof._id)))
  await flushImmediate(f.t)
  f.setSubscriptionUnavailable(false)
  mock.timers.tick(30000)
  await f.t.finishInProgressScheduledFunctions()
  assert.equal((await f.owner.query(api.twitchChat.status, {})).chat, "ready")
})

test("a revocation during code verification invalidates the pending proof transaction", async (t) => {
  const f = await revokedFixture(t)
  const args = await startConsent(f)
  const provider = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const response = await provider(input, init)
    if (String(input).endsWith("/keys"))
      await f.t.mutation(internal.twitchEventSub.webhookState, {
        subscriptionId: f.row.subscriptionId!,
        revoked: true,
      })
    return response
  }
  await assert.rejects(
    f.owner.action(api.twitchConsentActions.finish, args),
    /could not be verified/
  )
  assert.equal((await f.owner.query(api.twitchChat.status, {})).chat, "revoked")
})

test("the activation gate blocks consent issuance and completion without changing valid grants", async (t) => {
  const f = await revokedFixture(t)
  const args = await startConsent(f)
  const { backendEnv } = await import("@workspace/env/backend")
  const previous = Object.getOwnPropertyDescriptor(
    backendEnv,
    "TWITCH_CHAT_PRESENCE_ENABLED"
  )!
  Object.defineProperty(backendEnv, "TWITCH_CHAT_PRESENCE_ENABLED", {
    ...previous,
    value: "false",
  })
  try {
    await assert.rejects(f.owner.action(api.twitchConsentActions.begin, {}))
    await assert.rejects(f.owner.action(api.twitchConsentActions.finish, args))
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(f.row._id)))?.authorizationRevoked,
      true
    )
  } finally {
    Object.defineProperty(backendEnv, "TWITCH_CHAT_PRESENCE_ENABLED", previous)
  }
})

test("late authorization revocation is retained even after the final consumer was removed", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  const owner = f.t.withIdentity({ subject: "owner" })
  await owner.action(api.twitchChatActions.retry, {})
  const row = (
    await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect())
  )[0]!
  f.setLinkedId(undefined)
  await f.t.mutation(
    internal.mutations.integrations.clerk.users.upsertFromWebhook,
    {
      data: {
        id: "owner",
        email_addresses: [{ email_address: "owner@example.com" }],
        external_accounts: [
          { provider: "oauth_discord", provider_user_id: ownerDiscordId },
        ],
      },
    }
  )
  await flushImmediate(f.t)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.consumers.length,
    0
  )
  await f.t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: row.subscriptionId!,
    key: "chatMessage",
    broadcasterId: "222",
    revoked: true,
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.authorizationRevoked,
    true
  )
  f.setLinkedId("222")
  await f.t.mutation(
    internal.mutations.integrations.clerk.users.upsertFromWebhook,
    {
      data: {
        id: "owner",
        email_addresses: [{ email_address: "owner@example.com" }],
        external_accounts: [
          { provider: "oauth_discord", provider_user_id: ownerDiscordId },
          {
            provider: "oauth_twitch",
            provider_user_id: "222",
            approved_scopes: "channel:bot",
          },
        ],
      },
    }
  )
  await flushImmediate(f.t)
  assert.equal(await owner.action(api.twitchChatActions.retry, {}), "revoked")
  assert.equal(f.externalSubscriptions.length, 0)
})

const guildDiscordId = "123456789012345678"
const ownerDiscordId = "234567890123456789"
const managerDiscordId = "345678901234567890"
const channelId = "456789012345678901"
const roleId = "567890123456789012"
const secret = "test-bot-secret"
const originalFetch = globalThis.fetch
async function overrideTwitchClientId(
  t: TestContext,
  value: string | undefined
) {
  const { backendEnv } = await import("@workspace/env/backend")
  const previous = Object.getOwnPropertyDescriptor(
    backendEnv,
    "TWITCH_CLIENT_ID"
  )
  assert.ok(previous)
  const restore = () =>
    Object.defineProperty(backendEnv, "TWITCH_CLIENT_ID", previous)
  t.after(restore)
  Object.defineProperty(backendEnv, "TWITCH_CLIENT_ID", { ...previous, value })
  return restore
}
async function receiveEvent(
  t: ReturnType<typeof convexTest>,
  args: FunctionArgs<typeof internal.liveNotifications.receive>
) {
  const id = await t.mutation(internal.liveNotifications.receive, args)
  assert.ok(id)
  return id
}
async function claimJobs(
  t: ReturnType<typeof convexTest>,
  args: { secret: string; discordGuildIds: string[] }
) {
  const deliveries = await t.run((ctx) =>
    ctx.db.query("twitchLiveDeliveries").collect()
  )
  const jobs = []
  for (const delivery of deliveries) {
    if (!args.discordGuildIds.includes(delivery.discordGuildId ?? "")) continue
    const job = await t.mutation(internal.liveNotifications.claim, {
      deliveryId: delivery._id,
      claim: randomUUID(),
    })
    if (job) jobs.push(job)
  }
  return jobs
}
beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout"] })
})
afterEach(() => {
  globalThis.fetch = originalFetch
  mock.timers.reset()
})

type FixtureOptions = {
  ownerLinked?: boolean
  ownerDisabled?: boolean
  managerIsOwner?: boolean
  botLeft?: boolean
}
async function fixture(options: FixtureOptions = {}) {
  const t = convexTest({ schema, modules })
  const ids = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      clerkUserId: "owner",
      email: "owner@example.com",
      role: "user",
      status: options.ownerDisabled ? "disabled" : "active",
      createdAt: 1,
      updatedAt: 1,
    })
    const managerId = await ctx.db.insert("users", {
      clerkUserId: "manager",
      email: "manager@example.com",
      role: "user",
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    })
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId: guildDiscordId,
      ownerDiscordId,
      name: "Test server",
      createdAt: 1,
      updatedAt: 1,
      ...(options.botLeft ? { botLeftAt: 2 } : {}),
    })
    const ownerDiscordAccountId = await ctx.db.insert("linkedAccounts", {
      userId: ownerId,
      provider: "discord",
      providerAccountId: ownerDiscordId,
      scopes: [],
      createdAt: 1,
      updatedAt: 1,
    })
    const twitchAccountId =
      options.ownerLinked !== false
        ? await ctx.db.insert("linkedAccounts", {
            userId: ownerId,
            provider: "twitch",
            providerAccountId: "222",
            username: "owner",
            displayName: "Owner",
            avatarUrl: "https://example.com/avatar.png",
            scopes: ["channel:bot"],
            createdAt: 1,
            updatedAt: 1,
          })
        : null
    await ctx.db.insert("linkedAccounts", {
      userId: managerId,
      provider: "discord",
      providerAccountId: managerDiscordId,
      scopes: ["guilds"],
      createdAt: 1,
      updatedAt: 1,
    })
    await ctx.db.insert("linkedAccounts", {
      userId: managerId,
      provider: "twitch",
      providerAccountId: "333",
      username: "manager",
      scopes: ["channel:bot"],
      createdAt: 1,
      updatedAt: 1,
    })
    const membershipId = await ctx.db.insert("discordGuildMemberships", {
      guildId,
      userId: options.managerIsOwner ? ownerId : managerId,
      discordUserId: options.managerIsOwner ? ownerDiscordId : managerDiscordId,
      canManage: true,
      managementVerifiedAt: Date.now(),
      createdAt: 1,
      updatedAt: 1,
    })
    const unrelatedConfigId = await ctx.db.insert("guildConfigs", {
      guildId,
      aiEnabled: true,
      welcomeEnabled: true,
      moderationEnabled: true,
      loggingEnabled: true,
      welcomeSubtext: "Keep me",
      createdAt: 1,
      updatedAt: 1,
    })
    return {
      guildId,
      ownerId,
      managerId,
      twitchAccountId,
      ownerDiscordAccountId,
      membershipId,
      unrelatedConfigId,
    }
  })
  let ownerAccessToken = "private-owner-twitch-token"
  let consentNonce = ""
  let idClaims: JWTPayload = {}
  let linkedId: string | undefined = "222"
  let providerUnavailable = false
  let tokenUserId = "222"
  let clientId = "test-client"
  let validationOverride: (() => Response) | undefined
  let permissions = "32"
  let channelType = 0
  let rolesAvailable = true
  let scopes = ["channel:bot"]
  const externalSubscriptions: {
    id: string
    status: string
    type: string
    version: string
    condition: Record<string, string>
    transport: { method: string; callback: string }
  }[] = []
  const subscriptionRequests: { method: string; body?: unknown }[] = []
  let subscriptionUnavailable = false
  const providerRequests: string[] = []
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input))
    providerRequests.push(url.toString())
    if (providerUnavailable && url.hostname === "api.clerk.com")
      return Response.json({}, { status: 503 })
    if (url.pathname.includes("oauth_access_tokens"))
      return Response.json([
        {
          token: url.pathname.endsWith("oauth_twitch")
            ? ownerAccessToken
            : "private-manager-discord-token",
        },
      ])
    if (url.hostname === "api.clerk.com")
      return Response.json({
        id: "owner",
        email_addresses: [{ email_address: "owner@example.com" }],
        external_accounts: [
          { provider: "oauth_discord", provider_user_id: ownerDiscordId },
          ...(linkedId
            ? [{ provider: "oauth_twitch", provider_user_id: linkedId }]
            : []),
        ],
      })
    if (url.pathname.endsWith("keys")) {
      const key = await exportJWK((await signingKeys).publicKey)
      return Response.json({
        keys: [{ ...key, kid: "test-consent-key", alg: "RS256", use: "sig" }],
      })
    }
    if (
      url.pathname.endsWith("token") &&
      new URLSearchParams(String(init?.body)).get("grant_type") ===
        "authorization_code"
    ) {
      const body = new URLSearchParams(String(init?.body))
      assert.equal(body.get("client_id"), "test-client")
      assert.equal(body.get("client_secret"), "test-client-secret")
      assert.equal(
        body.get("redirect_uri"),
        "https://test.example/twitch/chat-consent"
      )
      if (body.get("code") !== "fresh-consent-code")
        return Response.json({}, { status: 400 })
      const now = Math.floor(Date.now() / 1000)
      const id_token = await new SignJWT({
        iss: "https://id.twitch.tv/oauth2",
        aud: "test-client",
        sub: tokenUserId,
        iat: now,
        exp: now + 300,
        nonce: consentNonce,
        ...idClaims,
      })
        .setProtectedHeader({ alg: "RS256", kid: "test-consent-key" })
        .sign((await signingKeys).privateKey)
      return Response.json({ access_token: "fresh-consent-token", id_token })
    }
    if (url.pathname.endsWith("token"))
      return Response.json({
        access_token: "app-token",
        expires_in: 3600,
        token_type: "bearer",
      })
    if (url.pathname.endsWith("subscriptions")) {
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        "Bearer app-token"
      )
      assert.equal(new Headers(init?.headers).get("Client-Id"), "test-client")
      if (subscriptionUnavailable) return Response.json({}, { status: 503 })
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body))
        subscriptionRequests.push({ method: "POST", body })
        const row = {
          ...body,
          transport: {
            method: body.transport.method,
            callback: body.transport.callback,
          },
          id: `subscription-${subscriptionRequests.length}`,
          status: "enabled",
        }
        externalSubscriptions.push(row)
        return Response.json({ data: [row] }, { status: 202 })
      }
      if (init?.method === "DELETE") {
        subscriptionRequests.push({ method: "DELETE" })
        const index = externalSubscriptions.findIndex(
          (row) => row.id === url.searchParams.get("id")
        )
        if (index >= 0) externalSubscriptions.splice(index, 1)
        return new Response(null, { status: 204 })
      }
      return Response.json({ data: externalSubscriptions, pagination: {} })
    }
    if (url.pathname.endsWith("validate"))
      return (
        validationOverride?.() ??
        Response.json({
          user_id: tokenUserId,
          login: "verified_owner",
          client_id: clientId,
          expires_in: 100,
          scopes,
        })
      )
    if (url.pathname.endsWith("streams"))
      return Response.json({
        data: [
          { id: "9001", title: "Playing @everyone", game_name: "Test game" },
        ],
      })
    if (url.pathname.endsWith("/users/@me"))
      return Response.json({
        id: options.managerIsOwner ? ownerDiscordId : managerDiscordId,
      })
    if (url.pathname.endsWith("/users/@me/guilds"))
      return Response.json([
        { id: guildDiscordId, name: "Test server", permissions },
      ])
    if (url.pathname.endsWith("/channels"))
      return Response.json([{ id: channelId, name: "live", type: channelType }])
    if (url.pathname.endsWith("/roles"))
      return rolesAvailable
        ? Response.json([
            {
              id: roleId,
              name: "Live viewers",
              permissions: "0",
              position: 1,
              managed: false,
            },
            {
              id: guildDiscordId,
              name: "@everyone",
              permissions: "0",
              position: 0,
              managed: false,
            },
          ])
        : Response.json({}, { status: 503 })
    return Response.json({
      id: guildDiscordId,
      name: "Test server",
      owner_id: ownerDiscordId,
    })
  }
  const manager = t.withIdentity({
    subject: options.managerIsOwner ? "owner" : "manager",
  })
  return {
    t,
    manager,
    ids,
    subscriptionRequests,
    externalSubscriptions,
    providerRequests,
    setClerkToken: (value: string) => {
      ownerAccessToken = value
    },
    setConsentNonce: (value: string) => {
      consentNonce = value
    },
    setIdClaims: (value: JWTPayload) => {
      idClaims = value
    },
    setSubscriptionUnavailable: (value: boolean) => {
      subscriptionUnavailable = value
    },
    setLinkedId: (value: string | undefined) => {
      linkedId = value
    },
    setUnavailable: (value = true) => {
      providerUnavailable = value
    },
    setClientId: (id: string) => {
      clientId = id
    },
    setValidationOverride: (value: () => Response) => {
      validationOverride = value
    },
    setTokenId: (id: string) => {
      tokenUserId = id
    },
    setPermissions: (value: string) => {
      permissions = value
    },
    setChannelType: (value: number) => {
      channelType = value
    },
    setRolesUnavailable: () => {
      rolesAvailable = false
    },
    setScopes: (value: string[]) => {
      scopes = value
    },
  }
}

const config = {
  discordGuildId: guildDiscordId,
  liveNotificationsEnabled: true,
  liveNotificationChannelId: channelId,
  liveNotificationMentionMode: "none" as const,
}
const event = {
  broadcasterId: "222",
  streamId: "9001",
  messageId: "event-1",
  login: "verified_owner",
  displayName: "Owner",
  startedAt: new Date().toISOString(),
}

test("shared external subscriptions are created immediately, retained for other consumers and deleted for the last consumer", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  let rows = await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").collect()
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0]?.status, "ready")
  assert.ok(rows[0]?.subscriptionId)
  assert.equal(
    f.subscriptionRequests.filter((request) => request.method === "POST")
      .length,
    1
  )
  const subscription = rows[0]!._id
  // Changing ordinary configuration cannot touch the external subscription.
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    liveNotificationMentionMode: "everyone",
  })
  assert.equal(f.subscriptionRequests.length, 1)
  const secondId = "987654321098765432"
  const secondGuild = await f.t.run(async (ctx) => {
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId: secondId,
      ownerDiscordId,
      name: "Second guild",
      createdAt: 1,
      updatedAt: 1,
    })
    await ctx.db.insert("discordGuildMemberships", {
      guildId,
      userId: f.ids.managerId,
      discordUserId: managerDiscordId,
      canManage: true,
      managementVerifiedAt: Date.now(),
      createdAt: 1,
      updatedAt: 1,
    })
    return guildId
  })
  await f.manager.mutation(internal.liveNotifications.save, {
    ...config,
    discordGuildId: secondId,
    expectedBroadcasterId: "222",
    expectedOwnerDiscordId: ownerDiscordId,
  })
  await f.t.action(internal.twitchEventSubActions.reconcile, { subscription })
  rows = await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").collect()
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0]?.consumers.length, 2)
  assert.equal(f.subscriptionRequests.length, 1)
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    liveNotificationsEnabled: false,
  })
  assert.equal(f.externalSubscriptions.length, 1)
  assert.deepEqual(
    (await f.t.run((ctx) => ctx.db.get(subscription)))?.consumers,
    [`guild:${secondGuild}`]
  )
  await f.manager.mutation(internal.liveNotifications.save, {
    ...config,
    discordGuildId: secondId,
    liveNotificationsEnabled: false,
  })
  await f.t.action(internal.twitchEventSubActions.reconcile, { subscription })
  assert.equal(f.externalSubscriptions.length, 0)
  assert.deepEqual(
    f.subscriptionRequests.map((request) => request.method),
    ["POST", "DELETE"]
  )
  const stopped = await f.t.run((ctx) => ctx.db.get(subscription))
  assert.equal(stopped?.status, "disabled")
  assert.equal(stopped?.subscriptionId, undefined)
})

test("announcement enable saves dirty template atomically, template edits never alter EventSub, disable preserves override", async () => {
  const f = await fixture()
  const owner = f.t.withIdentity({ subject: "owner" })
  await assert.rejects(
    owner.action(api.twitchEventSubActions.updateAnnouncement, {
      key: "follow",
      enabled: true,
      template: "YO {user}",
    }),
    /Reconnect required/
  )
  assert.equal(
    (
      await f.t.run((ctx) =>
        ctx.db.query("twitchAnnouncementConfigs").collect()
      )
    ).length,
    0
  )
  f.setScopes(["channel:bot", "moderator:read:followers"])
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: true,
    template: "YO {user}",
  })
  const saved = await owner.query(api.twitchEventSub.settings, {})
  assert.ok(saved.configs[0]?.updatedAt)
  assert.deepEqual(
    saved.configs.map(({ updatedAt: _updatedAt, ...config }) => config),
    [{ key: "follow", enabled: true, template: "YO {user}" }]
  )
  assert.equal(saved.subscriptions[0]?.status, "ready")
  const active = (await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").unique()
  ))!
  await f.t.run((ctx) =>
    ctx.db.insert("twitchEventSubscriptions", {
      identity: "historical-callback",
      key: "follow",
      broadcasterId: "222",
      callback: "https://old.example/eventsub",
      condition: active.condition,
      consumers: [],
      revision: 1,
      status: "disabled",
      updatedAt: 0,
    })
  )
  assert.equal(
    (await owner.query(api.twitchEventSub.settings, {})).subscriptions[0]
      ?.status,
    "ready"
  )
  const receipt = {
    secret: "test-runtime-secret",
    messageId: "follow-event",
    key: "follow",
    broadcasterId: "222",
  }
  assert.deepEqual(
    await f.t.action(api.twitchEventSubActions.reserveEvent, receipt),
    { kind: "pending", template: "YO {user}" }
  )
  assert.equal(
    await f.t.action(api.twitchEventSubActions.beginDispatch, {
      secret: receipt.secret,
      messageId: receipt.messageId,
      attempt: "first-send",
    }),
    true
  )
  await f.t.action(api.twitchEventSubActions.finishDispatch, {
    secret: receipt.secret,
    messageId: receipt.messageId,
    attempt: "first-send",
    sent: true,
  })
  assert.deepEqual(
    await f.t.action(api.twitchEventSubActions.reserveEvent, receipt),
    { kind: "terminal" }
  )
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: true,
    template: "Welcome {user}!",
  })
  assert.equal(f.subscriptionRequests.length, 1)
  // A restart sees the same persistent receipt, even after a template change.
  assert.deepEqual(
    await f.t.action(api.twitchEventSubActions.reserveEvent, receipt),
    { kind: "terminal" }
  )
  assert.deepEqual(
    await f.t.action(api.twitchEventSubActions.reserveEvent, {
      ...receipt,
      messageId: "next-event",
    }),
    { kind: "pending", template: "Welcome {user}!" }
  )
  f.setUnavailable()
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: false,
    template: "Welcome {user}!",
  })
  assert.deepEqual(
    (await owner.query(api.twitchEventSub.settings, {})).configs.map(
      ({ updatedAt: _updatedAt, ...config }) => config
    ),
    [{ key: "follow", enabled: false, template: "Welcome {user}!" }]
  )
  assert.equal(f.externalSubscriptions.length, 0)
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: false,
  })
  assert.equal(
    (await owner.query(api.twitchEventSub.settings, {})).configs[0]?.template,
    "Welcome {user}!"
  )
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: false,
    template: null,
  })
  assert.equal(
    (await owner.query(api.twitchEventSub.settings, {})).configs[0]?.template,
    undefined
  )
  await assert.rejects(
    owner.action(api.twitchEventSubActions.updateAnnouncement, {
      key: "follow",
      enabled: true,
      template: "{bits}",
    }),
    /Unsupported/
  )
})

test("subscription errors and revocations surface reactively; retries remain in Convex", async () => {
  const f = await fixture()
  f.setSubscriptionUnavailable(true)
  await f.manager.action(api.liveNotificationActions.update, config)
  assert.equal(
    (
      await f.manager.query(api.liveNotifications.projection, {
        discordGuildId: guildDiscordId,
      })
    ).subscriptionStatus,
    "providerUnavailable"
  )
  f.setSubscriptionUnavailable(false)
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    retry: true,
  })
  const row = (await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").unique()
  ))!
  assert.ok(row.subscriptionId)
  await f.t.action(api.twitchEventSubActions.webhookState, {
    secret: "test-runtime-secret",
    subscriptionId: row.subscriptionId,
    revoked: true,
  })
  assert.equal(
    (
      await f.manager.query(api.liveNotifications.projection, {
        discordGuildId: guildDiscordId,
      })
    ).subscriptionStatus,
    "revoked"
  )
  assert.equal(
    f.subscriptionRequests.filter((request) => request.method === "POST")
      .length,
    1
  )
  await assert.rejects(
    f.t.action(api.twitchEventSubActions.reserveEvent, {
      secret: "bad",
      key: "follow",
      broadcasterId: "222",
      messageId: "bad",
    }),
    /Unauthorized/
  )
  await assert.rejects(
    f.t.action(api.liveNotificationActions.receiveOnline, {
      secret: "bad",
      messageId: "bad",
      event: {},
    }),
    /Unauthorized/
  )
  await f.t.action(api.liveNotificationActions.receiveOnline, {
    secret: "test-runtime-secret",
    messageId: "stream-online",
    event: {
      id: "9001",
      type: "live",
      broadcaster_user_id: "222",
      broadcaster_user_login: "owner",
      broadcaster_user_name: "Owner",
      started_at: new Date().toISOString(),
    },
  })
  await f.t.action(api.liveNotificationActions.receiveOnline, {
    secret: "test-runtime-secret",
    messageId: "stream-online",
    event: {
      id: "9001",
      type: "live",
      broadcaster_user_id: "222",
      broadcaster_user_login: "owner",
      broadcaster_user_name: "Owner",
      started_at: new Date().toISOString(),
    },
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchLiveEvents").collect())).length,
    1
  )
})

test("failed last-consumer deletion stays visible and an authorized disabled retry completes cleanup", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  f.setSubscriptionUnavailable(true)
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    liveNotificationsEnabled: false,
  })
  const failed = await f.manager.query(api.liveNotifications.projection, {
    discordGuildId: guildDiscordId,
  })
  assert.equal(failed.config.liveNotificationsEnabled, false)
  assert.equal(failed.subscriptionStatus, "providerUnavailable")
  assert.equal(f.externalSubscriptions.length, 1)
  f.setSubscriptionUnavailable(false)
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    liveNotificationsEnabled: false,
    retry: true,
  })
  assert.equal(f.externalSubscriptions.length, 0)
  assert.equal(
    (
      await f.manager.query(api.liveNotifications.projection, {
        discordGuildId: guildDiscordId,
      })
    ).subscriptionStatus,
    "disabled"
  )
})

test("early challenge readiness survives create settlement and concurrent desired changes release the subscription", async () => {
  const f = await fixture()
  await f.manager.mutation(internal.liveNotifications.save, {
    ...config,
    expectedBroadcasterId: "222",
    expectedOwnerDiscordId: ownerDiscordId,
  })
  const row = (await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").unique()
  ))!
  const acquired = await f.t.mutation(internal.twitchEventSub.acquire, {
    subscription: row._id,
    lease: "first",
  })
  assert.ok(acquired)
  assert.equal(
    await f.t.mutation(internal.twitchEventSub.acquire, {
      subscription: row._id,
      lease: "second",
    }),
    null
  )
  await f.t.action(api.twitchEventSubActions.webhookState, {
    secret: "test-runtime-secret",
    subscriptionId: "early-challenge",
    key: "streamOnline",
    broadcasterId: "222",
    revoked: false,
  })
  await f.t.mutation(internal.twitchEventSub.settle, {
    subscription: row._id,
    lease: "wrong",
    revision: row.revision,
    status: "failed",
  })
  assert.equal((await f.t.run((ctx) => ctx.db.get(row._id)))?.lease, "first")
  await f.t.mutation(internal.twitchEventSub.settle, {
    subscription: row._id,
    lease: "first",
    revision: row.revision,
    subscriptionId: "early-challenge",
    status: "connecting",
  })
  assert.equal((await f.t.run((ctx) => ctx.db.get(row._id)))?.status, "ready")
  await f.t.mutation(internal.twitchEventSub.acquire, {
    subscription: row._id,
    lease: "changing",
  })
  await f.manager.mutation(internal.liveNotifications.save, {
    ...config,
    liveNotificationsEnabled: false,
  })
  await f.t.mutation(internal.twitchEventSub.settle, {
    subscription: row._id,
    lease: "changing",
    revision: row.revision,
    subscriptionId: "early-challenge",
    status: "ready",
  })
  await f.t.action(internal.twitchEventSubActions.reconcile, {
    subscription: row._id,
  })
  const stopped = await f.t.run((ctx) => ctx.db.get(row._id))
  assert.equal(stopped?.status, "disabled")
  assert.equal(stopped?.subscriptionId, undefined)
  assert.equal(stopped?.consumers.length, 0)
})

test("explicit migration restores existing enabled consumers once and supports safe repeated invocation", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  await f.t.run(async (ctx) => {
    for (const row of await ctx.db.query("twitchEventConsumers").collect())
      await ctx.db.delete(row._id)
    for (const row of await ctx.db.query("twitchEventSubscriptions").collect())
      await ctx.db.delete(row._id)
  })
  assert.deepEqual(
    await f.t.action(internal.liveNotificationActions.migrateConsumers, {}),
    { migrated: 1, skipped: 0, cursor: null }
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchEventSubscriptions").collect()))
      .length,
    1
  )
  assert.equal(f.subscriptionRequests.length, 1)
  await f.t.action(internal.liveNotificationActions.migrateConsumers, {})
  assert.equal(f.subscriptionRequests.length, 1)
})

test("rollout delivery migration pages legacy rows, resumes only pre-send states and settles interrupted sends", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const ids = await f.t.run(async (ctx) => {
    const eventId = await ctx.db.insert("twitchLiveEvents", {
      broadcasterId: "222",
      streamId: "9001",
      messageId: "rollout",
      login: "owner",
      displayName: "Owner",
      startedAt: new Date().toISOString(),
      state: "processed",
      attempts: 1,
      createdAt: 1,
    })
    const rows = []
    for (let n = 0; n < 28; n++)
      rows.push(
        await ctx.db.insert("twitchLiveDeliveries", {
          guildId: f.ids.guildId,
          discordGuildId: guildDiscordId,
          eventId,
          broadcasterId: "222",
          streamId: String(9001 + n),
          login: "owner",
          displayName: "Owner",
          startedAt: new Date().toISOString(),
          state:
            n === 0
              ? "sending"
              : n === 1
                ? "claimed"
                : n === 2
                  ? "sent"
                  : "pending",
          attempts: 1,
          claimExpiresAt: n === 1 ? Date.now() + 10000 : undefined,
          createdAt: 1,
          updatedAt: 1,
        })
      )
    return rows
  })
  const first = await f.t.mutation(
    internal.liveNotifications.migrateDeliveries,
    {}
  )
  assert.equal(first.scheduled, 23)
  assert.equal(first.uncertain, 1)
  assert.ok(first.cursor)
  const last = await f.t.mutation(
    internal.liveNotifications.migrateDeliveries,
    { cursor: first.cursor }
  )
  assert.deepEqual(last, { scheduled: 3, uncertain: 0, cursor: null })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(ids[0]!)))?.state,
    "uncertain"
  )
  assert.equal((await f.t.run((ctx) => ctx.db.get(ids[2]!)))?.state, "sent")
  const again = await f.t.mutation(
    internal.liveNotifications.migrateDeliveries,
    {}
  )
  assert.equal(again.uncertain, 0)
  // Repeated migration can schedule duplicate jobs, but transactional claim
  // prevents either job from entering the send phase twice.
  const claims = await Promise.all([
    f.t.mutation(internal.liveNotifications.claim, {
      deliveryId: ids[3]!,
      claim: "one",
    }),
    f.t.mutation(internal.liveNotifications.claim, {
      deliveryId: ids[3]!,
      claim: "two",
    }),
  ])
  assert.equal(claims.filter(Boolean).length, 1)
})

test("consumer migration batches 25 guilds per page and reconciles each shared identity once", async () => {
  const f = await fixture()
  await f.t.run(async (ctx) => {
    for (let n = 0; n < 30; n++) {
      const guildId = await ctx.db.insert("guilds", {
        discordGuildId: String(BigInt(guildDiscordId) + BigInt(n + 1)),
        ownerDiscordId,
        name: `Guild ${n}`,
        createdAt: 1,
        updatedAt: 1,
      })
      await ctx.db.insert("guildLiveNotificationConfigs", {
        guildId,
        liveNotificationsEnabled: true,
        liveNotificationChannelId: channelId,
        liveNotificationMentionMode: "none",
        broadcasterId: "222",
        ownerUserId: f.ids.ownerId,
        ownerDiscordId,
        createdAt: 1,
        updatedAt: 1,
      })
    }
  })
  const provider = globalThis.fetch
  let lists = 0
  globalThis.fetch = async (input, init) => {
    if (
      new URL(String(input)).pathname.endsWith("eventsub/subscriptions") &&
      (!init?.method || init.method === "GET")
    )
      lists++
    return provider(input, init)
  }
  const first = await f.t.action(
    internal.liveNotificationActions.migrateConsumers,
    {}
  )
  assert.equal(first.migrated, 25)
  assert.ok(first.cursor)
  const second = await f.t.action(
    internal.liveNotificationActions.migrateConsumers,
    { cursor: first.cursor }
  )
  assert.deepEqual(second, { migrated: 5, skipped: 0, cursor: null })
  assert.equal(lists, 2)
  assert.equal(
    f.subscriptionRequests.filter((row) => row.method === "POST").length,
    1
  )
  const row = await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").first()
  )
  assert.equal(row?.consumers.length, 30)
})

test("broadcaster changes release the old shared subscription and reconcile the new identity exactly once", async () => {
  const f = await fixture({ managerIsOwner: true })
  await f.manager.action(api.liveNotificationActions.update, config)
  f.setLinkedId("444")
  f.setTokenId("444")
  await f.t.run(async (ctx) => {
    await ctx.db.patch(f.ids.twitchAccountId!, {
      providerAccountId: "444",
      displayName: "New owner",
      username: "newowner",
    })
  })
  await f.manager.action(api.liveNotificationActions.update, config)
  assert.deepEqual(
    f.subscriptionRequests.map((request) => request.method),
    ["POST", "DELETE", "POST"]
  )
  const rows = await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").collect()
  )
  assert.equal(
    rows.find((row) => row.broadcasterId === "222")?.consumers.length,
    0
  )
  assert.equal(
    rows.find((row) => row.broadcasterId === "444")?.consumers.length,
    1
  )
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    liveNotificationsEnabled: false,
  })
  f.setLinkedId("555")
  f.setTokenId("555")
  await f.t.run((ctx) =>
    ctx.db.patch(f.ids.twitchAccountId!, {
      providerAccountId: "555",
      displayName: "Newest",
      username: "newest",
    })
  )
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    liveNotificationsEnabled: false,
  })
  const stored = await f.t.run((ctx) =>
    ctx.db.query("guildLiveNotificationConfigs").first()
  )
  assert.equal(stored?.broadcasterId, "555")
  assert.equal(f.externalSubscriptions.length, 0)
})

test("bounded confirmation repairs lost webhook status writes and reports exhaustion truthfully", async () => {
  const f = await fixture({ managerIsOwner: true })
  f.setScopes(["channel:bot", "moderator:read:followers"])
  await f.manager.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: true,
  })
  const row = await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").first()
  )
  assert.ok(row)
  await f.t.run((ctx) => ctx.db.patch(row._id, { status: "connecting" }))
  assert.equal(f.externalSubscriptions[0]?.status, "enabled")
  await f.t.action(internal.twitchEventSubActions.confirmSubscription, {
    subscription: row._id,
    attempt: 0,
  })
  assert.equal((await f.t.run((ctx) => ctx.db.get(row._id)))?.status, "ready")
  await f.t.run((ctx) => ctx.db.patch(row._id, { status: "connecting" }))
  f.setSubscriptionUnavailable(true)
  await f.t.action(internal.twitchEventSubActions.confirmSubscription, {
    subscription: row._id,
    attempt: 2,
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(row._id)))?.status,
    "providerUnavailable"
  )
})
test("direct Discord delivery reserves before one REST send, persists success and never replays ambiguous sends", async () => {
  for (const outcome of [
    "sent",
    "lostResponse",
    "rateLimited",
    "invalidMessage",
    "preflightUnavailable",
    "noPermission",
  ] as const) {
    const f = await fixture()
    await f.manager.action(api.liveNotificationActions.update, config)
    const id = await receiveEvent(f.t, event)
    await f.t.action(internal.liveNotificationActions.processEvent, {
      eventId: id,
    })
    const job = (await f.t.run((ctx) =>
      ctx.db.query("twitchLiveDeliveries").unique()
    ))!
    const base = globalThis.fetch
    let sends = 0
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.hostname === "discord.com") {
        if (url.pathname.endsWith(`/guilds/${guildDiscordId}`)) {
          if (outcome === "preflightUnavailable")
            return Response.json({}, { status: 503 })
          return Response.json({
            owner_id: ownerDiscordId,
            roles: [
              {
                id: guildDiscordId,
                permissions: outcome === "noPermission" ? "0" : "134144",
                mentionable: false,
                managed: false,
              },
            ],
          })
        }
        if (url.pathname.endsWith(`/channels/${channelId}`))
          return Response.json({
            guild_id: guildDiscordId,
            type: 0,
            permission_overwrites: [],
          })
        if (url.pathname.endsWith("/users/@me"))
          return Response.json({ id: "999999999999999999" })
        if (url.pathname.includes("/members/"))
          return Response.json({ roles: [] })
        if (url.pathname.endsWith("/messages")) {
          sends++
          assert.equal(
            (await f.t.run((ctx) => ctx.db.get(job._id)))?.state,
            "sending"
          )
          assert.equal(
            new Headers(init?.headers).get("Authorization"),
            "Bot test-discord-token"
          )
          const payload = JSON.parse(String(init?.body))
          assert.equal(payload.flags, 32768)
          assert.equal("embeds" in payload, false)
          if (outcome === "lostResponse") throw new Error("ambiguous")
          if (outcome === "rateLimited")
            return Response.json({ retry_after: 1 }, { status: 429 })
          return Response.json({
            id: outcome === "invalidMessage" ? "bad" : "678901234567890123",
          })
        }
      }
      return base(input, init)
    }
    await f.t.action(internal.liveNotificationActions.deliver, {
      deliveryId: job._id,
    })
    const stored = await f.t.run((ctx) => ctx.db.get(job._id))
    assert.equal(
      stored?.state,
      outcome === "sent"
        ? "sent"
        : outcome === "preflightUnavailable"
          ? "claimed"
          : outcome === "noPermission"
            ? "failed"
            : "uncertain"
    )
    assert.equal(
      sends,
      outcome === "preflightUnavailable" || outcome === "noPermission" ? 0 : 1
    )
    await f.t.action(internal.liveNotificationActions.deliver, {
      deliveryId: job._id,
    })
    assert.ok(sends <= 1)
  }
})
test("source is fixed to guild owner through trusted indexes and live Clerk/provider evidence", async () => {
  const f = await fixture()
  const view = await f.manager.action(api.liveNotificationActions.get, {
    discordGuildId: guildDiscordId,
  })
  assert.equal(view.isOwner, false)
  assert.equal(view.source.status, "ready")
  if (view.source.status === "ready") {
    assert.equal(view.source.broadcasterId, "222")
    assert.equal(view.source.login, "verified_owner")
    assert.deepEqual(Object.keys(view.source).sort(), [
      "avatarUrl",
      "broadcasterId",
      "displayName",
      "login",
      "status",
    ])
  }
  assert.equal(
    JSON.stringify(view).includes("private-owner-twitch-token"),
    false
  )
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, {
      ...config,
      broadcasterId: "333",
    } as never),
    /extra field|unexpected|validator/i
  )
  f.setLinkedId("333")
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).source.status,
    "stale"
  )
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, config),
    /owner/
  )
  f.setLinkedId("222")
  f.setTokenId("333")
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).source.status,
    "stale"
  )
})

test("missing owner link, disabled user, missing permission and provider outages never borrow manager Twitch authority", async () => {
  for (const options of [
    { ownerLinked: false },
    { ownerDisabled: true },
    { managerIsOwner: true },
  ]) {
    const f = await fixture(options)
    const view = await f.manager.action(api.liveNotificationActions.get, {
      discordGuildId: guildDiscordId,
    })
    assert.equal(
      view.source.status,
      options.ownerLinked === false
        ? "needsLink"
        : options.ownerDisabled
          ? "unavailable"
          : "ready"
    )
    assert.equal(view.isOwner, !!options.managerIsOwner)
    if (!options.managerIsOwner)
      await assert.rejects(
        f.manager.action(api.liveNotificationActions.update, config),
        options.ownerDisabled ? /temporarily unavailable/ : /owner/
      )
  }
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  f.setScopes([])
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).source.status,
    "missingPermission"
  )
  f.setUnavailable()
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).source.status,
    "unavailable"
  )
})

test("Twitch validation outages and malformed responses are safe retry states; invalid tokens require reconnect", async () => {
  const f = await fixture({ managerIsOwner: true })
  const cases = [
    {
      response: () => {
        throw new Error("provider network failure")
      },
      status: "unavailable",
    },
    {
      response: () => Response.json({}, { status: 503 }),
      status: "unavailable",
    },
    { response: () => new Response("invalid json"), status: "unavailable" },
    {
      response: () => Response.json({ user_id: "222" }),
      status: "unavailable",
    },
    {
      response: () =>
        Response.json({
          user_id: "222",
          login: "owner",
          client_id: "test-client",
          expires_in: "bad",
          scopes: ["channel:bot"],
        }),
      status: "unavailable",
    },
    { response: () => Response.json({}, { status: 401 }), status: "stale" },
    {
      response: () =>
        Response.json({
          user_id: "222",
          login: "owner",
          client_id: "test-client",
          expires_in: 0,
          scopes: ["channel:bot"],
        }),
      status: "stale",
    },
  ]
  for (const entry of cases) {
    f.setValidationOverride(entry.response)
    const view = await f.manager.action(api.liveNotificationActions.get, {
      discordGuildId: guildDiscordId,
    })
    assert.deepEqual(view.source, { status: entry.status })
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config),
      entry.status === "unavailable"
        ? /temporarily unavailable/
        : /reconnect Twitch and sync/
    )
  }
})

test("save validates real Discord destination and role, clears custom role and preserves unrelated config with audit", async () => {
  const f = await fixture()
  const original = await f.t.run((ctx) => ctx.db.get(f.ids.unrelatedConfigId))
  for (const mode of ["none", "everyone", "role"] as const)
    await f.manager.action(api.liveNotificationActions.update, {
      ...config,
      liveNotificationMentionMode: mode,
      ...(mode === "role" ? { liveNotificationRoleId: roleId } : {}),
    })
  let stored = await f.t.run((ctx) =>
    ctx.db.query("guildLiveNotificationConfigs").unique()
  )
  assert.equal(stored?.liveNotificationRoleId, roleId)
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    liveNotificationsEnabled: false,
    liveNotificationMentionMode: "everyone",
    liveNotificationRoleId: roleId,
  })
  stored = await f.t.run((ctx) =>
    ctx.db.query("guildLiveNotificationConfigs").unique()
  )
  assert.equal(stored?.liveNotificationRoleId, undefined)
  assert.equal(stored?.liveNotificationsEnabled, false)
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.get(f.ids.unrelatedConfigId)),
    original
  )
  const audits = await f.t.run((ctx) =>
    ctx.db.query("guildAuditEvents").collect()
  )
  assert.equal(audits.length, 4)
  assert.equal(
    audits[3]?.eventType,
    "dashboard.guild_config.live_notifications_updated"
  )
  const runtime = await f.t.query(
    internal.queries.bot.discord.guildConfigs.runtimeConfigByDiscordId.get,
    { discordGuildId: guildDiscordId }
  )
  assert.equal(runtime.status, "ready")
  if (runtime.status === "ready") {
    assert.equal(runtime.config.liveNotificationsEnabled, false)
    assert.equal(runtime.config.liveNotificationMentionMode, "everyone")
    assert.equal(runtime.config.liveNotificationRoleId, undefined)
  }
  for (const patch of [
    { liveNotificationChannelId: "123" },
    { liveNotificationChannelId: "999999999999999999" },
    { liveNotificationChannelId: undefined },
    { liveNotificationMentionMode: "role", liveNotificationRoleId: "123" },
    {
      liveNotificationMentionMode: "role",
      liveNotificationRoleId: guildDiscordId,
    },
    { liveNotificationMentionMode: "role" },
    {
      liveNotificationMentionMode: "role",
      liveNotificationRoleId: "999999999999999999",
    },
  ])
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, {
        ...config,
        ...patch,
      } as never)
    )
  for (const type of [11, 15]) {
    f.setChannelType(type)
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config),
      /text or announcement/
    )
  }
  f.setChannelType(5)
  await f.manager.action(api.liveNotificationActions.update, config)
  f.setRolesUnavailable()
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, {
      ...config,
      liveNotificationMentionMode: "role",
      liveNotificationRoleId: roleId,
    }),
    /roles/
  )
})

test("bot-left and revoked/disabled manager authority fail closed on configuration", async () => {
  const left = await fixture({ botLeft: true })
  await assert.rejects(
    left.manager.action(api.liveNotificationActions.update, config),
    /no longer/
  )
  const f = await fixture()
  const otherMembership = await f.t.run((ctx) =>
    ctx.db.insert("discordGuildMemberships", {
      guildId: f.ids.guildId,
      discordUserId: ownerDiscordId,
      userId: f.ids.ownerId,
      canManage: true,
      managementVerifiedAt: Date.now(),
      createdAt: 1,
      updatedAt: 1,
    })
  )
  f.setPermissions("0")
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, config),
    /Manage Server/
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.ids.membershipId)))?.canManage,
    false
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(otherMembership)))?.canManage,
    true
  )
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, config),
    /management/
  )
  await f.t.run((ctx) => ctx.db.patch(f.ids.managerId, { status: "disabled" }))
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.get, {
      discordGuildId: guildDiscordId,
    }),
    /disabled/
  )
})

test("superseded or pending live notification verification keeps retryable failure until completed evidence confirms loss", async () => {
  const f = await fixture()
  const managerAccount = await f.t.run((ctx) =>
    ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", f.ids.managerId).eq("provider", "discord")
      )
      .unique()
  )
  assert.ok(managerAccount)
  const originalFetch = globalThis.fetch
  const startNewerRefresh = async (
    state: "pending" | "complete",
    canManage: boolean
  ) => {
    await f.t.run(async (ctx) => {
      const existing = await ctx.db.query("discordGuildRefreshes").unique()
      const value = {
        discordUserId: managerDiscordId,
        userId: f.ids.managerId,
        linkedAccountId: managerAccount._id,
        revision: (existing?.revision ?? 0) + 1,
        startedAt: Date.now() + 1000,
        state,
        phase: "incoming" as const,
        offset: 0,
        guilds: [
          {
            id: guildDiscordId,
            permissions: canManage ? "32" : "0",
          },
        ],
        reconciliation: false,
      }
      if (existing) await ctx.db.patch(existing._id, value)
      else await ctx.db.insert("discordGuildRefreshes", value)
      if (!canManage)
        await ctx.db.patch(f.ids.membershipId, {
          canManage: false,
          permissions: "0",
        })
    })
  }
  f.setPermissions("0")
  try {
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname.endsWith("/users/@me/guilds"))
        await startNewerRefresh("pending", true)
      return originalFetch(input, init)
    }
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config),
      (error: unknown) => {
        assert.ok(error instanceof ConvexError)
        assert.equal(
          error.data,
          "Cleo couldn’t check your Discord permissions. Try again."
        )
        return true
      }
    )
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(f.ids.membershipId)))?.canManage,
      true
    )
    await f.t.run(async (ctx) => {
      const refresh = await ctx.db.query("discordGuildRefreshes").unique()
      if (refresh)
        await ctx.db.patch(refresh._id, {
          state: "complete",
          startedAt: Date.now() - 1000,
        })
      await ctx.db.patch(f.ids.membershipId, {
        canManage: true,
        managementVerifiedAt: Date.now(),
      })
    })
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname.endsWith("/users/@me/guilds"))
        await startNewerRefresh("complete", true)
      return originalFetch(input, init)
    }
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config),
      (error: unknown) => {
        assert.ok(error instanceof ConvexError)
        assert.equal(
          error.data,
          "Cleo couldn’t check your Discord permissions. Try again."
        )
        return true
      }
    )
    await f.t.run(async (ctx) => {
      const refresh = await ctx.db.query("discordGuildRefreshes").unique()
      if (refresh)
        await ctx.db.patch(refresh._id, {
          state: "complete",
          startedAt: Date.now() - 1000,
        })
      await ctx.db.patch(f.ids.membershipId, {
        canManage: true,
        managementVerifiedAt: Date.now(),
      })
    })
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname.endsWith("/users/@me/guilds"))
        await startNewerRefresh("complete", false)
      return originalFetch(input, init)
    }
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config),
      (error: unknown) => {
        assert.ok(error instanceof ConvexError)
        assert.deepEqual(error.data, {
          code: "MANAGEMENT_LOST",
          message: "Manage Server permission is required.",
        })
        return true
      }
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("live notification verification reads management loss from one snapshot", async () => {
  const f = await fixture()
  const managerAccount = await f.t.run((ctx) =>
    ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", f.ids.managerId).eq("provider", "discord")
      )
      .unique()
  )
  assert.ok(managerAccount)
  await f.t.run(async (ctx) => {
    await ctx.db.insert("discordGuildRefreshes", {
      discordUserId: managerDiscordId,
      userId: f.ids.managerId,
      linkedAccountId: managerAccount._id,
      revision: 1,
      startedAt: Date.now() - 1000,
      state: "complete",
      phase: "incoming",
      offset: 0,
      guilds: [{ id: guildDiscordId, permissions: "32" }],
      reconciliation: false,
    })
  })
  assert.equal(
    await f.manager.query(internal.liveNotifications.verificationOutcome, {
      discordGuildId: guildDiscordId,
    }),
    "retry"
  )
  await f.t.run(async (ctx) => {
    const refresh = await ctx.db.query("discordGuildRefreshes").unique()
    if (refresh)
      await ctx.db.patch(refresh._id, { invalidatedAt: Date.now() })
  })
  assert.equal(
    await f.manager.query(internal.liveNotifications.verificationOutcome, {
      discordGuildId: guildDiscordId,
    }),
    "retry"
  )
  await f.t.run(async (ctx) => {
    const refresh = await ctx.db.query("discordGuildRefreshes").unique()
    if (refresh) {
      const { _id, _creationTime, invalidatedAt: _invalidatedAt, ...fields } =
        refresh
      await ctx.db.replace(_id, {
        ...fields,
        startedAt: Date.now() - 500,
      })
    }
    await ctx.db.patch(f.ids.membershipId, {
      canManage: false,
      permissions: "0",
      managementVerifiedAt: Date.now(),
    })
  })
  assert.equal(
    await f.manager.query(internal.liveNotifications.verificationOutcome, {
      discordGuildId: guildDiscordId,
    }),
    "lost"
  )
  await f.t.run(async (ctx) => {
    const refresh = await ctx.db.query("discordGuildRefreshes").unique()
    if (refresh) {
      const { _id, _creationTime, invalidatedAt: _invalidatedAt, ...fields } =
        refresh
      await ctx.db.replace(_id, {
        ...fields,
        state: "complete",
        startedAt: Date.now() - 1000,
      })
    }
    await ctx.db.patch(f.ids.membershipId, {
      canManage: true,
      permissions: "32",
      managementVerifiedAt: Date.now(),
    })
  })
  f.setPermissions("0")
  const originalFetch = globalThis.fetch
  const restoreManager = async () => {
    await f.t.run(async (ctx) => {
      const refresh = await ctx.db.query("discordGuildRefreshes").unique()
      if (refresh) {
        const { _id, _creationTime, invalidatedAt: _invalidatedAt, ...fields } =
          refresh
        await ctx.db.replace(_id, {
          ...fields,
          state: "complete",
          startedAt: Date.now() - 1000,
        })
      }
      await ctx.db.patch(f.ids.membershipId, {
        canManage: true,
        permissions: "32",
        managementVerifiedAt: Date.now(),
      })
    })
  }
  try {
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname.endsWith("/users/@me/guilds")) {
        await f.t.run(async (ctx) => {
          const refresh = await ctx.db.query("discordGuildRefreshes").unique()
          if (refresh)
            await ctx.db.patch(refresh._id, {
              state: "pending",
              startedAt: Date.now() + 1000,
              revision: (refresh.revision ?? 0) + 1,
            })
        })
      }
      return originalFetch(input, init)
    }
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config),
      (error: unknown) => {
        assert.ok(error instanceof ConvexError)
        assert.equal(
          error.data,
          "Cleo couldn’t check your Discord permissions. Try again."
        )
        return true
      }
    )
    await restoreManager()
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname.endsWith("/users/@me/guilds")) {
        await f.t.run(async (ctx) => {
          const refresh = await ctx.db.query("discordGuildRefreshes").unique()
          if (refresh)
            await ctx.db.patch(refresh._id, {
              state: "complete",
              startedAt: Date.now() - 1000,
              invalidatedAt: Date.now(),
            })
        })
      }
      return originalFetch(input, init)
    }
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config),
      (error: unknown) => {
        assert.ok(error instanceof ConvexError)
        assert.equal(
          error.data,
          "Cleo couldn’t check your Discord permissions. Try again."
        )
        return true
      }
    )
    await restoreManager()
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname.endsWith("/users/@me/guilds")) {
        await f.t.run((ctx) =>
          ctx.db.patch(f.ids.membershipId, {
            canManage: true,
            permissions: "32",
            managementVerifiedAt: Date.now() + 1000,
          })
        )
      }
      return originalFetch(input, init)
    }
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config),
      (error: unknown) => {
        assert.ok(error instanceof ConvexError)
        assert.equal(
          error.data,
          "Cleo couldn’t check your Discord permissions. Try again."
        )
        return true
      }
    )
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(f.ids.membershipId)))?.canManage,
      true
    )
    assert.equal(
      await f.t.run((ctx) =>
        ctx.db.query("guildLiveNotificationConfigs").unique()
      ),
      null
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("disable preserves deleted saved destinations while rejecting newly submitted arbitrary IDs", async () => {
  const f = await fixture()
  const selected = {
    ...config,
    liveNotificationMentionMode: "role" as const,
    liveNotificationRoleId: roleId,
  }
  await f.manager.action(api.liveNotificationActions.update, selected)
  f.setChannelType(15)
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).discordStatus,
    "needsChannel"
  )
  f.setChannelType(0)
  f.setRolesUnavailable()
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).discordStatus,
    "unavailable"
  )
  await f.manager.action(api.liveNotificationActions.update, {
    ...selected,
    liveNotificationsEnabled: false,
  })
  assert.equal(
    (
      await f.t.run((ctx) =>
        ctx.db.query("guildLiveNotificationConfigs").unique()
      )
    )?.liveNotificationsEnabled,
    false
  )
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, {
      ...selected,
      liveNotificationsEnabled: false,
      liveNotificationChannelId: "999999999999999999",
    })
  )
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, {
      ...selected,
      liveNotificationsEnabled: false,
      liveNotificationRoleId: "999999999999999999",
    })
  )
})

test("EventSub and stream-session dedupe survives duplicate processing, claims, restarts and new sessions", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const id = await receiveEvent(f.t, event)
  assert.equal(
    await receiveEvent(f.t, {
      ...event,
      messageId: "redelivery",
    }),
    id
  )
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: id,
  })
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: id,
  })
  let deliveries = await f.t.run((ctx) =>
    ctx.db.query("twitchLiveDeliveries").collect()
  )
  assert.equal(deliveries.length, 1)
  assert.equal(deliveries[0]?.title, "Playing @everyone")
  const jobs = await claimJobs(f.t, {
    secret,
    discordGuildIds: [guildDiscordId],
  })
  const job = jobs[0]
  assert.ok(job)
  assert.equal(jobs.length, 1)
  assert.equal(
    (
      await claimJobs(f.t, {
        secret,
        discordGuildIds: [guildDiscordId],
      })
    ).length,
    0
  )
  const input = {
    deliveryId: job._id,
    claim: job.claim,
    configUpdatedAt: job.config.updatedAt,
  }
  assert.equal(
    await f.t.action(internal.liveNotificationActions.begin, input),
    true
  )
  assert.equal(
    await f.t.action(internal.liveNotificationActions.begin, input),
    false
  )
  await f.t.mutation(internal.liveNotifications.expire, {
    deliveryId: job._id,
    claim: job.claim,
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(job._id)))?.state,
    "uncertain"
  )
  assert.equal(
    (
      await claimJobs(f.t, {
        secret,
        discordGuildIds: [guildDiscordId],
      })
    ).length,
    0
  )
  await f.t.mutation(internal.liveNotifications.finish, {
    deliveryId: job._id,
    claim: job.claim,
    messageId: "678901234567890123",
  })
  assert.equal((await f.t.run((ctx) => ctx.db.get(job._id)))?.state, "sent")
  const newId = await receiveEvent(f.t, {
    ...event,
    streamId: "9002",
    messageId: "new-stream",
  })
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: newId,
  })
  deliveries = await f.t.run((ctx) =>
    ctx.db.query("twitchLiveDeliveries").collect()
  )
  assert.equal(deliveries.length, 2)
  assert.equal(deliveries[1]?.title, undefined)
})

test("delivery preflight retries are bounded and disabled or changed authority cancels sending", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const id = await receiveEvent(f.t, event)
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: id,
  })
  for (let attempt = 0; attempt < 3; attempt++) {
    const job = (
      await claimJobs(f.t, {
        secret,
        discordGuildIds: [guildDiscordId],
      })
    )[0]
    assert.ok(job)
    if (attempt === 0) {
      f.setUnavailable()
      assert.equal(
        await f.t.action(internal.liveNotificationActions.begin, {
          deliveryId: job._id,
          claim: job.claim,
          configUpdatedAt: job.config.updatedAt,
        }),
        false
      )
      f.setUnavailable(false)
    }
    await f.t.mutation(internal.liveNotifications.expire, {
      deliveryId: job._id,
      claim: job.claim,
    })
  }
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchLiveDeliveries").unique()))
      ?.state,
    "failed"
  )
  const second = await receiveEvent(f.t, {
    ...event,
    streamId: "9002",
    messageId: "second-stream",
  })
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: second,
  })
  const job = (
    await claimJobs(f.t, {
      secret,
      discordGuildIds: [guildDiscordId],
    })
  )[0]
  assert.ok(job)
  await f.manager.action(api.liveNotificationActions.update, {
    ...config,
    liveNotificationsEnabled: false,
  })
  assert.equal(
    await f.t.action(internal.liveNotificationActions.begin, {
      deliveryId: job._id,
      claim: job.claim,
      configUpdatedAt: job.config.updatedAt,
    }),
    false
  )
  await f.t.mutation(internal.liveNotifications.finish, {
    deliveryId: job._id,
    claim: job.claim,
    failure: "destinationUnavailable",
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(job._id)))?.failure,
    "destinationUnavailable"
  )
})

test("enabling live notifications with missing control-plane configuration returns a safe error before Twitch lookup", async (t) => {
  const f = await fixture()
  await overrideTwitchClientId(t, undefined)
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, config),
    {
      data: "Twitch server configuration is unavailable. Try again later.",
    }
  )
  assert.equal(
    f.providerRequests.some((request) => {
      const url = new URL(request)
      return (
        url.hostname.endsWith("twitch.tv") ||
        url.pathname.endsWith("oauth_twitch") ||
        url.pathname === "/v1/users/owner"
      )
    }),
    false
  )
  assert.deepEqual(
    await f.t.run((ctx) =>
      ctx.db.query("guildLiveNotificationConfigs").collect()
    ),
    []
  )
  assert.deepEqual(f.subscriptionRequests, [])
})

test("configuration-unavailable event processing schedules retries and recovers without losing the delivery", async (t) => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const id = await receiveEvent(f.t, event)
  const restore = await overrideTwitchClientId(t, undefined)
  f.providerRequests.length = 0
  const scheduledBefore = await f.t.run((ctx) =>
    ctx.db.system.query("_scheduled_functions").collect()
  )
  for (let attempt = 1; attempt <= 2; attempt++) {
    await f.t.action(internal.liveNotificationActions.processEvent, {
      eventId: id,
    })
    const pending = await f.t.run((ctx) => ctx.db.get(id))
    assert.equal(pending?.state, "pending")
    assert.equal(pending?.attempts, attempt)
    assert.equal(pending?.failure, undefined)
    const scheduled = await f.t.run((ctx) =>
      ctx.db.system.query("_scheduled_functions").collect()
    )
    assert.equal(scheduled.length, scheduledBefore.length + attempt)
    const retry = scheduled.at(-1)
    assert.ok(retry)
    assert.equal(retry.name, "liveNotificationActions:processEvent")
    assert.deepEqual(retry.args, [{ eventId: id }])
    assert.ok(
      retry.scheduledTime >= (pending?.createdAt ?? 0) + attempt * 30000
    )
  }
  assert.deepEqual(f.providerRequests, [])
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.query("twitchLiveDeliveries").collect()),
    []
  )
  restore()
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: id,
  })
  const processed = await f.t.run((ctx) => ctx.db.get(id))
  assert.equal(processed?.state, "processed")
  assert.equal(processed?.attempts, 3)
  const deliveries = await f.t.run((ctx) =>
    ctx.db.query("twitchLiveDeliveries").collect()
  )
  assert.equal(deliveries.length, 1)
  assert.equal(deliveries[0]?.eventId, id)
  assert.equal(deliveries[0]?.state, "pending")
})

test("configuration-unavailable event processing retains durable failure evidence after bounded retry exhaustion", async (t) => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const id = await receiveEvent(f.t, event)
  await overrideTwitchClientId(t, undefined)
  f.providerRequests.length = 0
  for (let attempt = 0; attempt < 3; attempt++)
    await f.t.action(internal.liveNotificationActions.processEvent, {
      eventId: id,
    })
  const failed = await f.t.run((ctx) => ctx.db.get(id))
  assert.equal(failed?.state, "failed")
  assert.equal(failed?.attempts, 3)
  assert.equal(failed?.failure, "providerUnavailable")
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: id,
  })
  assert.deepEqual(await f.t.run((ctx) => ctx.db.get(id)), failed)
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.query("twitchLiveDeliveries").collect()),
    []
  )
  assert.deepEqual(f.providerRequests, [])
})

test("configuration-unavailable begin preserves the claim for expiry and retry instead of terminal finish", async (t) => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const id = await receiveEvent(f.t, event)
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: id,
  })
  const [job] = await claimJobs(f.t, {
    secret,
    discordGuildIds: [guildDiscordId],
  })
  assert.ok(job)
  const claimed = await f.t.run((ctx) => ctx.db.get(job._id))
  assert.equal(claimed?.state, "claimed")
  const restore = await overrideTwitchClientId(t, undefined)
  f.providerRequests.length = 0
  assert.equal(
    await f.t.action(internal.liveNotificationActions.begin, {
      deliveryId: job._id,
      claim: job.claim,
      configUpdatedAt: job.config.updatedAt,
    }),
    false
  )
  assert.deepEqual(await f.t.run((ctx) => ctx.db.get(job._id)), claimed)
  assert.deepEqual(f.providerRequests, [])
  await f.t.mutation(internal.liveNotifications.expire, {
    deliveryId: job._id,
    claim: job.claim,
  })
  assert.equal((await f.t.run((ctx) => ctx.db.get(job._id)))?.state, "pending")
  restore()
  const [retry] = await claimJobs(f.t, {
    secret,
    discordGuildIds: [guildDiscordId],
  })
  assert.ok(retry)
  assert.equal(retry._id, job._id)
  assert.equal(
    await f.t.action(internal.liveNotificationActions.begin, {
      deliveryId: retry._id,
      claim: retry.claim,
      configUpdatedAt: retry.config.updatedAt,
    }),
    true
  )
  assert.equal((await f.t.run((ctx) => ctx.db.get(job._id)))?.state, "sending")
})

test("padded Twitch configuration returns only safe configuration-unavailable metadata without provider lookup", async (t) => {
  const f = await fixture({ managerIsOwner: true })
  await overrideTwitchClientId(t, " test-client ")
  const view = await f.manager.action(api.liveNotificationActions.get, {
    discordGuildId: guildDiscordId,
  })
  assert.deepEqual(view.source, { status: "configurationUnavailable" })
  assert.deepEqual(f.providerRequests, [])
})

test("processing provider outages leaves durable evidence after bounded retry exhaustion", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const id = await receiveEvent(f.t, event)
  f.setUnavailable()
  for (let attempt = 0; attempt < 3; attempt++)
    await f.t.action(internal.liveNotificationActions.processEvent, {
      eventId: id,
    })
  assert.equal((await f.t.run((ctx) => ctx.db.get(id)))?.state, "failed")
  assert.equal((await f.t.run((ctx) => ctx.db.get(id)))?.attempts, 3)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchLiveDeliveries").collect()))
      .length,
    0
  )
})

test("delayed deliveries remain eligible while the same stream is live and fail closed on provider outage", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const id = await receiveEvent(f.t, event)
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: id,
  })
  const old = await f.t.run((ctx) =>
    ctx.db.query("twitchLiveDeliveries").unique()
  )
  assert.ok(old)
  await f.t.run((ctx) =>
    ctx.db.patch(old._id, { createdAt: Date.now() - 16 * 60000 })
  )
  const [job] = await claimJobs(f.t, {
    secret,
    discordGuildIds: [guildDiscordId],
  })
  assert.ok(job)
  const input = {
    deliveryId: job._id,
    claim: job.claim,
    configUpdatedAt: job.config.updatedAt,
  }
  f.setUnavailable()
  assert.equal(
    await f.t.action(internal.liveNotificationActions.begin, input),
    false
  )
  assert.equal((await f.t.run((ctx) => ctx.db.get(job._id)))?.state, "claimed")
})

test("owner candidates fail closed for missing Discord authority, disabled users, malformed and duplicate data", async () => {
  for (const change of [
    "ownerMissing",
    "discordMissing",
    "discordDuplicate",
    "twitchMalformed",
    "twitchDuplicate",
    "disabled",
  ] as const) {
    const f = await fixture()
    await f.t.run(async (ctx) => {
      if (change === "ownerMissing")
        await ctx.db.patch(f.ids.guildId, { ownerDiscordId: undefined })
      if (change === "discordMissing")
        await ctx.db.delete(f.ids.ownerDiscordAccountId)
      if (change === "disabled")
        await ctx.db.patch(f.ids.ownerId, { status: "disabled" })
      if (change === "discordDuplicate" || change === "twitchDuplicate") {
        const row = await ctx.db.get(
          change === "discordDuplicate"
            ? f.ids.ownerDiscordAccountId
            : f.ids.twitchAccountId!
        )
        assert.ok(row)
        const { _id: _id, _creationTime: _creationTime, ...fields } = row
        await ctx.db.insert("linkedAccounts", fields)
      }
      if (change === "twitchMalformed")
        await ctx.db.patch(f.ids.twitchAccountId!, { providerAccountId: "bad" })
    })
    const view = await f.manager.action(api.liveNotificationActions.get, {
      discordGuildId: guildDiscordId,
    })
    assert.notEqual(view.source.status, "ready", change)
    await assert.rejects(
      f.manager.action(api.liveNotificationActions.update, config)
    )
  }
})

test("current Clerk and OAuth evidence selects a replacement Twitch row while preserving historical rows", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  await f.t.run((ctx) =>
    ctx.db.insert("linkedAccounts", {
      userId: f.ids.ownerId,
      provider: "twitch",
      providerAccountId: "444",
      scopes: ["channel:bot"],
      createdAt: 2,
      updatedAt: 2,
    })
  )
  f.setLinkedId("444")
  f.setTokenId("444")
  const view = await f.manager.action(api.liveNotificationActions.get, {
    discordGuildId: guildDiscordId,
  })
  assert.equal(view.source.status, "ready")
  if (view.source.status === "ready")
    assert.equal(view.source.broadcasterId, "444")
  await f.manager.action(api.liveNotificationActions.update, config)
  const old = await f.t.query(internal.liveNotifications.configured, {
    broadcasterId: "222",
  })
  const current = await f.t.query(internal.liveNotifications.configured, {
    broadcasterId: "444",
  })
  assert.equal(old.targets.length, 0)
  assert.equal(current.targets.length, 1)
  f.setLinkedId(undefined)
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).source.status,
    "stale"
  )
  await f.t.run((ctx) =>
    ctx.db.patch(f.ids.guildId, { ownerDiscordId: managerDiscordId })
  )
  assert.notEqual(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).source.status,
    "ready"
  )
})

test("bounded owner verification never exceeds its worker limit and preserves result order", async () => {
  let running = 0
  let peak = 0
  const result = await boundedMap(
    Array.from({ length: 30 }, (_, i) => i),
    8,
    async (value) => {
      peak = Math.max(peak, ++running)
      await Promise.resolve()
      running--
      return value * 2
    }
  )
  assert.equal(peak, 8)
  assert.deepEqual(
    result,
    Array.from({ length: 30 }, (_, i) => i * 2)
  )
  await assert.rejects(boundedMap([1], 0, async (value) => value))
})

test("send reservation rejects linked authority changed while provider verification was in flight", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const id = await receiveEvent(f.t, event)
  await f.t.action(internal.liveNotificationActions.processEvent, {
    eventId: id,
  })
  const [job] = await claimJobs(f.t, {
    secret,
    discordGuildIds: [guildDiscordId],
  })
  assert.ok(job)
  const fetchProvider = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith("/validate"))
      await f.t.run((ctx) =>
        ctx.db.patch(f.ids.twitchAccountId!, { updatedAt: 2 })
      )
    return fetchProvider(input, init)
  }
  assert.equal(
    await f.t.action(internal.liveNotificationActions.begin, {
      deliveryId: job._id,
      claim: job.claim,
      configUpdatedAt: job.config.updatedAt,
    }),
    false
  )
  assert.equal((await f.t.run((ctx) => ctx.db.get(job._id)))?.state, "claimed")
})

test("delivery state distinguishes retryable preflight, deterministic failure and ambiguous send", async () => {
  for (const failure of [
    "networkError",
    "roleUnavailable",
    "sendOutcomeUnknown",
  ]) {
    const f = await fixture()
    await f.manager.action(api.liveNotificationActions.update, config)
    const id = await receiveEvent(f.t, event)
    await f.t.action(internal.liveNotificationActions.processEvent, {
      eventId: id,
    })
    const [job] = await claimJobs(f.t, {
      secret,
      discordGuildIds: [guildDiscordId],
    })
    assert.ok(job)
    if (failure === "sendOutcomeUnknown")
      assert.equal(
        await f.t.action(internal.liveNotificationActions.begin, {
          deliveryId: job._id,
          claim: job.claim,
          configUpdatedAt: job.config.updatedAt,
        }),
        true
      )
    await f.t.mutation(internal.liveNotifications.finish, {
      deliveryId: job._id,
      claim: job.claim,
      failure,
    })
    const row = await f.t.run((ctx) => ctx.db.get(job._id))
    assert.equal(
      row?.state,
      failure === "networkError"
        ? "claimed"
        : failure === "roleUnavailable"
          ? "failed"
          : "uncertain"
    )
    if (failure === "networkError") {
      await f.t.mutation(internal.liveNotifications.expire, {
        deliveryId: job._id,
        claim: job.claim,
      })
      assert.equal(
        (await claimJobs(f.t, { secret, discordGuildIds: [guildDiscordId] }))
          .length,
        1
      )
    } else
      assert.equal(
        (await claimJobs(f.t, { secret, discordGuildIds: [guildDiscordId] }))
          .length,
        0
      )
  }
})

test("delayed notifications send only if their original stream session is still live", async () => {
  for (const streamId of ["9001", "9002"]) {
    const f = await fixture()
    await f.manager.action(api.liveNotificationActions.update, config)
    const id = await receiveEvent(f.t, { ...event, streamId })
    await f.t.action(internal.liveNotificationActions.processEvent, {
      eventId: id,
    })
    const row = await f.t.run((ctx) =>
      ctx.db.query("twitchLiveDeliveries").unique()
    )
    assert.ok(row)
    await f.t.run((ctx) =>
      ctx.db.patch(row._id, { createdAt: Date.now() - 16 * 60000 })
    )
    const [job] = await claimJobs(f.t, {
      secret,
      discordGuildIds: [guildDiscordId],
    })
    assert.ok(job)
    assert.equal(
      await f.t.action(internal.liveNotificationActions.begin, {
        deliveryId: job._id,
        claim: job.claim,
        configUpdatedAt: job.config.updatedAt,
      }),
      streamId === "9001"
    )
    if (streamId === "9002")
      assert.equal(
        (await f.t.run((ctx) => ctx.db.get(job._id)))?.failure,
        "streamEnded"
      )
  }
})

test("retention cleanup deletes bounded old dedupe batches and prevents old session resurrection", async (t) => {
  const clock = Date.now()
  t.mock.method(Date, "now", () => clock)
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  await f.t.run(async (ctx) => {
    for (let i = 0; i < 105; i++) {
      const eventId = await ctx.db.insert("twitchLiveEvents", {
        ...event,
        streamId: String(1000 + i),
        state: "processed",
        attempts: 1,
        createdAt: Date.now() - 32 * 86400000,
      })
      await ctx.db.insert("twitchLiveDeliveries", {
        ...event,
        guildId: f.ids.guildId,
        eventId,
        state: "sent",
        attempts: 1,
        createdAt: clock - 32 * 86400000,
        updatedAt: clock - 32 * 86400000,
      })
    }
    await ctx.db.insert("twitchLiveEvents", {
      ...event,
      streamId: "recent",
      state: "processed",
      attempts: 1,
      createdAt: clock - 31 * 86400000 + 60000,
    })
  })
  await f.t.mutation(internal.liveNotifications.cleanup, {})
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchLiveDeliveries").collect()))
      .length,
    5
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchLiveEvents").collect())).length,
    6
  )
  await f.t.mutation(internal.liveNotifications.cleanup, {})
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchLiveDeliveries").collect()))
      .length,
    0
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("guildAuditEvents").collect())).length,
    1
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("twitchLiveEvents").collect())).length,
    1
  )
  assert.equal(
    await f.t.mutation(internal.liveNotifications.receive, {
      ...event,
      startedAt: new Date(Date.now() - 32 * 86400000).toISOString(),
    }),
    null
  )
})

test("durable announcement reservation resumes before send and never replays an ambiguous or completed send", async () => {
  const f = await fixture()
  const owner = f.t.withIdentity({ subject: "owner" })
  f.setScopes(["channel:bot", "moderator:read:followers"])
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: true,
    template: "Hi {user}",
  })
  const eventJson = JSON.stringify({
    broadcaster_user_id: "222",
    broadcaster_user_login: "channel",
    broadcaster_user_name: "Channel",
    user_name: "Viewer",
  })
  const request = {
    secret: "test-runtime-secret",
    messageId: "restart-event",
    key: "follow",
    broadcasterId: "222",
    eventJson,
  }
  // Simulate a response lost after the real mutation commits, then a fresh worker.
  const reserved = await f.t.action(
    api.twitchEventSubActions.reserveEvent,
    request
  )
  assert.equal(reserved.kind, "pending")
  assert.equal(
    (
      await f.t.action(api.twitchEventSubActions.pendingEvents, {
        secret: request.secret,
      })
    ).events[0]?.eventJson,
    eventJson
  )
  assert.equal(
    (await f.t.action(api.twitchEventSubActions.reserveEvent, request)).kind,
    "pending"
  )
  const [first, concurrent] = await Promise.all(
    ["first", "second"].map((attempt) =>
      f.t.action(api.twitchEventSubActions.beginDispatch, {
        secret: request.secret,
        messageId: request.messageId,
        attempt,
      })
    )
  )
  assert.equal(Number(first) + Number(concurrent), 1)
  await f.t.action(api.twitchEventSubActions.finishDispatch, {
    secret: request.secret,
    messageId: request.messageId,
    attempt: first ? "first" : "second",
    sent: false,
  })
  assert.equal(
    (await f.t.action(api.twitchEventSubActions.reserveEvent, request)).kind,
    "terminal"
  )
  assert.equal(
    (
      await f.t.action(api.twitchEventSubActions.pendingEvents, {
        secret: request.secret,
      })
    ).events.length,
    0
  )
  const next = { ...request, messageId: "successful-event" }
  await f.t.action(api.twitchEventSubActions.reserveEvent, next)
  assert.equal(
    await f.t.action(api.twitchEventSubActions.beginDispatch, {
      secret: request.secret,
      messageId: next.messageId,
      attempt: "success",
    }),
    true
  )
  await f.t.action(api.twitchEventSubActions.finishDispatch, {
    secret: request.secret,
    messageId: next.messageId,
    attempt: "success",
    sent: true,
  })
  assert.equal(
    (await f.t.action(api.twitchEventSubActions.reserveEvent, next)).kind,
    "terminal"
  )
  assert.equal(
    await f.t.action(api.twitchEventSubActions.beginDispatch, {
      secret: request.secret,
      messageId: next.messageId,
      attempt: "repeat",
    }),
    false
  )
})

test("central dispatch authorization ignores disabled, missing, stale, unlinked and inactive announcement owners", async () => {
  const f = await fixture()
  const owner = f.t.withIdentity({ subject: "owner" })
  f.setScopes(["channel:bot", "channel:read:subscriptions"])
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "subscriptionGift",
    enabled: true,
  })
  const receipt = {
    secret: "test-runtime-secret",
    key: "subscriptionGift",
    broadcasterId: "222",
    messageId: "gift-pending",
  }
  assert.equal(
    (await f.t.action(api.twitchEventSubActions.reserveEvent, receipt)).kind,
    "pending"
  )
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "subscriptionGift",
    enabled: false,
  })
  assert.equal(
    await f.t.action(api.twitchEventSubActions.beginDispatch, {
      secret: receipt.secret,
      messageId: receipt.messageId,
      attempt: "after-disable",
    }),
    false
  )
  assert.equal(
    (
      await f.t.action(api.twitchEventSubActions.reserveEvent, {
        ...receipt,
        messageId: "disabled",
      })
    ).kind,
    "ignored"
  )
  assert.equal(
    (
      await f.t.action(api.twitchEventSubActions.reserveEvent, {
        ...receipt,
        key: "follow",
        messageId: "missing",
      })
    ).kind,
    "ignored"
  )
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "subscriptionGift",
    enabled: true,
  })
  f.setLinkedId("333")
  assert.equal(
    (
      await f.t.action(api.twitchEventSubActions.reserveEvent, {
        ...receipt,
        messageId: "stale",
      })
    ).kind,
    "ignored"
  )
  f.setLinkedId(undefined)
  assert.equal(
    (
      await f.t.action(api.twitchEventSubActions.reserveEvent, {
        ...receipt,
        messageId: "unlinked",
      })
    ).kind,
    "ignored"
  )
  f.setLinkedId("222")
  await f.t.run((ctx) => ctx.db.patch(f.ids.ownerId, { status: "disabled" }))
  assert.equal(
    (
      await f.t.action(api.twitchEventSubActions.reserveEvent, {
        ...receipt,
        messageId: "inactive",
      })
    ).kind,
    "ignored"
  )
})

test("same-state callback change releases old identity and reconciles one replacement; template-only edits touch nothing", async () => {
  const f = await fixture()
  const owner = f.t.withIdentity({ subject: "owner" })
  f.setScopes(["channel:bot", "moderator:read:followers"])
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: true,
  })
  const result = await owner.mutation(internal.twitchEventSub.save, {
    broadcasterId: "222",
    key: "follow",
    enabled: true,
    template: "Hello {user}",
    callback: "https://next.example/eventsub",
    botId: "111",
  })
  assert.equal(result.subscriptions.length, 2)
  for (const subscription of result.subscriptions)
    await f.t.action(internal.twitchEventSubActions.reconcile, { subscription })
  assert.equal(f.externalSubscriptions.length, 1)
  assert.equal(
    f.externalSubscriptions[0]?.transport.callback,
    "https://next.example/eventsub"
  )
  assert.equal(
    (
      await owner.mutation(internal.twitchEventSub.save, {
        broadcasterId: "222",
        key: "follow",
        enabled: true,
        template: "Welcome {user}",
        callback: "https://next.example/eventsub",
        botId: "111",
      })
    ).subscriptions.length,
    0
  )
})

test("retry targets paginate historical rows and exclude completed cleanups", async () => {
  const f = await fixture()
  const owner = f.t.withIdentity({ subject: "owner" })
  f.setScopes(["channel:bot", "moderator:read:followers"])
  await owner.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: true,
  })
  await f.t.run(async (ctx) => {
    for (let n = 0; n < 60; n++)
      await ctx.db.insert("twitchEventSubscriptions", {
        identity: `old-${n}`,
        key: "follow",
        broadcasterId: "222",
        callback: `https://old${n}.example/eventsub`,
        condition: { broadcaster_user_id: "222", moderator_user_id: "222" },
        consumers: [],
        revision: 1,
        status: n % 2 ? "disabled" : "failed",
        updatedAt: n,
      })
  })
  let cursor: string | undefined
  let seen = 0
  let pages = 0
  do {
    const page = await f.t.query(internal.twitchEventSub.retryTarget, {
      key: "follow",
      userId: f.ids.ownerId,
      cursor,
    })
    assert.ok(page.targets.length <= 25)
    seen += page.targets.length
    pages++
    cursor = page.cursor ?? undefined
  } while (cursor)
  assert.equal(pages, 3)
  assert.equal(seen, 31)
})

test("projection never asserts cached authority; client mismatch requires reconnect and remains rejected", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const projection = await f.manager.query(api.liveNotifications.projection, {
    discordGuildId: guildDiscordId,
  })
  assert.equal(projection.source.status, "stale")
  assert.equal(projection.discordStatus, "unavailable")
  f.setClientId("wrong-application")
  assert.deepEqual(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).source,
    { status: "stale" }
  )
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.update, config),
    /reconnect Twitch and sync/
  )
  f.setClientId("test-client")
  const { verifyOwnerTwitch } = await import("./lib/verifyOwnerTwitch")
  const current = await verifyOwnerTwitch(
    await f.t.query(internal.liveNotifications.owner, {
      guildId: f.ids.guildId,
    }),
    ["channel:bot"],
    "test-client"
  )
  assert.equal(current.status, "ready")
  if (current.status === "ready")
    assert.deepEqual(current.scopes, ["channel:bot"])
  f.setPermissions("0")
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).discordStatus,
    "unavailable"
  )
  f.setLinkedId("333")
  assert.equal(
    (
      await f.manager.action(api.liveNotificationActions.get, {
        discordGuildId: guildDiscordId,
      })
    ).source.status,
    "stale"
  )
})

test("announcement authorization rejects account evidence changed during provider verification", async () => {
  const f = await fixture({ managerIsOwner: true })
  f.setScopes(["channel:bot", "moderator:read:followers"])
  await f.manager.action(api.twitchEventSubActions.updateAnnouncement, {
    key: "follow",
    enabled: true,
  })
  const request = {
    secret: "test-runtime-secret",
    key: "follow",
    broadcasterId: "222",
    messageId: "authority-race",
  }
  await f.t.action(api.twitchEventSubActions.reserveEvent, request)
  const provider = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    if (new URL(String(input)).pathname.endsWith("validate"))
      await f.t.run((ctx) =>
        ctx.db.patch(f.ids.ownerDiscordAccountId, {
          updatedAt: 2,
          providerAccountId: managerDiscordId,
        })
      )
    return provider(input, init)
  }
  assert.equal(
    await f.t.action(api.twitchEventSubActions.beginDispatch, {
      secret: request.secret,
      messageId: request.messageId,
      attempt: "changed-authority",
    }),
    false
  )
})

test("owner changes during provider verification cannot return a cached display for the previous owner", async () => {
  const f = await fixture()
  const before = await f.manager.query(api.liveNotifications.projection, {
    discordGuildId: guildDiscordId,
  })
  const base = globalThis.fetch
  let changed = false
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (!changed && url.pathname.endsWith("validate")) {
      changed = true
      await f.t.run((ctx) =>
        ctx.db.patch(f.ids.guildId, {
          ownerDiscordId: managerDiscordId,
          updatedAt: Date.now(),
        })
      )
    }
    return base(input, init)
  }
  await assert.rejects(
    f.manager.action(api.liveNotificationActions.get, {
      discordGuildId: guildDiscordId,
    }),
    /connection changed/
  )
  const after = await f.manager.query(api.liveNotifications.projection, {
    discordGuildId: guildDiscordId,
  })
  assert.notEqual(after.ownerKey, before.ownerKey)
  assert.equal(
    JSON.stringify(after).includes("private-owner-twitch-token"),
    false
  )
})

test("stream subscription repair stops after three retries or earlier recovery", async () => {
  const f = await fixture()
  await f.manager.mutation(internal.liveNotifications.save, {
    ...config,
    expectedBroadcasterId: "222",
    expectedOwnerDiscordId: ownerDiscordId,
  })
  const row = (await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").unique()
  ))!
  const subscription = row._id
  const reconcile = (attempt: number) =>
    f.t.action(internal.twitchEventSubActions.reconcile, {
      subscription,
      attempt,
    })
  const retries = async () =>
    (
      await f.t.run((ctx) =>
        ctx.db.system.query("_scheduled_functions").collect()
      )
    ).filter(
      (job) =>
        job.name.endsWith("twitchEventSubActions:reconcile") &&
        job.args[0]?.attempt
    ).length
  f.setSubscriptionUnavailable(true)
  for (const key of ["streamOnline", "streamOffline"]) {
    await f.t.run((ctx) => ctx.db.patch(subscription, { key }))
    const before = await retries()
    for (let attempt = 0; attempt <= 3; attempt++) await reconcile(attempt)
    assert.equal(await retries(), before + 3)
    await f.t.run((ctx) => ctx.db.patch(subscription, { status: "ready" }))
    await reconcile(1)
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(subscription)))?.status,
      "ready"
    )
    assert.equal(await retries(), before + 3)
  }
})

test("Twitch roles use matching authorized chat evidence without a runtime row", async (t) => {
  const f = await fixture()
  await activateChat(t, f.t)
  await f.t
    .withIdentity({ subject: "owner" })
    .action(api.twitchChatActions.retry, {})
  const { roleEligibility } = await import("./lib/cleoRoleEligibility")
  await f.t.run(async (ctx) => {
    assert.equal(await ctx.db.query("twitchBotRuntime").first(), null)
    const row = (await ctx.db.query("twitchEventSubscriptions").unique())!
    const role = async () =>
      (await roleEligibility(ctx, ownerDiscordId)).twitchBotUser
    assert.equal(await role(), "eligible")
    await ctx.db.patch(row._id, { broadcasterId: "333" })
    assert.equal(await role(), "notEligible")
    await ctx.db.patch(row._id, {
      broadcasterId: row.broadcasterId,
      status: "revoked",
    })
    assert.equal(await role(), "notEligible")
    await ctx.db.patch(row._id, { status: "ready", authorizationRevoked: true })
    assert.equal(await role(), "notEligible")
  })
})

test("stream transport revocation and lost verification share a bounded repair budget", async () => {
  const f = await fixture()
  await f.manager.mutation(internal.liveNotifications.save, {
    ...config,
    expectedBroadcasterId: "222",
    expectedOwnerDiscordId: ownerDiscordId,
  })
  const row = (await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").unique()
  ))!
  const subscription = row._id
  const jobs = async () =>
    (
      await f.t.run((ctx) =>
        ctx.db.system.query("_scheduled_functions").collect()
      )
    )
      .filter(
        (job) =>
          job.name.endsWith("twitchEventSubActions:reconcile") &&
          job.args[0]?.attempt
      )
      .map((job) => job.args[0].attempt)
  const revoke = (reason: string) =>
    f.t.mutation(internal.twitchEventSub.webhookState, {
      subscriptionId: "provider",
      revoked: true,
      reason,
    })
  await f.t.run((ctx) =>
    ctx.db.patch(subscription, { subscriptionId: "provider", status: "ready" })
  )
  await revoke("notification_failures_exceeded")
  await revoke("notification_failures_exceeded")
  assert.deepEqual(await jobs(), [1])
  f.setSubscriptionUnavailable(true)
  for (const attempt of [1, 2, 3]) {
    await f.t.mutation(internal.twitchEventSub.acquire, {
      subscription,
      lease: "lease",
    })
    await f.t.mutation(internal.twitchEventSub.settle, {
      subscription,
      lease: "lease",
      revision: (await f.t.run((ctx) => ctx.db.get(subscription)))!.revision,
      status: "connecting",
      subscriptionId: "provider",
    })
    await f.t.action(internal.twitchEventSubActions.confirmSubscription, {
      subscription,
      attempt: 2,
      subscriptionId: "obsolete",
    })
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(subscription)))?.status,
      "connecting"
    )
    await revoke("webhook_callback_verification_failed")
    await f.t.action(internal.twitchEventSubActions.confirmSubscription, {
      subscription,
      attempt: 2,
      subscriptionId: "provider",
      repairAttempt: attempt,
    })
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(subscription)))?.status,
      "providerUnavailable"
    )
  }
  assert.deepEqual(await jobs(), [1, 2, 3])
  await f.t.run((ctx) =>
    ctx.db.patch(subscription, { key: "streamOffline", status: "ready" })
  )
  await revoke("webhook_callback_verification_failed")
  assert.deepEqual(await jobs(), [1, 2, 3, 1])
  await revoke("authorization_revoked")
  await revoke("notification_failures_exceeded")
  await f.t.action(internal.twitchEventSubActions.reconcile, {
    subscription,
    attempt: 1,
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(subscription)))?.status,
    "revoked"
  )
  assert.deepEqual(await jobs(), [1, 2, 3, 1])
})

test("stream revocation retires only a stale provider result that was not adopted", async () => {
  const f = await fixture()
  await f.manager.action(api.liveNotificationActions.update, config)
  const row = (await f.t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").unique()
  ))!
  const subscription = row._id
  const current = row.subscriptionId!
  assert.ok(current)
  await f.t.mutation(internal.twitchEventSub.acquire, {
    subscription,
    lease: "old",
  })
  await f.t.mutation(internal.twitchEventSub.webhookState, {
    subscriptionId: current,
    revoked: true,
    reason: "notification_failures_exceeded",
  })
  const settle = (subscriptionId: string) =>
    f.t.mutation(internal.twitchEventSub.settle, {
      subscription,
      lease: "old",
      revision: row.revision,
      status: "ready",
      subscriptionId,
    })
  await settle(current)
  for (const id of ["orphan", "adopted"]) {
    f.externalSubscriptions.push({ ...f.externalSubscriptions[0]!, id })
    await settle(id)
  }
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(subscription)))?.status,
    "providerUnavailable"
  )
  await f.t.run((ctx) =>
    ctx.db.patch(subscription, { subscriptionId: "adopted", status: "ready" })
  )
  await flushImmediate(f.t)
  assert.deepEqual(
    f.externalSubscriptions.map((s) => s.id),
    [current, "adopted"]
  )
})
