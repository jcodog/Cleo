import assert from "node:assert/strict"
import { test, beforeEach, afterEach, mock } from "node:test"
import { convexTest } from "convex-test"
import { api, internal } from "./_generated/api"
import schema from "./schema"
const originalFetch = globalThis.fetch
beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }))
afterEach(() => mock.timers.reset())
process.env.TWITCH_CHAT_PRESENCE_ENABLED = "true"
process.env.TWITCH_CLIENT_ID = "timer-test-client"
process.env.TWITCH_BOT_USER_ID = "999"
process.env.TWITCH_WORKER_SECRET = "timer-test-worker"
process.env.TWITCH_CLIENT_SECRET = "timer-test-client-secret"
process.env.TWITCH_EVENTSUB_CALLBACK_URL = "https://dev.example/eventsub"
process.env.TWITCH_EVENTSUB_SECRET = "timer-test-eventsub-secret"
process.env.CLERK_SECRET_KEY = "timer-test-clerk-secret"

const modules = {
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./twitchChat.ts": () => import("./twitchChat"),
  "./twitchTimers.ts": () => import("./twitchTimers"),
  "./twitchTimerActions.ts": () => import("./twitchTimerActions"),
}
const config = {
  name: "Links",
  enabled: true,
  intervalMinutes: 5,
  minimumMessages: 1,
  messages: ["first", "second"],
}

test("runtime query workload stays bounded for 100 distinct, grouped and inactive owners", async (tc) => {
  const { runtimePage } = await import("./twitchTimers")
  const handler: (
    ctx: import("./_generated/server").QueryCtx,
    args: { since: number }
  ) => Promise<
    import("convex/server").FunctionReturnType<
      typeof internal.twitchTimers.runtimePage
    >
  > = Reflect.get(runtimePage, "_handler")
  const costs: number[] = []
  for (const mode of ["distinct", "grouped", "inactive"] as const) {
    const t = convexTest(schema, modules)
    await t.run(async (ctx) => {
      for (let i = 0; i < 100;) {
        const userId = await ctx.db.insert("users", {
          clerkUserId: `cost-${i}`,
          role: "user",
          email: `cost-${i}@example.com`,
          createdAt: 1,
          updatedAt: 1,
        })
        const broadcasterId = String(1000 + i)
        for (const provider of ["discord", "twitch"] as const)
          await ctx.db.insert("linkedAccounts", {
            userId,
            provider,
            providerAccountId:
              provider === "twitch" ? broadcasterId : `discord-${i}`,
            scopes: [],
            createdAt: 1,
            updatedAt: 1,
          })
        if (mode === "grouped")
          await ctx.db.insert("twitchTimerGrants", {
            userId,
            broadcasterId,
            expiresAt: Date.now() + 600000,
            reason: "workload",
          })
        const size = mode === "grouped" ? 3 : 1
        for (let order = 0; order < size && i < 100; order++, i++)
          await ctx.db.insert("twitchTimerGroups", {
            ...config,
            messages: ["x".repeat(500)],
            userId,
            broadcasterId,
            order,
            revision: 1,
            cursor: 0,
            updatedAt: Date.now(),
            deleted: mode === "inactive" && i % 2 === 0,
            enabled: mode !== "inactive",
          })
      }
    })
    const counts = { get: 0, queries: new Map<string, number>() }
    const result = await t.run(async (ctx) => {
      const query = ctx.db.query.bind(ctx.db),
        get = ctx.db.get.bind(ctx.db)
      tc.mock.method(
        ctx.db,
        "query",
        (...args: Parameters<typeof ctx.db.query>) => {
          counts.queries.set(args[0], (counts.queries.get(args[0]) ?? 0) + 1)
          return query(...args)
        }
      )
      tc.mock.method(
        ctx.db,
        "get",
        (...args: Parameters<typeof ctx.db.get>) => {
          counts.get++
          return get(...args)
        }
      )
      return handler(ctx, { since: 0 })
    })
    const work =
      counts.get + [...counts.queries.values()].reduce((a, b) => a + b, 0)
    tc.diagnostic(
      `${mode}: ${work} database entry calls; ${counts.queries.get("twitchTimerGrants") ?? 0} grant queries; ${counts.queries.get("twitchTimerGroups")} group queries`
    )
    assert.equal(result.groups.length, 100)
    assert.equal(
      result.groups.filter((g) => g.enabled).length,
      mode === "inactive" ? 0 : 100
    )
    costs.push(work)
  }
  assert.deepEqual(costs, [301, 103, 1])
})

test("unchanged observations skip lifecycle fan-out and repair subscriptions at a bounded observation boundary", async (tc) => {
  const { t, owner, userId } = await setup()
  let now = 1_800_000_000_000
  tc.mock.method(Date, "now", () => now)
  const id = await owner.mutation(api.twitchTimers.save, config)
  const { session } = await import("./twitchTimers")
  const handler: (
    ctx: import("./_generated/server").MutationCtx,
    args: {
      broadcasterId: string
      streamId?: string
      startedAt?: number
      observedAt: number
    }
  ) => Promise<boolean> = Reflect.get(session, "_handler")
  const observe = async (online = true, includeStart = true) => {
    let reads = 0
    const result = await t.run(async (ctx) => {
      const query = ctx.db.query.bind(ctx.db),
        get = ctx.db.get.bind(ctx.db)
      tc.mock.method(
        ctx.db,
        "query",
        (...args: Parameters<typeof ctx.db.query>) => {
          reads++
          return query(...args)
        }
      )
      tc.mock.method(
        ctx.db,
        "get",
        (...args: Parameters<typeof ctx.db.get>) => {
          reads++
          return get(...args)
        }
      )
      return handler(ctx, {
        broadcasterId: "222",
        ...(online
          ? { streamId: "100", ...(includeStart ? { startedAt } : {}) }
          : {}),
        observedAt: now,
      })
    })
    return { result, reads }
  }
  // Hold the provider's immutable stream start timestamp fixed across observations.
  const startedAt = now - 1000000
  await t.mutation(internal.twitchTimers.session, {
    broadcasterId: "222",
    streamId: "100",
    startedAt,
    observedAt: now,
  })
  await t.run((ctx) => ctx.db.patch(id, { cursor: 1 }))
  now += 1000
  const stable = await observe()
  assert.equal(stable.result, true)
  assert.equal(stable.reads, 1)
  now++
  assert.equal((await observe(true, false)).reads, 1)
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 1)
  const subscriptions = await t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").collect()
  )
  const online = subscriptions.find((row) => row.key === "streamOnline")!
  await t.run(async (ctx) => {
    for (const membership of await ctx.db
      .query("twitchEventConsumers")
      .collect())
      if (membership.consumer === `timer:${userId}:streamOnline`)
        await ctx.db.delete(membership._id)
    await ctx.db.patch(online._id, {
      status: "failed",
      consumers: [...online.consumers, "guild:discord"],
    })
  })
  now += 900000
  const repaired = await observe()
  assert.equal(repaired.result, true)
  assert.ok(repaired.reads > stable.reads)
  const member = await t.run((ctx) =>
    ctx.db
      .query("twitchEventConsumers")
      .withIndex("by_consumer", (q) =>
        q.eq("consumer", `timer:${userId}:streamOnline`)
      )
      .first()
  )
  assert.ok(member)
  await t.run((ctx) =>
    ctx.db.patch(online._id, { consumers: ["guild:discord"], status: "failed" })
  )
  now += 900000
  await observe()
  const memberships = await t.run((ctx) =>
    ctx.db
      .query("twitchEventConsumers")
      .withIndex("by_consumer", (q) =>
        q.eq("consumer", `timer:${userId}:streamOnline`)
      )
      .collect()
  )
  assert.equal(memberships.length, 1)
  assert.ok(
    (await t.run((ctx) => ctx.db.get(online._id)))?.consumers.includes(
      `timer:${userId}:streamOnline`
    )
  )
  assert.ok(
    (await t.run((ctx) => ctx.db.get(online._id)))?.consumers.includes(
      "guild:discord"
    )
  )
  const jobs = async () =>
    (
      await t.run((ctx) =>
        ctx.db.system.query("_scheduled_functions").collect()
      )
    ).length
  for (const status of ["failed", "connecting"] as const) {
    for (const leaseExpiresAt of [now - 1, undefined]) {
      await t.run((ctx) =>
        ctx.db.patch(online._id, {
          status,
          lease: "abandoned",
          leaseExpiresAt,
        })
      )
      const before = await jobs()
      now += 900000
      await observe()
      assert.ok(
        (await jobs()) > before,
        "an expired reconciliation lease must not prevent repair"
      )
    }
  }
  now++
  await t.mutation(internal.twitchTimers.session, {
    broadcasterId: "222",
    observedAt: now,
  })
  now++
  assert.equal((await observe(false, false)).reads, 1)
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.sessionLive, false)
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 1)
})

