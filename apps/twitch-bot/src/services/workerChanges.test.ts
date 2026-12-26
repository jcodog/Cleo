import assert from "node:assert/strict"
import { test } from "node:test"
import { createHmac } from "node:crypto"

test("subscription scopes its proof, deduplicates revisions and refreshes after reconnect", async (t) => {
  let connection!: (state: { isWebSocketConnected: boolean }) => void
  let update!: (state: { revision: number; pending: boolean }) => void
  let fail!: () => void
  let closed = false
  const pilots: Array<{
    nonce: string
    update: (value: boolean) => void
    fail: () => void
    closed: boolean
  }> = []
  class Client {
    subscribeToConnectionState(cb: typeof connection) {
      connection = cb
    }
    onUpdate(
      _query: unknown,
      args: { proof: ArrayBuffer; broadcasterId?: string; nonce?: string },
      cb: typeof update | ((value: boolean) => void),
      error: typeof fail
    ) {
      if (args.nonce) {
        assert.equal(args.broadcasterId, "222")
        assert.deepEqual(
          Buffer.from(args.proof),
          createHmac("sha256", "worker")
            .update("cleo:twitch:music:v1:222:" + args.nonce)
            .digest()
        )
        const pilot = {
          nonce: args.nonce,
          update: cb as (value: boolean) => void,
          fail: error,
          closed: false,
        }
        pilots.push(pilot)
        return () => {
          pilot.closed = true
        }
      }
      assert.deepEqual(Object.keys(args), ["proof"])
      assert.deepEqual(
        Buffer.from(args.proof),
        createHmac("sha256", "worker")
          .update("cleo:twitch:workerChanges:v1")
          .digest()
      )
      update = cb as typeof update
      fail = error
    }
    async close() {
      closed = true
    }
  }
  t.mock.module("convex/browser", { exports: { ConvexClient: Client } })
  const { ConvexService } = await import("./ConvexService")
  const timers: boolean[] = [],
    pending: boolean[] = []
  let failed = false
  const close = new ConvexService("https://test.convex.cloud", "worker").watch(
    (value) => timers.push(value),
    (value) => pending.push(value),
    () => {
      failed = true
    }
  )
  connection({ isWebSocketConnected: true })
  update({ revision: 1, pending: false })
  update({ revision: 1, pending: true })
  update({ revision: 3, pending: false })
  connection({ isWebSocketConnected: false })
  connection({ isWebSocketConnected: false })
  connection({ isWebSocketConnected: true })
  fail()
  assert.deepEqual(timers, [true, true, false, true, false])
  assert.deepEqual(pending, [false, true, false])
  assert.ok(failed)
  await close()
  assert.ok(closed)
  assert.equal(pilots.length, 0)
  const flags: boolean[] = []
  const stop = new ConvexService("https://test.convex.cloud", "worker").watch(
    () => {},
    () => {},
    () => {},
    {
      broadcasterId: "222",
      setEnabled: (enabled) => flags.push(enabled),
    }
  )
  connection({ isWebSocketConnected: true })
  const first = pilots[0]!
  assert.deepEqual(flags, [])
  first.update(true)
  connection({ isWebSocketConnected: false })
  assert.ok(first.closed)
  connection({ isWebSocketConnected: true })
  first.update(true)
  first.fail()
  assert.deepEqual(flags, [true, false])
  const second = pilots[1]!
  assert.notEqual(second.nonce, first.nonce)
  second.update(true)
  second.fail()
  assert.deepEqual(flags, [true, false, true, false])
  second.update(true)
  fail()
  assert.ok(second.closed)
  assert.equal(flags.at(-1), false)
  await stop()
})
