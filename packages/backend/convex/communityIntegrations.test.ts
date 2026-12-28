import assert from "node:assert/strict"
import { test, beforeEach, afterEach, mock } from "node:test"
import { convexTest } from "convex-test"
import schema from "./schema"
import { setEventConsumer } from "./lib/twitchConsumers"
import { api, internal } from "./_generated/api"
import { createHmac, generateKeyPairSync, sign } from "node:crypto"
beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }))
afterEach(() => mock.timers.reset())

process.env.CLEO_OFFICIAL_GUILD_ID = "999999999999999999"
process.env.CLEO_COMMUNITY_ROLES_ENABLED = "false"
process.env.DISCORD_APPLICATION_ID = "888888888888888888"
process.env.DISCORD_CLIENT_SECRET = "fixture-client-secret"
process.env.DISCORD_BOT_CONVEX_SECRET = "fixture-bot-secret"
process.env.TWITCH_WORKER_SECRET = "fixture-worker-secret"
process.env.TWITCH_MODERATION_ENFORCEMENT_ENABLED = "true"
process.env.STRIPE_SECRET_KEY = "sk_test_fixture"
process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture"
process.env.STRIPE_TEST_CHECKOUT_ENABLED = "true"
process.env.STRIPE_EXPECTED_ACCOUNT_ID = "acct_cleo_test"
process.env.CLEO_DASHBOARD_ORIGIN = "https://dashboard.example"
process.env.CLERK_SECRET_KEY = "fixture-clerk-key"
process.env.DISCORD_BOT_TOKEN = "fixture-bot-token"
process.env.DISCORD_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString(
  "base64"
)
process.env.DISCORD_ROLE_CONNECTION_REDIRECT_URL =
  "https://dashboard.example/discord/linked-role"
const webhookKeys = generateKeyPairSync("ed25519")
process.env.DISCORD_APPLICATION_PUBLIC_KEY = webhookKeys.publicKey
  .export({ type: "spki", format: "der" })
  .subarray(-32)
  .toString("hex")

function checkoutFixture(id: string, expiresAt: number, status = "open") {
  return {
    id,
    customer: "cus_alice",
    livemode: false,
    mode: "subscription",
    ui_mode: "elements",
    status,
    payment_status: "unpaid",
    client_secret: `${id}_secret_fixture`,
    expires_at: expiresAt,
  }
}
function catalogueFixture(url: string) {
  if (url === "https://api.stripe.com/v1/account")
    return Response.json({ id: "acct_cleo_test" })
  if (url === "https://api.stripe.com/v1/prices/price_premium?expand[]=product")
    return Response.json({
      id: "price_premium",
      active: true,
      livemode: false,
      type: "recurring",
      currency: "gbp",
      unit_amount: 499,
      recurring: {
        interval: "month",
        interval_count: 1,
        usage_type: "licensed",
      },
      product: {
        id: "prod_premium",
        name: "Cleo Server Premium",
        active: true,
      },
    })
  return undefined
}
const modules = {
  "./queries/dashboard/staff/access.ts": () =>
    import("./queries/dashboard/staff/access"),
  "./queries/dashboard/discord/guilds/overview.ts": () =>
    import("./queries/dashboard/discord/guilds/overview"),
  "./actions/dashboard/discord/install/createServerInstall.ts": () =>
    import("./actions/dashboard/discord/install/createServerInstall"),
  "./actions/dashboard/discord/install/completeServerInstall.ts": () =>
    import("./actions/dashboard/discord/install/completeServerInstall"),
  "./actions/dashboard/discord/guilds/verifyInstalled.ts": () =>
    import("./actions/dashboard/discord/guilds/verifyInstalled"),
  "./queries/dashboard/discord/install/context.ts": () =>
    import("./queries/dashboard/discord/install/context"),
  "./mutations/dashboard/discord/guilds/upsertRestVerified.ts": () =>
    import("./mutations/dashboard/discord/guilds/upsertRestVerified"),
  "./mutations/dashboard/discord/installSessions/upsert.ts": () =>
    import("./mutations/dashboard/discord/installSessions/upsert"),
  "./mutations/dashboard/discord/guildAuditEvents/upsertDiscordAuditLogs.ts":
    () =>
      import("./mutations/dashboard/discord/guildAuditEvents/upsertDiscordAuditLogs"),
  "./actions/bot/discord/gateway/syncReady.ts": () =>
    import("./actions/bot/discord/gateway/syncReady"),
  "./actions/bot/discord/gateway/guildJoined.ts": () =>
    import("./actions/bot/discord/gateway/guildJoined"),
  "./actions/bot/discord/gateway/guildLeft.ts": () =>
    import("./actions/bot/discord/gateway/guildLeft"),
  "./mutations/bot/discord/guildConfigs/ensure.ts": () =>
    import("./mutations/bot/discord/guildConfigs/ensure"),
  "./mutations/bot/discord/guilds/markBotLeft.ts": () =>
    import("./mutations/bot/discord/guilds/markBotLeft"),
  "./mutations/bot/discord/guilds/syncReadyBatch.ts": () =>
    import("./mutations/bot/discord/guilds/syncReadyBatch"),
  "./mutations/bot/discord/guilds/upsertFromGateway.ts": () =>
    import("./mutations/bot/discord/guilds/upsertFromGateway"),
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./moderationPolicies.ts": () => import("./moderationPolicies"),
  "./moderationActions.ts": () => import("./moderationActions"),
  "./discordConnections.ts": () => import("./discordConnections"),
  "./communityRoles.ts": () => import("./communityRoles"),
  "./communityRuntime.ts": () => import("./communityRuntime"),
  "./communityActions.ts": () => import("./communityActions"),
  "./discordApplicationWebhooks.ts": () =>
    import("./discordApplicationWebhooks"),
  "./premiumPurchases.ts": () => import("./premiumPurchases"),
  "./premiumActions.ts": () => import("./premiumActions"),
  "./mutations/internal/guildBilling.ts": () =>
    import("./mutations/internal/guildBilling"),
  "./communityRecognition.ts": () => import("./communityRecognition"),
  "./mutations/dashboard/discord/guildConfigs/updateModules.ts": () =>
    import("./mutations/dashboard/discord/guildConfigs/updateModules"),
  "./mutations/dashboard/discord/guildConfigs/updateWorkspaceSection.ts": () =>
    import("./mutations/dashboard/discord/guildConfigs/updateWorkspaceSection"),
}
async function fixture() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const now = Date.now()
    const userId = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    const otherId = await ctx.db.insert("users", {
      clerkUserId: "bob",
      email: "bob@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    const linkId = await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "discord",
      providerAccountId: "111111111111111111",
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("linkedAccounts", {
      userId,
      provider: "twitch",
      providerAccountId: "222",
      scopes: [],
      createdAt: now,
      updatedAt: now,
    })
    const guildId = await ctx.db.insert("guilds", {
      discordGuildId: "333333333333333333",
      name: "Private community",
      ownerDiscordId: "444444444444444444",
      botInstallationVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    const membershipId = await ctx.db.insert("discordGuildMemberships", {
      guildId,
      userId,
      discordUserId: "111111111111111111",
      canManage: true,
      isOwner: false,
      permissions: "8",
      managementVerifiedAt: now,
      managementVerificationSource: "discord-oauth",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("billingCustomers", {
      userId,
      clerkUserId: "alice",
      stripeCustomerId: "cus_alice",
      createdAt: now,
    })
    await ctx.db.insert("guildBillingPrices", {
      stripePriceId: "price_premium",
      sale: {
        accountId: "acct_cleo_test",
        terms: {
          name: "Cleo Server Premium",
          unitAmount: 499,
          currency: "gbp",
          interval: "month",
          intervalCount: 1,
        },
      },
      stripeProductId: "prod_premium",
      enabled: true,
      updatedAt: now,
    })
    return { userId, otherId, guildId, linkId, membershipId }
  })
  return {
    t,
    alice: t.withIdentity({ subject: "alice" }),
    bob: t.withIdentity({ subject: "bob" }),
    ...ids,
  }
}
const discordUserId = "111111111111111111"
const discordGuildId = "333333333333333333"

const gateway = internal.mutations.bot.discord.guilds
const day = 86_400_000

async function savedServer() {
  const f = await fixture()
  const guildId = f.guildId
  const saved = await f.t.run(async (ctx) => {
    const times = { createdAt: 1, updatedAt: 1 }
    const config = {
      guildId,
      aiEnabled: false,
      moderationEnabled: false,
      welcomeEnabled: true,
      loggingEnabled: false,
      ...times,
    }
    const other = await ctx.db.insert("guilds", {
      discordGuildId: "444444444444444444",
      name: "444444444444444444",
      botLeftAt: 1,
      ...times,
    })
    const preserved = [
      await ctx.db.insert("guildConfigs", { ...config, guildId: other }),
      await ctx.db.insert("guildAuditEvents", {
        guildId,
        discordGuildId,
        source: "dashboard",
        eventType: "edit",
        summary: "saved",
        occurredAt: 1,
        createdAt: 1,
      }),
      f.guildId,
      f.membershipId,
      f.userId,
      f.linkId,
    ]
    const settings = [
      await ctx.db.insert("guildConfigs", config),
      await ctx.db.insert("guildSupportConfigs", {
        guildId,
        enabled: true,
        staffRoleIds: [],
        targetType: "channel",
        transcriptPolicy: "metadata-only",
        escalationPolicy: "none",
        ...times,
      }),
      await ctx.db.insert("guildLiveNotificationConfigs", {
        guildId,
        liveNotificationsEnabled: true,
        liveNotificationMentionMode: "none",
        ...times,
      }),
      await ctx.db.insert("discordModerationPolicies", {
        scopeId: discordGuildId,
        userId: f.userId,
        policyJSON: "{}",
        revision: 1,
        enforcement: false,
        updatedAt: 1,
      }),
      await ctx.db.insert("communityPreferences", {
        guildId,
        publishIdentity: true,
        revision: 1,
        updatedAt: 1,
      }),
    ]
    for (const id of [guildId, other]) {
      await setEventConsumer(ctx, {
        consumer: `guild:${id}`,
        key: "streamOnline",
        broadcasterId: "222",
        callback: "https://example.com/webhook",
        botId: "111",
        enabled: true,
      })
    }
    return { settings, preserved, other }
  })
  const check = async (retained: boolean) =>
    f.t.run(async (ctx) => {
      const shared = await ctx.db.query("twitchEventSubscriptions").unique()
      assert.deepEqual(
        shared?.consumers,
        retained
          ? [`guild:${guildId}`, `guild:${saved.other}`]
          : [`guild:${saved.other}`]
      )
      for (const id of saved.settings)
        assert.equal(!!(await ctx.db.get(id)), retained)
      for (const id of saved.preserved) assert.ok(await ctx.db.get(id))
      assert.ok(await ctx.db.query("billingCustomers").unique())
    })
  return { ...f, check }
}

test("a different Discord token cannot grant install access to an existing binding", async (t) => {
  const f = await fixture()
  await f.t.run((ctx) => ctx.db.delete(f.membershipId))
  const previous = globalThis.fetch
  t.after(() => {
    globalThis.fetch = previous
  })
  globalThis.fetch = async (input) => {
    const url = String(input)
    if (url.includes("oauth_access_tokens"))
      return Response.json([{ token: "other" }])
    if (url.endsWith("/users/@me"))
      return Response.json({ id: "555555555555555555" })
    const guild = { id: discordGuildId, name: "Private", permissions: "32" }
    if (url.includes("/users/@me/guilds")) return Response.json([guild])
    if (url.includes("/guilds/" + discordGuildId)) return Response.json(guild)
    assert.fail("Unexpected provider request")
  }
  const result = await f.alice.action(
    api.actions.dashboard.discord.guilds.verifyInstalled.verify,
    { discordGuildId }
  )
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("discordGuildMemberships").unique()),
    null
  )
  assert.equal(result.status, "userGuildDiscoveryUnavailable")
})

test("Discord install actions wait for Gateway confirmation and never reinstall on REST presence", async (t) => {
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const f = await fixture()
  const { install, guilds } = api.actions.dashboard.discord
  const { guildJoined, guildLeft } = api.actions.bot.discord.gateway
  const secret = "fixture-bot-secret"
  const leftAt = Date.now() + 1
  await f.t.action(guildLeft.sync, {
    secret,
    guild: { discordGuildId, leftAt },
  })
  const departed = await f.t.run((ctx) => ctx.db.get(f.guildId))
  const guild = { id: discordGuildId, name: "Discord server" }
  let present = true
  const previous = globalThis.fetch
  t.after(() => {
    globalThis.fetch = previous
  })
  globalThis.fetch = async (input) => {
    const url = String(input)
    if (url.includes("oauth_access_tokens"))
      return Response.json([{ token: "fixture" }])
    if (url.endsWith("/users/@me")) return Response.json({ id: discordUserId })
    if (url.includes("/users/@me/guilds"))
      return Response.json([{ ...guild, permissions: "32" }])
    if (url.includes("/guilds/" + discordGuildId))
      return present
        ? Response.json(guild)
        : Response.json({ code: 10004 }, { status: 404 })
    assert.fail("Unexpected provider request")
  }
  const create = () =>
    f.alice.action(install.createServerInstall.create, { discordGuildId })
  const verify = () =>
    f.alice.action(guilds.verifyInstalled.verify, { discordGuildId })
  const sessions = () =>
    f.t.run((ctx) => ctx.db.query("discordGuildInstallSessions").take(2))
  assert.equal((await create()).status, "pendingBotSync")
  assert.deepEqual(await sessions(), [])
  present = false
  const started = await create()
  assert.equal(started.status, "created")
  const complete = () =>
    f.alice.action(install.completeServerInstall.complete, {
      installSessionId: started.installSessionId,
    })
  assert.equal((await verify()).status, "notInstalled")
  assert.equal((await complete()).status, "notInstalled")
  present = true
  await f.t.action(guildJoined.sync, {
    secret,
    guild: { discordGuildId, name: "Stale" },
    syncedAt: leftAt - 1,
  })
  for (const action of [create, verify, complete])
    assert.equal((await action()).status, "pendingBotSync")
  assert.deepEqual(
    (await sessions()).map((row) => row.status),
    ["pending"]
  )
  assert.deepEqual(await f.t.run((ctx) => ctx.db.get(f.guildId)), departed)
  await assert.rejects(
    f.alice.mutation(
      api.mutations.dashboard.discord.guildConfigs.updateModules.update,
      { discordGuildId, modules: { welcomeEnabled: true } }
    ),
    /BOT_LEFT/
  )
  await f.t.action(guildJoined.sync, {
    secret,
    guild: { discordGuildId, name: "Back" },
    syncedAt: leftAt + 1,
  })
  assert.equal((await sessions())[0]?.status, "bot_joined")
  now = leftAt + 2
  assert.equal((await complete()).status, "completed")
  now++
  assert.equal((await verify()).status, "installed")
  now++
  assert.equal((await create()).status, "alreadyInstalled")
  assert.deepEqual(
    (await sessions()).map((row) => row.status),
    ["configured"]
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.guildId)))?.botInstallationVerifiedAt,
    leftAt + 1
  )
})

