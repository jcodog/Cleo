import assert from "node:assert/strict"
import { test } from "node:test"

import { getStaffUserButtonLink } from "./staffUserButton"

test("staff UserButton link is absent when staff access is unavailable", () => {
  assert.equal(getStaffUserButtonLink(null), null)
})

test("staff UserButton link opens the staff dashboard from the Cleo dashboard", () => {
  assert.deepEqual(
    getStaffUserButtonLink({
      href: "/staff",
    }),
    {
      href: "/staff",
      label: "Staff Dashboard",
    }
  )
})
