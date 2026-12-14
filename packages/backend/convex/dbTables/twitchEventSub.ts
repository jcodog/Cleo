import { defineTable } from "convex/server"
import { v } from "convex/values"
export const twitchEventConsumers = defineTable({
  consumer: v.string(),
  subscription: v.id("twitchEventSubscriptions"),
})
  .index("by_consumer", ["consumer"])
  .index("by_subscription", ["subscription"])

export const twitchBotRuntime = defineTable({
  key: v.literal("chat-v1"),
  clientId: v.string(),
  botId: v.string(),
  updatedAt: v.number(),
}).index("by_key", ["key"])
export const twitchChatConnections = defineTable({
  userId: v.id("users"),
  authorization: v.string(),
  verifiedAccountId: v.optional(v.id("linkedAccounts")),
  lastVerifiedAt: v.optional(v.number()),
  checkedAt: v.number(),
}).index("by_user", ["userId"])

export const twitchChatConsents = defineTable({
  userId: v.id("users"),
  clerkUserId: v.string(),
  linkedAccount: v.id("linkedAccounts"),
  broadcasterId: v.string(),
  clientId: v.string(),
  subscription: v.id("twitchEventSubscriptions"),
  revocationVersion: v.number(),
  stateHash: v.string(),
  nonceHash: v.string(),
  issuedAt: v.number(),
  expiresAt: v.number(),
  state: v.union(
    v.literal("pending"),
    v.literal("exchanging"),
    v.literal("consumed")
  ),
}).index("by_user", ["userId"])

export const subscriptionStatus = v.union(
  v.literal("disabled"),
  v.literal("connecting"),
  v.literal("ready"),
  v.literal("failed"),
  v.literal("providerUnavailable"),
  v.literal("revoked")
)
export const twitchEventSubscriptions = defineTable({
  authorizationRevoked: v.optional(v.boolean()),
  revocationVersion: v.optional(v.number()),
  consent: v.optional(v.id("twitchChatConsents")),
  identity: v.string(),
  key: v.string(),
  broadcasterId: v.string(),
  condition: v.record(v.string(), v.string()),
  callback: v.string(),
  consumers: v.array(v.string()),
  revision: v.number(),
  status: subscriptionStatus,
  subscriptionId: v.optional(v.string()),
  lease: v.optional(v.string()),
  leaseExpiresAt: v.optional(v.number()),
  failure: v.optional(v.string()),
  updatedAt: v.number(),
})
  .index("by_identity", ["identity"])
  .index("by_subscription", ["subscriptionId"])
  .index("by_broadcaster", ["broadcasterId"])
  .index("by_broadcaster_key", ["broadcasterId", "key"])
export const twitchAnnouncementConfigs = defineTable({
  userId: v.id("users"),
  broadcasterId: v.string(),
  key: v.string(),
  enabled: v.boolean(),
  template: v.optional(v.string()),
  updatedAt: v.number(),
})
  .index("by_user_key", ["userId", "key"])
  .index("by_broadcaster_key", ["broadcasterId", "key"])
export const twitchWebhookReceipts = defineTable({
  messageId: v.string(),
  createdAt: v.number(),
  key: v.optional(v.string()),
  broadcasterId: v.optional(v.string()),
  eventJson: v.optional(v.string()),
  state: v.optional(
    v.union(
      v.literal("pending"),
      v.literal("sending"),
      v.literal("sent"),
      v.literal("uncertain"),
      v.literal("ignored")
    )
  ),
  attempt: v.optional(v.string()),
})
  .index("by_message", ["messageId"])
  .index("by_created", ["createdAt"])
  .index("by_state", ["state"])
