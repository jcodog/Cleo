import assert from "node:assert/strict"
import { test } from "node:test"
import { createHmac } from "node:crypto"

test("subscription scopes its proof, deduplicates revisions and refreshes after reconnect", async (t) => {
  let connection!: (state: { isWebSocketConnected: boolean }) => void
  let update!: (state: { revision: number; pending: boolean }) => void
  let fail!: () => void
  let closed = false
  class Client {
    subscribeToConnectionState(cb: typeof connection) {
      connection = cb
    }
    onUpdate(
      _query: unknown,
      args: { proof: ArrayBuffer },
      cb: typeof update,
      error: typeof fail
    ) {
      assert.deepEqual(Object.keys(args), ["proof"])
      assert.deepEqual(
        Buffer.from(args.proof),
        createHmac("sha256", "worker")
          .update("cleo:twitch:workerChanges:v1")
          .digest()
      )
      update = cb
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
})