test("grant expiry and restoration still maintain lifecycle consumers independently of heartbeat fast paths", async (tc) => {
  const { t, owner, userId } = await setup()
  let now = Date.now()
  tc.mock.method(Date, "now", () => now)
  await t.mutation(internal.twitchTimers.provisionTestGrant, {
    userId,
    broadcasterId: "222",
    expiresAt: now + 60000,
    reason: "expiry repair",
  })
  await owner.mutation(api.twitchTimers.save, { ...config, enabled: false })
  const id = await owner.mutation(api.twitchTimers.save, config)
  const members = () =>
    t.run((ctx) => ctx.db.query("twitchEventConsumers").collect())
  assert.equal(
    (await members()).filter((m) => m.consumer.startsWith("timer:")).length,
    2
  )
  now += 60001
  // Invoke the same handler already scheduled by grant issuance at expiresAt.
  await t.mutation(internal.twitchTimers.refreshLifecycle, { userId })
  assert.equal(
    (await members()).filter((m) => m.consumer.startsWith("timer:")).length,
    0
  )
  assert.equal(
    (await t.query(internal.twitchTimers.runtimePage, {})).groups.find(
      (g) => g.id === id
    )?.enabled,
    false
  )
  await t.mutation(internal.twitchTimers.provisionTestGrant, {
    userId,
    broadcasterId: "222",
    expiresAt: now + 60000,
    reason: "restore",
  })
  assert.equal(
    (await members()).filter((m) => m.consumer.startsWith("timer:")).length,
    2
  )
  await t.mutation(internal.twitchTimers.revokeTestGrant, { userId })
  assert.equal(
    (await members()).filter((m) => m.consumer.startsWith("timer:")).length,
    0
  )
})

test("deleting every execution phase scrubs private rotation text and fences late operations", async () => {
  for (const phase of [
    "prepared",
    "sending",
    "uncertain",
    "confirmedAwaitingSettlement",
  ] as const) {
    const { t, owner } = await setup()
    const message = `private-delete-${phase}`
    const id = await owner.mutation(api.twitchTimers.save, {
      ...config,
      messages: [message],
    })
    await t.run((ctx) =>
      ctx.db.patch(id, {
        execution: {
          id: "old-execution",
          revision: 1,
          cursor: 0,
          expiresAt: Date.now() + 60000,
          streamId: "100",
          phase: phase === "confirmedAwaitingSettlement" ? "sending" : phase,
          rotation: JSON.stringify([message]),
        },
      })
    )
    await owner.mutation(api.twitchTimers.remove, { id })
    const stored = await t.run((ctx) => ctx.db.get(id))
    assert.ok(stored?.deleted)
    assert.equal(stored.execution, undefined)
    assert.doesNotMatch(JSON.stringify(stored), /private-delete/)
    const page = await t.query(internal.twitchTimers.runtimePage, { since: 0 })
    assert.equal(page.groups.find((group) => group.id === id)?.enabled, false)
    assert.doesNotMatch(JSON.stringify(page), /private-delete/)
    assert.equal(
      await t.mutation(internal.twitchTimers.begin, {
        id,
        executionId: "old-execution",
        streamId: "100",
      }),
      false
    )
    assert.equal(
      await t.mutation(internal.twitchTimers.settle, {
        id,
        executionId: "old-execution",
        sent: true,
      }),
      null
    )
    assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 0)
  }
})

test("runtime pages share owner reads per invocation and skip tombstone expansion", async (testContext) => {
  const { t, owner, userId } = await setup()
  await t.mutation(internal.twitchTimers.provisionTestGrant, {
    userId,
    broadcasterId: "222",
    expiresAt: Date.now() + 600000,
    reason: "read accounting",
  })
  const ids = []
  for (let i = 0; i < 3; i++)
    ids.push(await owner.mutation(api.twitchTimers.save, config))
  const extra = await t.run(async (ctx) => {
    const other = await ctx.db.insert("users", {
      clerkUserId: "other",
      email: "other@example.com",
      role: "user",
      createdAt: 1,
      updatedAt: 1,
    })
    await ctx.db.insert("linkedAccounts", {
      userId: other,
      provider: "twitch",
      providerAccountId: "333",
      scopes: [],
      createdAt: 1,
      updatedAt: 1,
    })
    const template = {
      ...config,
      userId: other,
      order: 0,
      revision: 1,
      cursor: 0,
      updatedAt: Date.now(),
      deleted: false,
    }
    return [
      await ctx.db.insert("twitchTimerGroups", {
        ...template,
        broadcasterId: "333",
      }),
      await ctx.db.insert("twitchTimerGroups", {
        ...template,
        broadcasterId: "444",
        order: 1,
      }),
      await ctx.db.insert("twitchTimerGroups", {
        ...template,
        broadcasterId: "333",
        enabled: false,
        order: 2,
      }),
      await ctx.db.insert("twitchTimerGroups", {
        ...template,
        userId,
        broadcasterId: "222",
        deleted: true,
        enabled: false,
        messages: [],
        name: "Deleted group",
      }),
    ]
  })
  const { runtimePage } = await import("./twitchTimers")
  const handler: (
    ctx: import("./_generated/server").QueryCtx,
    args: { since: number }
  ) => Promise<
    import("convex/server").FunctionReturnType<
      typeof internal.twitchTimers.runtimePage
    >
  > = Reflect.get(runtimePage, "_handler")
  const reads = new Map<string, number>()
  const page = await t.run(async (ctx) => {
    const query = ctx.db.query.bind(ctx.db)
    testContext.mock.method(
      ctx.db,
      "query",
      (...args: Parameters<typeof ctx.db.query>) => {
        reads.set(args[0], (reads.get(args[0]) ?? 0) + 1)
        return query(...args)
      }
    )
    return handler(ctx, { since: 0 })
  })
  assert.equal(reads.get("linkedAccounts"), 2)
  assert.equal(reads.get("twitchTimerGrants"), 1)
  assert.equal(reads.get("twitchTimerGroups"), 1)
  assert.deepEqual(
    [...ids, ...extra].map(
      (id) => page.groups.find((group) => group.id === id)?.enabled
    ),
    [true, true, true, true, false, false, false]
  )
  await t.mutation(internal.twitchTimers.revokeTestGrant, { userId })
  const revoked = await t.query(internal.twitchTimers.runtimePage, { since: 0 })
  assert.deepEqual(
    ids.map((id) => revoked.groups.find((group) => group.id === id)?.enabled),
    [true, false, false]
  )
})