for (const evidence of [
  "revocation",
  "owner",
  "direct",
  "gateway",
  "relink",
] as const)
  for (const delay of [0, 25])
    test(`delayed REST install cannot supersede ${evidence} at +${delay}ms`, async (t) => {
      let now = Date.now()
      t.mock.method(Date, "now", () => now)
      const f = await fixture()
      now += 100
      const session = await f.t.mutation(
        internal.mutations.dashboard.discord.installSessions.upsert.pending,
        {
          userId: f.userId,
          discordUserId,
          discordGuildId,
          expiresAt: now + 60000,
        }
      )
      const complete = () =>
        f.alice.action(
          api.actions.dashboard.discord.install.completeServerInstall.complete,
          { installSessionId: session._id }
        )
      const snapshot = () =>
        f.t.run(async (ctx) => ({
          guild: await ctx.db.get(f.guildId),
          membership: await ctx.db.get(f.membershipId),
          session: await ctx.db.get(session._id),
          config: await ctx.db.query("guildConfigs").unique(),
          audits: await ctx.db.query("guildAuditEvents").collect(),
          refresh: await ctx.db.query("discordGuildRefreshes").unique(),
        }))
      let before: Awaited<ReturnType<typeof snapshot>> | undefined
      const previous = globalThis.fetch
      t.after(() => {
        globalThis.fetch = previous
      })
      globalThis.fetch = async (input) => {
        const url = String(input)
        if (url.includes("oauth_access_tokens"))
          return Response.json([{ token: "fixture" }])
        if (url.endsWith("/users/@me"))
          return Response.json({ id: discordUserId })
        if (url.includes("/users/@me/guilds")) {
          if (!before) {
            now += delay
            if (evidence === "gateway") {
              await f.t.mutation(internal.communityRoles.enqueue, {
                guildId: discordGuildId,
                discordUserId,
              })
            } else if (evidence === "relink") {
              await f.t.run((ctx) =>
                ctx.db.patch(f.linkId, {
                  providerAccountId: "555555555555555555",
                })
              )
            } else if (evidence === "direct") {
              await f.t.mutation(
                internal.mutations.dashboard.discord.guilds.upsertRestVerified
                  .upsert,
                {
                  userId: f.userId,
                  discordUserId,
                  discordGuildId,
                  name: "Newer guild",
                  canManage: true,
                  permissions: "8",
                  managementVerifiedAt: now,
                  managementVerificationSource: "discord-oauth",
                  lastSyncedAt: now,
                }
              )
            } else {
              await f.t.mutation(internal.communityRoles.refreshGuilds, {
                userId: f.userId,
                discordUserId,
                observedAt: now,
                guilds:
                  evidence === "owner"
                    ? [{ id: discordGuildId, owner: true, permissions: "8" }]
                    : [],
              })
            }
            before = await snapshot()
            now += 1
          }
          return Response.json([
            { id: discordGuildId, name: "REST guild", permissions: "32" },
          ])
        }
        if (url.includes("/guilds/" + discordGuildId))
          return Response.json({ id: discordGuildId, name: "REST guild" })
        assert.fail("Unexpected provider request")
      }
      const { guilds, install } = api.actions.dashboard.discord
      const result =
        evidence === "gateway"
          ? await f.alice.action(guilds.verifyInstalled.verify, {
              discordGuildId,
            })
          : evidence === "owner"
            ? await f.alice.action(install.createServerInstall.create, {
                discordGuildId,
              })
            : await complete()
      assert.equal(result.status, "pendingBotSync")
      assert.ok(before)
      assert.deepEqual(await snapshot(), before)
      if (evidence === "direct") {
        assert.equal(before.guild?.name, "Newer guild")
        assert.equal(before.membership?.permissions, "8")
        return
      }
      assert.equal(before.session?.status, "pending")
      if (evidence === "relink") return
      if (evidence === "owner")
        assert.equal(before.guild?.ownerDiscordId, discordUserId)
      else {
        if (evidence === "gateway")
          assert.equal(before.refresh?.invalidatedAt, now - 1)
        else assert.equal(before.membership?.revokedAt, now - 1)
        await assert.rejects(
          f.alice.mutation(
            api.mutations.dashboard.discord.guildConfigs.updateModules.update,
            { discordGuildId, modules: { welcomeEnabled: true } }
          ),
          /FORBIDDEN|management|permission|verified/i
        )
      }
      assert.equal((await complete()).status, "completed")
      const after = await snapshot()
      assert.equal(after.session?.status, "configured")
      assert.equal(after.membership?.managementVerifiedAt, now)
      assert.equal(after.membership?.revokedAt, undefined)
      assert.equal(after.membership?.canManage, true)
    })

test("a newer leave fences a delayed join and gets its full retention window", async (t) => {
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const f = await savedServer()
  const overview = api.queries.dashboard.discord.guilds.overview.get
  await f.t.run((ctx) => ctx.db.patch(f.guildId, { botLeftAt: now }))
  const legacy = await f.alice.query(overview, { discordGuildId })
  assert.ok(legacy.status === "botLeft" && !legacy.gatewayConfirmed)
  const first = ++now
  await f.t.mutation(gateway.markBotLeft.mark, {
    discordGuildId,
    leftAt: first,
  })
  now += 1000
  const latest = now
  await f.t.mutation(gateway.markBotLeft.mark, {
    discordGuildId,
    leftAt: latest,
  })
  await f.t.action(api.actions.bot.discord.gateway.guildJoined.sync, {
    secret: "fixture-bot-secret",
    guild: { discordGuildId, name: "Delayed join" },
    syncedAt: first + 1,
  })
  const departed = await f.alice.query(overview, { discordGuildId })
  assert.ok(departed.status === "botLeft" && departed.gatewayConfirmed)
  const guild = await f.t.run((ctx) => ctx.db.get(f.guildId))
  assert.equal(guild?.botLeftAt, latest)
  assert.equal(guild?.pendingCleanupAt, latest + day)
  now = first + day
  await f.t.mutation(gateway.markBotLeft.finish, {
    guildId: f.guildId,
    discordGuildId,
    leftAt: first,
    pendingCleanupAt: now,
  })
  await f.check(true)
})

test("guild departure blocks edits immediately and purges only saved settings after 24 hours", async (t) => {
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const f = await savedServer()
  const leftAt = ++now
  const previous = globalThis.fetch
  t.after(() => {
    globalThis.fetch = previous
  })
  let calls = 0
  globalThis.fetch = async (input) => {
    calls++
    assert.equal(
      String(input),
      `https://discord.com/api/v10/guilds/${discordGuildId}`
    )
    return Response.json({ code: 10004 }, { status: 404 })
  }
  await f.t.mutation(gateway.markBotLeft.mark, {
    discordGuildId,
    name: discordGuildId,
    leftAt,
  })
  await assert.rejects(
    f.alice.mutation(
      api.mutations.dashboard.discord.guildConfigs.updateModules.update,
      { discordGuildId, modules: { welcomeEnabled: false } }
    ),
    /BOT_LEFT/
  )
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.communityConsent, {
      discordGuildId,
      publishIdentity: false,
    }),
    /Community unavailable/
  )
  now += day - 1
  // A redelivery carries the original Gateway timestamp.
  await f.t.mutation(gateway.markBotLeft.mark, { discordGuildId, leftAt })
  await f.t.action(gateway.markBotLeft.sweep, {})
  assert.equal(calls, 0)
  await f.t.mutation(gateway.markBotLeft.finish, {
    pendingCleanupAt: leftAt + day,
    guildId: f.guildId,
    discordGuildId,
    leftAt,
  })
  await f.check(true)
  now++
  await f.t.action(gateway.markBotLeft.sweep, {})
  assert.equal(calls, 1)
  await f.t.action(gateway.markBotLeft.sweep, {})
  assert.equal(calls, 1)
  await f.check(false)
  await f.t.run(async (ctx) => {
    await ctx.db.patch(f.membershipId, { managementVerifiedAt: now })
    await ctx.db.patch(f.userId, { role: "staff" })
  })
  const staff = await f.alice.query(
    api.queries.dashboard.staff.access.overview,
    {}
  )
  assert.equal(staff.status, "ready")
  assert.deepEqual(
    staff.activity
      .filter((row) => row.eventType === "botGuildLeave")
      .map((row) => [row.discordGuildId, row.guildName]),
    [
      [discordGuildId, "Private community"],
      ["444444444444444444", "Unknown server"],
    ]
  )
  const departed = await f.alice.query(
    api.queries.dashboard.discord.guilds.overview.get,
    { discordGuildId }
  )
  assert.ok(departed.status === "botLeft" && departed.gatewayConfirmed)
  await f.t.run(async (ctx) => {
    const shared = await ctx.db.query("twitchEventSubscriptions").unique()
    const jobs = await ctx.db.system.query("_scheduled_functions").collect()
    assert.ok(
      jobs.some(
        (job) =>
          job.name.endsWith("twitchEventSubActions:reconcile") &&
          job.args[0].subscription === shared?._id
      )
    )
  })

  await f.t.mutation(gateway.upsertFromGateway.upsert, {
    discordGuildId,
    name: "Back after cleanup",
    lastSyncedAt: ++now,
  })
  const rejoined = await f.t.run((ctx) => ctx.db.get(f.guildId))
  assert.ok(rejoined)
  assert.equal(rejoined.botLeftAt, undefined)
  assert.equal(rejoined.cleanedUpForLeftAt, undefined)
})

test("guild departure arriving before the first join fences its delayed delivery", async () => {
  const t = convexTest({ schema, modules })
  await t.mutation(gateway.markBotLeft.mark, { discordGuildId, leftAt: 20 })
  const join = (lastSyncedAt: number) =>
    t.mutation(gateway.upsertFromGateway.upsert, {
      discordGuildId,
      name: "Guild",
      lastSyncedAt,
    })
  assert.equal(await join(10), null)
  assert.equal(await join(20), null)
  const id = await join(30)
  assert.ok(id)
  await t.mutation(gateway.markBotLeft.mark, { discordGuildId, leftAt: 25 })
  assert.equal((await t.run((ctx) => ctx.db.get(id)))?.botLeftAt, undefined)
})

