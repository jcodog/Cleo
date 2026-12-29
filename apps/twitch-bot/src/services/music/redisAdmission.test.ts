import assert from "node:assert/strict"
import { test } from "node:test"
import { eventDefinitions } from "@workspace/shared/twitchEventSub"

test("only eligible music commands reach Redis and ambiguous admission never falls back", async (t) => {
  const calls: unknown[][] = []
  let result = 1,
    connects = 0,
    closed = false
  class Client {
    status = "wait"
    constructor(_url: string, options: Record<string, unknown>) {
      assert.equal(options.enableOfflineQueue, false)
      assert.equal(options.autoResendUnfulfilledCommands, false)
      assert.equal(options.retryStrategy, null)
    }
    on(_name: string, callback: () => void) {
      callback()
    }
    async connect() {
      connects++
      this.status = "ready"
    }
    disconnect() {
      closed = true
    }
    async eval(...args: unknown[]) {
      calls.push(args)
      if (result < 0) {
        this.status = "end"
        throw new Error("private credentials")
      }
      return result
    }
  }
  t.mock.module("ioredis", { exports: { Redis: Client } })
  const { createMusicCommandHandler } = await import("./handleCommand")
  const controller = new AbortController()
  let players = 0
  const handle = createMusicCommandHandler({
    broadcasterId: "1",
    botId: "3",
    redisUrl: "redis://user:private@localhost",
    signal: controller.signal,
    getPlayer: async (pause) => {
      players++
      pause(4000)
      throw new Error("rate limit")
    },
  })
  const event = (text: string) =>
    eventDefinitions.chatMessage.parse({
      broadcaster_user_id: "1",
      broadcaster_user_login: "channel",
      broadcaster_user_name: "Channel",
      chatter_user_id: "2",
      message_id: "msg",
      message: { text },
    })
  for (const text of ["hello", "Cleo skip"])
    assert.equal(await handle(event(text), 0), null)
  assert.equal(connects, 0)
  assert.equal(calls.length, 0)
  result = -1
  assert.equal(await handle(event("Cleo play private song"), 0), null)
  assert.equal(players, 0)
  result = 0
  assert.equal(await handle(event("Cleo queue"), 3000), null)
  assert.equal(connects, 2)
  result = 1
  assert.equal(
    await handle(event("Cleo play private song"), 6000, () => false),
    null
  )
  assert.equal(players, 0)
  assert.equal(
    await handle(event("Cleo play private song"), 9000, () => true),
    "Music controls are unavailable right now."
  )
  assert.equal(players, 1)
  assert.equal(calls.at(-1)?.at(-1), 4000)
  assert.doesNotMatch(JSON.stringify(calls), /private|Cleo play/)
  assert.equal(calls.length, 5)
  controller.abort()
  assert.equal(closed, true)
  assert.equal(await handle(event("Cleo queue"), 200000), null)
  assert.equal(calls.length, 5)
})