test("the action rejects known cooldowns before any Clerk or Twitch verification", async (testContext) => {
  const { t, owner, userId } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, {
    ...config,
    intervalMinutes: 6,
  })
  await readyRuntime(t)
  await readyChat(t, userId)
  let now = Date.now()
  const attemptedAt = now
  testContext.mock.method(Date, "now", () => now)
  await t.run((ctx) => ctx.db.patch(id, { lastAttemptAt: attemptedAt }))
  let external = 0
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => {
    external++
    return Response.json({})
  }
  try {
    for (const elapsed of [15000, 315000, 359999]) {
      now = attemptedAt + elapsed
      await t.run(async (ctx) => {
        const runtime = await ctx.db.query("twitchBotRuntime").first()
        await ctx.db.patch(runtime!._id, { updatedAt: now })
      })
      assert.equal(
        await t.action(api.twitchTimerActions.claim, {
          secret: "timer-test-worker",
          id,
          revision: 1,
          streamId: "100",
        }),
        null
      )
    }
    assert.equal(external, 0)
    now = attemptedAt + 360000
    await t.run(async (ctx) => {
      const runtime = await ctx.db.query("twitchBotRuntime").first()
      await ctx.db.patch(runtime!._id, { updatedAt: now })
    })
    await Promise.allSettled([
      t.action(api.twitchTimerActions.claim, {
        secret: "timer-test-worker",
        id,
        revision: 1,
        streamId: "100",
      }),
    ])
    assert.ok(external > 0)
  } finally {
    globalThis.fetch = previousFetch
  }
})
test("metadata-only saves preserve durable rotation and ordered message edits reset it", async () => {
  const { t, owner } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, config)
  await t.run((ctx) => ctx.db.patch(id, { cursor: 1 }))
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id,
    revision: 1,
    name: "Renamed",
    intervalMinutes: 10,
  })
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).groups[0]?.cursor,
    1
  )
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id,
    revision: 2,
    messages: ["second", "first"],
  })
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).groups[0]?.cursor,
    0
  )
  await assert.rejects(
    owner.mutation(api.twitchTimers.save, {
      ...config,
      id,
      revision: 3,
      messages: ["  /me hello"],
    }),
    /Invalid/
  )
})
test("stream sessions reset every group only for a new stream and fence old claims", async () => {
  const { t, owner, userId } = await setup()
  await t.mutation(internal.twitchTimers.provisionTestGrant, {
    userId,
    broadcasterId: "222",
    expiresAt: Date.now() + 60000,
    reason: "lifecycle",
  })
  const ids = [
    await owner.mutation(api.twitchTimers.save, config),
    await owner.mutation(api.twitchTimers.save, config),
  ]
  const now = Date.now()
  const session = {
    broadcasterId: "222",
    streamId: "100",
    startedAt: now - 400000,
    observedAt: now,
  }
  assert.equal(await t.mutation(internal.twitchTimers.session, session), true)
  await readyRuntime(t)
  await readyChat(t, userId)
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const evidence = await t.run(async (ctx) =>
    chatEvidence(await chatAccount(ctx, userId))
  )
  for (const id of ids)
    await t.run((ctx) =>
      ctx.db.patch(id, {
        cursor: 1,
        lastAttemptAt: now - 400000,
        sessionStartedAt: now - 400000,
      })
    )
  const claim = await t.mutation(internal.twitchTimers.claim, {
    id: ids[0]!,
    revision: 1,
    streamId: "100",
    evidence,
    verifiedAt: Date.now(),
  })
  assert.ok(claim)
  assert.equal(
    await t.mutation(internal.twitchTimers.begin, {
      id: ids[0]!,
      executionId: claim.executionId,
      streamId: "100",
    }),
    true
  )
  assert.equal(
    await t.mutation(internal.twitchTimers.begin, {
      id: ids[0]!,
      executionId: claim.executionId,
      streamId: "100",
    }),
    false
  )
  await t.mutation(internal.twitchTimers.session, {
    ...session,
    observedAt: Date.now(),
  })
  assert.equal((await t.run((ctx) => ctx.db.get(ids[0]!)))?.cursor, 1)
  await t.mutation(internal.twitchTimers.session, {
    broadcasterId: "222",
    observedAt: Date.now(),
    eventAt: Date.now(),
  })
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).groups[0]?.sessionLive,
    false
  )
  assert.equal(
    await t.mutation(internal.twitchTimers.claim, {
      id: ids[1]!,
      revision: 1,
      streamId: "100",
      evidence,
      verifiedAt: Date.now(),
    }),
    null
  )
  await t.mutation(internal.twitchTimers.session, {
    broadcasterId: "222",
    streamId: "101",
    startedAt: now,
    observedAt: Date.now(),
  })
  for (const id of ids) {
    const group = await t.run((ctx) => ctx.db.get(id))
    assert.equal(group?.cursor, 0)
    assert.equal(group?.lastAttemptAt, undefined)
    assert.equal(group?.lastSentAt, undefined)
  }
  await t.mutation(internal.twitchTimers.settle, {
    id: ids[0]!,
    executionId: claim.executionId,
    sent: true,
  })
  assert.equal((await t.run((ctx) => ctx.db.get(ids[0]!)))?.cursor, 0)
  assert.equal(
    await t.mutation(internal.twitchTimers.session, {
      broadcasterId: "222",
      observedAt: Date.now(),
      eventAt: now - 1,
    }),
    false
  )
  assert.equal(
    await t.mutation(internal.twitchTimers.session, {
      ...session,
      observedAt: Date.now(),
    }),
    false
  )
  assert.equal(
    await t.mutation(internal.twitchTimers.session, {
      broadcasterId: "333",
      observedAt: Date.now(),
    }),
    false
  )
  const subscriptions = await t.run((ctx) =>
    ctx.db.query("twitchEventSubscriptions").collect()
  )
  for (const key of ["streamOnline", "streamOffline"]) {
    assert.equal(subscriptions.filter((row) => row.key === key).length, 1)
    assert.deepEqual(subscriptions.find((row) => row.key === key)?.consumers, [
      `timer:${userId}:${key}`,
    ])
  }
})

test("an expired or crashed execution is quarantined; confirmed settlement is idempotent", async () => {
  const { t, owner, userId } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, config)
  await readyRuntime(t)
  await readyChat(t, userId)
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const evidence = await t.run(async (ctx) =>
    chatEvidence(await chatAccount(ctx, userId))
  )
  const args = {
    id,
    revision: 1,
    streamId: "100",
    evidence,
    verifiedAt: Date.now(),
  }
  await t.run((ctx) => ctx.db.patch(id, { lastAttemptAt: Date.now() - 400000 }))
  const claim = await t.mutation(internal.twitchTimers.claim, args)
  assert.ok(claim)
  await t.run((ctx) =>
    ctx.db.patch(id, {
      execution: {
        id: claim.executionId,
        revision: 1,
        streamId: "100",
        cursor: 0,
        expiresAt: 1,
        phase: "prepared",
      },
    })
  )
  assert.equal(
    await t.mutation(internal.twitchTimers.begin, {
      id,
      executionId: claim.executionId,
      streamId: "100",
    }),
    false
  )
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: claim.executionId,
    sent: false,
    definite: true,
  })
  const replacement = await t.mutation(internal.twitchTimers.claim, {
    ...args,
    verifiedAt: Date.now(),
  })
  assert.ok(replacement)
  await t.mutation(internal.twitchTimers.begin, {
    id,
    executionId: replacement.executionId,
    streamId: "100",
  })
  await t.run((ctx) =>
    ctx.db.patch(id, {
      lastAttemptAt: 1,
      execution: {
        id: replacement.executionId,
        revision: 1,
        streamId: "100",
        cursor: 0,
        expiresAt: 1,
        phase: "sending",
      },
    })
  )
  assert.equal(
    await t.mutation(internal.twitchTimers.claim, {
      ...args,
      verifiedAt: Date.now(),
    }),
    null
  )
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: replacement.executionId,
    sent: false,
  })
  assert.equal(
    (await t.run((ctx) => ctx.db.get(id)))?.execution?.phase,
    "uncertain"
  )
  // A confirmed outcome remains valid after its lease expires when it is still
  // the owning execution. Repeating it models a committed-but-lost response.
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: replacement.executionId,
    sent: true,
  })
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: replacement.executionId,
    sent: true,
  })
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: replacement.executionId,
    sent: false,
  })
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 1)
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.execution, undefined)
})