test("guild departure cleanup ignores a rejoin and a newer departure", async (t) => {
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const f = await savedServer()
  const leftAt = ++now
  await f.t.mutation(gateway.markBotLeft.mark, { discordGuildId, leftAt })
  assert.equal(
    await f.t.mutation(gateway.upsertFromGateway.upsert, {
      discordGuildId,
      name: "Stale",
      lastSyncedAt: leftAt - 1,
    }),
    null
  )
  await f.t.mutation(gateway.syncReadyBatch.sync, {
    guilds: [
      {
        discordGuildId,
        name: "Snapshot",
        readyShardId: 0,
        readyShardCount: 1,
        readyShardKey: "1:0",
      },
    ],
    lastSyncedAt: ++now,
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.guildId)))?.pendingCleanupAt,
    leftAt + day
  )
  await f.t.mutation(gateway.upsertFromGateway.upsert, {
    discordGuildId,
    name: "Back",
    lastSyncedAt: ++now,
  })
  await f.t.mutation(gateway.markBotLeft.mark, { discordGuildId, leftAt })
  const back = await f.t.run((ctx) => ctx.db.get(f.guildId))
  assert.equal(back?.botLeftAt, undefined)
  assert.equal(back?.pendingCleanupAt, undefined)
  const stale = {
    guildId: f.guildId,
    discordGuildId,
    leftAt,
    pendingCleanupAt: leftAt + day,
  }
  now += day
  await f.t.mutation(gateway.markBotLeft.finish, stale)
  await f.check(true)
  const secondLeave = now
  now += 1000 // Delayed delivery still gets a full day from receipt.
  await f.t.mutation(gateway.markBotLeft.mark, {
    discordGuildId,
    leftAt: secondLeave,
  })
  const departedAgain = await f.t.run((ctx) => ctx.db.get(f.guildId))
  assert.equal(departedAgain?.botLeftAt, secondLeave)
  assert.equal(departedAgain?.pendingCleanupAt, now + day)
  now += day
  await f.t.mutation(gateway.markBotLeft.finish, stale)
  await f.check(true)
})

test("guild departure cleanup never infers confirmed absence from READY or failed Discord checks", async (t) => {
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const f = await savedServer()
  const leftAt = ++now
  await f.t.action(api.actions.bot.discord.gateway.syncReady.sync, {
    secret: "fixture-bot-secret",
    guilds: [],
    syncedAt: leftAt,
    shardScope: { shardIds: [0], shardCount: 1 },
  })
  const inferred = await f.t.run((ctx) => ctx.db.get(f.guildId))
  assert.equal(inferred?.botLeftAt, undefined)
  assert.equal(inferred?.pendingCleanupAt, undefined)
  now += day
  const previous = globalThis.fetch
  t.after(() => {
    globalThis.fetch = previous
  })
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    return Response.json({ code: 10004 }, { status: 404 })
  }
  await f.t.action(gateway.markBotLeft.sweep, {})
  assert.equal(calls, 0)
  // The grace period starts when the delayed GuildDelete is recorded.
  await f.t.mutation(gateway.markBotLeft.mark, { discordGuildId, leftAt })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.guildId)))?.pendingCleanupAt,
    now + day
  )
  now += day
  for (const response of [
    () =>
      Response.json({ id: discordGuildId, name: "Guild", unavailable: true }),
    () => Response.json({ code: 50001 }, { status: 403 }),
    () => Response.json({ code: 10007 }, { status: 404 }),
    () => new Response(null, { status: 404 }),
    () => new Response(null, { status: 503 }),
  ]) {
    globalThis.fetch = async () => response()
    await f.t.action(gateway.markBotLeft.sweep, {})
    await f.check(true)
    now += day / 2
  }
  globalThis.fetch = async () => Response.json({ code: 10004 }, { status: 404 })
  await f.t.action(gateway.markBotLeft.sweep, {})
  await f.check(false)
})

test("guild departure sweep advances past unresolved rows without reopening a guild on REST success", async (t) => {
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const f = await savedServer()
  await f.t.run(async (ctx) => {
    for (let i = 0; i < 20; i++)
      await ctx.db.insert("guilds", {
        discordGuildId: String(100000000000000000n + BigInt(i)),
        name: "Unresolved",
        createdAt: 1,
        updatedAt: 1,
        botLeftAt: 1,
        pendingCleanupAt: 1 + day,
      })
  })
  await f.t.mutation(gateway.markBotLeft.mark, {
    discordGuildId,
    leftAt: ++now,
  })
  now += day
  const previous = globalThis.fetch
  t.after(() => {
    globalThis.fetch = previous
  })
  let checked = false
  globalThis.fetch = async (input) => {
    if (!String(input).endsWith("/" + discordGuildId))
      return Response.json({ code: 50001 }, { status: 403 })
    checked = true
    return Response.json({ id: discordGuildId, name: "Back" })
  }
  await f.t.action(gateway.markBotLeft.sweep, {})
  mock.timers.tick(5)
  await f.t.finishInProgressScheduledFunctions()
  const back = await f.t.run((ctx) => ctx.db.get(f.guildId))
  assert.equal(checked, true)
  assert.equal(back?.pendingCleanupAt, now)
  assert.equal(back?.botLeftAt, now - day)
  await f.check(true)
})

test("Premium displays published terms only for verified guild managers without Stripe calls", async () => {
  const f = await fixture()
  const view = () =>
    f.alice.query(api.premiumPurchases.view, { discordGuildId })
  assert.equal((await view()).offers[0]?.unitAmount, 499)
  await f.t.run(async (ctx) => {
    const row = await ctx.db.query("guildBillingPrices").unique()
    await ctx.db.insert("guildBillingPrices", {
      stripeProductId: "prod_second",
      stripePriceId: "price_year",
      enabled: true,
      updatedAt: 1,
      sale: {
        accountId: "acct_cleo_test",
        terms: { ...row!.sale!.terms, interval: "year", unitAmount: 4999 },
      },
    })
  })
  assert.deepEqual(
    (await view()).offers.map((o) => o.priceId),
    ["price_premium", "price_year"]
  )
  assert.deepEqual(
    (
      await f.alice.query(api.premiumPurchases.view, {
        discordGuildId: "555555555555555555",
      })
    ).offers,
    []
  )
  await assert.rejects(
    f.bob.query(api.premiumPurchases.view, { discordGuildId }),
    /Verified Discord/
  )
  await f.t.run((ctx) =>
    ctx.db.patch(f.membershipId, { managementVerifiedAt: Date.now() - 300001 })
  )
  await assert.rejects(view(), /Verified Discord/)
})

test("the official server can reserve Premium without qualifying as an independent community", async () => {
  const f = await fixture()
  const discordGuildId = "999999999999999999"
  await f.t.run((ctx) => ctx.db.patch(f.guildId, { discordGuildId }))
  await f.t.run((ctx) =>
    ctx.db.patch(f.membershipId, {
      isOwner: true,
      managementVerifiedAt: Date.now(),
      updatedAt: Date.now(),
    })
  )
  const view = await f.alice.query(api.premiumPurchases.view, {
    discordGuildId,
  })
  assert.equal(view.guildPremium?.canPurchase, true)
  const reservation = await f.t.mutation(internal.premiumPurchases.reserve, {
    priceId: "price_premium",
    userId: f.userId,
    discordUserId,
    discordGuildId,
    purchaserKind: "owner",
    announce: false,
    displayRole: false,
    key: "official-server",
  })
  assert.equal(reservation.guildId, f.guildId)
  const roles = await f.alice.query(api.communityRoles.current, {})
  assert.equal(roles?.communityOwner, "notEligible")
  assert.equal(roles?.premiumSupporter, "notEligible")
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("paidCommunityActivations").unique()),
    null
  )
  await f.t.run((ctx) => ctx.db.patch(f.otherId, { role: "admin" }))
  const now = Date.now()
  await f.t.mutation(internal.mutations.internal.guildBilling.issueGrant, {
    grantKey: "official-complimentary-fixture",
    discordGuildId,
    category: "complimentary",
    capabilities: ["guild.welcome.premium-style", "guild.twitch.premium-style"],
    startsAt: now - 1000,
    endsAt: now + 3600000,
    issuedBy: f.otherId,
    reason: "Verify existing internal complimentary coverage",
  })
  const covered = await f.alice.query(api.premiumPurchases.view, {
    discordGuildId,
  })
  assert.equal(covered.guildPremium?.capabilities.length, 2)
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.premiumSupporter,
    "notEligible"
  )
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("paidCommunityActivations").unique()),
    null
  )
  assert.equal(
    await f.t.run((ctx) =>
      ctx.db.query("communityAnnouncementOutbox").unique()
    ),
    null
  )
})

test("Clerk Linked Roles requires consent once, validates the application, publishes idempotently and disconnects without revoking Clerk", async (t) => {
  const f = await fixture()
  let scopes = ["identify"],
    applicationId = "888888888888888888",
    publications = 0,
    removals = 0,
    expectedAccessToken = "clerk-provider-token"
  const originalFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = originalFetch
  })
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/users/alice"))
      return Response.json({
        id: "alice",
        external_accounts: [
          { provider: "oauth_discord", provider_user_id: discordUserId },
        ],
      })
    if (url.includes("oauth_access_tokens"))
      return Response.json([{ token: "clerk-provider-token" }])
    if (url.endsWith("/oauth2/@me"))
      return Response.json({
        application: { id: applicationId },
        user: { id: discordUserId },
        scopes,
        expires: new Date(Date.now() + 3600000).toISOString(),
      })
    if (url.endsWith("/users/@me")) return Response.json({ id: discordUserId })
    if (url.includes("/users/@me/guilds"))
      return Response.json([{ id: discordGuildId, permissions: "8" }])
    if (url.endsWith("/role-connection")) {
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        `Bearer ${expectedAccessToken}`
      )
      if (init?.method === "PUT") {
        publications++
        assert.ok(JSON.parse(String(init.body)).metadata.community_manager_tier)
      }
      if (init?.method === "DELETE") removals++
      return Response.json({})
    }
    assert.fail(`Unexpected provider call ${url}`)
  }
  assert.equal(
    await f.alice.action(api.communityActions.connectClerkLinkedRoles, {}),
    "consentRequired"
  )
  assert.equal(await f.alice.query(api.discordConnections.status, {}), null)
  scopes = ["identify", "role_connections.write"]
  assert.equal(
    await f.alice.action(api.communityActions.connectClerkLinkedRoles, {}),
    "ready"
  )
  assert.equal(publications, 1)
  const row = await f.t.query(internal.discordConnections.connection, {
    userId: f.userId,
  })
  assert.equal(row?.tokenSource, "clerk")
  assert.equal(
    row?.encryptedTokens,
    "",
    "Clerk access and refresh tokens are never stored in Convex"
  )
  assert.deepEqual(await f.alice.query(api.discordConnections.status, {}), {
    provider: "clerk",
    metadataPublished: true,
  })
  await f.alice.action(api.communityActions.connectClerkLinkedRoles, {})
  assert.equal(
    publications,
    1,
    "Repeated visits reuse consent and identical published metadata"
  )
  applicationId = "777777777777777777"
  assert.equal(
    await f.alice.action(api.communityActions.connectClerkLinkedRoles, {}),
    "applicationMismatch"
  )
  assert.equal(publications, 1)
  applicationId = "888888888888888888"
  await f.alice.action(api.communityActions.disconnectLinkedRoles, {})
  assert.equal(removals, 1)
  assert.equal(await f.alice.query(api.discordConnections.status, {}), null)
  const { encryptDiscordTokens } = await import("./lib/integrationSecurity")
  expectedAccessToken = "existing-fallback-token"
  await f.t.mutation(internal.discordConnections.storeTokens, {
    userId: f.userId,
    discordUserId,
    encryptedTokens: encryptDiscordTokens(
      JSON.stringify({
        access_token: expectedAccessToken,
        refresh_token: "existing-fallback-refresh",
        expires_in: 3600,
        scope: "identify role_connections.write",
      })
    ),
    expiresAt: Date.now() + 3600000,
  })
  applicationId = "777777777777777777"
  assert.equal(
    await f.alice.action(api.communityActions.connectClerkLinkedRoles, {}),
    "ready",
    "An existing valid fallback grant must not request OAuth again"
  )
  assert.equal(
    (await f.alice.query(api.discordConnections.status, {}))?.provider,
    "direct"
  )
  assert.equal(publications, 2)
  await assert.rejects(
    f.t.action(api.communityActions.connectClerkLinkedRoles, {}),
    /signed in/
  )
})

function interactionSnowflake(timestamp: number): string {
  return ((BigInt(timestamp) - 1420070400000n) << 22n).toString()
}

