import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { setTimeout as wait } from "node:timers/promises"
import { Redis } from "ioredis"
import { redisAdmission } from "../src/services/music/redisAdmission.ts"

// Opt in explicitly with a disposable server. Never use the worker's REDIS_URL.
test("Redis admits one winner and preserves independent music limits", async (t) => {
  const url = "redis://127.0.0.1:16379"
  const db = new Redis(url, { retryStrategy: null })
  const stop = new globalThis.AbortController()
  t.after(() => {
    stop.abort()
    db.disconnect()
  })
  assert.equal(await db.dbsize(), 0, "Start an empty disposable Redis instance")
  const id = randomUUID()
  const prefix = `cleo:music:{${id}}:`
  const a = redisAdmission(url, id, stop.signal)
  const b = redisAdmission(url, id, stop.signal)
  const winners = await Promise.all(
    [a, b].map((client) => client.admit("first", "alice", true))
  )
  assert.equal(winners.filter(Boolean).length, 1)
  for (const [key, limit] of [
    ["channel", 2000],
    ["message:first", 120000],
    ["request:alice", 60000],
  ]) {
    const ttl = await db.pttl(prefix + key)
    assert.ok(ttl > limit - 1000 && ttl <= limit, key)
  }
  assert.equal(await b.admit("next", "bob", true), false)
  await wait(2100)
  assert.equal(await a.admit("first", "bob", true), false)
  assert.equal(await b.admit("next", "alice", true), false)
  assert.equal(await a.admit("next", "bob", false), true)
  assert.equal(await db.exists(prefix + "request:bob"), 0)
  await a.pause(5000)
  await b.pause(500)
  const remaining = await db.pttl(prefix + "channel")
  assert.ok(remaining > 4000 && remaining <= 5000)
})