test("a confirmed in-flight send advances through metadata edits without advancing a changed rotation", async () => {
  const { t, owner, userId } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, config)
  await readyRuntime(t)
  await readyChat(t, userId)
  await t.run((ctx) => ctx.db.patch(id, { lastAttemptAt: Date.now() - 400000 }))
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const claim = await t.mutation(internal.twitchTimers.claim, {
    id,
    revision: 1,
    streamId: "100",
    verifiedAt: Date.now(),
    evidence: await t.run(async (ctx) =>
      chatEvidence(await chatAccount(ctx, userId))
    ),
  })
  assert.ok(claim)
  await t.mutation(internal.twitchTimers.begin, {
    id,
    streamId: "100",
    executionId: claim.executionId,
  })
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id,
    revision: 1,
    name: "Renamed",
  })
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: claim.executionId,
    sent: true,
  })
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 1)
})

test("restart recovers pre-POST preparation but fences the durable attempt boundary", async () => {
  for (const stage of [
    "beforeClaim",
    "prepared",
    "liveCheck",
    "queued",
    "attempt",
    "confirmed",
    "settled",
  ]) {
    const { t, owner, userId } = await setup()
    const id = await owner.mutation(api.twitchTimers.save, config)
    await readyRuntime(t)
    await readyChat(t, userId)
    await t.run((ctx) =>
      ctx.db.patch(id, { lastAttemptAt: Date.now() - 400000 })
    )
    const { chatAccount, chatEvidence } = await import("./twitchChat")
    const args = {
      id,
      revision: 1,
      streamId: "100",
      verifiedAt: Date.now(),
      evidence: await t.run(async (ctx) =>
        chatEvidence(await chatAccount(ctx, userId))
      ),
    }
    if (stage !== "beforeClaim") {
      const execution = await t.mutation(internal.twitchTimers.claim, args)
      assert.ok(execution)
      if (["attempt", "confirmed", "settled"].includes(stage)) {
        assert.equal(
          await t.mutation(internal.twitchTimers.begin, {
            id,
            executionId: execution.executionId,
            streamId: "100",
          }),
          true
        )
      }
      if (stage === "settled") {
        await t.mutation(internal.twitchTimers.settle, {
          id,
          executionId: execution.executionId,
          sent: true,
        })
        // The committed acknowledgement was lost; idempotent success is safe.
        await t.mutation(internal.twitchTimers.settle, {
          id,
          executionId: execution.executionId,
          sent: true,
        })
        assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 1)
      } else {
        await t.run(async (ctx) => {
          const row = await ctx.db.get(id)
          assert.ok(row?.execution)
          await ctx.db.patch(id, {
            execution: { ...row.execution, expiresAt: 1 },
            lastAttemptAt: 1,
          })
        })
      }
    }
    // Read durable state as a restarted worker, without any original execution object.
    const row = await t.run((ctx) => ctx.db.get(id))
    const fresh = await t.mutation(internal.twitchTimers.claim, {
      ...args,
      verifiedAt: Date.now(),
    })
    if (stage === "attempt" || stage === "confirmed" || stage === "settled") {
      assert.equal(fresh, null, `${stage} cannot blindly replay`)
    } else {
      assert.ok(fresh, `${stage} is recoverable`)
      assert.notEqual(fresh.executionId, row?.execution?.id)
      // Definite cancellation fences even a late begin response.
      await t.mutation(internal.twitchTimers.settle, {
        id,
        executionId: fresh.executionId,
        sent: false,
        definite: true,
        state: "intervalPending",
      })
      assert.equal(
        await t.mutation(internal.twitchTimers.begin, {
          id,
          executionId: fresh.executionId,
          streamId: "100",
        }),
        false
      )
    }
  }
})

test("settlement preserves offline, specific definite failure and ambiguous diagnostics", async () => {
  const { t, owner, userId } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, config)
  await readyRuntime(t)
  await readyChat(t, userId)
  await t.run((ctx) => ctx.db.patch(id, { lastAttemptAt: Date.now() - 400000 }))
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const args = {
    id,
    revision: 1,
    streamId: "100",
    verifiedAt: Date.now(),
    evidence: await t.run(async (ctx) =>
      chatEvidence(await chatAccount(ctx, userId))
    ),
  }
  for (const state of [
    "waitingForStream",
    "waitingForActivity",
    "intervalPending",
    "providerUnavailable",
    "authorizationRevoked",
    "rateLimited",
    "failed",
  ] as const) {
    await t.run((ctx) => ctx.db.patch(id, { sessionLive: true }))
    const execution = await t.mutation(internal.twitchTimers.claim, args)
    assert.ok(execution)
    if (state === "waitingForStream")
      await t.run((ctx) => ctx.db.patch(id, { sessionLive: false }))
    await t.mutation(internal.twitchTimers.settle, {
      id,
      executionId: execution.executionId,
      sent: false,
      definite: true,
      state,
    })
    assert.equal((await t.run((ctx) => ctx.db.get(id)))?.diagnostic, state)
  }
})

test("timer lifecycle consumers share Discord subscriptions and repair failed lifecycle subscriptions", async () => {
  const { t, owner, userId } = await setup()
  const { subscriptionIdentity } =
    await import("@workspace/shared/twitchEventSub")
  const subscription = await t.run(async (ctx) => {
    const id = await ctx.db.insert("twitchEventSubscriptions", {
      identity: subscriptionIdentity(
        "streamOnline",
        "222",
        "999",
        "https://dev.example/eventsub"
      ),
      key: "streamOnline",
      broadcasterId: "222",
      condition: { broadcaster_user_id: "222" },
      callback: "https://dev.example/eventsub",
      consumers: ["guild:discord"],
      revision: 1,
      status: "failed",
      updatedAt: 1,
    })
    await ctx.db.insert("twitchEventConsumers", {
      consumer: "guild:discord",
      subscription: id,
    })
    return id
  })
  const id = await owner.mutation(api.twitchTimers.save, config)
  await t.mutation(internal.twitchTimers.refreshLifecycle, { userId })
  assert.deepEqual(
    (await t.run((ctx) => ctx.db.get(subscription)))?.consumers,
    ["guild:discord", `timer:${userId}:streamOnline`]
  )
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id,
    revision: 1,
    enabled: false,
  })
  assert.deepEqual(
    (await t.run((ctx) => ctx.db.get(subscription)))?.consumers,
    ["guild:discord"]
  )
})

