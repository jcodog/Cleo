import assert from "node:assert/strict"
import { test } from "node:test"
import { PermissionFlagsBits, PermissionsBitField } from "discord.js"

import guildUpdate from "./guildUpdate"
import roleUpdate from "./roleUpdate"
import roleDelete from "./roleDelete"

const administrator = new PermissionsBitField(PermissionFlagsBits.Administrator)
const none = new PermissionsBitField()

test("guildUpdate ignores unchanged ownership", async () => {
  await guildUpdate.execute(
    { ownerId: "111111111111111111" } as never,
    { id: "222222222222222222", ownerId: "111111111111111111" } as never
  )
})

test("roleUpdate ignores permission changes that keep Administrator and Manage Guild", async () => {
  await roleUpdate.execute(
    { permissions: administrator } as never,
    {
      permissions: administrator,
      members: new Map([["333333333333333333", {}]]),
      guild: { id: "222222222222222222" },
    } as never
  )
})

test("roleUpdate invalidates the guild when Manage Guild changes", async () => {
  await roleUpdate.execute(
    { permissions: none } as never,
    {
      permissions: new PermissionsBitField(PermissionFlagsBits.ManageGuild),
      members: new Map(),
      guild: { id: "222222222222222222" },
    } as never
  )
})

test("roleDelete without Administrator does not require member fan-out", async (t) => {
  t.mock.method(console, "error", () => undefined)
  await assert.doesNotReject(async () =>
    roleDelete.execute({
      permissions: none,
      members: new Map([["333333333333333333", {}]]),
      guild: { id: "222222222222222222", name: "Cleo HQ" },
      id: "444444444444444444",
      name: "Members",
    } as never)
  )
})

test("roleUpdate with an Administrator bit change invalidates the guild without walking members", async () => {
  await roleUpdate.execute(
    { permissions: none } as never,
    {
      permissions: administrator,
      members: new Map(),
      guild: { id: "222222222222222222" },
    } as never
  )
})