test("interaction creation time fences delayed evidence against signed deauthorization and expires without renewal on replay", async (t) => {
  const f = await fixture()
  let now = Date.now()
  t.mock.method(Date, "now", () => now)
  const deauthorizedAt = now - 2000
  const timestamp = String(Math.floor(now / 1000))
  const body = JSON.stringify({
    type: 1,
    application_id: process.env.DISCORD_APPLICATION_ID,
    event: {
      type: "APPLICATION_DEAUTHORIZED",
      timestamp: new Date(deauthorizedAt).toISOString(),
      data: { user: { id: discordUserId } },
    },
  })
  assert.equal(
    await f.t.action(internal.discordApplicationWebhooks.receive, {
      body,
      timestamp,
      signature: sign(
        null,
        Buffer.from(timestamp + body),
        webhookKeys.privateKey
      ).toString("hex"),
    }),
    true
  )
  const record = (createdAt: number) =>
    f.t.action(api.communityRuntime.installationInteraction, {
      secret: "fixture-bot-secret",
      discordUserId,
      interactionId: interactionSnowflake(createdAt),
    })
  await record(now - 3000)
  const installation = () =>
    f.t.run((ctx) => ctx.db.query("discordUserInstallations").unique())
  assert.equal((await installation())?.evidenceAt, deauthorizedAt)
  const revoked = await f.alice.query(api.communityRoles.current, {})
  assert.equal(revoked?.discordBotUser, "verificationNeeded")
  assert.equal(revoked?.member, "eligible")
  await record(deauthorizedAt)
  assert.equal((await installation())?.state, "uncertain")
  const createdAt = now - 1000
  await record(createdAt)
  assert.equal((await installation())?.state, "active")
  assert.equal((await installation())?.evidenceAt, createdAt)
  assert.equal((await installation())?.expiresAt, createdAt + 86400000)
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "eligible"
  )
  const receipts = await f.t.run((ctx) =>
    ctx.db.query("integrationReceipts").collect()
  )
  const job = await f.t.run((ctx) => ctx.db.query("communityRoleJobs").unique())
  now += 10000
  await record(createdAt)
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.query("integrationReceipts").collect()),
    receipts
  )
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.query("communityRoleJobs").unique()),
    job
  )
  assert.equal((await installation())?.expiresAt, createdAt + 86400000)
  now = createdAt + 86400000
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "verificationNeeded"
  )
})

test("equal-time negative evidence wins in either processing order", async (t) => {
  const f = await fixture()
  const now = Date.now()
  t.mock.method(Date, "now", () => now)
  const args = {
    secret: "fixture-bot-secret",
    discordUserId,
    interactionId: interactionSnowflake(now),
  }
  await f.t.action(api.communityRuntime.installationInteraction, args)
  await f.t.mutation(internal.discordConnections.installation, {
    discordUserId,
    state: "revoked",
    evidenceAt: now,
    eventKey: "equal-time-revocation",
  })
  await f.t.action(api.communityRuntime.installationInteraction, args)
  const installation = await f.t.run((ctx) =>
    ctx.db.query("discordUserInstallations").unique()
  )
  assert.equal(installation?.state, "revoked")
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "notEligible"
  )
})

test("interaction timestamp validation rejects stale, future and overflowing snowflakes without recording evidence", async (t) => {
  const f = await fixture()
  const now = Date.now()
  t.mock.method(Date, "now", () => now)
  for (const interactionId of [
    "not-a-snowflake",
    "00000000000000000",
    "18446744073709551616",
    interactionSnowflake(now + 5001),
    interactionSnowflake(now - 86400000),
    interactionSnowflake(now - 86400001),
  ])
    await assert.rejects(
      f.t.action(api.communityRuntime.installationInteraction, {
        secret: "fixture-bot-secret",
        discordUserId,
        interactionId,
      }),
      /Invalid Discord interaction/
    )
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("discordUserInstallations").first()),
    null
  )
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("integrationReceipts").first()),
    null
  )
  await assert.rejects(
    f.t.action(api.communityRuntime.installationInteraction, {
      secret: "wrong-secret",
      discordUserId,
      interactionId: interactionSnowflake(now),
    }),
    /Invalid Discord bot Convex secret/
  )
  await f.t.action(api.communityRuntime.installationInteraction, {
    secret: "fixture-bot-secret",
    discordUserId,
    interactionId: interactionSnowflake(now - 86399999),
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("discordUserInstallations").unique()))
      ?.expiresAt,
    now + 1
  )
  await f.t.action(api.communityRuntime.installationInteraction, {
    secret: "fixture-bot-secret",
    discordUserId,
    interactionId: interactionSnowflake(now + 5000),
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("discordUserInstallations").unique()))
      ?.evidenceAt,
    now + 5000
  )
})

test("moderation reads expose unavailable authority without leaking policies or weakening writes", async () => {
  const f = await fixture()
  const args = { platform: "discord" as const, scopeId: discordGuildId }
  await f.t.run((ctx) =>
    ctx.db.patch(f.membershipId, { managementVerifiedAt: Date.now() - 300001 })
  )
  let result = await f.alice.query(api.moderationPolicies.get, args)
  assert.equal(result.status, "unavailable")
  assert.ok(!("policyJSON" in result))
  await assert.rejects(
    f.alice.mutation(api.moderationPolicies.save, {
      ...args,
      policyJSON: "{}",
      expectedRevision: 0,
      enforcement: false,
    }),
    /Refresh/
  )
  await f.t.run((ctx) => ctx.db.patch(f.guildId, { botLeftAt: Date.now() }))
  result = await f.alice.query(api.moderationPolicies.get, args)
  assert.deepEqual(result, {
    status: "unavailable",
    message: "Cleo must be installed.",
  })
})

test("compiled policy expansion cannot exceed the persisted runtime payload limit", async () => {
  const f = await fixture()
  const { compileModerationPolicy } =
    await import("@workspace/shared/moderation")
  const identities = Array.from({ length: 100 }, () => "a".repeat(128))
  let input = "",
    compiled = ""
  for (let count = 0; count <= 100; count++) {
    const raw = {
      exemptions: { userIds: identities, roleIds: identities },
      rules: {
        links: { exemptions: { userIds: identities, roleIds: identities } },
        discordInvites: { exemptions: { userIds: identities.slice(0, count) } },
      },
    }
    input = JSON.stringify(raw)
    compiled = JSON.stringify({
      ...compileModerationPolicy(raw).policy,
      revision: 1,
    })
    if (compiled.length > 65536) break
  }
  assert.ok(input.length <= 65536 && compiled.length > 65536)
  await assert.rejects(
    f.alice.mutation(api.moderationPolicies.save, {
      platform: "discord",
      scopeId: discordGuildId,
      policyJSON: input,
      expectedRevision: 0,
      enforcement: false,
    }),
    /too large/
  )
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("discordModerationPolicies").first()),
    null
  )
})

test("disabled community rollout makes targeted role bootstrap inert", async () => {
  const f = await fixture()
  await f.t.mutation(internal.communityRoles.bootstrap, {})
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.query("communityRoleJobs").collect()),
    []
  )
  assert.deepEqual(
    await f.t.run((ctx) =>
      ctx.db.system.query("_scheduled_functions").collect()
    ),
    []
  )
})

for (const mode of [
  "consent",
  "providerFailure",
  "applicationMismatch",
  "replacement",
] as const) {
  test(`Clerk disconnect preserves authorization and revision fencing: ${mode}`, async (t) => {
    const f = await fixture()
    await f.t.mutation(internal.discordConnections.connectClerk, {
      userId: f.userId,
      discordUserId,
      expiresAt: Date.now() + 3600000,
    })
    const before = await f.t.query(internal.discordConnections.connection, {
      userId: f.userId,
    })
    assert.ok(before)
    const originalFetch = globalThis.fetch
    t.after(() => {
      globalThis.fetch = originalFetch
    })
    let deletes = 0
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (init?.method === "DELETE") {
        deletes++
        assert.fail("No remote deletion without a validated grant")
      }
      if (url.endsWith("/users/alice")) {
        if (mode === "replacement")
          await f.t.run((ctx) =>
            ctx.db.patch(before._id, { revision: before.revision + 1 })
          )
        if (mode === "providerFailure")
          return new Response("unavailable", { status: 503 })
        return Response.json({
          id: "alice",
          external_accounts: [
            { provider: "oauth_discord", provider_user_id: discordUserId },
          ],
        })
      }
      if (url.includes("oauth_access_tokens"))
        return Response.json([{ token: "clerk-token" }])
      assert.ok(url.endsWith("/oauth2/@me"))
      return Response.json({
        application: {
          id:
            mode === "applicationMismatch"
              ? "777777777777777777"
              : "888888888888888888",
        },
        user: { id: discordUserId },
        scopes: ["identify"],
        expires: new Date(Date.now() + 3600000).toISOString(),
      })
    }
    await assert.rejects(
      f.t.action(api.communityActions.disconnectLinkedRoles, {}),
      /authenticated|signed in/i
    )
    assert.equal(
      (
        await f.t.query(internal.discordConnections.connection, {
          userId: f.userId,
        })
      )?.revokedAt,
      undefined
    )
    if (mode === "providerFailure")
      await assert.rejects(
        f.alice.action(api.communityActions.disconnectLinkedRoles, {}),
        /unavailable/
      )
    else await f.alice.action(api.communityActions.disconnectLinkedRoles, {})
    const after = await f.t.query(internal.discordConnections.connection, {
      userId: f.userId,
    })
    assert.ok(after)
    if (mode === "replacement") assert.equal(after.revokedAt, undefined)
    else {
      assert.ok(after.revokedAt)
      assert.equal(after.leaseUntil, 0)
      assert.equal(await f.alice.query(api.discordConnections.status, {}), null)
    }
    assert.equal(after.revision, before.revision + 1)
    assert.equal(deletes, 0)
  })
}

test("Linked Roles disconnect rejects busy leases, releases failed attempts and revokes on retry", async (t) => {
  const f = await fixture()
  const originalFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = originalFetch
  })
  const { encryptDiscordTokens } = await import("./lib/integrationSecurity")
  const tokens = encryptDiscordTokens(
    JSON.stringify({
      access_token: "access",
      refresh_token: "refresh",
      expires_in: 3600,
      scope: "identify role_connections.write",
      token_type: "Bearer",
    })
  )
  assert.equal(
    await f.alice.action(api.communityActions.disconnectLinkedRoles, {}),
    null
  )
  await f.t.mutation(internal.discordConnections.storeTokens, {
    userId: f.userId,
    discordUserId,
    encryptedTokens: tokens,
    expiresAt: Date.now() + 3600000,
  })
  const lease = await f.t.mutation(internal.discordConnections.lease, {
    userId: f.userId,
  })
  assert.ok(lease)
  let fail = true,
    requests = 0
  globalThis.fetch = async () => {
    requests++
    if (fail) return new Response("unavailable", { status: 503 })
    return new Response(null, { status: 204 })
  }
  await assert.rejects(
    f.alice.action(api.communityActions.disconnectLinkedRoles, {}),
    /Retry disconnecting/
  )
  assert.equal(requests, 0)
  assert.equal(
    (
      await f.t.query(internal.discordConnections.connection, {
        userId: f.userId,
      })
    )?.revokedAt,
    undefined
  )
  await f.t.mutation(internal.discordConnections.release, {
    userId: f.userId,
    revision: lease.revision,
  })
  await assert.rejects(
    f.alice.action(api.communityActions.disconnectLinkedRoles, {})
  )
  assert.equal(
    (
      await f.t.query(internal.discordConnections.connection, {
        userId: f.userId,
      })
    )?.leaseUntil,
    0
  )
  fail = false
  await f.alice.action(api.communityActions.disconnectLinkedRoles, {})
  const disconnected = await f.t.query(internal.discordConnections.connection, {
    userId: f.userId,
  })
  assert.ok(disconnected?.revokedAt)
  assert.equal(disconnected.encryptedTokens, "")
  const before = requests
  await f.alice.action(api.communityActions.disconnectLinkedRoles, {})
  assert.equal(requests, before)
})

test("Checkout recovery retries beyond the old cap and closes only after verified provider expiry", async (t) => {
  const f = await purchased()
  const originalFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = originalFetch
  })
  await f.t.mutation(internal.premiumPurchases.checkoutCreated, {
    key: f.reservation.key,
    sessionId: "cs_recover",
    url: "https://checkout.stripe.com/recover",
    expiresAt: Date.now() - 1,
  })
  let available = false
  globalThis.fetch = async () => {
    if (!available) throw new Error("Stripe outage after expiry")
    return Response.json({ status: "expired", subscription: null })
  }
  const before = await f.t.run((ctx) =>
    ctx.db.system.query("_scheduled_functions").collect()
  )
  await f.t.action(internal.premiumActions.recoverCheckout, {
    key: f.reservation.key,
    attempt: 13,
  })
  const after = await f.t.run((ctx) =>
    ctx.db.system.query("_scheduled_functions").collect()
  )
  assert.equal(after.length, before.length + 1)
  const retry = after.find((job) => !before.some((old) => old._id === job._id))!
  assert.ok(retry.scheduledTime >= Date.now() + 3599000)
  assert.equal(
    (
      await f.t.query(internal.premiumPurchases.checkoutByKey, {
        key: f.reservation.key,
      })
    )?.closedAt,
    undefined
  )
  available = true
  await f.t.action(internal.premiumActions.recoverCheckout, {
    key: f.reservation.key,
    attempt: 13,
  })
  assert.ok(
    (
      await f.t.query(internal.premiumPurchases.checkoutByKey, {
        key: f.reservation.key,
      })
    )?.closedAt
  )
  let fetches = 0
  globalThis.fetch = async () => {
    fetches++
    throw new Error("closed reservation must not fetch")
  }
  await f.t.action(internal.premiumActions.recoverCheckout, {
    key: f.reservation.key,
    attempt: 13,
  })
  assert.equal(fetches, 0)
})

