import { test } from "node:test"
import assert from "node:assert/strict"
import { parseCommand } from "./parseCommand"

test("recognises song requests", () => {
  for (const command of ["add", "play", "queue"]) {
    assert.deepEqual(parseCommand(`cleo ${command} Test Song`), {
      type: "request",
      query: "Test Song",
    })
  }
})

test("recognises playback commands", () => {
  assert.deepEqual(parseCommand("Cleo, what's next?"), { type: "queue" })
  assert.deepEqual(parseCommand("Cleo what's playing?"), { type: "current" })
  assert.deepEqual(parseCommand("CLEO SKIP"), { type: "skip" })
  assert.deepEqual(parseCommand("Cleo help"), { type: "help" })
})

test("ignores unrelated chat", () => {
  for (const message of [
    "hello Cleo",
    "Cleopatra skip",
    "Cleo add",
    "Cleo how are you?",
  ]) {
    assert.equal(parseCommand(message), null)
  }
})

test("recognises alternative command phrases", () => {
  assert.deepEqual(parseCommand("Cleo what is next"), { type: "queue" })
  assert.deepEqual(parseCommand("Cleo what is playing"), { type: "current" })
  assert.deepEqual(parseCommand("Cleo next song"), { type: "skip" })
})

test("strips repeated punctuation only from fixed phrases", () => {
  for (const phrase of ["what's next", "current song", "next song", "help"]) {
    assert.deepEqual(
      parseCommand("Cleo " + phrase + "?!?!!"),
      parseCommand("Cleo " + phrase)
    )
  }
  assert.deepEqual(parseCommand("Cleo queue Why?!"), {
    type: "request",
    query: "Why?!",
  })
  assert.equal(parseCommand("Cleo skip?! now"), null)
})
