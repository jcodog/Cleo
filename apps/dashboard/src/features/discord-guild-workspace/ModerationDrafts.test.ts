import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"

test("hydration retains drafts and a known owner change wins over directory pruning", async (t) => {
  let identity = "unlinked"
  const slots: unknown[] = []
  let index = 0
  t.mock.module("react", {
    exports: {
      ...React,
      useContext: () => ({ discordUserId: identity }),
      useEffect: () => {},
      useMemo: (compute: () => unknown) => compute(),
      useSyncExternalStore: () => false,
      useState: (initial: unknown) => {
        const position = index++
        if (!(position in slots)) slots[position] = initial
        return [
          slots[position],
          (value: unknown) => {
            slots[position] = value
          },
        ]
      },
    },
  })
  Object.defineProperty(globalThis, "React", {
    configurable: true,
    value: React,
  })
  t.after(() => {
    Reflect.deleteProperty(globalThis, "React")
  })
  const { ModerationDraftProvider } = await import("./ModerationDrafts")
  const render = () => {
    index = 0
    return ModerationDraftProvider({
      children: null,
      activeGuildId: "active",
      readyDirectory: { completeUntil: Date.now() + 60000, guilds: [] },
    }).props.value
  }
  render()[1]({ active: "mine" })
  identity = "alice"
  render()
  assert.deepEqual(render()[0], { active: "mine" })
  render()[1]({ active: "mine", removed: "old" })
  identity = "bob"
  render()
  assert.deepEqual(render()[0], {})
})