test("pre-request reservations can be replaced but in-flight or ambiguous Checkout creation remains fenced", async () => {
  const f = await purchased()
  await f.t.run((ctx) =>
    ctx.db.patch(f.reservation._id, { expiresAt: Date.now() + 1000 })
  )
  const args = {
    userId: f.userId,
    discordUserId,
    discordGuildId,
    purchaserKind: "administrator" as const,
    announce: false,
    displayRole: false,
    key: "replacement",
    priceId: "price_premium",
  }
  const replacement = await f.t.mutation(
    internal.premiumPurchases.reserve,
    args
  )
  assert.equal(replacement.key, "replacement")
  assert.ok(replacement.expiresAt > Date.now() + 3599000)
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.beginCheckout, {
      key: f.reservation.key,
    }),
    /changed/
  )
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.checkoutCreated, {
      key: f.reservation.key,
      sessionId: "late",
      url: "https://checkout.stripe.com/late",
      expiresAt: Date.now() + 3600000,
    })
  )
  await f.t.mutation(internal.premiumPurchases.beginCheckout, {
    key: replacement.key,
  })
  const retries = await Promise.all(
    ["concurrent-one", "concurrent-two"].map((key) =>
      f.t.mutation(internal.premiumPurchases.reserve, { ...args, key })
    )
  )
  assert.ok(retries.every((row) => row.key === replacement.key))
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.reserve, {
      ...args,
      key: "changed-consent",
      announce: true,
    }),
    /already in progress/
  )
  await f.t.run((ctx) =>
    ctx.db.patch(replacement._id, { expiresAt: Date.now() + 1804999 })
  )
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.beginCheckout, {
      key: replacement.key,
    }),
    /awaiting reconciliation/
  )
})

test("Checkout retries definitive validation failures and fences uncertain concurrent Stripe requests", async (t) => {
  const f = await fixture(),
    originalFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = originalFetch
  })
  let mode: "invalid" | "outage" | "stalled" | "conflict" = "invalid"
  const keys: string[] = []
  let sessionExpiry = 0
  let started: () => void = () => {},
    finish: () => void = () => {}
  const began = new Promise<void>((resolve) => {
    started = resolve
  })
  const waiting = new Promise<void>((resolve) => {
    finish = resolve
  })
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    const catalogue = catalogueFixture(url)
    if (catalogue) return catalogue
    if (url.endsWith("/checkout/sessions/cs_concurrent"))
      return Response.json(checkoutFixture("cs_concurrent", sessionExpiry))
    if (url.endsWith("/checkout/sessions/cs_concurrent/line_items"))
      return Response.json({
        data: [
          {
            quantity: 1,
            price: { id: "price_premium", product: "prod_premium" },
          },
        ],
        has_more: false,
      })
    if (url.startsWith("https://api.clerk.com/"))
      return Response.json([{ token: "fixture-oauth" }])
    if (url.endsWith("/users/@me")) return Response.json({ id: discordUserId })
    if (url.includes("/users/@me/guilds"))
      return Response.json([
        { id: discordGuildId, owner: false, permissions: "8" },
      ])
    if (new URL(url).pathname === `/api/v10/guilds/${discordGuildId}`)
      return Response.json({
        id: discordGuildId,
        owner_id: "444444444444444444",
        name: "Test",
      })
    assert.equal(url, "https://api.stripe.com/v1/checkout/sessions")
    const fields = new URLSearchParams(String(init?.body))
    keys.push(fields.get("metadata[cleo_checkout]")!)
    assert.ok(Number(fields.get("expires_at")) * 1000 >= Date.now() + 1800000)
    if (mode === "invalid")
      return Response.json(
        { error: { type: "invalid_request_error" } },
        { status: 400 }
      )
    if (mode === "outage") throw new Error("ambiguous Stripe timeout")
    if (mode === "conflict")
      return Response.json(
        { error: { type: "idempotency_error" } },
        { status: 409 }
      )
    started()
    await waiting
    sessionExpiry = Number(fields.get("expires_at"))
    return Response.json(checkoutFixture("cs_concurrent", sessionExpiry))
  }
  const args = {
    discordGuildId,
    priceId: "price_premium",
    announce: false,
    displayRole: false,
  }
  await assert.rejects(f.alice.action(api.premiumActions.checkout, args), /400/)
  assert.ok(
    (
      await f.t.query(internal.premiumPurchases.checkoutByKey, {
        key: keys[0]!,
      })
    )?.closedAt
  )
  mode = "outage"
  await assert.rejects(
    f.alice.action(api.premiumActions.checkout, { ...args, announce: true }),
    /timeout/
  )
  assert.notEqual(keys[0], keys[1])
  await assert.rejects(
    f.alice.action(api.premiumActions.checkout, args),
    /already in progress/
  )
  assert.equal(keys.length, 2)
  mode = "stalled"
  const first = f.alice.action(api.premiumActions.checkout, {
    ...args,
    announce: true,
  })
  await began
  mode = "conflict"
  await assert.rejects(
    f.alice.action(api.premiumActions.checkout, { ...args, announce: true }),
    /409/
  )
  assert.equal(keys[1], keys[2])
  assert.equal(keys[2], keys[3])
  assert.equal(
    (
      await f.t.query(internal.premiumPurchases.checkoutByKey, {
        key: keys[1]!,
      })
    )?.closedAt,
    undefined
  )
  finish()
  const created = await first
  assert.equal(created.clientSecret, "cs_concurrent_secret_fixture")
  assert.deepEqual(
    await f.alice.action(api.premiumActions.checkout, {
      ...args,
      announce: true,
    }),
    created
  )
  assert.equal(keys.length, 4)
})

test("Checkout rejects an unexpected Stripe account and unapproved or live Prices before reserving a purchase", async (t) => {
  const f = await fixture()
  const originalFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = originalFetch
  })
  let mode = "account"
  globalThis.fetch = async (input) => {
    const url = String(input)
    if (url.startsWith("https://api.clerk.com/"))
      return Response.json([{ token: "fixture-oauth" }])
    if (url.endsWith("/users/@me")) return Response.json({ id: discordUserId })
    if (url.includes("/users/@me/guilds"))
      return Response.json([{ id: discordGuildId, permissions: "8" }])
    if (new URL(url).pathname === `/api/v10/guilds/${discordGuildId}`)
      return Response.json({
        id: discordGuildId,
        owner_id: "444444444444444444",
        name: "Test",
      })
    if (url.endsWith("/account"))
      return Response.json({
        id: mode === "account" ? "acct_other_business" : "acct_cleo_test",
      })
    const catalogue = catalogueFixture(url)
    if (catalogue) {
      const price = await catalogue.json()
      if (mode === "live") price.livemode = true
      if (mode === "inactive") price.active = false
      if (mode === "product") price.product.id = "prod_other_business"
      if (mode === "usage") price.recurring.usage_type = "metered"
      return Response.json(price)
    }
    throw new Error("No Stripe mutations should occur")
  }
  for (mode of ["account", "live", "inactive", "product", "usage"])
    await assert.rejects(
      f.alice.action(api.premiumActions.checkout, {
        priceId: "price_premium",
        discordGuildId,
        announce: false,
        displayRole: false,
      })
    )
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.query("premiumCheckouts").collect()),
    []
  )
})

test("purchasers retain receipt and cancellation control after losing guild access, without changing entitlement or owner", async (t) => {
  const f = await fixture()
  const reservation = await f.t.mutation(internal.premiumPurchases.reserve, {
    priceId: "price_premium",
    userId: f.userId,
    discordUserId,
    discordGuildId,
    purchaserKind: "administrator",
    announce: false,
    displayRole: false,
    key: "receipt-reservation",
  })
  const expiry = Math.floor(reservation.expiresAt / 1000)
  await f.t.mutation(internal.premiumPurchases.checkoutCreated, {
    key: reservation.key,
    sessionId: "cs_test_owned",
    expiresAt: expiry * 1000,
  })
  assert.deepEqual(
    (await f.alice.query(api.premiumPurchases.view, { discordGuildId }))
      .pendingCheckout,
    {
      sessionId: "cs_test_owned",
      priceId: "price_premium",
      announce: false,
      displayRole: false,
    }
  )
  assert.equal(
    (await f.bob.query(api.premiumPurchases.view, {})).pendingCheckout,
    null
  )
  await f.t.run((ctx) => ctx.db.delete(f.membershipId))
  const originalFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = originalFetch
  })
  let state = "open",
    customer = "cus_alice",
    failExpiry = true,
    requests = 0
  globalThis.fetch = async (input, init) => {
    requests++
    const url = String(input)
    if (url.endsWith("/cs_test_owned/expire")) {
      assert.equal(
        new Headers(init?.headers).get("Idempotency-Key"),
        "cleo-expire:cs_test_owned"
      )
      if (failExpiry) throw new Error("uncertain expiration")
      state = "expired"
      return Response.json({ id: "cs_test_owned", status: state })
    }
    assert.ok(url.endsWith("/checkout/sessions/cs_test_owned"))
    return Response.json({
      ...checkoutFixture("cs_test_owned", expiry, state),
      customer,
    })
  }
  const args = { discordGuildId, sessionId: "cs_test_owned" }
  await assert.rejects(
    f.bob.action(api.premiumActions.checkoutStatus, args),
    /does not belong/
  )
  await assert.rejects(
    f.alice.action(api.premiumActions.checkoutStatus, {
      ...args,
      discordGuildId: "555555555555555555",
    }),
    /does not belong/
  )
  assert.equal(requests, 0)
  customer = "cus_someone_else"
  await assert.rejects(
    f.alice.action(api.premiumActions.checkoutStatus, args),
    /identity mismatch/
  )
  customer = "cus_alice"
  assert.deepEqual(
    await f.alice.action(api.premiumActions.checkoutStatus, args),
    {
      status: "open",
      paymentStatus: "unpaid",
      guildName: "Private community",
    }
  )
  await assert.rejects(
    f.alice.action(api.premiumActions.cancelCheckout, args),
    /uncertain expiration/
  )
  assert.equal(
    (
      await f.t.query(internal.premiumPurchases.checkoutByKey, {
        key: reservation.key,
      })
    )?.closedAt,
    undefined
  )
  state = "complete"
  assert.equal(
    await f.alice.action(api.premiumActions.cancelCheckout, args),
    "complete"
  )
  state = "open"
  failExpiry = false
  assert.equal(
    await f.alice.action(api.premiumActions.cancelCheckout, args),
    "expired"
  )
  assert.equal(
    await f.alice.action(api.premiumActions.cancelCheckout, args),
    "expired"
  )
  assert.ok(
    (
      await f.t.query(internal.premiumPurchases.checkoutByKey, {
        key: reservation.key,
      })
    )?.closedAt
  )
  assert.deepEqual(
    await f.t.run((ctx) => ctx.db.query("guildSubscriptions").collect()),
    []
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.guildId)))?.ownerDiscordId,
    "444444444444444444"
  )
})

