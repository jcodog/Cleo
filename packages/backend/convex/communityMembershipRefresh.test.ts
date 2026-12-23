import assert from "node:assert/strict"
import { afterEach, beforeEach, mock, test } from "node:test"
import { convexTest } from "convex-test"
import schema from "./schema"
import { api, internal } from "./_generated/api"
import { requireDiscordGuildManager } from "./lib/auth"

process.env.CLERK_SECRET_KEY = "fixture-clerk"
process.env.CLEO_OFFICIAL_GUILD_ID = "999999999999999999"
beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }))
afterEach(() => mock.timers.reset())
const modules = {
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./communityRoles.ts": () => import("./communityRoles"),
  "./communityActions.ts": () => import("./communityActions"),
  "./queries/dashboard/discord/guilds/manageable.ts": () =>
    import("./queries/dashboard/discord/guilds/manageable"),
  "./queries/dashboard/discord/install/context.ts": () =>
    import("./queries/dashboard/discord/install/context"),
  "./actions/dashboard/discord/guilds/syncDashboardGuilds.ts": () =>
    import("./actions/dashboard/discord/guilds/syncDashboardGuilds"),
}

test("normal dashboard refresh restores expired evidence only after full current-identity verification", async (t) => {
  const f = await fixture()
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  await f.t.run((ctx) =>
    ctx.db.patch(f.guilds[0]!.membershipId, {
      managementVerifiedAt: Date.now() - 300001,
    })
  )
  await assert.rejects(f.access(), /Verified Discord guild management/)
  const previous = globalThis.fetch
  let mismatchedIdentity = false
  let replaceIdentity = true
  globalThis.fetch = async (input) => {
    const url = String(input)
    if (url.includes("oauth_access_tokens")) {
      if (replaceIdentity) {
        now += 10
        await f.t.run((ctx) => ctx.db.patch(f.accountId, { createdAt: now }))
        replaceIdentity = false
      }
      return Response.json([{ token: "fixture-oauth" }])
    }
    if (url.endsWith("/users/@me"))
      return Response.json({
        id: mismatchedIdentity ? "222222222222222222" : discordUserId,
      })
    return Response.json([
      {
        id: f.guilds[0]!.externalId,
        name: "Community",
        owner: true,
        permissions: "8",
      },
    ])
  }
  t.after(() => {
    globalThis.fetch = previous
  })
  const sync = api.actions.dashboard.discord.guilds.syncDashboardGuilds.sync
  assert.equal(
    (await f.manager.action(sync, {})).status,
    "discordGuildDiscoveryUnavailable",
    "A link replaced during provider verification must invalidate its pre-fetch timestamp"
  )
  assert.equal((await f.manager.action(sync, {})).status, "ready")
  await f.access()
  const evidence = await f.t.run((ctx) => ctx.db.get(f.guilds[0]!.membershipId))
  mismatchedIdentity = true
  now += 300001
  assert.equal(
    (await f.manager.action(sync, {})).status,
    "discordGuildDiscoveryUnavailable"
  )
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.get(f.guilds[0]!.membershipId)),
    evidence
  )
})
test("Discord membership reads retry only a rejected OAuth credential and recheck identity", async (t) => {
  const { readDiscordMemberships } = await import("./lib/communityRefresh")
  let tokens = 0
  let status = 401
  let identities = 0
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  globalThis.fetch = async (input) => {
    const url = String(input)
    if (url.includes("oauth_access_tokens"))
      return Response.json([{ token: String(++tokens) }])
    if (url.endsWith("/users/@me")) {
      identities++
      return Response.json({ id: discordUserId })
    }
    return tokens === 2 ? Response.json([]) : new Response(null, { status })
  }
  assert.deepEqual(await readDiscordMemberships("manager", discordUserId), [])
  assert.equal(identities, 2)
  for (status of [401, 403, 429, 503]) {
    const before = tokens
    await assert.rejects(readDiscordMemberships("manager", discordUserId), {
      status,
    })
    assert.equal(tokens - before, status === 401 ? 2 : 1)
  }
})
const discordUserId = "111111111111111111"
async function fixture(count = 1) {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "manager",
      email: "manager@example.com",
      role: "user",
      createdAt: now - 10000,
      updatedAt: now,
    })
    const accountId = await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: discordUserId,
      scopes: [],
      createdAt: now - 10000,
      updatedAt: now,
    })
    const guilds = []
    for (let i = 0; i < count; i++) {
      const externalId = String(300000000000000000n + BigInt(i))
      const guildId = await ctx.db.insert("guilds", {
        discordGuildId: externalId,
        name: `Community ${i}`,
        ownerDiscordId: discordUserId,
        botInstallationVerifiedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      const membershipId = await ctx.db.insert("discordGuildMemberships", {
        guildId,
        userId,
        discordUserId,
        canManage: true,
        isOwner: true,
        permissions: "8",
        managementVerifiedAt: now - 1000,
        createdAt: now - 1000,
        updatedAt: now - 1000,
      })
      guilds.push({ guildId, membershipId, externalId })
    }
    return { userId, accountId, guilds }
  })
  const manager = t.withIdentity({ subject: "manager" })
  const state = () =>
    t.run((ctx) => ctx.db.query("discordGuildRefreshes").unique())
  const refresh = (
    guilds: { id: string; owner?: boolean; permissions?: string }[]
  ) =>
    t.mutation(internal.communityRoles.refreshGuilds, {
      observedAt: Date.now(),
      userId: ids.userId,
      discordUserId,
      guilds,
    })
  async function drain() {
    for (let i = 0; i < 30; i++) {
      const row = await state()
      if (row?.state !== "pending") return
      await t.mutation(internal.communityRoles.continueGuildRefresh, {
        id: row._id,
        revision: row.revision,
      })
    }
    assert.fail("Refresh did not converge within bounded test batches")
  }
  return {
    t,
    ...ids,
    manager,
    state,
    refresh,
    drain,
    access: (guildId = ids.guilds[0]!.guildId) =>
      manager.run((ctx) => requireDiscordGuildManager(ctx, guildId)),
  }
}

