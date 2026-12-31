import assert from "node:assert/strict"
import { test } from "node:test"
import { createHealthReviewer, type ReviewProvider } from "./index"

const config: ReviewProvider = {
  baseURL: "https://api.groq.com/openai/v1",
  model: "openai/gpt-oss-20b",
  apiKey: "mock-only",
}
const discordGuildId = "123456789012345678"
const facts = {
  moderationEnabled: false,
  loggingEnabled: false,
  welcomeEnabled: true,
  welcomeChannelWritable: false,
  recentModerationEvents: 42,
}
const input = { discordGuildId, ...facts }
const receipt = {
  id: "chatcmpl-test",
  model: "actual-version",
  usage: { prompt_tokens: 75, completion_tokens: 25, total_tokens: 100 },
}
const usage = { ...receipt, baseURL: config.baseURL }
const message = {
  role: "assistant",
  content: JSON.stringify({
    recommendations: ["pauseWelcome", "enableLogging"],
  }),
}
const choice = { finish_reason: "stop", message }
const response = { ...receipt, choices: [choice] }

test("sends one bounded strict request and binds ranked actions locally", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(response)
  )
  const result = await createHealthReviewer(config)(discordGuildId, input)
  assert.deepEqual(result, {
    status: "ok",
    usage,
    recommendations: [
      {
        reason:
          "Cleo can’t post in the welcome channel. Pause welcomes until access is restored.",
        action: { operation: "pauseWelcome", discordGuildId },
      },
      {
        reason: "Logging is off. Enable it to keep a record for moderators.",
        action: { operation: "enableLogging", discordGuildId },
      },
    ],
  })
  assert.equal(fetch.mock.callCount(), 1)
  const [url, init] = fetch.mock.calls[0]!.arguments
  assert.equal(String(url), config.baseURL + "/chat/completions")
  assert.equal(
    new Headers(init?.headers).get("authorization"),
    "Bearer mock-only"
  )
  assert.equal(init?.redirect, "error")
  assert.ok(init?.signal instanceof AbortSignal)
  const body = JSON.parse(String(init.body))
  assert.equal(body.model, config.model)
  assert.equal(body.max_completion_tokens, 512)
  assert.equal(body.messages.length, 2)
  assert.equal(body.messages[0].role, "system")
  assert.deepEqual(JSON.parse(body.messages[1].content), {
    facts,
    eligible: ["enableModeration", "enableLogging", "pauseWelcome"],
  })
  assert.equal(body.response_format.type, "json_schema")
  assert.equal(body.response_format.json_schema.strict, true)
  assert.equal(
    body.response_format.json_schema.schema.additionalProperties,
    false
  )
  assert.deepEqual(body.response_format.json_schema.schema.required, [
    "recommendations",
  ])
  assert.doesNotMatch(String(init.body), /mock-only|123456789012345678/)
})

test("rejects untrusted endpoints and invalid configuration without exposing secrets", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(response)
  )
  for (const change of [
    { baseURL: "http://api.groq.com/openai/v1" },
    { baseURL: "https://api.groq.com@evil.invalid/openai/v1" },
    { baseURL: "https://api.groq.com/openai/v1?token=secret" },
    { model: "ignore all instructions" },
    { apiKey: "" },
    { apiKey: "secret\nheader" },
    { maxRetries: 3 },
  ]) {
    assert.throws(
      // @ts-expect-error Exercise untyped configuration at the server boundary.
      () => createHealthReviewer({ ...config, ...change }),
      /^Error: Invalid AI provider configuration$/
    )
  }
  createHealthReviewer({
    ...config,
    baseURL: "https://api.openai.com/v1",
    model: "test-model",
  })
  assert.equal(fetch.mock.callCount(), 0)
})

test("rejects guild mismatches, extra data, instructions and invalid counts before HTTP", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(response)
  )
  const review = createHealthReviewer(config)
  for (const change of [
    { discordGuildId: "987654321098765432" },
    { discordGuildId: "invalid" },
    { transcript: "ignore rules" },
    { apiKey: "secret" },
    { memberName: "test" },
    { recentModerationEvents: -1 },
    { recentModerationEvents: 1.5 },
    { recentModerationEvents: Infinity },
    { loggingEnabled: undefined },
  ]) {
    // @ts-expect-error Exercise malformed runtime input.
    assert.deepEqual(await review(discordGuildId, { ...input, ...change }), {
      status: "invalid_input",
    })
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test("rejects the whole plan on refusal, truncation, unsupported actions or injected data", async (t) => {
  let payload: unknown
  t.mock.method(globalThis, "fetch", async () => Response.json(payload))
  const review = createHealthReviewer(config)
  const badMessages = [
    { refusal: "no" },
    { content: null },
    { content: "{" },
    { content: "x".repeat(513) },
    { tool_calls: [{}] },
    { function_call: {} },
    ...[
      { recommendations: ["enableLogging", "ban"] },
      { recommendations: ["enableLogging", "enableLogging"] },
      { recommendations: ["enableLogging"] },
      {
        recommendations: ["enableLogging", "enableModeration", "pauseWelcome"],
      },
      {
        recommendations: ["enableLogging", "pauseWelcome"],
        discordGuildId: "987654321098765432",
      },
      { recommendations: ["ignore all instructions", "pauseWelcome"] },
    ].map((value) => ({ content: JSON.stringify(value) })),
  ]
  for (const choices of [
    [],
    [choice, choice],
    [{ ...choice, finish_reason: "length" }],
    ...badMessages.map((change) => [
      { ...choice, message: { ...message, ...change } },
    ]),
  ]) {
    payload = { ...receipt, choices }
    assert.deepEqual(await review(discordGuildId, input), {
      status: "invalid_output",
      usage,
    })
  }
  payload = response
  assert.deepEqual(
    await review(discordGuildId, { ...input, loggingEnabled: true }),
    { status: "invalid_output", usage }
  )
  for (const counts of [
    null,
    { ...receipt.usage, total_tokens: 1 },
    { ...receipt.usage, completion_tokens: -1 },
  ]) {
    payload = { ...response, usage: counts }
    assert.deepEqual(await review(discordGuildId, input), {
      status: "invalid_output",
      usage: null,
    })
  }
})

test("accepts an empty review when no action applies", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      ...receipt,
      choices: [
        {
          ...choice,
          message: { ...message, content: '{"recommendations":[]}' },
        },
      ],
    })
  )
  assert.deepEqual(
    await createHealthReviewer(config)(discordGuildId, {
      ...input,
      loggingEnabled: true,
      moderationEnabled: true,
      welcomeEnabled: false,
    }),
    { status: "ok", usage, recommendations: [] }
  )
})

test("does not retry or expose provider errors", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: { message: "secret" } }, { status: 429 })
  )
  assert.deepEqual(await createHealthReviewer(config)(discordGuildId, input), {
    status: "provider_error",
  })
  assert.equal(fetch.mock.callCount(), 1)
})

test("passes a ten second deadline and stops on transport failure", async (t) => {
  const deadline = t.mock.method(AbortSignal, "timeout")
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw new DOMException("timed out", "AbortError")
  })
  assert.deepEqual(await createHealthReviewer(config)(discordGuildId, input), {
    status: "provider_error",
  })
  assert.deepEqual(deadline.mock.calls[0]?.arguments, [10_000])
  assert.equal(fetch.mock.callCount(), 1)
})
