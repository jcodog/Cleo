import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"

test("dashboard entry scopes saved selection and waits for authoritative verification", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "React")
  Object.defineProperty(globalThis, "React", {
    configurable: true,
    value: React,
  })
  t.after(() =>
    previous
      ? Object.defineProperty(globalThis, "React", previous)
      : Reflect.deleteProperty(globalThis, "React")
  )
  let userId = "alice"
  let authenticated = true
  let pending = false
  const initialValue = {
    clerkUserId: "alice",
    status: "ready",
    guilds: [
      {
        discordGuildId: "111111111111111111",
        verified: true,
        verifiedAt: Date.now(),
        lastOpenedAt: 10,
      },
      {
        discordGuildId: "222222222222222222",
        verified: true,
        verifiedAt: Date.now(),
        lastOpenedAt: 20,
      },
    ],
  }
  let directory:
    | (Omit<typeof initialValue, "clerkUserId"> & {
        clerkUserId: string | null
      })
    | undefined = initialValue
  const state = {
    selectionClerkUserId: "alice",
    selectedDiscordGuildId: "111111111111111111",
  }
  const effects: (() => void)[] = []
  const paths: string[] = []
  t.mock.module("react", {
    exports: {
      ...React,
      useSyncExternalStore: (_subscribe: unknown, read: () => boolean) =>
        read(),
      useContext: () => (pending ? "syncing" : "ready"),
      useEffect: (effect: () => void) => effects.push(effect),
    },
  })
  t.mock.module("@clerk/nextjs", {
    exports: { useAuth: () => ({ userId, isLoaded: true }) },
  })
  t.mock.module("convex/react", {
    exports: {
      useConvexAuth: () => ({
        isAuthenticated: authenticated,
        isLoading: false,
      }),
      useQuery: () => directory,
    },
  })
  t.mock.module("next/navigation", {
    exports: {
      useRouter: () => ({ replace: (path: string) => paths.push(path) }),
    },
  })
  t.mock.module("../../components/stores/app-shell-store.ts", {
    exports: {
      useAppShellStore: (select: (value: typeof state) => unknown) =>
        select(state),
    },
  })
  const { DashboardEntry } = await import("./DashboardEntry")
  const settle = (options: Parameters<typeof DashboardEntry>[0] = {}) => {
    paths.length = 0
    DashboardEntry(options)
    effects.splice(0).forEach((effect) => effect())
    return [...paths]
  }
  assert.deepEqual(settle(), ["/dashboard/111111111111111111"])
  const saved = initialValue.guilds[0]!
  saved.verifiedAt = Date.now() - 300000
  assert.deepEqual(settle(), [])
  assert.match(renderToStaticMarkup(DashboardEntry()), /Verification expired/i)
  effects.length = 0
  saved.verifiedAt = Date.now()
  state.selectedDiscordGuildId = "999999999999999999"
  assert.deepEqual(settle(), ["/dashboard/222222222222222222"])
  for (const status of ["pending", "expired", "unavailable"]) {
    directory.status = status
    assert.deepEqual(settle(), [], status)
    assert.equal(state.selectedDiscordGuildId, "999999999999999999")
  }
  directory = { status: "unavailable", guilds: [], clerkUserId: null }
  pending = true
  for (const status of [
    "unavailable",
    "expired",
    "pending",
    "missingDiscord",
  ]) {
    directory.status = status
    assert.doesNotMatch(renderToStaticMarkup(DashboardEntry()), /role="alert"/)
    assert.deepEqual(settle(), [])
  }
  pending = false
  directory.status = "unavailable"
  const unavailable = renderToStaticMarkup(DashboardEntry())
  assert.match(unavailable, /couldn’t verify Discord access right now/)
  assert.match(unavailable, /href="\/dashboard\/servers"/)
  effects.length = 0
  directory = initialValue
  directory.status = "ready"
  userId = "bob"
  assert.deepEqual(settle(), [])
  directory.clerkUserId = "bob"
  state.selectedDiscordGuildId = "111111111111111111"
  assert.deepEqual(settle(), ["/dashboard/222222222222222222"])
  directory.guilds = directory.guilds.map((guild) => ({
    ...guild,
    verified: false,
  }))
  assert.deepEqual(settle(), ["/dashboard/servers"])
  directory.guilds = []
  assert.deepEqual(settle(), ["/dashboard/servers"])
  authenticated = false
  assert.deepEqual(settle(), [])
  authenticated = true
  directory = undefined
  const snapshot = {
    resolvedAt: Date.now(),
    value: { clerkUserId: "bob", status: "ready" as const, guilds: [] },
  }
  assert.deepEqual(settle({ initialDirectory: snapshot }), [
    "/dashboard/servers",
  ])
  assert.deepEqual(
    settle({
      initialDirectory: {
        ...snapshot,
        value: { ...snapshot.value, clerkUserId: "alice" },
      },
    }),
    []
  )
  assert.deepEqual(
    settle({
      initialDirectory: { ...snapshot, resolvedAt: Date.now() - 16000 },
    }),
    []
  )
})
