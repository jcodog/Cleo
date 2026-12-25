import { test, mock } from "node:test"
import assert from "node:assert/strict"
import { eventDefinitions } from "@workspace/shared/twitchEventSub"
import { handleCommand, type MusicPlayer } from "./handleCommand"

const track = { title: "Test Song", artist: "Test Artist" }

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
  const options = { broadcasterId: "1", botId: "3", player }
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
    "Added Test Song by Test Artist to the queue!"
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
    /Cleo play/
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