test("delayed provider snapshots cannot overwrite newer permission revocation", async (t) => {
  const f = await fixture()
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const update = (observedAt: number, permissions: string) =>
    f.t.mutation(internal.communityRoles.refreshGuilds, {
      userId: f.userId,
      discordUserId,
      observedAt,
      guilds: [{ id: f.guilds[0]!.externalId, owner: false, permissions }],
    })
  await update(now, "0")
  const latest = await f.state()
  await update(now - 1, "8")
  assert.deepEqual(await f.state(), latest)
  await assert.rejects(f.access(), /Verified Discord guild management/)
  await update(++now, "8")
  await f.access()
})

test("205 stored memberships reconcile past the first page and interrupted refreshes deny stale dashboard authority", async () => {
  const f = await fixture(205)
  const tail = f.guilds.at(-1)!
  await f.access(tail.guildId)
  await f.refresh([
    { id: f.guilds[0]!.externalId, owner: true, permissions: "8" },
  ])
  assert.equal((await f.state())?.state, "pending")
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(tail.membershipId)))?.revokedAt,
    undefined
  )
  await assert.rejects(
    f.access(tail.guildId),
    /Verified Discord guild management/
  )
  assert.deepEqual(
    await f.manager.query(
      api.queries.dashboard.discord.guilds.manageable.list,
      {}
    ),
    []
  )
  const checkpoint = (await f.state())!
  const { reconcileDiscordGuildRefresh } =
    await import("./lib/discordGuildRefresh")
  let gets = 0
  await f.t.run((ctx) =>
    reconcileDiscordGuildRefresh(
      {
        ...ctx,
        db: new Proxy(ctx.db, {
          get(db, property) {
            if (property === "get")
              return (...args: Parameters<typeof db.get>) => {
                gets++
                return db.get(...args)
              }
            return Reflect.get(db, property)
          },
        }),
      },
      checkpoint._id,
      checkpoint.revision
    )
  )
  assert.ok(
    gets <= 103,
    `A stored-membership batch performed ${gets} document reads`
  )
  await f.drain()
  assert.equal((await f.state())?.state, "complete")
  const revoked = await f.t.run((ctx) => ctx.db.get(tail.membershipId))
  assert.equal(revoked?.canManage, false)
  assert.equal(revoked?.isOwner, false)
  assert.ok(revoked?.revokedAt)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(tail.guildId)))?.ownerDiscordId,
    undefined
  )
  await assert.rejects(
    f.access(tail.guildId),
    /Verified Discord guild management/
  )
  await f.access()
})

