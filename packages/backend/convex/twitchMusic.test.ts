import { createHmac } from "node:crypto"
import assert from "node:assert/strict"
import { test } from "node:test"
import { convexTest } from "convex-test"
import { api, internal } from "./_generated/api"
import schema from "./schema"

process.env.TWITCH_EVENTSUB_CALLBACK_URL = "https://dev.example/eventsub"
process.env.TWITCH_BOT_USER_ID = "999"
process.env.TWITCH_WORKER_SECRET = "test-worker-secret"
process.env.TWITCH_MUSIC_PILOT_BROADCASTER_ID = "222"
process.env.TWITCH_MUSIC_PILOT_CLERK_USER_ID = "user_pilot"
process.env.CLERK_SECRET_KEY = "test-only-clerk-secret"

const modules = {
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./queries/dashboard/account/linkedAccounts.ts": () =>
    import("./queries/dashboard/account/linkedAccounts"),
  "./queries/dashboard/twitch/connection.ts": () =>
    import("./queries/dashboard/twitch/connection"),
  "./twitchMusic.ts": () => import("./twitchMusic"),
  "./twitchMusicActions.ts": () => import("./twitchMusicActions"),
}
const args = { secret: "test-worker-secret", broadcasterId: "222" }
const scopes = [
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
]
const twitch = { provider: "oauth_twitch", provider_user_id: "222" }
const spotify = {
  id: "eac_spotify",
  provider: "oauth_spotify",
  approved_scopes: scopes,
}
const valid = { id: "user_pilot", external_accounts: [twitch, spotify] }