test("claim preflight rejects revoked capacity without provider verification, including a prepared claim", async () => {
  const { t, owner, userId } = await setup()
  await t.mutation(internal.twitchTimers.provisionTestGrant, {
    userId,
    broadcasterId: "222",
    expiresAt: Date.now() + 60000,
    reason: "capacity race",
  })
  const id = await owner.mutation(api.twitchTimers.save, config)
  const second = await owner.mutation(api.twitchTimers.save, config)
  await readyRuntime(t)
  await readyChat(t, userId)
  await t.run((ctx) =>
    ctx.db.patch(second, { lastAttemptAt: Date.now() - 400000 })
  )
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const evidence = await t.run(async (ctx) =>
    chatEvidence(await chatAccount(ctx, userId))
  )
  const claim = await t.mutation(internal.twitchTimers.claim, {
    id: second,
    revision: 1,
    streamId: "100",
    verifiedAt: Date.now(),
    evidence,
  })
  assert.ok(claim)
  await t.mutation(internal.twitchTimers.revokeTestGrant, { userId })
  assert.equal(
    await t.query(internal.twitchTimers.claimContext, {
      id: second,
      revision: 1,
      streamId: "100",
    }),
    null
  )
  assert.equal(
    await t.mutation(internal.twitchTimers.begin, {
      id: second,
      streamId: "100",
      executionId: claim.executionId,
    }),
    false
  )
  await t.run(async (ctx) => {
    const runtime = await ctx.db.query("twitchBotRuntime").first()
    await ctx.db.delete(runtime!._id)
    await ctx.db.patch(id, { lastAttemptAt: Date.now() - 400000 })
  })
  const preflight = () =>
    t.query(internal.twitchTimers.claimContext, { id, revision: 1, streamId: "100" })
  assert.ok(await preflight(), "an absent heartbeat cannot block an authorized timer")
  const { backendEnv } = await import("@workspace/env/backend")
  const presence = backendEnv.TWITCH_CHAT_PRESENCE_ENABLED
  try {
    Object.defineProperty(backendEnv, "TWITCH_CHAT_PRESENCE_ENABLED", { value: "false" })
    assert.equal(await preflight(), null, "the chat rollout switch still blocks sends")
  } finally {
    Object.defineProperty(backendEnv, "TWITCH_CHAT_PRESENCE_ENABLED", { value: presence })
  }
  await t.mutation(internal.twitchTimers.session, {
    broadcasterId: "222",
    streamId: "101",
    startedAt: Date.now(),
    observedAt: Date.now(),
  })
  await owner.mutation(api.twitchTimers.remove, { id: second })
  const third = await owner.mutation(api.twitchTimers.save, {
    ...config,
    id,
    revision: 1,
    enabled: false,
  })
  assert.equal(third, id)
  await owner.mutation(api.twitchTimers.remove, { id })
  const newGroup = await owner.mutation(api.twitchTimers.save, config)
  assert.equal((await t.run((ctx) => ctx.db.get(newGroup)))?.streamId, "101")
})

test("settlement reports the stored attempt deadline and keeps pre-fence failures recoverable", async () => {
  const { t, owner, userId } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, {
    ...config,
    intervalMinutes: 6,
  })
  await readyRuntime(t)
  await readyChat(t, userId)
  await t.run((ctx) => ctx.db.patch(id, { lastAttemptAt: Date.now() - 400000 }))
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const args = {
    id,
    revision: 1,
    streamId: "100",
    verifiedAt: Date.now(),
    evidence: await t.run(async (ctx) =>
      chatEvidence(await chatAccount(ctx, userId))
    ),
  }
  const prepared = await t.mutation(internal.twitchTimers.claim, args)
  assert.ok(prepared)
  assert.equal(
    await t.mutation(internal.twitchTimers.settle, {
      id,
      executionId: prepared.executionId,
      sent: false,
      definite: true,
      state: "providerUnavailable",
    }),
    null
  )
  const execution = await t.mutation(internal.twitchTimers.claim, args)
  assert.ok(execution)
  assert.equal(
    await t.mutation(internal.twitchTimers.begin, {
      id,
      executionId: execution.executionId,
      streamId: "100",
    }),
    true
  )
  const row = await t.run((ctx) => ctx.db.get(id))
  assert.ok(row?.lastAttemptAt)
  assert.equal(
    await t.mutation(internal.twitchTimers.settle, {
      id,
      executionId: execution.executionId,
      sent: false,
      definite: true,
      state: "rateLimited",
    }),
    row.lastAttemptAt + 360000
  )
  await t.run((ctx) =>
    ctx.db.patch(id, {
      lastAttemptAt: undefined,
      execution: {
        id: "legacy-attempt",
        revision: 1,
        cursor: 0,
        expiresAt: Date.now() + 60000,
        streamId: "100",
        phase: "sending",
      },
    })
  )
  const now = Date.now()
  const conservative = await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: "legacy-attempt",
    sent: false,
    definite: true,
    state: "failed",
  })
  assert.ok(conservative !== null && conservative >= now + 360000)
})

test("missing lifecycle configuration persists offline edits and missing Clerk configuration fails closed", async (testContext) => {
  const { backendEnv } = await import("@workspace/env/backend")
  const descriptors = Object.getOwnPropertyDescriptors(backendEnv)
  testContext.after(() => Object.defineProperties(backendEnv, descriptors))
  Object.defineProperties(backendEnv, {
    TWITCH_EVENTSUB_CALLBACK_URL: { value: undefined, configurable: true },
    TWITCH_BOT_USER_ID: { value: undefined, configurable: true },
  })
  const { t, owner, userId } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, config)
  assert.equal((await owner.query(api.twitchTimers.list, {})).groups.length, 1)
  Object.defineProperties(backendEnv, descriptors)
  await readyRuntime(t)
  await readyChat(t, userId)
  await t.run((ctx) => ctx.db.patch(id, { lastAttemptAt: Date.now() - 400000 }))
  Object.defineProperty(backendEnv, "CLERK_SECRET_KEY", {
    value: undefined,
    configurable: true,
  })
  await assert.rejects(
    t.action(api.twitchTimerActions.claim, {
      secret: "timer-test-worker",
      id,
      revision: 1,
      streamId: "100",
    }),
    /provider unavailable/
  )
})

test("overlapping Convex-clock watermarks retain edits, deletes and inserts across pages", async () => {
  const { t, owner } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, config)
  const snapshot = await t.query(internal.twitchTimers.runtimePage, {})
  assert.ok(snapshot.startedAt <= Date.now() - 119000)
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id,
    revision: 1,
    enabled: false,
  })
  // Model a mutation that started before the snapshot but committed afterward.
  await t.run((ctx) => ctx.db.patch(id, { updatedAt: snapshot.startedAt + 1 }))
  assert.equal(
    (
      await t.query(internal.twitchTimers.runtimePage, {
        since: snapshot.startedAt,
      })
    ).groups[0]?.enabled,
    false
  )
  await owner.mutation(api.twitchTimers.remove, { id })
  const replacement = await owner.mutation(api.twitchTimers.save, config)
  const delta = await t.query(internal.twitchTimers.runtimePage, {
    since: snapshot.startedAt,
  })
  assert.equal(
    delta.groups.find((group) => group.id === id)?.messages.length,
    0
  )
  assert.equal(
    delta.groups.find((group) => group.id === replacement)?.enabled,
    true
  )
})

