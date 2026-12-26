import { test, mock } from "node:test"
import assert from "node:assert/strict"
import { eventDefinitions } from "@workspace/shared/twitchEventSub"
import {
  handleCommand,
  createMusicCommandHandler,
  type MusicPlayer,
} from "./handleCommand"

const track = {
  url: "https://open.spotify.com/track/AAAAAAAAAAAAAAAAAAAAAA",
  title: "Test Song",
  artist: "Test Artist",
}

function event(
  text: string,
  user = "2",
  channel = "1",
  badges?: { set_id: string }[]
) {
  return eventDefinitions.chatMessage.parse({
    broadcaster_user_id: channel,
    broadcaster_user_login: "testchannel",
    broadcaster_user_name: "Test Channel",
    chatter_user_id: user,
    message_id: "test-message",
    message: { text },
    badges,
  })
}

function setup(overrides: Partial<MusicPlayer> = {}) {
  const player = {
    request: mock.fn(overrides.request ?? (async (_query: string) => track)),
    queue: mock.fn(overrides.queue ?? (async () => [track])),
    current: mock.fn(overrides.current ?? (async () => track)),
    skip: mock.fn(overrides.skip ?? (async () => true)),
  }
  const getPlayer = mock.fn(async () => player)
  const options = { broadcasterId: "1", botId: "3", getPlayer }
  return { player, options }
}

test("ignores disabled channels, other channels, bot messages and unrelated chat", async () => {
  const { player, options } = setup()

  assert.equal(
    await handleCommand(event("Cleo play Test Song"), {
      ...options,
      broadcasterId: undefined,
    }),
    null
  )
  assert.equal(
    await handleCommand(event("Cleo play Test Song", "2", "4"), options),
    null
  )
  assert.equal(
    await handleCommand(event("Cleo play Test Song", "3"), options),
    null
  )
  assert.equal(await handleCommand(event("Hello Cleo"), options), null)
  assert.equal(player.request.mock.callCount(), 0)
})

test("queues a requested track", async () => {
  const { player, options } = setup()
  assert.equal(
    await handleCommand(event("Cleo play Test Song"), options),
    "Queued: Test Song by Test Artist"
  )
  assert.deepEqual(player.request.mock.calls[0]?.arguments, ["Test Song"])
})

test("handles a missing track", async () => {
  const { options } = setup({ request: async () => null })
  assert.equal(
    await handleCommand(event("Cleo add Unknown"), options),
    "I couldn't find that song."
  )
})

test("reports the queue and current track", async () => {
  const { options } = setup()
  assert.equal(
    await handleCommand(event("Cleo what's next?"), options),
    "Up next: Test Song by Test Artist"
  )
  assert.equal(
    await handleCommand(event("Cleo what's playing?"), options),
    "Now playing: Test Song by Test Artist"
  )
})

test("shows only the first three queue slots without links", async () => {
  const { options } = setup({
    queue: async () => [
      track,
      null,
      { ...track, title: "Second Song" },
      { ...track, title: "Fourth Song" },
    ],
  })
  assert.equal(
    await handleCommand(event("Cleo queue"), options),
    "Up next: Test Song by Test Artist | Unavailable item | Second Song by Test Artist"
  )
})

test("handles empty playback state", async () => {
  const { options } = setup({
    queue: async () => [],
    current: async () => null,
    skip: async () => false,
  })
  assert.equal(
    await handleCommand(event("Cleo queue"), options),
    "The queue is empty. Any requests?"
  )
  assert.equal(
    await handleCommand(event("Cleo current song"), options),
    "Nothing is playing right now."
  )
  assert.equal(
    await handleCommand(event("Cleo skip", "1"), options),
    "There's nothing to skip."
  )
})

test("restricts skip to broadcaster and moderators", async () => {
  const { player, options } = setup()
  assert.match((await handleCommand(event("Cleo skip"), options)) ?? "", /Mods/)
  assert.match(
    (await handleCommand(
      event("Cleo skip", "2", "1", [{ set_id: "vip" }]),
      options
    )) ?? "",
    /Mods/
  )
  assert.equal(player.skip.mock.callCount(), 0)

  assert.equal(
    await handleCommand(event("Cleo skip", "1"), options),
    "Next song coming up!"
  )
  assert.equal(
    await handleCommand(
      event("Cleo skip", "2", "1", [{ set_id: "moderator" }]),
      options
    ),
    "Next song coming up!"
  )
  assert.equal(player.skip.mock.callCount(), 2)
})