test("Stripe reconciliation releases failures, acknowledges unmanaged webhooks and serializes concurrent work", async (t) => {
  const f = await purchased()
  const originalFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = originalFetch
  })
  const now = Math.floor(Date.now() / 1000)
  const subscription = {
    id: "sub_recovery",
    customer: "cus_alice",
    status: "active",
    cancel_at_period_end: false,
    metadata: { cleo_checkout: f.reservation.key },
    items: {
      data: [
        {
          current_period_start: now - 10,
          current_period_end: now + 3600,
          price: { id: "price_premium", product: "prod_premium" },
        },
      ],
    },
  }
  let legacySubscription = "sub_wrong",
    legacyPrice = "price_premium"
  let mode:
    | "offline"
    | "schema"
    | "association"
    | "invoice"
    | "payment"
    | "charge"
    | "unmanaged"
    | "success"
    | "stalled" = "offline"
  let started: () => void = () => {},
    finish: () => void = () => {}
  const began = new Promise<void>((resolve) => {
    started = resolve
  })
  const waiting = new Promise<void>((resolve) => {
    finish = resolve
  })
  globalThis.fetch = async (input) => {
    if (mode === "offline") throw new Error("Stripe unavailable")
    const url = String(input)
    if (url.endsWith("/checkout/sessions/cs_legacy"))
      return Response.json({
        ...checkoutFixture("cs_legacy", now + 3600, "complete"),
        payment_status: "paid",
        subscription: legacySubscription,
      })
    if (url.endsWith("/checkout/sessions/cs_legacy/line_items"))
      return Response.json({
        has_more: false,
        data: [
          { quantity: 1, price: { id: legacyPrice, product: "prod_premium" } },
        ],
      })
    if (url.includes("/invoices/")) {
      if (mode === "invoice") throw new Error("invoice lookup unavailable")
      return Response.json({
        id: "invoice_recovery",
        amount_paid: 1000,
        status: "paid",
        period_end: now + 3600,
        parent: { subscription_details: { subscription: subscription.id } },
        lines: {
          has_more: false,
          data: [
            {
              period: { start: now - 10, end: now + 3600 },
              parent: {
                subscription_item_details: { subscription: subscription.id },
              },
            },
          ],
        },
        payments: {
          has_more: false,
          data: [
            {
              status: "paid",
              amount_paid: 1000,
              payment: {
                type: "payment_intent",
                payment_intent: "pi_recovery",
              },
            },
          ],
        },
      })
    }
    if (url.includes("/payment_intents/")) {
      if (mode === "payment") throw new Error("payment lookup unavailable")
      return Response.json({
        status: "succeeded",
        customer: "cus_alice",
        amount_received: 1000,
        latest_charge: "ch_recovery",
      })
    }
    if (url.includes("/charges/")) throw new Error("charge lookup unavailable")
    if (mode === "schema")
      return Response.json({
        id: subscription.id,
        metadata: { cleo_checkout: f.reservation.key },
      })
    if (mode === "association")
      return Response.json({
        ...subscription,
        metadata: { cleo_checkout: "missing-trusted-checkout" },
      })
    if (mode === "invoice" || mode === "payment" || mode === "charge")
      return Response.json({
        ...subscription,
        latest_invoice: "invoice_recovery",
      })
    if (mode === "stalled") {
      started()
      await waiting
    }
    return Response.json(
      mode === "unmanaged" || mode === "stalled"
        ? { id: subscription.id, metadata: {} }
        : subscription
    )
  }
  const args = {
    subscriptionId: subscription.id,
    eventId: "recover-failed-event",
    revoked: false,
  }
  for (const [failure, expected] of [
    ["offline", /Stripe unavailable/],
    ["schema", /"path":\s*\[\s*"customer"\s*\]/],
    ["association", /Untrusted Stripe subscription association/],
    ["invoice", /invoice lookup unavailable/],
    ["payment", /payment lookup unavailable/],
    ["charge", /charge lookup unavailable/],
  ] as const) {
    mode = failure
    await assert.rejects(
      f.t.action(internal.premiumActions.reconcile, args),
      expected
    )
    assert.equal(
      await f.t.mutation(internal.premiumPurchases.acquire, {
        subscriptionId: subscription.id,
        worker: "retry",
      }),
      true
    )
    await f.t.mutation(internal.premiumPurchases.release, {
      subscriptionId: subscription.id,
      worker: "retry",
    })
  }
  mode = "unmanaged"
  const body = JSON.stringify({
    id: "unmanaged-webhook",
    type: "customer.subscription.updated",
    livemode: false,
    data: { object: { id: subscription.id } },
  })
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = `t=${timestamp},v1=${createHmac("sha256", "whsec_fixture").update(`${timestamp}.${body}`).digest("hex")}`
  assert.equal(
    await f.t.action(internal.premiumActions.webhook, { body, signature }),
    true
  )
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("guildSubscriptions").first()),
    null
  )
  mode = "stalled"
  const first = f.t.action(internal.premiumActions.reconcile, args)
  await began
  await assert.rejects(
    f.t.action(internal.premiumActions.reconcile, args),
    /in progress/
  )
  finish()
  await first
  mode = "success"
  await f.t.run((ctx) =>
    ctx.db.patch(f.reservation._id, {
      selection: undefined,
      sessionId: "cs_legacy",
    })
  )
  await assert.rejects(
    f.t.action(internal.premiumActions.reconcile, args),
    /does not match its checkout/
  )
  legacySubscription = subscription.id
  legacyPrice = "price_wrong"
  await assert.rejects(
    f.t.action(internal.premiumActions.reconcile, args),
    /does not match its checkout/
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.get(f.reservation._id)))?.selection,
    undefined
  )
  legacyPrice = "price_premium"
  await f.t.action(internal.premiumActions.reconcile, args)
  assert.deepEqual(
    (await f.t.run((ctx) => ctx.db.get(f.reservation._id)))?.selection,
    { priceId: "price_premium", productId: "prod_premium" }
  )
  assert.ok(await f.t.run((ctx) => ctx.db.query("guildSubscriptions").first()))
  await f.t.mutation(internal.premiumPurchases.acquire, {
    subscriptionId: subscription.id,
    worker: "replacement-worker",
  })
  await f.t.mutation(internal.premiumPurchases.release, {
    subscriptionId: subscription.id,
    worker: "obsolete-worker",
  })
  assert.equal(
    await f.t.mutation(internal.premiumPurchases.acquire, {
      subscriptionId: subscription.id,
      worker: "racer",
    }),
    false
  )
})

test("test-mode Elements Checkout verifies fresh Administrator permission and signed Endive invoices reconcile real payment evidence", async () => {
  const f = await fixture(),
    original = globalThis.fetch
  const now = Math.floor(Date.now() / 1000),
    end = now + 3600
  let permission = "8",
    refunded = false,
    checkoutPosts = 0,
    key = ""
  const invoice = {
    id: "in_fixture",
    amount_paid: 1000,
    status: "paid",
    period_end: now,
    parent: { subscription_details: { subscription: "sub_fixture" } },
    lines: {
      has_more: false,
      data: [
        {
          period: { start: now - 10, end },
          parent: {
            subscription_item_details: { subscription: "sub_fixture" },
          },
        },
      ],
    },
    payments: {
      has_more: false,
      data: [
        {
          status: "paid",
          amount_paid: 1000,
          payment: { type: "payment_intent", payment_intent: "pi_fixture" },
        },
      ],
    },
  }
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    const catalogue = catalogueFixture(url)
    if (catalogue) return catalogue
    if (url.endsWith("/checkout/sessions/cs_fixture"))
      return Response.json(checkoutFixture("cs_fixture", end))
    if (url.endsWith("/checkout/sessions/cs_fixture/line_items"))
      return Response.json({
        data: [
          {
            quantity: 1,
            price: { id: "price_premium", product: "prod_premium" },
          },
        ],
        has_more: false,
      })
    if (
      url.startsWith("https://api.clerk.com/") &&
      url.includes("oauth_access_tokens")
    )
      return Response.json([{ token: "fixture-oauth" }])
    if (url.endsWith("/users/@me")) return Response.json({ id: discordUserId })
    if (url.includes("/users/@me/guilds"))
      return Response.json([
        { id: discordGuildId, owner: false, permissions: permission },
      ])
    if (new URL(url).pathname === `/api/v10/guilds/${discordGuildId}`)
      return Response.json({
        id: discordGuildId,
        name: "Test community",
        owner_id: "444444444444444444",
      })
    if (url === "https://api.stripe.com/v1/checkout/sessions") {
      checkoutPosts++
      const fields = new URLSearchParams(String(init?.body))
      key = fields.get("subscription_data[metadata][cleo_checkout]") ?? ""
      assert.equal(fields.get("customer"), "cus_alice")
      assert.equal(fields.get("line_items[0][price]"), "price_premium")
      assert.equal(fields.get("ui_mode"), "elements")
      assert.equal(
        fields.get("return_url"),
        `https://dashboard.example/dashboard/${discordGuildId}/checkout?session_id={CHECKOUT_SESSION_ID}`
      )
      assert.equal(fields.has("success_url"), false)
      assert.equal(
        [...fields.keys()].some((field) =>
          field.startsWith("payment_method_types")
        ),
        false
      )
      assert.equal(
        new Headers(init?.headers).get("Stripe-Version"),
        "2026-09-30.endive"
      )
      assert.ok(
        new Headers(init?.headers).get("Idempotency-Key")?.includes(key)
      )
      return Response.json(checkoutFixture("cs_fixture", end))
    }
    if (url.endsWith("/subscriptions/sub_fixture"))
      return Response.json({
        id: "sub_fixture",
        customer: "cus_alice",
        status: "active",
        cancel_at_period_end: false,
        latest_invoice: "in_fixture",
        metadata: { cleo_checkout: key },
        items: {
          data: [
            {
              current_period_start: now - 10,
              current_period_end: end,
              price: { id: "price_premium", product: "prod_premium" },
            },
          ],
        },
      })
    if (url.includes("/invoices/in_fixture")) return Response.json(invoice)
    if (url.includes("/invoices/in_old"))
      return Response.json({ ...invoice, id: "in_old" })
    if (url.endsWith("/payment_intents/pi_fixture"))
      return Response.json({
        status: "succeeded",
        customer: "cus_alice",
        amount_received: 1000,
        latest_charge: "ch_fixture",
      })
    if (url.endsWith("/charges/ch_fixture"))
      return Response.json({
        customer: "cus_alice",
        payment_intent: "pi_fixture",
        paid: true,
        refunded,
        disputed: false,
        amount_refunded: refunded ? 1000 : 0,
      })
    throw new Error("Unexpected payment fixture request")
  }
  async function webhook(id: string, type: string, object: unknown) {
    const body = JSON.stringify({
        id,
        type,
        livemode: false,
        data: { object },
      }),
      timestamp = String(Math.floor(Date.now() / 1000))
    const signature = `t=${timestamp},v1=${createHmac("sha256", "whsec_fixture").update(`${timestamp}.${body}`).digest("hex")}`
    return f.t.action(internal.premiumActions.webhook, { body, signature })
  }
  try {
    const purchase = {
      discordGuildId,
      priceId: "price_premium",
      announce: false,
      displayRole: false,
    }
    await assert.rejects(
      f.alice.action(api.premiumActions.checkout, {
        ...purchase,
        priceId: "price_unlisted",
      }),
      /available Premium price/
    )
    assert.equal(checkoutPosts, 0)
    const session = await f.alice.action(api.premiumActions.checkout, purchase)
    await f.t.run(async (ctx) => {
      const mapping = await ctx.db.query("guildBillingPrices").unique()
      await ctx.db.patch(mapping!._id, { sale: undefined })
      await ctx.db.insert("guildBillingPrices", {
        stripePriceId: "price_other",
        stripeProductId: "prod_premium",
        sale: mapping!.sale,
        enabled: true,
        updatedAt: 1,
      })
    })
    await assert.rejects(
      f.alice.action(api.premiumActions.checkout, {
        ...purchase,
        priceId: "price_other",
      }),
      /mismatch/
    )
    const reserved = await f.t.run((ctx) =>
      ctx.db.query("premiumCheckouts").unique()
    )
    assert.deepEqual(reserved?.selection, {
      priceId: "price_premium",
      productId: "prod_premium",
    })
    await f.t.run((ctx) =>
      ctx.db.patch(reserved!._id, { selection: undefined })
    )
    await assert.rejects(
      f.alice.action(api.premiumActions.checkout, {
        ...purchase,
        resumeSessionId: "cs_wrong",
      }),
      /changed/
    )
    assert.equal(session.clientSecret, "cs_fixture_secret_fixture")
    assert.equal(session.offer.unitAmount, 499)
    assert.equal(session.offer.currency, "gbp")
    assert.deepEqual(
      await f.alice.action(api.premiumActions.checkout, purchase),
      session
    )
    assert.equal(checkoutPosts, 1)
    assert.deepEqual(
      (await f.t.run((ctx) => ctx.db.get(reserved!._id)))?.selection,
      reserved?.selection
    )
    assert.equal(
      (await f.alice.query(api.premiumPurchases.view, {})).subscriptions.length,
      0
    )
    permission = "32"
    await assert.rejects(
      f.alice.action(api.premiumActions.checkout, purchase),
      /Administrator/
    )
    assert.equal(await webhook("evt_paid", "invoice.paid", invoice), true)
    const view = await f.alice.query(api.premiumPurchases.view, {})
    assert.equal(view.subscriptions[0]?.active, true)
    assert.equal(view.subscriptions[0]?.testMode, true)
    assert.equal(
      (await f.alice.query(api.communityRoles.current, {}))?.premiumSupporter,
      "notEligible"
    )
    assert.equal(await webhook("evt_paid", "invoice.paid", invoice), true)
    assert.equal(
      (await f.t.run((ctx) => ctx.db.query("communityPayments").collect()))
        .length,
      1
    )
    // Reconcile current coverage and independently verify the delayed invoice.
    assert.equal(
      await webhook("evt_delayed_invoice", "invoice.paid", {
        ...invoice,
        id: "in_old",
      }),
      true
    )
    for (const type of [
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "checkout.session.async_payment_failed",
    ])
      assert.equal(
        await webhook(`evt_${type}`, type, { subscription: "sub_fixture" }),
        true
      )
    assert.equal(
      (await f.alice.query(api.premiumPurchases.view, {})).subscriptions[0]
        ?.active,
      true
    )
    refunded = true
    assert.equal(
      await webhook("evt_refund", "charge.refunded", {
        id: "ch_fixture",
        payment_intent: "pi_fixture",
      }),
      true
    )
    assert.equal(
      (await f.alice.query(api.premiumPurchases.view, {})).subscriptions[0]
        ?.active,
      false
    )
    assert.equal(
      await webhook("evt_fraud", "radar.early_fraud_warning.created", {
        id: "issfr_fixture",
        charge: "ch_fixture",
        payment_intent: "pi_fixture",
      }),
      true
    )
    refunded = false
    for (const type of ["invoice.paid", "charge.dispute.closed"])
      assert.equal(
        await webhook(
          `evt_reordered_${type}`,
          type,
          type === "invoice.paid"
            ? invoice
            : { id: "dp_fixture", charge: "ch_fixture" }
        ),
        true
      )
    assert.equal(
      (await f.alice.query(api.premiumPurchases.view, {})).subscriptions[0]
        ?.active,
      false
    )
  } finally {
    globalThis.fetch = original
  }
})