test("configuration mutations committed between runtime pages survive the next overlapping refresh", async () => {
  const { t, owner } = await setup()
  const original = await owner.mutation(api.twitchTimers.save, config)
  const seeded = await t.run(async (ctx) => {
    const ids = []
    for (let i = 0; i < 100; i++) {
      const userId = await ctx.db.insert("users", {
        clerkUserId: `page-owner-${i}`,
        email: `${i}@example.com`,
        role: "user",
        createdAt: 1,
        updatedAt: 1,
      })
      await ctx.db.insert("linkedAccounts", {
        userId,
        provider: "twitch",
        providerAccountId: String(1000 + i),
        scopes: ["channel:bot"],
        createdAt: 1,
        updatedAt: 1,
      })
      ids.push(
        await ctx.db.insert("twitchTimerGroups", {
          ...config,
          userId,
          broadcasterId: String(1000 + i),
          order: 0,
          revision: 1,
          updatedAt: Date.now(),
          deleted: false,
          cursor: 0,
        })
      )
    }
    return ids
  })
  const first = await t.query(internal.twitchTimers.runtimePage, {})
  assert.ok(first.cursor)
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id: original,
    revision: 1,
    name: "Concurrent edit",
  })
  await owner.mutation(api.twitchTimers.remove, { id: original })
  const created = await owner.mutation(api.twitchTimers.save, config)
  await t
    .withIdentity({ subject: "page-owner-0" })
    .mutation(api.twitchTimers.save, {
      ...config,
      id: seeded[0]!,
      revision: 1,
      enabled: false,
    })
  await t.run(async (ctx) => {
    for (const id of [original, created, seeded[0]!])
      await ctx.db.patch(id, { updatedAt: first.startedAt + 1 })
  })
  const last = await t.query(internal.twitchTimers.runtimePage, {
    cursor: first.cursor,
  })
  assert.equal(last.cursor, null)
  const delta = []
  let cursor: string | undefined
  do {
    const page = await t.query(internal.twitchTimers.runtimePage, {
      since: first.startedAt,
      cursor,
    })
    delta.push(...page.groups)
    cursor = page.cursor ?? undefined
  } while (cursor)
  assert.deepEqual(delta.find((group) => group.id === original)?.messages, [])
  assert.equal(delta.find((group) => group.id === seeded[0])?.enabled, false)
  assert.equal(delta.find((group) => group.id === created)?.enabled, true)
})

test("delayed verification stamps fresh evidence and a concurrent authorization change rejects the claim", async (testContext) => {
  const { t, owner, userId } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, config)
  await readyRuntime(t)
  const subscription = await readyChat(t, userId)
  await t.run(async (ctx) => {
    await ctx.db.patch(id, { lastAttemptAt: Date.now() - 400000 })
  })
  let now = Date.now(),
    revoke = false,
    unavailable = false,
    permission = true
  testContext.mock.method(Date, "now", () => now)
  testContext.after(() => {
    globalThis.fetch = originalFetch
  })
  globalThis.fetch = async (input) => {
    const url = String(input)
    if (unavailable) throw new Error("provider outage")
    if (url.includes("oauth_access_tokens"))
      return Response.json([{ token: "test-only" }])
    if (url.includes("oauth2/validate")) {
      now += 20000
      if (revoke)
        await t.run((ctx) =>
          ctx.db.patch(subscription, {
            authorizationRevoked: true,
            status: "revoked",
          })
        )
      return Response.json({
        user_id: "222",
        login: "example",
        client_id: "timer-test-client",
        expires_in: 1000,
        scopes: permission ? ["channel:bot"] : [],
      })
    }
    return Response.json({
      id: "owner",
      external_accounts: [
        { provider: "oauth_discord", provider_user_id: "111" },
        { provider: "oauth_twitch", provider_user_id: "222" },
      ],
    })
  }
  const args = { secret: "timer-test-worker", id, revision: 1, streamId: "100" }
  const claim = await t.action(api.twitchTimerActions.claim, args)
  assert.ok(claim)
  await t.action(api.twitchTimerActions.settle, {
    secret: args.secret,
    id,
    executionId: claim.executionId,
    sent: false,
    definite: true,
  })
  permission = false
  assert.equal(await t.action(api.twitchTimerActions.claim, args), null)
  permission = true
  unavailable = true
  await assert.rejects(
    t.action(api.twitchTimerActions.claim, args),
    /provider unavailable/
  )
  unavailable = false
  revoke = true
  assert.equal(await t.action(api.twitchTimerActions.claim, args), null)
  await t.mutation(internal.twitchTimers.refreshLifecycle, { userId })
  assert.equal(
    await t.action(api.twitchTimerActions.begin, {
      secret: args.secret,
      id,
      executionId: "obsolete",
      streamId: "100",
    }),
    false
  )
  assert.equal(
    await t.action(api.twitchTimerActions.session, {
      secret: args.secret,
      broadcasterId: "222",
      streamId: "100",
      startedAt: now - 400000,
      observedAt: now,
    }),
    true
  )
})
async function setup() {
  const t = convexTest({ schema, modules })
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", {
      clerkUserId: "owner",
      email: "a@example.com",
      role: "user",
      createdAt: 1,
      updatedAt: 1,
    })
  )
  await t.run((ctx) =>
    ctx.db.insert("linkedAccounts", {
      userId,
      provider: "twitch",
      providerAccountId: "222",
      scopes: ["channel:bot"],
      createdAt: 1,
      updatedAt: 1,
    })
  )
  const owner = t.withIdentity({ subject: "owner" })
  await t.run((ctx) =>
    ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: "111",
      scopes: [],
      createdAt: 1,
      updatedAt: 1,
    })
  )
  return { t, owner, userId }
}
test("ownership, invalid inputs, concurrent free creation, test grants and lossless downgrades", async () => {
  const { t, owner, userId } = await setup()
  await assert.rejects(t.query(api.twitchTimers.list, {}), /signed in/)
  await assert.rejects(
    owner.mutation(api.twitchTimers.save, { ...config, intervalMinutes: 4 }),
    /Invalid/
  )
  const attempts = await Promise.allSettled([
    owner.mutation(api.twitchTimers.save, config),
    owner.mutation(api.twitchTimers.save, config),
  ])
  assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1)
  const first = (await owner.query(api.twitchTimers.list, {})).groups[0]!
  await assert.rejects(
    owner.mutation(api.twitchTimers.save, {
      ...config,
      id: first.id,
      revision: 0,
    }),
    /changed/
  )
  await t.run((ctx) =>
    ctx.db.insert("users", {
      clerkUserId: "attacker",
      email: "b@example.com",
      role: "user",
      createdAt: 1,
      updatedAt: 1,
    })
  )
  const attacker = t.withIdentity({ subject: "attacker" })
  await assert.rejects(
    attacker.mutation(api.twitchTimers.remove, { id: first.id }),
    /unavailable/
  )
  assert.equal(
    (await attacker.query(api.twitchTimers.list, {})).groups.length,
    0
  )
  const grant = {
    userId,
    broadcasterId: "222",
    expiresAt: Date.now() + 60000,
    reason: "QA",
  }
  await assert.rejects(
    t.mutation(internal.twitchTimers.provisionTestGrant, {
      ...grant,
      broadcasterId: "333",
    }),
    /Invalid/
  )
  await assert.rejects(
    t.mutation(internal.twitchTimers.provisionTestGrant, {
      ...grant,
      expiresAt: Date.now() + 31 * 86400_000,
    }),
    /Invalid/
  )
  await t.mutation(internal.twitchTimers.provisionTestGrant, grant)
  const secondId = await owner.mutation(api.twitchTimers.save, config)
  await owner.mutation(api.twitchTimers.save, config)
  await assert.rejects(
    owner.mutation(api.twitchTimers.save, config),
    /capacity/
  )
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).entitlement.source,
    "testGrant"
  )
  await t.mutation(internal.twitchTimers.revokeTestGrant, { userId })
  let view = await owner.query(api.twitchTimers.list, {})
  assert.deepEqual(
    view.groups.map((g) => g.locked),
    [false, true, true]
  )
  assert.equal(view.groups.length, 3)
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id: secondId,
    revision: 1,
    name: "Saved while locked",
  })
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).groups[1]?.enabled,
    true
  )
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    enabled: false,
    id: secondId,
    revision: 2,
  })
  await assert.rejects(
    owner.mutation(api.twitchTimers.save, {
      ...config,
      id: secondId,
      revision: 3,
    }),
    /Premium/
  )
  await t.mutation(internal.twitchTimers.provisionTestGrant, grant)
  view = await owner.query(api.twitchTimers.list, {})
  assert.equal(view.groups[1]?.enabled, false)
  assert.deepEqual(
    view.groups.map((g) => g.locked),
    [false, false, false]
  )
  await t.run(async (ctx) => {
    const row = await ctx.db.query("twitchTimerGrants").first()
    await ctx.db.patch(row!._id, { expiresAt: 1 })
  })
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).entitlement.limit,
    1
  )
  await owner.mutation(api.twitchTimers.remove, { id: first.id })
  const incremental = await t.query(internal.twitchTimers.runtimePage, {
    since: 0,
  })
  assert.equal(
    incremental.groups.find((g) => g.id === first.id)?.enabled,
    false
  )
  assert.deepEqual(
    incremental.groups.find((g) => g.id === first.id)?.messages,
    []
  )
  assert.equal(
    (await t.query(internal.twitchTimers.runtimePage, {})).groups.length,
    1
  )
})

