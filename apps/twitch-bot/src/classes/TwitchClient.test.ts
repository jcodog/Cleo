import { ConvexService } from "../services/ConvexService"
import assert from "node:assert/strict"
import { test } from "node:test"
import { join } from "node:path"
import { readFile, mkdir } from "node:fs/promises"
import {
  withGrant,
  runtimeEnv,
  runtimeHttp,
  silentLogger,
  botToken,
  apiConfig,
} from "../../tests/fixtures"
import { createGrant } from "../auth/grantStore"
import * as moderationExports from "@workspace/shared/moderation"
import { ModerationRuntime } from "@workspace/shared/moderationRuntime"

test("client startup, token maintenance, local health, clean shutdown and failures never query desired subscriptions", async (t) => {
  t.mock.module("@workspace/shared/moderation", {
    exports: { ...moderationExports, MODERATION_ROLLOUT_LOCKED: false },
  })
  const refresh = t.mock.method(
    ModerationRuntime.prototype,
    "refresh",
    () => new Promise<void>(() => {})
  )
  let tick: () => void = () => {}
  t.mock.module("node:timers/promises", {
    exports: {
      setTimeout: async (
        _ms: number,
        _value: unknown,
        options: { signal: AbortSignal }
      ) => {
        tick()
        if (options.signal.aborted) throw new Error("aborted")
      },
    },
  })
  let hasWork = false
  let rejectWatch = false
  t.mock.method(
    ConvexService.prototype,
    "watch",
    (
      timers: (value: boolean) => void,
      pending: (value: boolean) => void,
      failed: () => void
    ) => {
      if (rejectWatch) failed()
      timers(true)
      pending(hasWork)
      return async () => {}
    }
  )
  const { TwitchClient } = await import("./TwitchClient")
  await withGrant(async (store, directory) => {
    await store.write(createGrant(botToken, apiConfig))
    const path = join(directory, "state.json")
    const config = { ...runtimeEnv(store.path, path), TWITCH_WEBHOOK_PORT: 0 }
    const calls: string[] = []
    let timerCalls = 0
    const request: typeof fetch = async (input, init) => {
      if (init?.body && String(init.body).includes("twitchTimerActions:"))
        timerCalls++
      calls.push(String(input))
      return runtimeHttp()(input, init)
    }
    const client = new TwitchClient(config, silentLogger, request)
    const controller = new AbortController()
    let ticks = 0
    tick = () => {
      if (++ticks === 2) controller.abort()
    }
    await client.run(controller.signal)
    assert.equal(JSON.parse(await readFile(path, "utf8")).state, "stopped")
    assert.ok(calls.every((url) => !url.includes("subscriptions")))
    assert.equal(
      calls.filter((url) => url.includes("convex")).length - timerCalls,
      3
    )
    assert.equal(client.webhook.isListening, false)
    hasWork = true
    const recovery = new TwitchClient(config, silentLogger, request)
    let passes = 0
    t.mock.method(recovery.webhook, "recoverPending", async () => {
      if (++passes > 1) throw new Error("unavailable")
    })
    const recovered = new AbortController()
    tick = () => {
      if (passes === 3) recovered.abort()
    }
    await recovery.run(recovered.signal)
    assert.equal(passes, 3)
    hasWork = false
    rejectWatch = true
    const watching = new TwitchClient(config, silentLogger, request)
    const watchAbort = new AbortController()
    let watchTicks = 0
    tick = () => {
      if (++watchTicks === 2) watchAbort.abort()
    }
    await watching.run(watchAbort.signal)
    assert.equal(JSON.parse(await readFile(path, "utf8")).state, "stopped")
    rejectWatch = false
    assert.ok(refresh.mock.callCount() > 0)
    refresh.mock.mockImplementation(async () => {
      throw new Error("refresh fixture failure")
    })
    const warnings: string[] = []
    const reportAbort = new AbortController()
    let reportTicks = 0
    tick = () => {
      if (++reportTicks === 2) reportAbort.abort()
    }
    const degraded = new TwitchClient(
      config,
      {
        ...silentLogger,
        warn: (message) => {
          warnings.push(message)
        },
      },
      async (input, init) => {
        if (
          String(input).includes("/api/action") &&
          JSON.parse(String(init?.body)).path ===
            "twitchChatActions:reportReadiness"
        )
          throw new Error("temporary provider failure")
        return request(input, init)
      }
    )
    await degraded.run(reportAbort.signal)
    assert.deepEqual(warnings, [
      "Twitch control-plane readiness unavailable",
      "Moderation refresh unavailable",
      "Twitch control-plane readiness unavailable",
      "Twitch control-plane readiness unavailable",
    ])
    assert.ok(refresh.mock.callCount() > 0)
    assert.equal(JSON.parse(await readFile(path, "utf8")).state, "stopped")
    const failed = new TwitchClient(config, silentLogger, async () => {
      throw new Error("network")
    })
    await assert.rejects(failed.run(new AbortController().signal))
    assert.equal(JSON.parse(await readFile(path, "utf8")).state, "unhealthy")
    const interrupted = new AbortController()
    interrupted.abort()
    await new TwitchClient(config, silentLogger, request).run(
      interrupted.signal
    )
    const lost = new TwitchClient(config, silentLogger, request)
    t.mock.method(lost.webhook, "start", async () => {})
    tick = () => {}
    await assert.rejects(
      lost.run(new AbortController().signal),
      /listener unavailable/
    )
    const invalidPath = join(directory, "directory-is-not-file")
    await mkdir(invalidPath)
    const original = new Error("primary runtime exception")
    const errors: string[] = []
    const broken = new TwitchClient(
      { ...config, TWITCH_READINESS_PATH: invalidPath },
      {
        ...silentLogger,
        error: (message) => {
          errors.push(message)
        },
      },
      request
    )
    t.mock.method(broken.webhook, "stop", async () => {
      throw new Error("secondary shutdown")
    })
    // Starting readiness itself fails; neither unhealthy nor stop may mask it.
    await assert.rejects(
      broken.run(new AbortController().signal),
      (error) =>
        error instanceof Error && !error.message.includes("secondary shutdown")
    )
    assert.ok(errors.includes("Readiness update failed"))
    assert.ok(errors.includes("Webhook shutdown failed"))
    const preserving = new TwitchClient(config, silentLogger, request)
    t.mock.method(preserving.auth, "maintain", async () => {
      throw original
    })
    t.mock.method(preserving.webhook, "stop", async () => {
      throw new Error("secondary")
    })
    await assert.rejects(
      preserving.run(new AbortController().signal),
      (error) => error === original
    )
    const stoppedFailure = new AbortController()
    stoppedFailure.abort()
    await broken.run(stoppedFailure.signal)
    const aborted = new AbortController()
    let observedAbort = false
    const cancel = new TwitchClient(
      config,
      silentLogger,
      async (_url, init) => {
        aborted.abort()
        observedAbort = init?.signal?.aborted === true
        throw new Error("cancelled")
      }
    )
    await cancel.run(aborted.signal)
    assert.equal(observedAbort, false) // Accepted requests retain their shutdown grace.
  })
})