test("worker token broker fails closed and checks current Clerk links", async (tc) => {
  const t = convexTest(schema, modules)
  const calls: string[] = []
  let clerkUser: unknown = valid
  let tokenStatus = 200
  let conflict: unknown
  const grant = {
    token: "test-spotify-token",
    provider: "oauth_spotify",
    external_account_id: spotify.id,
    scopes,
    expires_at: Date.now() + 60000,
  }
  let tokens: unknown = [grant]

  const original = globalThis.fetch
  tc.after(() => {
    globalThis.fetch = original
  })
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    calls.push(url)
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      "Bearer test-only-clerk-secret"
    )
    if (url === "https://api.clerk.com/v1/users/user_pilot") {
      return Response.json(clerkUser)
    }
    assert.equal(
      url,
      "https://api.clerk.com/v1/users/user_pilot/oauth_access_tokens/oauth_spotify"
    )
    if (conflict && calls.length === 2)
      return Response.json(conflict, { status: 409 })
    return Response.json(tokens, {
      status: tokenStatus,
    })
  }

  await assert.rejects(
    t.action(api.twitchMusicActions.accessToken, {
      ...args,
      secret: "wrong-secret",
    }),
    /Unauthorized Twitch worker/
  )
  assert.equal(
    await t.action(api.twitchMusicActions.accessToken, {
      ...args,
      broadcasterId: "333",
    }),
    null
  )
  assert.equal(await t.action(api.twitchMusicActions.accessToken, args), null)
  assert.equal(calls.length, 0)

  const userId = await t.run((ctx) =>
    ctx.db.insert("users", {
      clerkUserId: "user_pilot",
      email: "pilot@example.com",
      role: "user",
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    })
  )

  const linkedId = await t.run((ctx) =>
    ctx.db.insert("linkedAccounts", {
      provider: "twitch",
      userId,
      providerAccountId: "222",
      scopes: ["channel:bot"],
      createdAt: 1,
      updatedAt: 1,
    })
  )
  assert.equal(await t.action(api.twitchMusicActions.accessToken, args), null)
  assert.equal(calls.length, 0)
  await t.run((ctx) => ctx.db.patch(linkedId, { songRequestsEnabled: true }))
  assert.equal(
    await t.query(internal.twitchMusic.accountEnabled, {
      clerkUserId: "user_pilot",
    }),
    true
  )

  for (const invalid of [
    null,
    { ...valid, id: "wrong-user" },
    { ...valid, external_accounts: [] },
    { ...valid, external_accounts: [spotify] },
    {
      ...valid,
      external_accounts: [{ ...twitch, provider_user_id: "333" }, spotify],
    },
    { ...valid, external_accounts: [twitch, twitch, spotify] },
    { ...valid, external_accounts: [twitch] },
    { ...valid, external_accounts: [twitch, { ...spotify, id: null }] },
    { ...valid, external_accounts: [twitch, spotify, spotify] },
    {
      ...valid,
      external_accounts: [twitch, { ...spotify, approved_scopes: [] }],
    },
  ]) {
    calls.length = 0
    clerkUser = invalid
    assert.equal(await t.action(api.twitchMusicActions.accessToken, args), null)
    assert.deepEqual(calls, ["https://api.clerk.com/v1/users/user_pilot"])
  }

  for (const approved of [scopes, scopes.join(" ")]) {
    clerkUser = {
      ...valid,
      external_accounts: [twitch, { ...spotify, approved_scopes: approved }],
    }
    calls.length = 0
    assert.equal(
      await t.action(api.twitchMusicActions.accessToken, args),
      "test-spotify-token"
    )
    assert.equal(calls.length, 2)
  }

  for (tokens of [
    [grant, grant],
    { data: [grant, grant] },
    { data: [grant], total_count: 2 },
    [{ ...grant, external_account_id: "eac_old" }],
    [{ ...grant, provider: "oauth_twitch" }],
    [{ ...grant, scopes: [] }],
    [{ ...grant, token: " " }],
    [{ ...grant, expires_at: Date.now() - 1 }],
    [{ ...grant, expires_at: Math.floor(Date.now() / 1000) - 1 }],
  ]) {
    assert.equal(await t.action(api.twitchMusicActions.accessToken, args), null)
  }
  tokens = { data: [grant] }
  assert.equal(
    await t.action(api.twitchMusicActions.accessToken, args),
    grant.token
  )
  const locked = { errors: [{ code: "resource_locked" }] }
  for (const [first, status, body, expected, count] of [
    [locked, 200, [grant], grant.token, 3],
    [locked, 409, locked, null, 3],
    [locked, 200, [grant, grant], null, 3],
    [locked, 200, [{ ...grant, external_account_id: "old" }], null, 3],
    [{ errors: [{ code: "other" }] }, 200, [grant], null, 2],
    [
      { errors: [{ code: "resource_locked" }, { code: "other" }] },
      200,
      [grant],
      null,
      2,
    ],
    [undefined, 503, locked, null, 2],
  ] as const) {
    calls.length = 0
    conflict = first
    tokenStatus = status
    tokens = body
    assert.equal(
      await t.action(api.twitchMusicActions.accessToken, args),
      expected
    )
    assert.equal(calls.length, count)
    if (count === 3) assert.equal(calls[2], calls[1])
  }
  tokenStatus = 404
  assert.equal(await t.action(api.twitchMusicActions.accessToken, args), null)
  await t.run((ctx) => ctx.db.patch(userId, { status: "disabled" }))
  calls.length = 0
  assert.equal(await t.action(api.twitchMusicActions.accessToken, args), null)
  assert.equal(calls.length, 0)
})

