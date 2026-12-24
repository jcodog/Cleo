import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement, useContext } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { ConvexError } from "convex/values"

test("guild actions delegate once by default and report actionable errors", async (t) => {
  const error = t.mock.fn()
  t.mock.module("@workspace/ui/components/sonner", {
    exports: { toast: { error } },
  })
  const { GuildActionContext, reportGuildError } = await import("./guildAction")
  let run: React.ContextType<typeof GuildActionContext> | undefined
  function Consumer() {
    run = useContext(GuildActionContext)
    return null
  }
  renderToStaticMarkup(createElement(Consumer))
  assert.ok(run)
  const request = t.mock.fn(async () => 42)
  assert.equal(await run(request), 42)
  assert.equal(request.mock.callCount(), 1)

  reportGuildError(new DOMException("Changed section", "AbortError"))
  assert.equal(error.mock.callCount(), 0)
  for (const data of [
    { code: "MANAGEMENT_LOST" },
    { code: "UNAUTHORIZED" },
    { code: "FORBIDDEN" },
    "Reconnect Discord",
    { message: "Channel missing" },
    { code: "UNKNOWN" },
    null,
  ])
    reportGuildError(new ConvexError(data))
  reportGuildError(new Error("internal"))
  assert.equal(error.mock.calls[0]?.arguments[1].id, "server-access-changed")
  const fallback =
    "Cleo couldn't confirm the change. Check the server before trying again."
  assert.deepEqual(
    error.mock.calls.map((call) => call.arguments[0]),
    [
      "You no longer have access to this server.",
      "Sign in again to continue.",
      "Cleo couldn't confirm your server permissions. Try again.",
      "Reconnect Discord",
      "Channel missing",
      fallback,
      fallback,
      fallback,
    ]
  )
})