test("generation fencing, expiry and relinking cannot turn an unfinished refresh into authority", async (t) => {
  const f = await fixture(120)
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const incoming = f.guilds.map(({ externalId }) => ({
    id: externalId,
    owner: true,
    permissions: "8",
  }))
  await f.refresh(incoming)
  const old = (await f.state())!
  now++
  await f.refresh(incoming)
  const latest = await f.state()
  await f.t.mutation(internal.communityRoles.continueGuildRefresh, {
    id: old._id,
    revision: old.revision,
  })
  assert.deepEqual(await f.state(), latest)
  await f.t.mutation(internal.communityRoles.continueGuildRefresh, {
    id: old._id,
    revision: latest!.revision,
  })
  assert.equal((await f.state())?.phase, "incoming")
  assert.equal((await f.state())?.offset, 50)
  await assert.rejects(f.access(), /Verified Discord guild management/)
  now += 300000
  await f.drain()
  assert.equal((await f.state())?.state, "failed")
  await assert.rejects(f.access(), /Verified Discord guild management/)
  await f.refresh(incoming)
  await f.t.run((ctx) =>
    ctx.db.patch(f.accountId, { providerAccountId: "222222222222222222" })
  )
  await f.drain()
  assert.equal((await f.state())?.state, "failed")
  await assert.rejects(f.access(), /Verified Discord guild management/)
})

test("fresh owners, Administrators and Manage Server users keep their intended access; loss, TTL and replaced identities revoke it", async (t) => {
  const f = await fixture()
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  for (const [owner, permissions, roleEligible] of [
    [true, "0", true],
    [false, "8", true],
    [false, "32", false],
  ] as const) {
    now++
    await f.refresh([{ id: f.guilds[0]!.externalId, owner, permissions }])
    await f.access()
    const roles = await f.manager.query(api.communityRoles.current, {})
    assert.equal(
      roles?.communityOwner === "eligible" ||
        roles?.communityManager === "eligible",
      roleEligible
    )
  }
  now++
  await f.refresh([
    { id: f.guilds[0]!.externalId, owner: false, permissions: "0" },
  ])
  await assert.rejects(f.access(), /Verified Discord guild management/)
  assert.equal(
    (await f.manager.query(api.communityRoles.current, {}))?.communityManager,
    "notEligible"
  )
  now++
  await f.refresh([
    { id: f.guilds[0]!.externalId, owner: false, permissions: "8" },
  ])
  now += 299999
  await f.access()
  now++
  await assert.rejects(f.access(), /Verified Discord guild management/)
  assert.notEqual(
    (await f.manager.query(api.communityRoles.current, {}))?.communityManager,
    "eligible"
  )
  await f.t.run((ctx) =>
    ctx.db.patch(f.guilds[0]!.membershipId, { managementVerifiedAt: now + 1 })
  )
  await assert.rejects(f.access(), /Verified Discord guild management/)
  await f.t.run((ctx) =>
    ctx.db.patch(f.accountId, { providerAccountId: "222222222222222222" })
  )
  await assert.rejects(f.access(), /Verified Discord guild management/)
  assert.deepEqual(
    await f.manager.query(
      api.queries.dashboard.discord.guilds.manageable.list,
      {}
    ),
    []
  )
})

for (const failure of ["missing token", "rejected token"] as const)
  test(`refreshEligibility maps a ${failure} to Discord reconnect guidance`, async (t) => {
    const f = await fixture()
    const previous = globalThis.fetch
    t.after(() => {
      globalThis.fetch = previous
    })
    globalThis.fetch = async (input) => {
      if (String(input).includes("oauth_access_tokens"))
        return Response.json(
          failure === "missing token" ? [] : [{ token: "fixture-oauth" }]
        )
      return new Response(null, { status: 401 })
    }
    await assert.rejects(
      f.manager.action(api.communityActions.refreshEligibility, {}),
      /Reconnect Discord in Connected accounts, then try again/
    )
    assert.equal(await f.state(), null)
  })

for (const failure of ["provider", "duplicate", "bound"] as const)
  test(`failed Discord pagination (${failure}) never records a partial snapshot or renews authority`, async (t) => {
    const f = await fixture()
    const before = await f.t.run((ctx) => ctx.db.get(f.guilds[0]!.membershipId))
    let pages = 0
    const previous = globalThis.fetch
    globalThis.fetch = async (input) => {
      const url = String(input)
      if (url.includes("oauth_access_tokens"))
        return Response.json([{ token: "fixture-oauth" }])
      if (url.endsWith("/users/@me"))
        return Response.json({ id: discordUserId })
      pages++
      if (pages === 2 && failure === "provider")
        return new Response(null, { status: 503 })
      const offset = failure === "duplicate" ? 0 : (pages - 1) * 200
      return Response.json(
        Array.from({ length: 200 }, (_, i) => ({
          id: String(400000000000000000n + BigInt(offset + i)),
          owner: true,
          permissions: "8",
        }))
      )
    }
    t.after(() => {
      globalThis.fetch = previous
    })
    await assert.rejects(
      f.manager.action(api.communityActions.refreshEligibility, {}),
      /unavailable|pagination|supported bound/
    )
    assert.equal(await f.state(), null)
    assert.deepEqual(
      await f.t.run((ctx) => ctx.db.get(f.guilds[0]!.membershipId)),
      before
    )
    assert.equal(pages, failure === "bound" ? 5 : 2)
  })