async function readyRuntime(t: Awaited<ReturnType<typeof setup>>["t"]) {
  await t.run(async (ctx) => {
    for (const group of await ctx.db.query("twitchTimerGroups").collect())
      await ctx.db.patch(group._id, {
        streamId: "100",
        sessionStartedAt: Date.now(),
        sessionLive: true,
      })
  })
  await t.run((ctx) =>
    ctx.db.insert("twitchBotRuntime", {
      key: "chat-v1",
      clientId: "timer-test-client",
      botId: "999",
      updatedAt: Date.now(),
    })
  )
}
async function readyChat(
  t: Awaited<ReturnType<typeof setup>>["t"],
  userId: Awaited<ReturnType<typeof setup>>["userId"]
) {
  return t.run(async (ctx) => {
    const id = await ctx.db.insert("twitchEventSubscriptions", {
      identity: "test",
      key: "chatMessage",
      broadcasterId: "222",
      condition: { broadcaster_user_id: "222", user_id: "999" },
      callback: "https://dev.example/eventsub",
      consumers: [`chat:${userId}`],
      revision: 1,
      status: "ready",
      updatedAt: Date.now(),
    })
    await ctx.db.insert("twitchEventConsumers", {
      consumer: `chat:${userId}`,
      subscription: id,
    })
    return id
  })
}
test("worker authority handles broadcaster changes, missing accounts, revoked presence, leases and stale revisions", async () => {
  const { t, owner, userId } = await setup()
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const id = await owner.mutation(api.twitchTimers.save, config)
  await readyRuntime(t)
  const claim = async () =>
    t.mutation(internal.twitchTimers.claim, {
      streamId: "100",
      id,
      revision: 1,
      verifiedAt: Date.now(),
      evidence: await t.run(async (ctx) =>
        chatEvidence(await chatAccount(ctx, userId))
      ),
    })
  assert.equal(await claim(), null) // No chat membership.
  const subscriptionId = await readyChat(t, userId)
  assert.equal(await claim(), null) // First interval not elapsed.
  await t.run((ctx) => ctx.db.patch(id, { sessionStartedAt: undefined }))
  assert.equal(await claim(), null) // An older record falls back to creation time.
  await t.run((ctx) => ctx.db.patch(id, { lastAttemptAt: Date.now() - 360000 }))
  for (const patch of [
    { status: "revoked" as const },
    { authorizationRevoked: true },
    { broadcasterId: "333" },
    { key: "follow" },
    { condition: { broadcaster_user_id: "222", user_id: "123" } },
  ]) {
    const before = await t.run((ctx) => ctx.db.get(subscriptionId))
    await t.run((ctx) => ctx.db.patch(subscriptionId, patch))
    assert.equal(await claim(), null)
    await t.run((ctx) => ctx.db.replace(subscriptionId, before!))
  }
  await t.run((ctx) => ctx.db.patch(userId, { status: "disabled" }))
  assert.equal(await claim(), null)
  await t.run((ctx) => ctx.db.patch(userId, { status: "active" }))
  await t.run((ctx) =>
    ctx.db.patch(id, {
      execution: {
        id: "old",
        cursor: 0,
        revision: 1,
        expiresAt: Date.now() + 60000,
      },
    })
  )
  assert.equal(await claim(), null)
  await t.run((ctx) => ctx.db.patch(id, { execution: undefined }))
  const acquired = await claim()
  assert.ok(acquired)
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id,
    revision: 1,
    messages: ["edited"],
  })
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: acquired.executionId,
    sent: true,
  })
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 0)
  const twitch = await t.run((ctx) => ctx.db.query("linkedAccounts").first())
  await t.run((ctx) => ctx.db.patch(twitch!._id, { providerAccountId: "333" }))
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).groups[0]
      ?.broadcasterChanged,
    true
  )
  await assert.rejects(
    owner.mutation(api.twitchTimers.save, { ...config, id, revision: 2 }),
    /previously linked/
  )
  await t.run((ctx) => ctx.db.delete(twitch!._id))
  await assert.rejects(
    owner.mutation(api.twitchTimers.save, config),
    /Connect and sync/
  )
  await t.mutation(internal.twitchTimers.revokeTestGrant, { userId })
  await owner.mutation(api.twitchTimers.remove, { id })
  assert.equal(
    await t.query(internal.twitchTimers.claimContext, {
      id,
      revision: 1,
      streamId: "100",
    }),
    null
  )
  await t.run((ctx) => ctx.db.delete(id))
  assert.equal(
    await t.query(internal.twitchTimers.claimContext, {
      id,
      revision: 1,
      streamId: "100",
    }),
    null
  )
  await t.mutation(internal.twitchTimers.diagnose, {
    id,
    revision: 1,
    state: "ready",
  })
})
test("runtime loading paginates bounded records and does not read deleted history on startup", async () => {
  const { t, userId } = await setup()
  await t.run(async (ctx) => {
    for (let i = 0; i < 101; i++)
      await ctx.db.insert("twitchTimerGroups", {
        ...config,
        userId,
        broadcasterId: "222",
        order: i,
        revision: 1,
        updatedAt: Date.now(),
        cursor: 0,
        deleted: false,
      })
  })
  const first = await t.query(internal.twitchTimers.runtimePage, {})
  assert.equal(first.groups.length, 100)
  assert.ok(first.cursor)
  const last = await t.query(internal.twitchTimers.runtimePage, {
    cursor: first.cursor,
  })
  assert.equal(last.groups.length, 1)
  assert.equal(last.cursor, null)
})