test("shows help", async () => {
  const { options } = setup()
  assert.match(
    (await handleCommand(event("Cleo help"), options)) ?? "",
    /Cleo play.*Cleo skip.*mods and the streamer only/i
  )
})

test("handles provider failures", async () => {
  const { options } = setup({
    request: async () => {
      throw new Error("Provider offline")
    },
  })
  assert.equal(
    await handleCommand(event("Cleo play Test Song"), options),
    "Music controls are unavailable right now."
  )
})

function message(text: string, id: string, user = "2", channel = "1") {
  return { ...event(text, user, channel), message_id: id }
}

test("only obtains a player for eligible playback commands", async () => {
  const { options, player } = setup()
  for (const text of [
    "Hello Cleo",
    "Cleo help",
    "Cleo skip",
    `Cleo play ${"a".repeat(181)}`,
  ]) {
    await handleCommand(event(text), options)
  }
  assert.equal(options.getPlayer.mock.callCount(), 0)
  assert.equal(player.skip.mock.callCount(), 0)
  assert.equal(player.request.mock.callCount(), 0)

  await handleCommand(event("Cleo play Test Song"), options)
  assert.equal(options.getPlayer.mock.callCount(), 1)
  assert.equal(player.request.mock.callCount(), 1)
  assert.equal(player.queue.mock.callCount(), 0)
})

test("handles unavailable player and releases the command lock", async () => {
  const { options } = setup()
  const getPlayer = mock.fn(options.getPlayer)
  getPlayer.mock.mockImplementationOnce(async () => {
    throw new Error("Token unavailable")
  })
  const handle = createMusicCommandHandler({ ...options, getPlayer })
  assert.equal(
    await handle(message("Cleo queue", "first"), 0),
    "Music controls are unavailable right now."
  )
  assert.notEqual(await handle(message("Cleo queue", "second"), 2_000), null)
  assert.equal(getPlayer.mock.callCount(), 2)
})

test("factory ignores disabled, unrelated and unapproved messages", async () => {
  const { options, player } = setup()
  const disabled = createMusicCommandHandler({
    ...options,
    broadcasterId: undefined,
  })
  const handle = createMusicCommandHandler(options)

  assert.equal(await disabled(message("Cleo queue", "1"), 0), null)
  assert.equal(await handle(message("Cleo queue", "2", "2", "4"), 0), null)
  assert.equal(await handle(message("Cleo queue", "3", "3"), 0), null)
  assert.equal(await handle(message("Hello Cleo", "4"), 0), null)
  assert.equal(player.queue.mock.callCount(), 0)
})

test("deduplicates events and expires them", async () => {
  const { options, player } = setup()
  const handle = createMusicCommandHandler(options)
  const chat = message("Cleo queue", "same-id")

  assert.notEqual(await handle(chat, 0), null)
  assert.equal(await handle(chat, 2_000), null)
  assert.notEqual(await handle(chat, 120_000), null)
  assert.equal(player.queue.mock.callCount(), 2)
})

test("enforces channel and viewer cooldowns", async () => {
  const { options, player } = setup()
  const handle = createMusicCommandHandler(options)
  assert.notEqual(await handle(message("Cleo play Test Song", "1"), 0), null)
  assert.equal(
    await handle(message("Cleo play Test Song", "2", "4"), 1_000),
    null
  )
  assert.equal(await handle(message("Cleo play Test Song", "3"), 2_000), null)
  assert.notEqual(
    await handle(message("Cleo play Test Song", "4", "4"), 2_000),
    null
  )
  assert.notEqual(
    await handle(message("Cleo play Test Song", "5"), 60_000),
    null
  )
  assert.equal(player.request.mock.callCount(), 3)
})

test("suppresses overlapping player operations", async () => {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  const { options, player } = setup({
    queue: async () => {
      await pending
      return [track]
    },
  })
  const handle = createMusicCommandHandler(options)
  const first = handle(message("Cleo queue", "1"), 0)
  assert.equal(await handle(message("Cleo queue", "2"), 2_000), null)
  release()
  assert.notEqual(await first, null)
  assert.notEqual(await handle(message("Cleo queue", "3"), 4_000), null)
  assert.equal(player.queue.mock.callCount(), 2)
})