test("Linked Role OAuth binds the current Discord identity and publishes exactly five server-authoritative fields", async () => {
  const f = await fixture()
  const original = globalThis.fetch
  const writes: unknown[] = []
  let identity = discordUserId
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    if (url.endsWith("/oauth2/token"))
      return Response.json({
        access_token: "fixture-access",
        refresh_token: "fixture-refresh",
        expires_in: 3600,
        scope: "identify role_connections.write",
      })
    if (url.endsWith("/users/@me")) return Response.json({ id: identity })
    if (url.includes("oauth_access_tokens"))
      return Response.json([{ token: "fixture-clerk-oauth" }])
    if (url.includes("/users/@me/guilds"))
      return Response.json([
        { id: discordGuildId, owner: false, permissions: "8" },
      ])
    if (url.endsWith("/role-connection") && init?.method === "PUT") {
      writes.push(JSON.parse(String(init.body)))
      return Response.json({})
    }
    throw new Error("Unexpected external fixture request")
  }
  try {
    const url = new URL(
      await f.alice.action(api.communityActions.beginLinkedRoles, {})
    )
    const state = url.searchParams.get("state")
    assert.ok(state)
    assert.equal(
      url.searchParams.get("scope"),
      "identify role_connections.write"
    )
    const session = await f.t.run((ctx) =>
      ctx.db.query("discordConnectionSessions").first()
    )
    assert.notEqual(session?.stateHash, state)
    await f.alice.action(api.communityActions.finishLinkedRoles, {
      code: "verified-code",
      state,
    })
    const stored = await f.t.query(internal.discordConnections.connection, {
      userId: f.userId,
    })
    assert.ok(stored && !stored.encryptedTokens.includes("fixture-refresh"))
    assert.equal(writes.length, 1)
    assert.deepEqual(writes[0], {
      platform_name: "Cleo",
      metadata: {
        personal_premium: "0",
        creator_pro: "0",
        community_owner_tier: "0",
        community_manager_tier: "1",
        premium_supporter: "0",
      },
    })
    await assert.rejects(
      f.alice.action(api.communityActions.finishLinkedRoles, {
        code: "replay",
        state,
      })
    )
    const mismatch = new URL(
      await f.alice.action(api.communityActions.beginLinkedRoles, {})
    ).searchParams.get("state")!
    identity = "555555555555555555"
    await assert.rejects(
      f.alice.action(api.communityActions.finishLinkedRoles, {
        code: "wrong-user",
        state: mismatch,
      }),
      /identity/
    )
  } finally {
    globalThis.fetch = original
  }
})

test("signed application webhooks distinguish user and guild installation and reject tampering", async () => {
  const f = await fixture()
  async function receive(
    integrationType: number,
    type = "APPLICATION_AUTHORIZED",
    tamper = false
  ) {
    const timestamp = String(Math.floor(Date.now() / 1000))
    const body = JSON.stringify({
      type: 1,
      application_id: process.env.DISCORD_APPLICATION_ID,
      event: {
        type,
        timestamp: new Date(Date.now() - 1).toISOString(),
        data: {
          integration_type: integrationType,
          user: { id: discordUserId },
        },
      },
    })
    const signature = sign(
      null,
      Buffer.from(timestamp + body),
      webhookKeys.privateKey
    ).toString("hex")
    return f.t.action(internal.discordApplicationWebhooks.receive, {
      body: tamper ? body + " " : body,
      signature,
      timestamp,
    })
  }
  assert.equal(await receive(0), true)
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "notEligible"
  )
  assert.equal(await receive(1, "APPLICATION_AUTHORIZED", true), false)
  assert.equal(await receive(1), true)
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "eligible"
  )
  assert.equal(await receive(1, "APPLICATION_DEAUTHORIZED"), true)
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "verificationNeeded"
  )
})

test("signed application webhooks keep Linked Roles grants separate from user-install state", async () => {
  const f = await fixture()
  await f.t.run((ctx) =>
    ctx.db.insert("discordRoleConnections", {
      userId: f.userId,
      discordUserId,
      encryptedTokens: "fixture",
      expiresAt: Date.now() + 3600000,
      revision: 1,
      publishedMetadata: "{}",
      leaseUntil: 0,
      updatedAt: Date.now(),
    })
  )
  async function receive(data: Record<string, unknown>, type: string) {
    const timestamp = String(Math.floor(Date.now() / 1000))
    const body = JSON.stringify({
      type: 1,
      application_id: process.env.DISCORD_APPLICATION_ID,
      event: {
        type,
        timestamp: new Date(Date.now() - 1).toISOString(),
        data: { user: { id: discordUserId }, ...data },
      },
    })
    return f.t.action(internal.discordApplicationWebhooks.receive, {
      body,
      timestamp,
      signature: sign(
        null,
        Buffer.from(timestamp + body),
        webhookKeys.privateKey
      ).toString("hex"),
    })
  }
  assert.equal(
    await receive(
      {
        integration_type: 1,
        scopes: ["identify", "role_connections.write"],
      },
      "APPLICATION_AUTHORIZED"
    ),
    true
  )
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "notEligible"
  )
  const pending = await f.t.query(internal.discordConnections.connection, {
    userId: f.userId,
  })
  assert.equal(pending?.updatedAt, 0)
  assert.equal(pending?.revokedAt, undefined)
  assert.equal(
    await receive(
      { integration_type: 1, scopes: ["applications.commands"] },
      "APPLICATION_AUTHORIZED"
    ),
    true
  )
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "eligible"
  )
  assert.equal(
    (
      await f.t.query(internal.discordConnections.connection, {
        userId: f.userId,
      })
    )?.revokedAt,
    undefined
  )
  assert.equal(await receive({}, "APPLICATION_DEAUTHORIZED"), true)
  assert.ok(
    (
      await f.t.query(internal.discordConnections.connection, {
        userId: f.userId,
      })
    )?.revokedAt
  )
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "verificationNeeded"
  )
})

test("moderation saves require verified scope authority, validate limits, and use revision concurrency", async () => {
  const f = await fixture()
  const args = {
    platform: "discord" as const,
    scopeId: discordGuildId,
    policyJSON: "{}",
    expectedRevision: 0,
    enforcement: false,
  }
  await assert.rejects(f.t.mutation(api.moderationPolicies.save, args))
  await assert.rejects(f.bob.mutation(api.moderationPolicies.save, args))
  assert.equal(await f.alice.mutation(api.moderationPolicies.save, args), 1)
  await assert.rejects(
    f.alice.mutation(api.moderationPolicies.save, args),
    /Policy changed/
  )
  await assert.rejects(
    f.alice.mutation(api.moderationPolicies.save, {
      ...args,
      expectedRevision: 1,
      policyJSON: JSON.stringify({
        rules: {
          blockedWords: {
            entries: Array.from({ length: 51 }, (_, i) => ({
              term: `word${i}`,
            })),
          },
        },
      }),
    })
  )
  const saved = await f.alice.query(api.moderationPolicies.get, {
    platform: args.platform,
    scopeId: args.scopeId,
  })
  assert.ok(saved.status === "ready")
  assert.equal(saved.enforcement, false)
  assert.equal(
    (
      await f.bob.query(api.moderationPolicies.get, {
        platform: "twitch",
        scopeId: "222",
      })
    ).status,
    "unavailable"
  )
  assert.equal(
    await f.alice.mutation(api.moderationPolicies.save, {
      ...args,
      platform: "twitch",
      scopeId: "222",
    }),
    1
  )
  await f.t.run((ctx) =>
    ctx.db.patch(f.membershipId, { managementVerifiedAt: Date.now() - 300001 })
  )
  await assert.rejects(
    f.alice.mutation(api.moderationPolicies.save, {
      ...args,
      expectedRevision: 1,
    }),
    /Refresh/
  )
})

test("only one runtime owns enforcement; permission loss and bot removal revoke authority", async () => {
  const f = await fixture()
  await f.alice.mutation(api.moderationPolicies.save, {
    platform: "discord",
    scopeId: discordGuildId,
    policyJSON: "{}",
    expectedRevision: 0,
    enforcement: false,
  })
  // Internal fixtures exercise the future runtime; public activation is locked separately below.
  await f.t.run(async (ctx) => {
    const row = await ctx.db.query("discordModerationPolicies").first()
    assert.ok(row)
    await ctx.db.patch(row._id, { enforcement: true })
  })
  const first = await f.t.mutation(internal.moderationPolicies.runtime, {
    platform: "discord",
    scopeId: discordGuildId,
    worker: "first",
  })
  const second = await f.t.mutation(internal.moderationPolicies.runtime, {
    platform: "discord",
    scopeId: discordGuildId,
    worker: "second",
  })
  assert.equal(first?.leaseDurationMs, 60000)
  assert.equal(second?.leaseDurationMs, 0)
  const claim = {
    platform: "discord" as const,
    scopeId: discordGuildId,
    worker: "first",
    revision: 1,
    messageId: "message",
  }
  assert.equal(
    await f.t.mutation(internal.moderationPolicies.claimEnforcement, claim),
    true
  )
  assert.equal(
    await f.t.mutation(internal.moderationPolicies.claimEnforcement, claim),
    false
  )
  await f.t.run((ctx) => ctx.db.patch(f.guildId, { botLeftAt: Date.now() }))
  assert.equal(
    (
      await f.t.mutation(internal.moderationPolicies.runtime, {
        platform: "discord",
        scopeId: discordGuildId,
        worker: "first",
      })
    )?.enforcement,
    false
  )
})
test("moderation release lock cannot be bypassed by dashboard API calls or environment flags", async () => {
  const f = await fixture()
  const args = {
    platform: "discord" as const,
    scopeId: discordGuildId,
    policyJSON: "{}",
    expectedRevision: 0,
    enforcement: true,
  }
  await assert.rejects(
    f.alice.mutation(api.moderationPolicies.save, args),
    /not available/
  )
  await assert.rejects(
    f.alice.mutation(api.moderationPolicies.save, {
      ...args,
      enforcement: false,
      policyJSON: JSON.stringify({ rules: { links: { enabled: true } } }),
    }),
    /not available/
  )
  assert.equal(
    await f.t.action(api.moderationActions.runtime, {
      secret: "fixture-bot-secret",
      platform: "discord",
      scopeId: discordGuildId,
      worker: "bot",
    }),
    null
  )
  assert.equal(
    await f.t.action(api.moderationActions.runtime, {
      secret: "fixture-worker-secret",
      platform: "twitch",
      scopeId: "222",
      worker: "worker",
    }),
    null
  )
  assert.equal(
    await f.t.action(api.moderationActions.claimDiscord, {
      secret: "fixture-bot-secret",
      scopeId: discordGuildId,
      worker: "bot",
      revision: 1,
      messageId: "message",
    }),
    false
  )
  await assert.rejects(
    f.t.action(api.moderationActions.enforceTwitch, {
      secret: "fixture-worker-secret",
      scopeId: "222",
      worker: "worker",
      revision: 1,
      authorId: "333",
      messageId: "message",
      actionJSON: '{"kind":"delete"}',
    }),
    /not available/
  )
  await assert.rejects(
    f.alice.mutation(
      api.mutations.dashboard.discord.guildConfigs.updateModules.update,
      { discordGuildId, modules: { moderationEnabled: true } }
    ),
    /cannot be enabled/
  )
  await assert.rejects(
    f.alice.mutation(
      api.mutations.dashboard.discord.guildConfigs.updateWorkspaceSection
        .update,
      { discordGuildId, modules: { moderationEnabled: true }, channels: {} }
    ),
    /cannot be enabled/
  )
})