test("only the matching private account can opt in and the worker waits for both lifecycle consumers", async (tc) => {
  tc.mock.timers.enable({ apis: ["setTimeout"] })
  const t = convexTest(schema, modules)
  const owner = t.withIdentity({ subject: "user_pilot" })
  const foreign = t.withIdentity({ subject: "user_other" })
  const connection = api.queries.dashboard.twitch.connection.get
  const toggle = api.twitchMusic.setEnabled
  const enable = { broadcasterId: "222", enabled: true }
  const worker = (id = "222") => ({
    broadcasterId: id,
    nonce: "test",
    proof: Uint8Array.from(
      createHmac("sha256", args.secret)
        .update("cleo:twitch:music:v1:" + id + ":test")
        .digest()
    ).buffer,
  })
  const flag = () => t.query(api.twitchMusic.workerEnabled, worker())
  const [userId, other] = await t.run(async (ctx) =>
    Promise.all(
      ["user_pilot", "user_other"].map((clerkUserId) =>
        ctx.db.insert("users", {
          clerkUserId,
          email: "test@example.com",
          role: "user",
          createdAt: 1,
          updatedAt: 1,
        })
      )
    )
  )
  const link = (providerAccountId: string, user = userId!) =>
    t.run((ctx) =>
      ctx.db.insert("linkedAccounts", {
        userId: user,
        provider: "twitch",
        providerAccountId,
        scopes: ["channel:bot"],
        createdAt: 1,
        updatedAt: 1,
      })
    )
  await assert.rejects(t.mutation(toggle, enable))
  await assert.rejects(owner.mutation(toggle, enable))
  await link("222", other!)
  assert.equal(
    (await foreign.query(connection, {}))?.songRequestsEnabled,
    undefined
  )
  await assert.rejects(foreign.mutation(toggle, enable))
  const linked = await link("333")
  await assert.rejects(owner.mutation(toggle, enable))
  await t.run((ctx) => ctx.db.patch(linked, { providerAccountId: "222" }))
  assert.equal((await owner.query(connection, {}))?.songRequestsEnabled, false)
  assert.equal(await flag(), false)
  await assert.rejects(
    owner.mutation(toggle, { ...enable, broadcasterId: "333" })
  )
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const evidence = () =>
    t.run(async (ctx) => chatEvidence(await chatAccount(ctx, userId!)))
  const before = await evidence()
  await owner.mutation(toggle, enable)
  assert.equal(await evidence(), before)
  const links = await owner.query(
    api.queries.dashboard.account.linkedAccounts.listForCurrentUser,
    {}
  )
  assert.equal(links[0]?.songRequestsEnabled, undefined)
  assert.equal((await owner.query(connection, {}))?.songRequestsEnabled, true)
  await assert.rejects(
    t.query(api.twitchMusic.workerEnabled, { ...worker(), nonce: "other" }),
    /Unauthorized/
  )
  assert.equal(await flag(), false)
  const subs = await t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").take(3)
  )
  assert.deepEqual(subs.map((s) => s.key).sort(), [
    "streamOffline",
    "streamOnline",
  ])
  for (const sub of subs)
    await t.run((ctx) => ctx.db.patch(sub._id, { status: "ready" }))
  assert.equal(await flag(), true)
  assert.equal(
    await t.query(api.twitchMusic.workerEnabled, worker("333")),
    false
  )
  const extra = await link("444")
  assert.equal(await flag(), false)
  await assert.rejects(owner.mutation(toggle, enable))
  await t.run((ctx) => ctx.db.delete(extra))
  await owner.mutation(toggle, { ...enable, enabled: false })
  assert.equal(await flag(), false)
  assert.equal(
    (await t.run((ctx) => ctx.db.query("twitchEventConsumers").take(1))).length,
    0
  )
  await t.run((ctx) =>
    ctx.db.insert("twitchTimerGroups", {
      userId: userId!,
      broadcasterId: "222",
      enabled: true,
      deleted: false,
      order: 0,
      revision: 1,
      cursor: 0,
      name: "Links",
      intervalMinutes: 5,
      minimumMessages: 1,
      messages: ["hello"],
      updatedAt: 1,
    })
  )
  await owner.mutation(toggle, enable)
  await owner.mutation(toggle, { ...enable, enabled: false })
  assert.equal(
    (await t.run((ctx) => ctx.db.query("twitchEventConsumers").take(3))).length,
    2
  )
  assert.equal(await flag(), false)
  await t.run((ctx) => ctx.db.patch(userId!, { status: "disabled" }))
  await assert.rejects(owner.mutation(toggle, enable))
})
