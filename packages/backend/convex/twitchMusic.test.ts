import assert from "node:assert/strict"
import { test } from "node:test"
import { convexTest } from "convex-test"
import { api, internal } from "./_generated/api"
import schema from "./schema"

process.env.TWITCH_WORKER_SECRET = "test-worker-secret"
process.env.TWITCH_MUSIC_PILOT_BROADCASTER_ID = "222"
process.env.TWITCH_MUSIC_PILOT_CLERK_USER_ID = "user_pilot"
process.env.CLERK_SECRET_KEY = "test-only-clerk-secret"

const modules = {
  "./_generated/server.js": () => import("./_generated/server.js"),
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