test("deleted guild records revoke previously verified memberships even when their Discord ID is cached", async (t) => {
  const f = await fixture()
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const guild = f.guilds[0]!
  const incoming = [{ id: guild.externalId, owner: true, permissions: "8" }]
  await f.refresh(incoming)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(guild.membershipId)))?.discordGuildId,
    guild.externalId
  )
  await f.t.run((ctx) => ctx.db.delete(guild.guildId))
  now += 10
  await f.refresh(incoming)
  const membership = await f.t.run((ctx) => ctx.db.get(guild.membershipId))
  assert.equal(membership?.canManage, false)
  assert.ok(membership?.revokedAt)
  await assert.rejects(f.access(), /Verified Discord guild management/)
})

test("removed guilds revoke legacy memberships still present in Discord snapshots", async (t) => {
  const f = await fixture()
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const guild = f.guilds[0]!
  await f.t.run(async (ctx) => {
    await ctx.db.patch(guild.membershipId, {
      discordGuildId: undefined,
      canManage: true,
      isOwner: true,
      permissions: "8",
    })
    await ctx.db.patch(guild.guildId, { botLeftAt: now })
  })
  now += 10
  await f.refresh([{ id: guild.externalId, owner: true, permissions: "8" }])
  const membership = await f.t.run((ctx) => ctx.db.get(guild.membershipId))
  assert.equal(membership?.discordGuildId, guild.externalId)
  assert.equal(membership?.canManage, false)
  assert.equal(membership?.isOwner, false)
  assert.equal(membership?.permissions, "0")
  assert.ok(membership?.revokedAt)
})

test("repeated revoked memberships avoid redundant guild reads and writes", async (t) => {
  const f = await fixture(120)
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  await f.refresh([])
  await f.drain()
  const target = f.guilds[110]!
  const before = await f.t.run((ctx) => ctx.db.get(target.membershipId))
  assert.equal(before?.discordGuildId, target.externalId)
  assert.equal(before?.canManage, false)
  now += 10
  await f.refresh([])
  const checkpoint = await f.state()
  assert.ok(checkpoint && checkpoint.state === "pending")
  const guildIds = new Set(f.guilds.map(({ guildId }) => String(guildId)))
  let redundantGuildGets = 0
  const { reconcileDiscordGuildRefresh } =
    await import("./lib/discordGuildRefresh")
  await f.t.run((ctx) =>
    reconcileDiscordGuildRefresh(
      {
        ...ctx,
        db: new Proxy(ctx.db, {
          get(db, property) {
            if (property === "get")
              return (...args: Parameters<typeof db.get>) => {
                if (guildIds.has(String(args[0]))) redundantGuildGets++
                return db.get(...args)
              }
            return Reflect.get(db, property)
          },
        }),
      },
      checkpoint._id,
      checkpoint.revision
    )
  )
  assert.equal(redundantGuildGets, 0)
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.get(target.membershipId)),
    before,
    "a revoked membership must not be rewritten on unchanged negative evidence"
  )
})

test("unchanged guild ownership causes no guild-document writes during reconciliation", async (t) => {
  const f = await fixture(120)
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const incoming = f.guilds.map(({ externalId }) => ({
    id: externalId,
    owner: true,
    permissions: "8",
  }))
  await f.refresh(incoming)
  await f.drain()
  now += 10
  await f.refresh(incoming)
  const checkpoint = await f.state()
  assert.ok(checkpoint && checkpoint.state === "pending")
  const guildIds = new Set(f.guilds.map(({ guildId }) => String(guildId)))
  let ownerPatches = 0
  const { reconcileDiscordGuildRefresh } =
    await import("./lib/discordGuildRefresh")
  await f.t.run((ctx) =>
    reconcileDiscordGuildRefresh(
      {
        ...ctx,
        db: new Proxy(ctx.db, {
          get(db, property) {
            if (property === "patch")
              return (...args: Parameters<typeof db.patch>) => {
                if (guildIds.has(String(args[0]))) ownerPatches++
                return db.patch(...args)
              }
            return Reflect.get(db, property)
          },
        }),
      },
      checkpoint._id,
      checkpoint.revision
    )
  )
  assert.equal(ownerPatches, 0)
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.guilds[0]!.guildId)))?.ownerDiscordId,
    discordUserId
  )
})