test("OAuth state is single-use, identity bound and expires; refresh leases and revisions serialize tokens", async () => {
  const f = await fixture()
  const begin = {
    userId: f.userId,
    discordUserId,
    stateHash: "state",
    purpose: "roles" as const,
  }
  await f.t.mutation(internal.discordConnections.begin, begin)
  await assert.rejects(
    f.t.mutation(internal.discordConnections.consume, {
      userId: f.otherId,
      stateHash: "state",
    })
  )
  assert.equal(
    await f.t.mutation(internal.discordConnections.consume, {
      userId: f.userId,
      stateHash: "state",
    }),
    discordUserId
  )
  await assert.rejects(
    f.t.mutation(internal.discordConnections.consume, {
      userId: f.userId,
      stateHash: "state",
    })
  )
  await f.t.mutation(internal.discordConnections.begin, begin)
  await f.t.run(async (ctx) => {
    const session = await ctx.db.query("discordConnectionSessions").first()
    assert.ok(session)
    await ctx.db.patch(session._id, { expiresAt: 1 })
  })
  await assert.rejects(
    f.t.mutation(internal.discordConnections.consume, {
      userId: f.userId,
      stateHash: "state",
    })
  )
  await f.t.mutation(internal.discordConnections.storeTokens, {
    userId: f.userId,
    discordUserId,
    encryptedTokens: "encrypted-fixture",
    expiresAt: Date.now() + 60000,
  })
  assert.ok(
    await f.t.mutation(internal.discordConnections.lease, { userId: f.userId })
  )
  assert.equal(
    await f.t.mutation(internal.discordConnections.lease, { userId: f.userId }),
    null
  )
  await assert.rejects(
    f.t.mutation(internal.discordConnections.storeTokens, {
      userId: f.userId,
      discordUserId,
      encryptedTokens: "old",
      expiresAt: Date.now(),
      expectedRevision: 0,
    })
  )
  await f.t.run((ctx) =>
    ctx.db.patch(f.linkId, { providerAccountId: "555555555555555555" })
  )
  await assert.rejects(
    f.t.mutation(internal.discordConnections.storeTokens, {
      userId: f.userId,
      discordUserId,
      encryptedTokens: "old",
      expiresAt: Date.now(),
      expectedRevision: 1,
    })
  )
  await f.t.mutation(internal.discordConnections.revoke, {
    userId: f.userId,
    expectedRevision: 1,
  })
  const connection = await f.t.query(internal.discordConnections.connection, {
    userId: f.userId,
  })
  assert.equal(connection?.encryptedTokens, "")
  assert.ok(connection?.revokedAt)
})

test("current installation evidence wins over reordered events; stale evidence cannot qualify", async () => {
  const f = await fixture(),
    now = Date.now()
  await f.t.mutation(internal.discordConnections.installation, {
    discordUserId,
    state: "active",
    evidenceAt: now - 10,
    eventKey: "install",
  })
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "eligible"
  )
  await f.t.mutation(internal.discordConnections.installation, {
    discordUserId,
    state: "uncertain",
    evidenceAt: now,
    eventKey: "remove",
  })
  await f.t.mutation(internal.discordConnections.installation, {
    discordUserId,
    state: "active",
    evidenceAt: now - 5,
    eventKey: "late",
  })
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "verificationNeeded"
  )
  await f.t.run(async (ctx) => {
    const row = await ctx.db.query("discordUserInstallations").first()
    assert.ok(row)
    await ctx.db.patch(row._id, { state: "active", expiresAt: 1 })
  })
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.discordBotUser,
    "verificationNeeded"
  )
})

test("role jobs preserve newer changes, independent owner/admin eligibility and revocations", async () => {
  const f = await fixture()
  const roles = await f.alice.query(api.communityRoles.current, {})
  assert.equal(roles?.communityManager, "eligible")
  assert.equal(roles?.communityOwner, "notEligible")
  assert.equal(roles?.personalPremium, "unavailable")
  await f.t.mutation(internal.communityRoles.enqueue, { discordUserId })
  const jobs = await f.t.mutation(internal.communityRoles.claim, {
    worker: "one",
  })
  assert.equal(jobs.length, 1)
  assert.deepEqual(
    await f.t.mutation(internal.communityRoles.claim, { worker: "two" }),
    []
  )
  await f.t.mutation(internal.communityRoles.refreshGuilds, {
    observedAt: Date.now(),
    userId: f.userId,
    discordUserId,
    guilds: [],
    reconciliation: true,
  })
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.communityManager,
    "notEligible"
  )
  await f.t.mutation(internal.communityRoles.enqueue, { discordUserId })
  assert.ok(jobs[0])
  await f.t.mutation(internal.communityRoles.settle, {
    id: jobs[0].id,
    revision: jobs[0].revision,
    worker: "one",
    success: true,
  })
  assert.equal(
    (await f.t.mutation(internal.communityRoles.claim, { worker: "two" }))
      .length,
    1
  )
})

async function purchased() {
  const f = await fixture(),
    now = Date.now()
  const reservation = await f.t.mutation(internal.premiumPurchases.reserve, {
    priceId: "price_premium",
    userId: f.userId,
    discordUserId,
    discordGuildId,
    purchaserKind: "administrator",
    announce: true,
    displayRole: true,
    key: "checkout",
  })
  const apply = {
    worker: "billing",
    subscriptionId: "sub_one",
    customerId: "cus_alice",
    checkoutKey: reservation.key,
    productId: "prod_premium",
    priceId: "price_premium",
    status: "active" as const,
    startsAt: now - 10000,
    endsAt: now + 3600000,
    cancelAtPeriodEnd: false,
    revoked: false,
    testMode: false,
    paidInvoice: {
      id: "invoice_one",
      paidUntil: now + 3600000,
      payments: [{ paymentIntentId: "pi_one", chargeId: "ch_one" }],
    },
  }
  return { ...f, reservation, apply }
}
test("checkout reservations prevent races; billing authority survives payer permission loss", async () => {
  const f = await purchased()
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.reserve, {
      priceId: "price_premium",
      userId: f.otherId,
      discordUserId,
      discordGuildId,
      purchaserKind: "owner",
      announce: false,
      displayRole: false,
      key: "race",
    })
  )
  assert.equal(
    await f.t.mutation(internal.premiumPurchases.acquire, {
      subscriptionId: "sub_one",
      worker: "billing",
    }),
    true
  )
  assert.equal(
    await f.t.mutation(internal.premiumPurchases.acquire, {
      subscriptionId: "sub_one",
      worker: "racer",
    }),
    false
  )
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.apply, {
      ...f.apply,
      eventId: "bad",
      customerId: "cus_wrong",
    })
  )
  await f.t.run((ctx) =>
    ctx.db.patch(f.membershipId, {
      canManage: false,
      revokedAt: Date.now(),
      permissions: "0",
    })
  )
  await f.t.mutation(internal.premiumPurchases.apply, {
    ...f.apply,
    eventId: "paid",
  })
  assert.equal(
    (await f.alice.query(api.premiumPurchases.view, {})).subscriptions[0]
      ?.active,
    true
  )
  assert.equal(
    (await f.bob.query(api.premiumPurchases.view, {})).subscriptions.length,
    0
  )
  const activation = await f.t.run((ctx) =>
    ctx.db.query("paidCommunityActivations").first()
  )
  assert.ok(activation)
  await assert.rejects(
    f.bob.mutation(api.premiumPurchases.preferences, {
      activationId: activation._id,
      announce: false,
      displayRole: false,
    })
  )
  await f.alice.mutation(api.premiumPurchases.preferences, {
    activationId: activation._id,
    announce: false,
    displayRole: false,
  })
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.premiumSupporter,
    "notEligible"
  )
})

test("paid reconciliation is idempotent; renewals never reannounce and refunds cannot be restored by old events", async () => {
  const f = await purchased()
  for (const eventId of ["paid", "paid", "renewal"]) {
    await f.t.mutation(internal.premiumPurchases.acquire, {
      subscriptionId: "sub_one",
      worker: "billing",
    })
    await f.t.mutation(internal.premiumPurchases.apply, { ...f.apply, eventId })
  }
  assert.equal(
    (
      await f.t.run((ctx) =>
        ctx.db.query("communityAnnouncementOutbox").collect()
      )
    ).length,
    1
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("guildSubscriptions").collect()))
      .length,
    1
  )
  assert.equal(
    await f.t.query(internal.premiumPurchases.paymentSubscription, {
      chargeId: "ch_one",
    }),
    "sub_one"
  )
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.premiumSupporter,
    "eligible"
  )
  for (const [eventId, revoked] of [
    ["refund", true],
    ["late-paid", false],
  ] as const) {
    await f.t.mutation(internal.premiumPurchases.acquire, {
      subscriptionId: "sub_one",
      worker: "billing",
    })
    await f.t.mutation(internal.premiumPurchases.apply, {
      ...f.apply,
      eventId,
      revoked,
    })
  }
  assert.equal(
    (await f.alice.query(api.communityRoles.current, {}))?.premiumSupporter,
    "notEligible"
  )
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("guildSubscriptions").first()))
      ?.status,
    "revoked"
  )
})

test("announcement delivery requires both consents; ambiguous delivery never becomes pending again", async () => {
  const f = await purchased()
  await f.t.mutation(internal.premiumPurchases.acquire, {
    subscriptionId: "sub_one",
    worker: "billing",
  })
  await f.t.mutation(internal.premiumPurchases.apply, {
    ...f.apply,
    eventId: "paid",
  })
  assert.equal(
    await f.t.mutation(internal.communityRecognition.claim, {
      attempt: "private",
    }),
    null
  )
  const row = await f.t.run((ctx) =>
    ctx.db.query("communityAnnouncementOutbox").first()
  )
  assert.equal(row?.state, "waiting")
  assert.ok(row)
  await f.t.mutation(internal.premiumPurchases.communityConsent, {
    discordGuildId,
    publishIdentity: true,
  })
  await f.t.mutation(internal.communityRecognition.wakeWaiting, {
    guildId: f.guildId,
  })
  const deliveries = async () =>
    (
      await f.t.run((ctx) =>
        ctx.db.system.query("_scheduled_functions").collect()
      )
    ).filter((job) => job.name.endsWith("recognitionActions:deliver")).length
  assert.equal(await deliveries(), 2)
  await f.t.mutation(internal.communityRecognition.recover, {})
  assert.equal(
    await deliveries(),
    3,
    "a stranded pending row schedules recovery"
  )
  const claimed = await f.t.mutation(internal.communityRecognition.claim, {
    attempt: "delivery",
  })
  assert.equal(claimed?.purchaserKind, "administrator")
  await f.t.mutation(internal.communityRecognition.recover, {})
  assert.equal(await deliveries(), 3, "a fresh sending lease is not replayed")
  assert.equal(
    await f.t.mutation(internal.communityRecognition.claim, {
      attempt: "duplicate",
    }),
    null
  )
  await f.t.mutation(internal.communityRecognition.settle, {
    id: row._id,
    attempt: "wrong",
    messageId: "123",
  })
  await f.t.mutation(internal.communityRecognition.settle, {
    id: row._id,
    attempt: "delivery",
  })
  assert.equal(
    (await f.t.query(internal.communityRecognition.uncertain, {})).length,
    1
  )
  assert.equal(
    await f.t.mutation(internal.communityRecognition.claim, {
      attempt: "retry",
    }),
    null
  )
  await f.t.mutation(internal.communityRecognition.reconciled, {
    id: row._id,
    messageId: "verified",
  })
  assert.equal(
    (await f.t.query(internal.communityRecognition.uncertain, {})).length,
    0
  )
})

test("withdrawal fences new dispatch and another approved price cannot grant coverage", async () => {
  const f = await purchased()
  await f.t.run(async (ctx) => {
    const price = await ctx.db.query("guildBillingPrices").unique()
    await ctx.db.patch(price!._id, { sale: undefined })
    await ctx.db.insert("guildBillingPrices", {
      stripePriceId: "price_other",
      stripeProductId: "prod_premium",
      enabled: true,
      updatedAt: 1,
    })
  })
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.beginCheckout, {
      key: f.reservation.key,
    }),
    /no longer available/
  )
  await f.t.mutation(internal.premiumPurchases.acquire, {
    subscriptionId: f.apply.subscriptionId,
    worker: f.apply.worker,
  })
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.apply, {
      ...f.apply,
      priceId: "price_other",
      eventId: "evt_swap",
    }),
    /reserved price/
  )
  await f.t.run((ctx) =>
    ctx.db.patch(f.reservation._id, { selection: undefined })
  )
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.apply, {
      ...f.apply,
      eventId: "evt_legacy",
    }),
    /legacy checkout price/
  )
})

test("legacy first payment requires the exact requested session on retry", async () => {
  const f = await purchased()
  await f.t.run((ctx) =>
    ctx.db.patch(f.reservation._id, {
      selection: undefined,
      sessionId: "cs_legacy",
    })
  )
  await f.t.mutation(internal.premiumPurchases.acquire, {
    subscriptionId: f.apply.subscriptionId,
    worker: f.apply.worker,
  })
  const args = { ...f.apply, eventId: "evt_legacy" }
  assert.equal(
    await f.t.mutation(internal.premiumPurchases.apply, args),
    "cs_legacy"
  )
  await assert.rejects(
    f.t.mutation(internal.premiumPurchases.apply, {
      ...args,
      verifiedLegacySession: "cs_wrong",
    }),
    /Legacy session mismatch/
  )
  await f.t.mutation(internal.premiumPurchases.apply, {
    ...args,
    verifiedLegacySession: "cs_legacy",
  })
  assert.equal(
    (await f.t.run((ctx) => ctx.db.query("guildSubscriptions").unique()))
      ?.stripePriceId,
    f.apply.priceId
  )
})