test("throttled spam cannot block the next eligible command", async () => {
  const { options, player } = setup()
  const handle = createMusicCommandHandler(options)
  assert.notEqual(await handle(message("Cleo queue", "first"), 0), null)

  for (let i = 0; i < 2048; i++) {
    assert.equal(await handle(message("Cleo queue", `spam-${i}`), 0), null)
  }

  assert.notEqual(
    await handle(message("Cleo queue", "legitimate"), 2_000),
    null
  )
  assert.equal(player.queue.mock.callCount(), 2)
})

test("uses a monotonic clock by default", async () => {
  const { options } = setup()
  const handle = createMusicCommandHandler(options)
  assert.notEqual(await handle(message("Cleo queue", "1")), null)
})

test("keeps whole graphemes in a compact, link-free queue reply", async () => {
  const long = {
    ...track,
    title: "\u{1F469}\u200D\u{1F4BB}".repeat(200),
    artist: "\u{1F3A4}".repeat(200),
  }
  const { options } = setup({ queue: async () => [long, null, long, track] })
  const reply = await handleCommand(event("Cleo queue"), options)
  assert.ok(reply && reply.length <= 240)
  assert.match(reply, /\u2026 by /u)
  assert.doesNotMatch(reply, /https?:/u)
  assert.match(reply, /Unavailable item/)
  assert.doesNotMatch(
    reply
      .replaceAll("\u{1F469}\u200D\u{1F4BB}", "")
      .replaceAll("\u{1F3A4}", ""),
    /[\u{1F469}\u{1F4BB}\u200D\p{Cs}]/u
  )
})

test("rate limits block token retrieval until a new command after expiry", async (tc) => {
  const { options, player } = setup()
  tc.mock.method(performance, "now", () => 1000)
  const getPlayer = mock.fn(async (pause: (ms: number) => void) => {
    pause(30000)
    return player
  })
  const handle = createMusicCommandHandler({ ...options, getPlayer })
  await handle(message("Cleo queue", "a"), 0)
  assert.equal(await handle(message("Cleo queue", "b"), 30999), null)
  assert.equal(getPlayer.mock.callCount(), 1)
  await handle(message("Cleo queue", "c"), 31000)
  assert.equal(getPlayer.mock.callCount(), 2)
})

test("viewer skips cannot reserve a slot or trigger chat replies", async () => {
  const { options, player } = setup()
  const handle = createMusicCommandHandler(options)
  for (const text of ["Cleo skip", "Cleo next song?!"]) {
    assert.equal(await handle(message(text, "first"), 0), null)
  }
  assert.equal(options.getPlayer.mock.callCount(), 0)
  const mod = {
    ...event("Cleo skip", "2", "1", [{ set_id: "moderator" }]),
    message_id: "first",
  }
  assert.equal(await handle(mod, 0), "Next song coming up!")
  const owner = message("Cleo next song", "second", "1")
  assert.equal(await handle(owner, 1999), null)
  assert.equal(await handle(mod, 2000), null)
  assert.equal(await handle(owner, 2000), "Next song coming up!")
  assert.equal(player.skip.mock.callCount(), 2)
})

test("overlong requests keep reply throttling and dedup but allow a corrected request", async () => {
  const { options, player } = setup()
  const handle = createMusicCommandHandler(options)
  const long = message("Cleo play " + "a".repeat(181), "long")
  const valid = message("Cleo play " + "a".repeat(180), "valid")
  assert.match((await handle(long, 0)) ?? "", /too long/)
  assert.equal(await handle(valid, 1999), null)
  assert.equal(await handle(long, 2000), null)
  assert.equal(options.getPlayer.mock.callCount(), 0)
  assert.match((await handle(valid, 2000)) ?? "", /Queued/)
  assert.equal(await handle(message("Cleo play again", "early"), 61999), null)
  assert.match(
    (await handle(message("Cleo play again", "again"), 62000)) ?? "",
    /Queued/
  )
  assert.equal(player.request.mock.callCount(), 2)
})
