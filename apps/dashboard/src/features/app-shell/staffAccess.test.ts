import assert from "node:assert/strict"
import { test } from "node:test"

import { canShowStaffTools, getStaffTopbarEntry } from "./staffAccess"

test("top-bar staff entry is gated by ready staff tool access", () => {
  assert.equal(canShowStaffTools(undefined), false)
  assert.equal(canShowStaffTools({ status: "forbidden" }), false)
  assert.equal(canShowStaffTools({ status: "disabled" }), false)
  assert.equal(canShowStaffTools({ status: "ready" }), true)
})

test("top-bar staff entry only appears outside staff routes", () => {
  assert.equal(getStaffTopbarEntry("staff", { status: "ready" }), null)

  assert.deepEqual(getStaffTopbarEntry("discord", { status: "ready" }), {
    href: "/staff",
  })

  assert.equal(getStaffTopbarEntry("staff", { status: "disabled" }), null)
})