for (const count of [0, 1, 50, 101, 205, 1000])
  test(`reconciliation measures cached active guild I/O across every transaction for ${count} memberships`, async (t) => {
    const f = await fixture(count)
    let now = Date.now()
    t.mock.method(Date, "now", () => now)
    const incoming = f.guilds.map(({ externalId }) => ({
      id: externalId,
      owner: true,
      permissions: "8",
    }))
    await f.refresh(incoming)
    await f.drain()
    now += 10
    const row = await f.state()
    assert.ok(row)
    await f.t.run((ctx) =>
      ctx.db.patch(row._id, {
        state: "pending",
        phase: "existing",
        cursor: undefined,
        offset: 0,
        startedAt: now,
        revision: row.revision + 1,
      })
    )
    const guildIds = new Set(f.guilds.map(({ guildId }) => String(guildId)))
    let guildGets = 0,
      guildPatches = 0,
      membershipPatches = 0,
      calls = 0
    const queries: Record<string, number> = {}
    const membershipIds = new Set(
      f.guilds.map(({ membershipId }) => String(membershipId))
    )
    const { reconcileDiscordGuildRefresh } =
      await import("./lib/discordGuildRefresh")
    while ((await f.state())?.state === "pending") {
      assert.ok(++calls <= 30)
      await f.t.run((ctx) =>
        reconcileDiscordGuildRefresh(
          {
            ...ctx,
            db: new Proxy(ctx.db, {
              get(db, property) {
                if (property === "query")
                  return (...args: Parameters<typeof db.query>) => {
                    queries[args[0]] = (queries[args[0]] ?? 0) + 1
                    return db.query(...args)
                  }
                if (property === "get")
                  return (...args: Parameters<typeof db.get>) => {
                    if (guildIds.has(String(args[0]))) guildGets++
                    return db.get(...args)
                  }
                if (property === "patch")
                  return (...args: Parameters<typeof db.patch>) => {
                    if (guildIds.has(String(args[0]))) guildPatches++
                    if (membershipIds.has(String(args[0]))) membershipPatches++
                    return db.patch(...args)
                  }
                return Reflect.get(db, property)
              },
            }),
          },
          row._id,
          row.revision + 1
        )
      )
    }
    assert.equal(
      guildGets,
      0,
      "cached incoming memberships need no extra per-row guild get"
    )
    assert.equal(guildPatches, 0, "unchanged owners need no writes")
    assert.equal(
      queries.guilds ?? 0,
      count,
      "exactly one indexed guild lookup per incoming membership"
    )
    assert.equal(
      membershipPatches,
      count,
      "each observation refreshes authority once"
    )
    t.diagnostic(
      JSON.stringify({
        count,
        calls,
        guildGets,
        guildPatches,
        membershipPatches,
        queries,
      })
    )
    if (!count) return
    // The incoming phase must revoke a deleted guild even after skipping it above.
    await f.t.run((ctx) => ctx.db.delete(f.guilds[0]!.guildId))
    now += 10
    await f.refresh(incoming)
    await f.drain()
    assert.equal(
      (await f.t.run((ctx) => ctx.db.get(f.guilds[0]!.membershipId)))
        ?.canManage,
      false
    )
    await assert.rejects(f.access(), /Verified Discord guild management/)
    await f.t.run((ctx) =>
      ctx.db.patch(f.accountId, {
        providerAccountId: "222222222222222222",
        createdAt: ++now,
      })
    )
    await assert.rejects(f.refresh(incoming), /Discord identity changed/)
  })

test("re-created local guild identity revokes the cached old membership before recording its replacement", async (t) => {
  const f = await fixture()
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const original = f.guilds[0]!
  const incoming = [{ id: original.externalId, owner: true, permissions: "8" }]
  await f.refresh(incoming)
  const replacement = await f.t.run(async (ctx) => {
    await ctx.db.delete(original.guildId)
    return ctx.db.insert("guilds", {
      discordGuildId: original.externalId,
      name: "Re-created community",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
  })
  now += 10
  await f.refresh(incoming)
  await f.drain()
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(original.membershipId)))?.canManage,
    false
  )
  await assert.rejects(f.access(), /Verified Discord guild management/)
  await f.access(replacement)
  now += 10
  await f.refresh(incoming)
  await f.drain()
  await f.access(replacement)
})
