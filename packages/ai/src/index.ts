import { DISCORD_SNOWFLAKE_PATTERN } from "@workspace/shared/discordRuntimeConfig"
import OpenAI from "openai"
import { z } from "zod"

const timeoutMs = 10_000

const provider = z.strictObject({
  baseURL: z.enum([
    "https://api.groq.com/openai/v1",
    "https://api.openai.com/v1",
  ]),
  model: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/),
  apiKey: z.string().regex(/^[!-~]{1,512}$/),
})

const health = z.strictObject({
  discordGuildId: z.string().regex(DISCORD_SNOWFLAKE_PATTERN),
  moderationEnabled: z.boolean(),
  loggingEnabled: z.boolean(),
  welcomeEnabled: z.boolean(),
  welcomeChannelWritable: z.boolean(),
  recentModerationEvents: z.int().nonnegative(),
})

export type ServerHealth = z.infer<typeof health>
export type ReviewProvider = z.infer<typeof provider>

const suggestions = {
  enableModeration: "Moderation is off. Enable it to apply the server’s rules.",
  enableLogging: "Logging is off. Enable it to keep a record for moderators.",
  pauseWelcome:
    "Cleo can’t post in the welcome channel. Pause welcomes until access is restored.",
}

const plan = z.strictObject({
  recommendations: z.array(
    z.enum(["enableModeration", "enableLogging", "pauseWelcome"])
  ),
})

const usage = z
  .object({
    prompt_tokens: z.int().nonnegative(),
    completion_tokens: z.int().nonnegative(),
    total_tokens: z.int().nonnegative(),
  })
  .refine((u) => u.prompt_tokens + u.completion_tokens === u.total_tokens)

const receipt = z.object({
  id: z.string().regex(/^[\w.-]{1,160}$/),
  model: provider.shape.model,
  usage,
})

const completion = z.object({
  choices: z.tuple([
    z.object({
      finish_reason: z.literal("stop"),
      message: z.object({
        role: z.literal("assistant"),
        refusal: z.null().optional(),
        tool_calls: z.never().optional(),
        function_call: z.null().optional(),
        content: z.string().max(512),
      }),
    }),
  ]),
})

type Operation = keyof typeof suggestions
type Recommendation = {
  reason: string
  action: { operation: Operation; discordGuildId: string }
}

type Usage = z.infer<typeof receipt> & { baseURL: ReviewProvider["baseURL"] }
export type ReviewResult =
  | { status: "ok"; recommendations: Recommendation[]; usage: Usage }
  | { status: "invalid_output"; usage: Usage | null }
  | { status: "invalid_input" | "provider_error" }

/** Supply configuration and the already-authorized guild from trusted server code. */
export function createHealthReviewer(config: ReviewProvider) {
  const parsed = provider.safeParse(config)
  // The SDK forwards ambient headers to custom endpoints. Never opt Turbo into passing them through.
  // oxlint-disable-next-line turbo/no-undeclared-env-vars
  if (!parsed.success || process.env.OPENAI_CUSTOM_HEADERS) {
    throw new Error("Invalid AI provider configuration")
  }
  const { baseURL, model, apiKey } = parsed.data
  const client = new OpenAI({
    baseURL,
    apiKey,
    organization: null,
    project: null,
    adminAPIKey: null,
    webhookSecret: null,
    timeout: timeoutMs,
    maxRetries: 0,
    logLevel: "off",
    fetchOptions: { redirect: "error" },
  })

  return async function review(
    authorizedGuildId: string,
    input: ServerHealth
  ): Promise<ReviewResult> {
    const validated = health.safeParse(input)
    if (
      !validated.success ||
      validated.data.discordGuildId !== authorizedGuildId
    ) {
      return { status: "invalid_input" }
    }

    const { discordGuildId, ...facts } = validated.data
    const eligible = new Set<Operation>()
    if (!facts.moderationEnabled) eligible.add("enableModeration")
    if (!facts.loggingEnabled) eligible.add("enableLogging")
    if (facts.welcomeEnabled && !facts.welcomeChannelWritable)
      eligible.add("pauseWelcome")

    let response: unknown
    try {
      response = await client.chat.completions.create(
        {
          model,
          max_completion_tokens: 512,
          messages: [
            {
              role: "system",
              content:
                "Review Discord server health. Rank the two most useful eligible actions by urgency, considering recent moderation activity and broken welcomes. If fewer than two are eligible, return all eligible actions. Use each once.",
            },
            {
              role: "user",
              content: JSON.stringify({ facts, eligible: [...eligible] }),
            },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "server_health",
              strict: true,
              schema: z.toJSONSchema(plan, { target: "openapi-3.0" }),
            },
          },
        },
        { signal: AbortSignal.timeout(timeoutMs) }
      )
    } catch {
      return { status: "provider_error" }
    }

    const metadata = receipt.safeParse(response)
    if (!metadata.success) return { status: "invalid_output", usage: null }
    const usage = { baseURL, ...metadata.data }
    const invalid = { status: "invalid_output", usage } as const
    const result = completion.safeParse(response)
    if (!result.success) return invalid

    let json: unknown
    try {
      json = JSON.parse(result.data.choices[0].message.content)
    } catch {
      return invalid
    }
    const output = plan.safeParse(json)
    if (!output.success) return invalid
    const operations = output.data.recommendations
    if (
      operations.length !== Math.min(2, eligible.size) ||
      !operations.every((operation) => eligible.delete(operation))
    )
      return invalid

    return {
      status: "ok",
      usage,
      recommendations: operations.map((operation) => ({
        reason: suggestions[operation],
        action: { operation, discordGuildId },
      })),
    }
  }
}