test("downgraded groups cannot claim sends and simultaneous claims have one winner", async () => {
  const { t, owner, userId } = await setup()
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  await t.mutation(internal.twitchTimers.provisionTestGrant, {
    userId,
    broadcasterId: "222",
    expiresAt: Date.now() + 60000,
    reason: "QA",
  })
  const first = await owner.mutation(api.twitchTimers.save, config)
  const second = await owner.mutation(api.twitchTimers.save, config)
  await t.mutation(internal.twitchTimers.revokeTestGrant, { userId })
  await readyRuntime(t)
  await readyChat(t, userId)
  await t.run(async (ctx) => {
    for (const id of [first, second])
      await ctx.db.patch(id, { lastAttemptAt: Date.now() - 360000 })
  })
  const evidence = await t.run(async (ctx) =>
    chatEvidence(await chatAccount(ctx, userId))
  )
  const claims = await Promise.all(
    [first, first, second].map((id) =>
      t.mutation(internal.twitchTimers.claim, {
        streamId: "100",
        id,
        revision: 1,
        evidence,
        verifiedAt: Date.now(),
      })
    )
  )
  assert.equal(claims.filter(Boolean).length, 1)
  assert.equal(claims[2], null)
})
test("authenticated worker actions verify current Clerk/Twitch evidence and reject unauthorized callers", async (testContext) => {
  const { t, owner, userId } = await setup()
  const secret = "timer-test-worker"
  const id = await owner.mutation(api.twitchTimers.save, config)
  await assert.rejects(
    t.action(api.twitchTimerActions.page, { secret: "wrong" }),
    /Unauthorized/
  )
  assert.equal(
    (await t.action(api.twitchTimerActions.page, { secret })).groups.length,
    1
  )
  assert.equal(
    await t.action(api.twitchTimerActions.claim, {
      streamId: "100",
      secret,
      id,
      revision: 1,
    }),
    null
  )
  let currentBroadcaster = "222",
    providerDown = false
  testContext.after(() => {
    globalThis.fetch = originalFetch
  })
  globalThis.fetch = async (input: string | URL | Request) => {
    if (providerDown) throw new Error("provider unavailable")
    const url = String(input)
    return Response.json(
      url.includes("oauth_access_tokens")
        ? [{ token: "test-only-token" }]
        : url.includes("oauth2/validate")
          ? {
              user_id: currentBroadcaster,
              login: "example",
              client_id: "timer-test-client",
              expires_in: 1000,
              scopes: ["channel:bot"],
            }
          : {
              id: "owner",
              email_addresses: [],
              external_accounts: [
                { provider: "oauth_discord", provider_user_id: "111" },
                {
                  provider: "oauth_twitch",
                  provider_user_id: currentBroadcaster,
                },
              ],
            }
    )
  }
  providerDown = true
  assert.equal(
    await t.action(api.twitchTimerActions.claim, {
      streamId: "100",
      secret,
      id,
      revision: 1,
    }),
    null
  )
  providerDown = false
  currentBroadcaster = "333"
  assert.equal(
    await t.action(api.twitchTimerActions.claim, {
      streamId: "100",
      secret,
      id,
      revision: 1,
    }),
    null
  )
  currentBroadcaster = "222"
  await readyRuntime(t)
  await readyChat(t, userId)
  await t.run((ctx) => ctx.db.patch(id, { lastAttemptAt: Date.now() - 360000 }))
  const claimed = await t.action(api.twitchTimerActions.claim, {
    streamId: "100",
    secret,
    id,
    revision: 1,
  })
  assert.ok(claimed)
  await t.action(api.twitchTimerActions.settle, {
    secret,
    id,
    executionId: claimed.executionId,
    sent: true,
  })
  await t.action(api.twitchTimerActions.diagnose, {
    secret,
    id,
    revision: 1,
    state: "waitingForActivity",
  })
  await owner.mutation(api.twitchTimers.remove, { id })
  assert.equal(
    await t.action(api.twitchTimerActions.claim, {
      streamId: "100",
      secret,
      id,
      revision: 1,
    }),
    null
  )
})

test("claims fail closed, fence conflicts, keep cooldowns and advance only confirmed rotation", async () => {
  const { chatAccount, chatEvidence } = await import("./twitchChat")
  const { t, owner, userId } = await setup()
  const id = await owner.mutation(api.twitchTimers.save, config)
  const evidence = await t.run(async (ctx) =>
    chatEvidence(await chatAccount(ctx, userId))
  )
  const claim = () =>
    t.mutation(internal.twitchTimers.claim, {
      streamId: "100",
      id,
      revision: 1,
      evidence,
      verifiedAt: Date.now(),
    })
  assert.equal(await claim(), null)
  await t.mutation(internal.twitchTimers.diagnose, {
    id,
    revision: 1,
    state: "waitingForActivity",
  })
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).groups[0]?.diagnostic,
    "waitingForActivity"
  )
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: "obsolete",
    sent: true,
  })
  await t.run((ctx) => ctx.db.patch(id, { enabled: false }))
  assert.equal(await claim(), null)
  await t.run((ctx) => ctx.db.patch(id, { enabled: true }))
  assert.equal(
    await t.mutation(internal.twitchTimers.claim, {
      streamId: "100",
      id,
      revision: 2,
      evidence,
      verifiedAt: Date.now(),
    }),
    null
  )
  assert.equal(
    await t.mutation(internal.twitchTimers.claim, {
      streamId: "100",
      id,
      revision: 1,
      evidence,
      verifiedAt: 1,
    }),
    null
  )
  // An interrupted execution is not replayed and remains uncertain in the projection.
  await t.run((ctx) =>
    ctx.db.patch(id, {
      execution: {
        id: "execution",
        revision: 1,
        cursor: 0,
        expiresAt: Date.now() + 60000,
      },
      lastAttemptAt: Date.now(),
    })
  )
  assert.equal(
    (await owner.query(api.twitchTimers.list, {})).groups[0]?.diagnostic,
    "uncertain"
  )
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: "wrong",
    sent: true,
  })
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: "execution",
    sent: false,
  })
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 0)
  await t.run((ctx) =>
    ctx.db.patch(id, {
      execution: {
        id: "success",
        revision: 1,
        cursor: 0,
        expiresAt: Date.now() + 60000,
      },
    })
  )
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: "success",
    sent: true,
  })
  const group = await t.run((ctx) => ctx.db.get(id))
  assert.equal(group?.cursor, 1)
  assert.ok(group?.lastSentAt)
  await t.run(async (ctx) => {
    await ctx.db.insert("twitchBotRuntime", {
      key: "chat-v1",
      clientId: "timer-test-client",
      botId: "999",
      updatedAt: Date.now(),
    })
    const subscription = await ctx.db.insert("twitchEventSubscriptions", {
      identity: "test",
      key: "chatMessage",
      broadcasterId: "222",
      condition: { broadcaster_user_id: "222", user_id: "999" },
      callback: "https://dev.example/eventsub",
      consumers: [`chat:${userId}`],
      revision: 1,
      status: "ready",
      updatedAt: Date.now(),
    })
    await ctx.db.insert("twitchEventConsumers", {
      consumer: `chat:${userId}`,
      subscription,
    })
    await ctx.db.patch(id, {
      streamId: "100",
      sessionLive: true,
      sessionStartedAt: Date.now() - 360000,
      lastAttemptAt: Date.now() - 300001,
      lastSentAt: Date.now() - 300001,
    })
  })
  const acquired = await claim()
  assert.ok(acquired)
  assert.equal(acquired.message, "second")
  assert.equal(await claim(), null)
  await t.mutation(internal.twitchTimers.settle, {
    id,
    executionId: acquired.executionId,
    sent: true,
  })
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.cursor, 0)
  assert.equal(await claim(), null)
})

test("only the worker sees configuration revisions including same-time edits and deletion", async () => {
  const { t, owner } = await setup()
  const { createHmac } = await import("node:crypto")
  const watch = (secret = "timer-test-worker") =>
    t.query(api.twitchChat.workerChanges, {
      proof: Uint8Array.from(
        createHmac("sha256", secret)
          .update("cleo:twitch:workerChanges:v1")
          .digest()
      ).buffer,
    })
  await assert.rejects(watch("wrong"), /Unauthorized Twitch worker/)
  assert.deepEqual(await watch(), { revision: 0, pending: false })
  const id = await owner.mutation(api.twitchTimers.save, config)
  assert.equal((await watch()).revision, 1)
  await owner.mutation(api.twitchTimers.save, {
    ...config,
    id,
    revision: 1,
    name: "Changed",
  })
  assert.equal((await watch()).revision, 2)
  await owner.mutation(api.twitchTimers.remove, { id })
  assert.equal((await watch()).revision, 3)
  const receipt = await t.run((ctx) =>
    ctx.db.insert("twitchWebhookReceipts", {
      messageId: "private",
      createdAt: Date.now(),
      state: "pending",
    })
  )
  assert.deepEqual(await watch(), { revision: 3, pending: true })
  await t.run((ctx) => ctx.db.patch(receipt, { state: "sending" }))
  assert.equal((await watch()).pending, false)
})