test("music routing is opt-in, on demand and uses the shared sender", async (tc) => {
  const { TwitchClient } = await import("./TwitchClient")
  const { TwitchApiService } = await import("../services/TwitchApiService")
  const { createHmac } = await import("node:crypto")
  const { TimerScheduler } = await import("../services/timers/TimerScheduler")
  const session = { id: "100", startedAt: 1, activatedAt: 1, observedAt: 1 }
  let live = false
  tc.mock.method(TimerScheduler.prototype, "liveSession", (id: string) =>
    live && id === "222" ? session : undefined
  )
  tc.mock.method(ModerationRuntime.prototype, "load", async () => {})

  const sent: string[] = []
  let rejectSend = false
  let stopBeforeSend = false
  tc.mock.method(
    TwitchApiService.prototype,
    "sendChatMessage",
    async (
      token: string,
      channel: string,
      text: string,
      beforeSend?: () => boolean | Promise<boolean>,
      durable?: boolean
    ) => {
      assert.equal(token, "test-app-token")
      assert.equal(channel, "222")
      assert.equal(durable, false)
      if (stopBeforeSend) {
        live = false
        assert.equal(await beforeSend?.(), false)
        return ""
      }
      assert.equal(await beforeSend?.(), true)
      if (rejectSend) throw new Error("Unavailable")
      sent.push(text)
      return "sent"
    }
  )

  const calls: string[] = []
  const warnings: string[] = []
  let token: string | null = "test-spotify-token"
  let abortOnToken = false
  let offlineOnToken = false
  let offlineOnSearch = false
  let disableOnSearch = false
  let disableOnToken = false
  const toggle = (enabled: boolean) =>
    Reflect.get(client, "musicWatch").setEnabled(enabled)
  let client: InstanceType<typeof TwitchClient>
  const config = runtimeEnv("/private/test.twitch-grant.json")
  const request: typeof fetch = async (input, init) => {
    const url = new URL(String(input))
    calls.push(url.pathname)
    if (url.pathname === "/api/action") {
      assert.equal(
        JSON.parse(String(init?.body)).path,
        "twitchMusicActions:accessToken"
      )
      if (abortOnToken) Reflect.get(client, "shutdown").abort()
      if (offlineOnToken) live = false
      if (disableOnToken) toggle(false)
      return Response.json({ status: "success", value: token })
    }
    if (url.pathname === "/v1/search") {
      if (offlineOnSearch) live = false
      if (disableOnSearch) {
        toggle(false)
        toggle(true)
      }
      return Response.json({
        tracks: {
          items: [
            {
              type: "track",
              name: "Test",
              uri: "spotify:track:AAAAAAAAAAAAAAAAAAAAAA",
              artists: [{ name: "Artist" }],
            },
          ],
        },
      })
    }
    assert.equal(url.pathname, "/v1/me/player/currently-playing")
    return Response.json({
      is_playing: true,
      item: {
        type: "track",
        name: `Test\n\u007fSong${"x".repeat(600)}`,
        uri: "spotify:track:AAAAAAAAAAAAAAAAAAAAAA",
        artists: [{ name: "Artist" }],
      },
    })
  }

  function make(pilot?: string, enabled = true) {
    client = new TwitchClient(
      { ...config, TWITCH_MUSIC_PILOT_BROADCASTER_ID: pilot },
      {
        ...silentLogger,
        warn: (message) => {
          warnings.push(message)
        },
      },
      request
    )
    if (enabled && Reflect.get(client, "musicWatch")) toggle(true)
    tc.mock.method(client.auth, "appToken", async () => "test-app-token")
    return client
  }

  async function chat(text: string, channel = "222", sender = "333") {
    const id = "test-chat"
    const timestamp = new Date().toISOString()
    const body = JSON.stringify({
      subscription: {
        id: "test-sub",
        type: "channel.chat.message",
        version: "1",
        condition: {
          broadcaster_user_id: channel,
          user_id: config.TWITCH_BOT_USER_ID,
        },
      },
      event: {
        broadcaster_user_id: channel,
        broadcaster_user_login: "channel",
        broadcaster_user_name: "Channel",
        chatter_user_id: sender,
        message_id: id,
        message: { text },
      },
    })
    const signature = createHmac("sha256", config.TWITCH_EVENTSUB_SECRET)
      .update(id + timestamp + body)
      .digest("hex")
    const response = await client.webhook.handle(
      new Request("https://test.example/eventsub", {
        method: "POST",
        body,
        headers: {
          "Twitch-Eventsub-Message-Id": id,
          "Twitch-Eventsub-Message-Timestamp": timestamp,
          "Twitch-Eventsub-Message-Signature": `sha256=${signature}`,
          "Twitch-Eventsub-Message-Type": "notification",
        },
      })
    )
    assert.equal(response.status, 204)
    await client.webhook.drain()
  }

  make()
  await chat("Cleo what's playing?")
  make(config.TWITCH_BOT_USER_ID)
  await chat("Cleo what's playing?")
  make("222")
  await chat("Cleo what's playing?", "444")
  await chat("Cleo what's playing?", "222", config.TWITCH_BOT_USER_ID)
  await chat("Hello Cleo")
  await chat("Cleo queue")
  await chat("Cleo current song")
  await chat("Cleo play Test")
  await chat("Cleo skip", "222", "222")
  await chat("Cleo help")
  assert.deepEqual(calls, [])
  assert.equal(sent.length, 0)

  live = true
  await chat("Cleo what's playing?")
  assert.deepEqual(calls, ["/api/action", "/v1/me/player/currently-playing"])
  assert.equal([...sent[0]!].length, 133)
  assert.match(sent[0]!, /\u2026 by Artist$/u)
  assert.doesNotMatch(sent[0]!, /https?:/u)
  assert.ok(sent[0]!.startsWith("Now playing: Test  Song"))
  await chat("Cleo what's playing?")
  assert.equal(calls.length, 2)

  make("222")
  token = null
  await chat("Cleo what's playing?")
  assert.equal(sent.at(-1), "Music controls are unavailable right now.")
  assert.equal(calls.length, 3)

  make("222")
  rejectSend = true
  await chat("Cleo help")
  assert.ok(warnings.includes("Music chat response unavailable"))
  assert.equal(calls.length, 3)

  make("222")
  token = "test-spotify-token"
  abortOnToken = true
  await chat("Cleo what's playing?")
  await chat("Cleo queue")
  assert.equal(calls.length, 4)
  assert.equal(sent.length, 2)

  make("222")
  rejectSend = false
  await chat("Cleo skip")
  assert.equal(calls.length, 4)
  assert.equal(sent.length, 2)
  await chat("Cleo help")
  assert.match(sent.at(-1)!, /Cleo skip.*mods and the streamer only/i)
  assert.equal(calls.length, 4)

  make("222")
  abortOnToken = false
  offlineOnToken = true
  live = true
  await chat("Cleo play Test")
  assert.equal(calls.length, 5)
  assert.equal(sent.length, 3)

  make("222")
  offlineOnToken = false
  offlineOnSearch = true
  live = true
  await chat("Cleo play Test")
  assert.deepEqual(calls.slice(5), ["/api/action", "/v1/search"])
  assert.equal(sent.length, 3)

  live = true
  offlineOnSearch = false
  make("222", false)
  for (const command of ["play Test", "skip", "help", "queue", "current song"])
    await chat("Cleo " + command, "222", "222")
  assert.equal(calls.length, 7)
  assert.equal(sent.length, 3)
  toggle(true)
  toggle(true)
  disableOnToken = true
  await chat("Cleo play Test")
  assert.deepEqual(calls.slice(7), ["/api/action"])
  disableOnToken = false
  disableOnSearch = true
  make("222")
  await chat("Cleo play Test")
  assert.deepEqual(calls.slice(8), ["/api/action", "/v1/search"])
  assert.equal(sent.length, 3)

  stopBeforeSend = true
  make("222")
  await chat("Cleo help")
  assert.equal(live, false)
  assert.equal(sent.length, 3)
})
