import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import { getFunctionName } from "convex/server"

test("idle time does not start verification; entry, retries and session changes can", async (t) => {
  const slots: unknown[] = []
  const effects: { deps: unknown[]; cleanup?: () => void }[] = []
  let slot = 0,
    effect = 0,
    accounts = 0,
    guilds = 0,
    now = 1000000
  let pathname = "/dashboard/111111111111111111",
    sessionId = "one"
  let progress: unknown = null
  let complete: ((value: unknown) => void) | undefined
  let reject: ((reason: Error) => void) | undefined
  const timers = new Map<number, () => void>()
  const storage = new Map<string, string>()
  const previousStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage"
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  })
  t.after(() => {
    effects.forEach((item) => item.cleanup?.())
    if (previousStorage)
      Object.defineProperty(globalThis, "sessionStorage", previousStorage)
    else Reflect.deleteProperty(globalThis, "sessionStorage")
  })
  t.mock.method(Date, "now", () => now)
  t.mock.method(globalThis, "setTimeout", (callback: () => void) => {
    const id = timers.size + 1
    timers.set(id, callback)
    return id
  })
  t.mock.method(globalThis, "clearTimeout", (id: number) => timers.delete(id))
  const syncAccounts = async () => {
    accounts++
    return { status: "ready" }
  }
  const syncGuilds = async () => {
    guilds++
    return new Promise((resolve, fail) => {
      complete = resolve
      reject = fail
    })
  }
  t.mock.module("react", {
    exports: {
      ...React,
      useState: (initial: unknown) => {
        const at = slot++
        if (!(at in slots)) slots[at] = initial
        return [
          slots[at],
          (next: unknown) => {
            slots[at] = typeof next === "function" ? next(slots[at]) : next
          },
        ]
      },
      useRef: (initial: unknown) => {
        const at = slot++
        if (!(at in slots)) slots[at] = { current: initial }
        return slots[at]
      },
      useEffectEvent: (callback: (...args: unknown[]) => unknown) => {
        const at = slot++
        const previous = slots[at] as
          { callback: typeof callback; event: typeof callback } | undefined
        if (previous) previous.callback = callback
        else {
          const entry = {
            callback,
            event: (...args: unknown[]) => entry.callback(...args),
          }
          slots[at] = entry
        }
        return (slots[at] as { event: typeof callback }).event
      },
      useEffect: (
        callback: () => (() => void) | undefined,
        deps: unknown[]
      ) => {
        const at = effect++
        const previous = effects[at]
        if (
          !previous ||
          deps.some((dep, i) => !Object.is(dep, previous.deps[i]))
        ) {
          previous?.cleanup?.()
          effects[at] = { deps, cleanup: callback() }
        }
      },
    },
  })
  t.mock.module("@clerk/nextjs", {
    exports: {
      useAuth: () => ({
        isLoaded: true,
        isSignedIn: true,
        userId: "user",
        sessionId,
      }),
    },
  })
  t.mock.module("next/navigation", { exports: { usePathname: () => pathname } })
  t.mock.module("convex/react", {
    exports: {
      useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
      useQuery: (reference: Parameters<typeof getFunctionName>[0]) =>
        getFunctionName(reference).includes("refreshProgress")
          ? progress
          : { providerAccountId: "discord" },
      useAction: (reference: Parameters<typeof getFunctionName>[0]) =>
        getFunctionName(reference).includes("syncLinkedAccounts")
          ? syncAccounts
          : syncGuilds,
    },
  })
  t.mock.module("@workspace/ui/components/button", {
    exports: { Button: "button" },
  })
  const { DashboardDiscordHydrator } =
    await import("./DashboardDiscordHydrator")
  const statuses: string[] = []
  const render = (retryToken = 0) => {
    slot = effect = 0
    return DashboardDiscordHydrator({
      retryToken,
      onStatusChange: (status) => statuses.push(status),
    })
  }
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve))
  render()
  await flush()
  assert.equal(accounts, 1)
  assert.equal(guilds, 1)
  progress = { state: "pending", observedAt: now }
  render()
  await flush()
  assert.equal(
    accounts,
    1,
    "Progress must not cancel and restart its own request"
  )
  complete?.({ status: "ready", verifiedAt: now })
  await flush()
  render()
  assert.equal(statuses.at(-1), "ready")
  pathname = "/dashboard/222222222222222222/premium"
  progress = { state: "complete", observedAt: now }
  render()
  await flush()
  assert.equal(accounts, 1, "Server switching must not refetch the account")
  now += 300001
  render()
  await flush()
  assert.equal(timers.size, 0)
  assert.equal(accounts, 1)
  assert.equal(guilds, 1)
  pathname = "/dashboard/222222222222222222/settings"
  render()
  await flush()
  assert.equal(accounts, 1, "Moving between sections must not reverify")
  pathname = "/dashboard/servers"
  render()
  await flush()
  assert.equal(accounts, 2, "Entering the directory renews stale evidence")
  reject?.(new Error("Discord unavailable"))
  await flush()
  render()
  assert.equal(statuses.at(-1), "error")
  progress = { state: "failed", observedAt: now }
  render()
  await flush()
  assert.equal(accounts, 2, "Failure remains stable until explicit retry")
  render(1)
  await flush()
  assert.equal(accounts, 3)
  progress = { state: "pending", observedAt: now }
  complete?.({ status: "verificationPending" })
  await flush()
  render(1)
  assert.equal(guilds, 3)
  const timeout = [...timers.values()][0]
  assert.ok(timeout)
  timeout()
  render(1)
  assert.equal(statuses.at(-1), "error")
  progress = { state: "complete", observedAt: now }
  render(1)
  await flush()
  assert.equal(statuses.at(-1), "ready")
  assert.equal(guilds, 3, "Reactive completion must not call Discord again")
  sessionId = "two"
  render(1)
  await flush()
  assert.equal(accounts, 4)
  sessionId = ""
  render(1)
  assert.equal(statuses.at(-1), "idle")

  const previousReact = Object.getOwnPropertyDescriptor(globalThis, "React")
  Object.defineProperty(globalThis, "React", {
    configurable: true,
    value: React,
  })
  t.after(() => {
    if (previousReact) Object.defineProperty(globalThis, "React", previousReact)
    else Reflect.deleteProperty(globalThis, "React")
  })
  const dashboard = () => {
    slot = effect = 0
    const provider = DashboardDiscordHydrator({ children: "Dashboard" })
    assert.ok(provider)
    return provider.props
  }
  sessionId = "dashboard"
  dashboard()
  await flush()
  reject?.(new Error("Unavailable"))
  await flush()
  const failed = dashboard()
  assert.equal(failed.value, "error")
  const alert = failed.children[0]
  assert.equal(alert.props.role, "alert")
  const retry = alert.props.children[1]
  assert.equal(retry.props.children, "Retry verification")
  retry.props.onClick()
  assert.equal(dashboard().value, "syncing")
  await flush()
  complete?.({ status: "missingDiscordIdentity" })
  await flush()
  assert.equal(dashboard().value, "ready")
})
