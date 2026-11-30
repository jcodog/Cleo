import assert from "node:assert/strict"
import { test } from "node:test"
import http from "./http"

test("the backend exposes all three provider webhook routes", () => {
  const routes = http.getRoutes()
  assert.deepEqual(
    routes.map(([path, method]) => [path, method]),
    [
      ["/clerk-users-webhook", "POST"],
      ["/discord-application-webhook", "POST"],
      ["/stripe-community-webhook", "POST"],
    ]
  )
})
