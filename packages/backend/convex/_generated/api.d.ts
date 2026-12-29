/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";
import type { GenericId as Id } from "convex/values";

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: {
  accountBilling: {
    overview: FunctionReference<
      "query",
      "public",
      {},
      {
        canManageBilling: boolean;
        clerkUserId: string;
        configuration: {
          catalogueWritesEnabled: boolean;
          checkoutEnabled: boolean;
          missing: Array<string>;
          returnOrigin: string | null;
          stripeMode: string;
        };
        hasMore: boolean;
        subscriptions: Array<{
          cancelAtPeriodEnd: boolean;
          endsAt: number;
          guildName: string | null;
          id: Id<"guildSubscriptions">;
          paymentFailedAt?: number;
          priceId: string;
          recognition: null | {
            announce: boolean;
            displayRole: boolean;
            id: Id<"paidCommunityActivations">;
            testMode: boolean;
          };
          reconciledAt: number;
          startsAt: number;
          status:
            | "active"
            | "trialing"
            | "past_due"
            | "canceled"
            | "unpaid"
            | "incomplete"
            | "incomplete_expired"
            | "paused"
            | "expired"
            | "revoked";
          stripeSubscriptionId: string;
        }>;
      }
    >;
  };
  accountBillingActions: {
    prices: FunctionReference<
      "action",
      "public",
      { cursor?: string },
      {
        next: string | null;
        prices: Array<{
          amount: number | null;
          currency: string;
          id: string;
          interval: string | null;
          intervalCount: number;
          name: string;
        }>;
      }
    >;
  };
  actions: {
    bot: {
      discord: {
        gateway: {
          guildJoined: {
            sync: FunctionReference<
              "action",
              "public",
              {
                guild: {
                  botJoinedAt?: number;
                  description?: string;
                  discordGuildId: string;
                  iconHash?: string;
                  iconUrl?: string;
                  memberCount?: number;
                  name: string;
                  ownerDiscordId?: string;
                  presenceCount?: number;
                };
                secret: string;
                syncedAt: number;
              },
              boolean
            >;
          };
          guildLeft: {
            sync: FunctionReference<
              "action",
              "public",
              {
                guild: {
                  discordGuildId: string;
                  leftAt: number;
                  name?: string;
                };
                secret: string;
              },
              boolean
            >;
          };
          syncReady: {
            sync: FunctionReference<
              "action",
              "public",
              {
                guilds: Array<{
                  botJoinedAt?: number;
                  description?: string;
                  discordGuildId: string;
                  iconHash?: string;
                  iconUrl?: string;
                  memberCount?: number;
                  name: string;
                  ownerDiscordId?: string;
                  presenceCount?: number;
                }>;
                secret: string;
                shardScope: { shardCount: number; shardIds: Array<number> };
                syncedAt: number;
              },
              null
            >;
          };
        };
        guildConfigs: {
          getRuntimeConfig: {
            fetch: FunctionReference<
              "action",
              "public",
              { discordGuildId: string; secret: string },
              | {
                  config: {
                    announcementChannelId?: string;
                    discordGuildId: string;
                    liveNotificationChannelId?: string;
                    liveNotificationMentionMode?: "none" | "everyone" | "role";
                    liveNotificationRoleId?: string;
                    liveNotificationsEnabled?: boolean;
                    logChannelId?: string;
                    logLevel?: "none" | "minimal" | "medium" | "maximum";
                    loggingEnabled: boolean;
                    modLogChannelId?: string;
                    moderationEnabled: boolean;
                    premiumWelcomeValidUntil?: number;
                    supportEnabled: boolean;
                    supportEscalationPolicy?: "none" | "jcn-product-only";
                    supportStaffRoleIds?: Array<string>;
                    supportTargetId?: string;
                    supportTargetType?: "channel" | "thread" | "forum";
                    supportTranscriptPolicy?:
                      "metadata-only" | "explicit-messages";
                    updatesChannelId?: string;
                    welcomeChannelId?: string;
                    welcomeEnabled: boolean;
                    welcomeStyle?: {
                      align: "left" | "center";
                      greeting: string;
                      palette: "cyan" | "orchid" | "forest" | "amber";
                      preset: "classic" | "aurora" | "spotlight" | "ribbon";
                    };
                    welcomeSubtext?: string;
                  };
                  status: "ready";
                }
              | {
                  reason: "unknownGuild" | "botLeft" | "missingConfig";
                  status: "disabled";
                }
            >;
          };
        };
        guildEvents: {
          record: {
            record: FunctionReference<
              "action",
              "public",
              {
                event: {
                  actorDiscordUserId?: string;
                  channelId?: string;
                  dedupeKey?: string;
                  discordGuildId: string;
                  eventType:
                    | "guildMemberAdd"
                    | "guildMemberRemove"
                    | "guildBanAdd"
                    | "guildBanRemove"
                    | "channelCreate"
                    | "channelDelete"
                    | "roleCreate"
                    | "roleDelete"
                    | "messageDelete";
                  metadata?:
                    | null
                    | boolean
                    | number
                    | string
                    | Array<
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                      >;
                  occurredAt: number;
                  reason?: string;
                  roleId?: string;
                  targetDiscordId?: string;
                  targetDisplayName?: string;
                  targetType:
                    "member" | "user" | "channel" | "role" | "message";
                };
                secret: string;
              },
              { deduplicated: boolean; id: Id<"discordGuildEvents"> }
            >;
          };
        };
        moderationActions: {
          record: {
            record: FunctionReference<
              "action",
              "public",
              {
                action: {
                  actionType: "ban" | "kick";
                  actorDiscordUserId: string;
                  discordGuildId: string;
                  failureCode?: string;
                  metadata?:
                    | null
                    | boolean
                    | number
                    | string
                    | Array<
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                      >;
                  occurredAt: number;
                  operationId: string;
                  reason?: string;
                  result: "success" | "failed" | "denied";
                  targetDiscordUserId: string;
                };
                secret: string;
              },
              { deduplicated: boolean; id: Id<"discordModerationActions"> }
            >;
          };
        };
        runtimeErrors: {
          report: {
            report: FunctionReference<
              "action",
              "public",
              {
                commandName?: string;
                discordGuildId?: string;
                eventName?: string;
                fingerprint?: string;
                guildId?: Id<"guilds">;
                message: string;
                metadata?:
                  | null
                  | boolean
                  | number
                  | string
                  | Array<
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                    >
                  | Record<
                      string,
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                    >;
                occurredAt?: number;
                operation?: string;
                secret: string;
                serviceArea:
                  | "startup"
                  | "gateway"
                  | "command"
                  | "configuration"
                  | "permission"
                  | "backend"
                  | "transport"
                  | "welcome"
                  | "moderation"
                  | "logging"
                  | "unknown";
                severity: "info" | "warn" | "error" | "critical";
                stack?: string;
              },
              {
                deduplicated: boolean;
                id: Id<"discordBotRuntimeErrors">;
                occurrenceCount: number;
              }
            >;
          };
        };
        supportTickets: {
          openOrResume: {
            openOrResume: FunctionReference<
              "action",
              "public",
              {
                input: {
                  discordGuildId?: string;
                  message?: string;
                  requesterDiscordUserId: string;
                };
                secret: string;
              },
              | {
                  reason:
                    "notConfigured" | "disabled" | "unknownGuild" | "botLeft";
                  status: "guildSupportUnavailable";
                }
              | {
                  messageStored: boolean;
                  route?: {
                    staffRoleIds: Array<string>;
                    targetId: string;
                    targetType: "channel" | "thread" | "forum";
                    threadId?: string;
                  };
                  scope: "jcn" | "guild";
                  status: "opened" | "resumed";
                  submittedMessage?: string;
                  ticketId: Id<"supportTickets">;
                }
            >;
          };
          setRoutingThread: {
            set: FunctionReference<
              "action",
              "public",
              {
                secret: string;
                threadId: string;
                ticketId: Id<"supportTickets">;
              },
              null
            >;
          };
        };
      };
    };
    dashboard: {
      account: {
        syncDiscordIdentity: {
          sync: FunctionReference<
            "action",
            "public",
            {},
            | { status: "ready" }
            | { status: "missingDiscordIdentity" }
            | {
                reason: "clerkSecretUnavailable" | "clerkUserUnavailable";
                status: "unavailable";
              }
          >;
        };
        syncLinkedAccounts: {
          sync: FunctionReference<
            "action",
            "public",
            {},
            | {
                linkedAccounts: Array<{
                  _creationTime: number;
                  _id: Id<"linkedAccounts">;
                  accessTokenSecretId?: string;
                  avatarUrl?: string;
                  createdAt: number;
                  displayName?: string;
                  expiresAt?: number;
                  externalProvider?: string;
                  provider: "discord" | "kick" | "twitch" | "github";
                  providerAccountId: string;
                  refreshTokenSecretId?: string;
                  scopes: Array<string>;
                  songRequestsEnabled?: boolean;
                  updatedAt: number;
                  userId: Id<"users">;
                  username?: string;
                }>;
                status: "ready";
              }
            | {
                reason: "clerkSecretUnavailable" | "clerkUserUnavailable";
                status: "unavailable";
              }
          >;
        };
      };
      discord: {
        guilds: {
          configOptions: {
            get: FunctionReference<
              "action",
              "public",
              { discordGuildId: string },
              | { status: "notFound" }
              | { status: "forbidden" }
              | { status: "botLeft" }
              | { status: "unavailable" }
              | {
                  channels: Array<{
                    id: string;
                    name: string;
                    type: "text" | "announcement" | "thread" | "forum";
                  }>;
                  roles: Array<{ id: string; name: string }>;
                  status: "ready";
                }
            >;
          };
          syncAuditLogs: {
            sync: FunctionReference<
              "action",
              "public",
              { discordGuildId: string; force?: boolean; limit?: number },
              | { status: "notFound" }
              | { status: "forbidden" }
              | { discordGuildId: string; status: "pendingBotSync" }
              | {
                  discordGuildId: string;
                  reason:
                    "discordBotTokenUnavailable" | "discordApiUnavailable";
                  status: "auditLogSyncUnavailable";
                }
              | {
                  discordGuildId: string;
                  inserted: number;
                  lastSyncedAt: number;
                  newestDiscordAuditLogId?: string;
                  skipped: number;
                  status: "ready";
                }
            >;
          };
          syncDashboardGuilds: {
            sync: FunctionReference<
              "action",
              "public",
              {},
              | {
                  guilds: Array<{
                    dashboardHref?: string;
                    discordGuildId: string;
                    iconHash?: string;
                    iconUrl?: string;
                    installSessionExpiresAt?: number;
                    installSessionId?: Id<"discordGuildInstallSessions">;
                    installSessionStatus?:
                      "pending" | "bot_joined" | "configured" | "expired";
                    isOwner?: boolean;
                    memberCount?: number;
                    name: string;
                    permissions?: string;
                    presenceCount?: number;
                    state:
                      | "installed"
                      | "installable"
                      | "pending"
                      | "verificationNeeded"
                      | "unavailable"
                      | "forbidden";
                    unavailableReason?:
                      | "missingManageGuildPermission"
                      | "botLeft"
                      | "botSyncUnavailable"
                      | "verificationUnavailable"
                      | "discordBotTokenUnavailable"
                      | "discordApiUnavailable"
                      | "discordRestDeniedAccess";
                  }>;
                  status: "verificationPending";
                }
              | { status: "missingDiscordIdentity" }
              | {
                  guilds: Array<{
                    dashboardHref?: string;
                    discordGuildId: string;
                    iconHash?: string;
                    iconUrl?: string;
                    installSessionExpiresAt?: number;
                    installSessionId?: Id<"discordGuildInstallSessions">;
                    installSessionStatus?:
                      "pending" | "bot_joined" | "configured" | "expired";
                    isOwner?: boolean;
                    memberCount?: number;
                    name: string;
                    permissions?: string;
                    presenceCount?: number;
                    state:
                      | "installed"
                      | "installable"
                      | "pending"
                      | "verificationNeeded"
                      | "unavailable"
                      | "forbidden";
                    unavailableReason?:
                      | "missingManageGuildPermission"
                      | "botLeft"
                      | "botSyncUnavailable"
                      | "verificationUnavailable"
                      | "discordBotTokenUnavailable"
                      | "discordApiUnavailable"
                      | "discordRestDeniedAccess";
                  }>;
                  reason:
                    | "clerkSecretUnavailable"
                    | "discordAccessTokenUnavailable"
                    | "discordTokenResolutionUnavailable"
                    | "discordGuildScopeUnavailable"
                    | "discordApiUnavailable";
                  status: "discordGuildDiscoveryUnavailable";
                }
              | {
                  guilds: Array<{
                    dashboardHref?: string;
                    discordGuildId: string;
                    iconHash?: string;
                    iconUrl?: string;
                    installSessionExpiresAt?: number;
                    installSessionId?: Id<"discordGuildInstallSessions">;
                    installSessionStatus?:
                      "pending" | "bot_joined" | "configured" | "expired";
                    isOwner?: boolean;
                    memberCount?: number;
                    name: string;
                    permissions?: string;
                    presenceCount?: number;
                    state:
                      | "installed"
                      | "installable"
                      | "pending"
                      | "verificationNeeded"
                      | "unavailable"
                      | "forbidden";
                    unavailableReason?:
                      | "missingManageGuildPermission"
                      | "botLeft"
                      | "botSyncUnavailable"
                      | "verificationUnavailable"
                      | "discordBotTokenUnavailable"
                      | "discordApiUnavailable"
                      | "discordRestDeniedAccess";
                  }>;
                  status: "ready";
                  verifiedAt: number;
                }
            >;
          };
          verifyInstalled: {
            verify: FunctionReference<
              "action",
              "public",
              { discordGuildId: string },
              | { discordGuildId: string; status: "pendingBotSync" }
              | { status: "missingDiscordIdentity" }
              | {
                  discordGuildId: string;
                  reason:
                    | "clerkSecretUnavailable"
                    | "discordAccessTokenUnavailable"
                    | "discordTokenResolutionUnavailable"
                    | "discordGuildScopeUnavailable"
                    | "discordApiUnavailable";
                  status: "userGuildDiscoveryUnavailable";
                }
              | {
                  discordGuildId: string;
                  reason:
                    "guildNotFoundForUser" | "missingManageGuildPermission";
                  status: "forbidden";
                }
              | {
                  discordGuildId: string;
                  reason:
                    | "discordBotTokenUnavailable"
                    | "discordApiUnavailable"
                    | "discordRestDeniedAccess";
                  status: "botVerificationUnavailable";
                }
              | { discordGuildId: string; status: "notInstalled" }
              | {
                  discordGuildId: string;
                  status: "installed";
                  targetPath: string;
                }
            >;
          };
        };
        install: {
          completeServerInstall: {
            complete: FunctionReference<
              "action",
              "public",
              { installSessionId: Id<"discordGuildInstallSessions"> },
              | { status: "missingDiscordIdentity" }
              | { status: "notFound" }
              | { status: "forbidden" }
              | { discordGuildId: string; status: "pendingBotSync" }
              | { discordGuildId: string; status: "notInstalled" }
              | {
                  discordGuildId: string;
                  reason:
                    | "clerkSecretUnavailable"
                    | "discordAccessTokenUnavailable"
                    | "discordTokenResolutionUnavailable"
                    | "discordGuildScopeUnavailable"
                    | "discordApiUnavailable";
                  status: "userGuildDiscoveryUnavailable";
                }
              | {
                  discordGuildId: string;
                  reason:
                    | "discordBotTokenUnavailable"
                    | "discordApiUnavailable"
                    | "discordRestDeniedAccess";
                  status: "botVerificationUnavailable";
                }
              | {
                  discordGuildId: string;
                  status: "completed";
                  targetPath: string;
                }
            >;
          };
          createServerInstall: {
            create: FunctionReference<
              "action",
              "public",
              { discordGuildId: string },
              | { discordGuildId: string; status: "pendingBotSync" }
              | { status: "missingDiscordIdentity" }
              | {
                  discordGuildId: string;
                  status: "alreadyInstalled";
                  targetPath: string;
                }
              | {
                  reason:
                    | "clerkSecretUnavailable"
                    | "discordAccessTokenUnavailable"
                    | "discordTokenResolutionUnavailable"
                    | "discordGuildScopeUnavailable"
                    | "discordApiUnavailable"
                    | "discordBotTokenUnavailable"
                    | "discordRestDeniedAccess";
                  status: "verificationUnavailable";
                }
              | {
                  reason:
                    "guildNotFoundForUser" | "missingManageGuildPermission";
                  status: "forbidden";
                }
              | {
                  reason: "discordApplicationIdMissing";
                  status: "configUnavailable";
                }
              | {
                  discordGuildId: string;
                  expiresAt: number;
                  installSessionId: Id<"discordGuildInstallSessions">;
                  installUrl: string;
                  status: "created";
                }
            >;
          };
          getPendingChannels: {
            get: FunctionReference<
              "action",
              "public",
              {
                discordGuildId?: string;
                installSessionId?: Id<"discordGuildInstallSessions">;
              },
              | { status: "missingDiscordIdentity" }
              | { status: "notFound" }
              | { status: "forbidden" }
              | { discordGuildId: string; status: "pendingBotSync" }
              | { discordGuildId: string; status: "notInstalled" }
              | {
                  discordGuildId: string;
                  reason:
                    | "clerkSecretUnavailable"
                    | "discordAccessTokenUnavailable"
                    | "discordTokenResolutionUnavailable"
                    | "discordGuildScopeUnavailable"
                    | "discordApiUnavailable";
                  status: "userGuildDiscoveryUnavailable";
                }
              | {
                  discordGuildId: string;
                  reason:
                    | "discordBotTokenUnavailable"
                    | "discordApiUnavailable"
                    | "discordRestDeniedAccess";
                  status: "channelDiscoveryUnavailable";
                }
              | {
                  channels: Array<{
                    discordChannelId: string;
                    name: string;
                    position?: number;
                    type: "text" | "announcement";
                  }>;
                  discordGuildId: string;
                  status: "ready";
                }
            >;
          };
          listInstallableGuilds: {
            list: FunctionReference<
              "action",
              "public",
              {},
              | {
                  guilds: Array<{
                    dashboardHref?: string;
                    discordGuildId: string;
                    iconHash?: string;
                    iconUrl?: string;
                    installSessionExpiresAt?: number;
                    installSessionId?: Id<"discordGuildInstallSessions">;
                    installSessionStatus?:
                      "pending" | "bot_joined" | "configured" | "expired";
                    isOwner?: boolean;
                    memberCount?: number;
                    name: string;
                    permissions?: string;
                    presenceCount?: number;
                    state:
                      | "installed"
                      | "installable"
                      | "pending"
                      | "verificationNeeded"
                      | "unavailable"
                      | "forbidden";
                    unavailableReason?:
                      | "missingManageGuildPermission"
                      | "botLeft"
                      | "botSyncUnavailable"
                      | "verificationUnavailable"
                      | "discordBotTokenUnavailable"
                      | "discordApiUnavailable"
                      | "discordRestDeniedAccess";
                  }>;
                  status: "verificationPending";
                }
              | { status: "missingDiscordIdentity" }
              | {
                  guilds: Array<{
                    dashboardHref?: string;
                    discordGuildId: string;
                    iconHash?: string;
                    iconUrl?: string;
                    installSessionExpiresAt?: number;
                    installSessionId?: Id<"discordGuildInstallSessions">;
                    installSessionStatus?:
                      "pending" | "bot_joined" | "configured" | "expired";
                    isOwner?: boolean;
                    memberCount?: number;
                    name: string;
                    permissions?: string;
                    presenceCount?: number;
                    state:
                      | "installed"
                      | "installable"
                      | "pending"
                      | "verificationNeeded"
                      | "unavailable"
                      | "forbidden";
                    unavailableReason?:
                      | "missingManageGuildPermission"
                      | "botLeft"
                      | "botSyncUnavailable"
                      | "verificationUnavailable"
                      | "discordBotTokenUnavailable"
                      | "discordApiUnavailable"
                      | "discordRestDeniedAccess";
                  }>;
                  reason:
                    | "clerkSecretUnavailable"
                    | "discordAccessTokenUnavailable"
                    | "discordTokenResolutionUnavailable"
                    | "discordGuildScopeUnavailable"
                    | "discordApiUnavailable";
                  status: "discordGuildDiscoveryUnavailable";
                }
              | {
                  guilds: Array<{
                    dashboardHref?: string;
                    discordGuildId: string;
                    iconHash?: string;
                    iconUrl?: string;
                    installSessionExpiresAt?: number;
                    installSessionId?: Id<"discordGuildInstallSessions">;
                    installSessionStatus?:
                      "pending" | "bot_joined" | "configured" | "expired";
                    isOwner?: boolean;
                    memberCount?: number;
                    name: string;
                    permissions?: string;
                    presenceCount?: number;
                    state:
                      | "installed"
                      | "installable"
                      | "pending"
                      | "verificationNeeded"
                      | "unavailable"
                      | "forbidden";
                    unavailableReason?:
                      | "missingManageGuildPermission"
                      | "botLeft"
                      | "botSyncUnavailable"
                      | "verificationUnavailable"
                      | "discordBotTokenUnavailable"
                      | "discordApiUnavailable"
                      | "discordRestDeniedAccess";
                  }>;
                  status: "ready";
                  verifiedAt: number;
                }
            >;
          };
        };
      };
    };
  };
  billingCatalogue: {
    access: FunctionReference<
      "query",
      "public",
      {},
      { canRead: boolean; canWrite: boolean }
    >;
    history: FunctionReference<
      "query",
      "public",
      {},
      Array<{
        canRetry: boolean;
        completedAt?: number;
        createdAt: number;
        key: string;
        rejected: boolean;
        request: string;
      }>
    >;
  };
  billingCatalogueActions: {
    change: FunctionReference<
      "action",
      "public",
      {
        confirmation: string;
        key: string;
        request: string;
        sessionToken: string;
      },
      string
    >;
    detail: FunctionReference<
      "action",
      "public",
      { cursor?: string; productId: string },
      {
        next: string | null;
        prices: Array<{
          active: boolean;
          amount: number | null;
          approved: boolean;
          currency: string;
          id: string;
          interval: string | null;
          intervalCount: number;
          published: boolean;
          usageType: string | null;
        }>;
        product: {
          active: boolean;
          defaultPrice: string | null;
          description: string | null;
          id: string;
          name: string;
        };
      }
    >;
    list: FunctionReference<
      "action",
      "public",
      { cursor?: string },
      {
        accountId: string;
        next: string | null;
        products: Array<{
          active: boolean;
          defaultPrice: string | null;
          description: string | null;
          id: string;
          name: string;
        }>;
      }
    >;
  };
  billingPortalActions: {
    beginSetup: FunctionReference<
      "action",
      "public",
      { key: string; returnOrigin?: string },
      { clientSecret: string; id: string; returnUrl: string }
    >;
    cancelSetup: FunctionReference<
      "action",
      "public",
      { setupIntentId: string },
      null
    >;
    completeSetup: FunctionReference<
      "action",
      "public",
      { setupIntentId: string },
      "saved" | "processing" | "failed"
    >;
    makeDefault: FunctionReference<
      "action",
      "public",
      { key: string; paymentMethodId: string },
      null
    >;
    profile: FunctionReference<
      "action",
      "public",
      { view?: "invoices" },
      {
        clerkUserId: string;
        customer: null | {
          address: {
            city: string;
            country: string;
            line1: string;
            line2: string;
            postalCode: string;
            state: string;
          };
          defaultMethodId: string | null;
          email: string;
          name: string;
        };
        hasMoreInvoices: boolean;
        hasMoreMethods: boolean;
        hasMoreSubscriptions: boolean;
        invoices: Array<{
          amount: number;
          createdAt: number;
          currency: string;
          id: string;
          number: string | null;
          pdf: string | null;
          status: string;
          url: string | null;
        }>;
        methods: Array<{
          brand: string | null;
          expiryMonth: number | null;
          expiryYear: number | null;
          id: string;
          label: string;
          last4: string | null;
          manageable: boolean;
          nickname?: string;
          type: string;
        }>;
        subscriptions: Array<{
          cancelAtPeriodEnd: boolean;
          id: string;
          items: Array<{
            amount: number | null;
            currency: string;
            interval: string | null;
            intervalCount: number;
            name: string;
            quantity: number;
          }>;
          periodEnd: number | null;
          status: string;
        }>;
      }
    >;
    removeMethod: FunctionReference<
      "action",
      "public",
      { key: string; paymentMethodId: string },
      null
    >;
    renameMethod: FunctionReference<
      "action",
      "public",
      { key: string; nickname: string; paymentMethodId: string },
      null
    >;
    updateDetails: FunctionReference<
      "action",
      "public",
      {
        address: {
          city: string;
          country: string;
          line1: string;
          line2: string;
          postalCode: string;
          state: string;
        };
        email: string;
        key: string;
        name: string;
      },
      null
    >;
  };
  communityActions: {
    beginLinkedRoles: FunctionReference<"action", "public", {}, string>;
    connectClerkLinkedRoles: FunctionReference<
      "action",
      "public",
      {},
      "ready" | "consentRequired" | "applicationMismatch"
    >;
    disconnectLinkedRoles: FunctionReference<"action", "public", {}, null>;
    finishLinkedRoles: FunctionReference<
      "action",
      "public",
      { code: string; state: string },
      null
    >;
    installAccount: FunctionReference<"action", "public", {}, string>;
    refreshEligibility: FunctionReference<"action", "public", {}, null>;
  };
  communityRoles: {
    current: FunctionReference<
      "query",
      "public",
      {},
      {
        communityManager:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        communityOwner:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        creatorPro:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        discordBotUser:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        member:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        personalPremium:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumCommunityManager:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumCommunityOwner:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumSupporter:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        twitchBotUser:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
      } | null
    >;
    refreshProgress: FunctionReference<
      "query",
      "public",
      {},
      | { state: "superseded" }
      | {
          observedAt: number;
          state: "pending" | "complete" | "failed" | "expired";
          ticket: { id: Id<"discordGuildRefreshes">; revision: number };
        }
      | null
    >;
  };
  communityRoleTesting: {
    access: FunctionReference<"query", "public", {}, boolean>;
    current: FunctionReference<"query", "public", { userId: Id<"users"> }, any>;
    set: FunctionReference<
      "mutation",
      "public",
      {
        hours: number;
        reason: string;
        roles: Array<
          | "member"
          | "personalPremium"
          | "creatorPro"
          | "discordBotUser"
          | "twitchBotUser"
          | "communityOwner"
          | "premiumCommunityOwner"
          | "communityManager"
          | "premiumCommunityManager"
          | "premiumSupporter"
        >;
        userId: Id<"users">;
      },
      null
    >;
    users: FunctionReference<
      "query",
      "public",
      {
        paginationOpts: {
          cursor: string | null;
          endCursor?: string | null;
          id?: number;
          maximumBytesRead?: number;
          maximumRowsRead?: number;
          numItems: number;
        };
      },
      any
    >;
  };
  communityRuntime: {
    claimJobs: FunctionReference<
      "action",
      "public",
      { secret: string; worker: string },
      null | {
        guildId: string;
        jobs: Array<{
          discordUserId: string;
          eligibility: {
            communityManager:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            communityOwner:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            creatorPro:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            discordBotUser:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            member:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            personalPremium:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            premiumCommunityManager:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            premiumCommunityOwner:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            premiumSupporter:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
            twitchBotUser:
              "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          };
          id: Id<"communityRoleJobs">;
          leaseUntil: number;
          revision: number;
        }>;
        roleIdsJSON: string;
      }
    >;
    enqueue: FunctionReference<
      "action",
      "public",
      { discordUserId?: string; guildId?: string; secret: string },
      null
    >;
    installationInteraction: FunctionReference<
      "action",
      "public",
      { discordUserId: string; interactionId: string; secret: string },
      null
    >;
    settleJob: FunctionReference<
      "action",
      "public",
      {
        id: Id<"communityRoleJobs">;
        revision: number;
        secret: string;
        success: boolean;
        worker: string;
      },
      null
    >;
    validateJob: FunctionReference<
      "action",
      "public",
      {
        id: Id<"communityRoleJobs">;
        revision: number;
        secret: string;
        worker: string;
      },
      boolean
    >;
  };
  discordConnections: {
    status: FunctionReference<
      "query",
      "public",
      {},
      null | { metadataPublished: boolean; provider: "clerk" | "direct" }
    >;
  };
  liveNotificationActions: {
    get: FunctionReference<
      "action",
      "public",
      { discordGuildId: string },
      {
        botLeft: boolean;
        config:
          | {
              _creationTime: number;
              _id: Id<"guildLiveNotificationConfigs">;
              broadcasterId?: string;
              createdAt: number;
              guildId: Id<"guilds">;
              liveNotificationChannelId?: string;
              liveNotificationMentionMode: "none" | "everyone" | "role";
              liveNotificationRoleId?: string;
              liveNotificationsEnabled: boolean;
              ownerDiscordId?: string;
              ownerUserId?: Id<"users">;
              updatedAt: number;
            }
          | {
              liveNotificationChannelId?: string;
              liveNotificationMentionMode: "none" | "everyone" | "role";
              liveNotificationRoleId?: string;
              liveNotificationsEnabled: boolean;
            };
        discordStatus: "ready" | "unavailable" | "needsChannel" | "needsRole";
        isOwner: boolean;
        ownerKey: string;
        source:
          | {
              status:
                | "needsLink"
                | "unavailable"
                | "configurationUnavailable"
                | "stale"
                | "missingPermission";
            }
          | {
              avatarUrl?: string;
              broadcasterId: string;
              displayName: string;
              login: string;
              status: "ready";
            };
        subscriptionStatus:
          | "disabled"
          | "connecting"
          | "ready"
          | "failed"
          | "providerUnavailable"
          | "revoked";
        verifiedAt: number;
      }
    >;
    receiveOnline: FunctionReference<
      "action",
      "public",
      { event: any; messageId: string; secret: string },
      null
    >;
    update: FunctionReference<
      "action",
      "public",
      {
        discordGuildId: string;
        liveNotificationChannelId?: string;
        liveNotificationMentionMode: "none" | "everyone" | "role";
        liveNotificationRoleId?: string;
        liveNotificationsEnabled: boolean;
        retry?: boolean;
      },
      number
    >;
  };
  liveNotifications: {
    projection: FunctionReference<
      "query",
      "public",
      { discordGuildId: string },
      {
        botLeft: boolean;
        config:
          | {
              _creationTime: number;
              _id: Id<"guildLiveNotificationConfigs">;
              broadcasterId?: string;
              createdAt: number;
              guildId: Id<"guilds">;
              liveNotificationChannelId?: string;
              liveNotificationMentionMode: "none" | "everyone" | "role";
              liveNotificationRoleId?: string;
              liveNotificationsEnabled: boolean;
              ownerDiscordId?: string;
              ownerUserId?: Id<"users">;
              updatedAt: number;
            }
          | {
              liveNotificationChannelId?: string;
              liveNotificationMentionMode: "none" | "everyone" | "role";
              liveNotificationRoleId?: string;
              liveNotificationsEnabled: boolean;
            };
        discordStatus: "ready" | "unavailable" | "needsChannel" | "needsRole";
        isOwner: boolean;
        ownerKey: string;
        source:
          | {
              status:
                | "needsLink"
                | "unavailable"
                | "configurationUnavailable"
                | "stale"
                | "missingPermission";
            }
          | {
              avatarUrl?: string;
              broadcasterId: string;
              displayName: string;
              login: string;
              status: "ready";
            };
        subscriptionStatus:
          | "disabled"
          | "connecting"
          | "ready"
          | "failed"
          | "providerUnavailable"
          | "revoked";
      }
    >;
  };
  moderationActions: {
    claimDiscord: FunctionReference<
      "action",
      "public",
      {
        messageId: string;
        revision: number;
        scopeId: string;
        secret: string;
        worker: string;
      },
      boolean
    >;
    enforceTwitch: FunctionReference<
      "action",
      "public",
      {
        actionJSON: string;
        authorId: string;
        messageId: string;
        revision: number;
        scopeId: string;
        secret: string;
        worker: string;
      },
      null
    >;
    runtime: FunctionReference<
      "action",
      "public",
      {
        health?: string;
        platform: "discord" | "twitch";
        scopeId: string;
        secret: string;
        worker: string;
      },
      null | {
        authorityUntil: number;
        enforcement: boolean;
        leaseDurationMs: number;
        policyJSON: string;
        revision: number;
      }
    >;
  };
  moderationPolicies: {
    get: FunctionReference<
      "query",
      "public",
      { platform: "discord" | "twitch"; scopeId: string },
      | {
          enforcement: boolean;
          health: string;
          policyJSON: string;
          revision: number;
          status: "ready";
        }
      | { message: string; status: "unavailable" }
    >;
    save: FunctionReference<
      "mutation",
      "public",
      {
        enforcement: boolean;
        expectedRevision: number;
        platform: "discord" | "twitch";
        policyJSON: string;
        scopeId: string;
      },
      number
    >;
  };
  mutations: {
    dashboard: {
      account: {
        onboarding: {
          complete: FunctionReference<
            "mutation",
            "public",
            {},
            {
              onboardingCompletedAt: number | null;
              onboardingProvenance: "pre-rollout" | "post-rollout";
              onboardingVersion: number | null;
            }
          >;
          resolveProvenance: FunctionReference<
            "mutation",
            "public",
            {},
            {
              onboardingCompletedAt: number | null;
              onboardingProvenance: "pre-rollout" | "post-rollout";
              onboardingVersion: number | null;
            }
          >;
        };
      };
      discord: {
        guildConfigs: {
          updateChannels: {
            update: FunctionReference<
              "mutation",
              "public",
              {
                channels: {
                  announcementChannelId?: string | null;
                  logChannelId?: string | null;
                  modLogChannelId?: string | null;
                  updatesChannelId?: string | null;
                  welcomeChannelId?: string | null;
                };
                discordGuildId: string;
              },
              {
                _creationTime: number;
                _id: Id<"guildConfigs">;
                aiEnabled: boolean;
                announcementChannelId?: string;
                commandPrefix?: string;
                createdAt: number;
                guildId: Id<"guilds">;
                logChannelId?: string;
                logLevel?: "none" | "minimal" | "medium" | "maximum";
                loggingEnabled: boolean;
                modLogChannelId?: string;
                moderationEnabled: boolean;
                updatedAt: number;
                updatesChannelId?: string;
                welcomeChannelId?: string;
                welcomeEnabled: boolean;
                welcomeStyle?: {
                  align: "left" | "center";
                  greeting: string;
                  palette: "cyan" | "orchid" | "forest" | "amber";
                  preset: "classic" | "aurora" | "spotlight" | "ribbon";
                };
                welcomeSubtext?: string;
              }
            >;
          };
          updateModules: {
            update: FunctionReference<
              "mutation",
              "public",
              {
                discordGuildId: string;
                modules: {
                  aiEnabled?: boolean;
                  loggingEnabled?: boolean;
                  moderationEnabled?: boolean;
                  welcomeEnabled?: boolean;
                };
              },
              {
                _creationTime: number;
                _id: Id<"guildConfigs">;
                aiEnabled: boolean;
                announcementChannelId?: string;
                commandPrefix?: string;
                createdAt: number;
                guildId: Id<"guilds">;
                logChannelId?: string;
                logLevel?: "none" | "minimal" | "medium" | "maximum";
                loggingEnabled: boolean;
                modLogChannelId?: string;
                moderationEnabled: boolean;
                updatedAt: number;
                updatesChannelId?: string;
                welcomeChannelId?: string;
                welcomeEnabled: boolean;
                welcomeStyle?: {
                  align: "left" | "center";
                  greeting: string;
                  palette: "cyan" | "orchid" | "forest" | "amber";
                  preset: "classic" | "aurora" | "spotlight" | "ribbon";
                };
                welcomeSubtext?: string;
              }
            >;
          };
          updateWorkspaceSection: {
            update: FunctionReference<
              "mutation",
              "public",
              {
                channels: {
                  announcementChannelId?: string | null;
                  logChannelId?: string | null;
                  modLogChannelId?: string | null;
                  updatesChannelId?: string | null;
                  welcomeChannelId?: string | null;
                };
                discordGuildId: string;
                logging?: { level: "none" | "minimal" | "medium" | "maximum" };
                modules: {
                  loggingEnabled?: boolean;
                  moderationEnabled?: boolean;
                  welcomeEnabled?: boolean;
                };
                welcome?: {
                  style?: {
                    align: string;
                    greeting: string;
                    palette: string;
                    preset: string;
                  };
                  subtext?: string | null;
                };
              },
              {
                _creationTime: number;
                _id: Id<"guildConfigs">;
                aiEnabled: boolean;
                announcementChannelId?: string;
                commandPrefix?: string;
                createdAt: number;
                guildId: Id<"guilds">;
                logChannelId?: string;
                logLevel?: "none" | "minimal" | "medium" | "maximum";
                loggingEnabled: boolean;
                modLogChannelId?: string;
                moderationEnabled: boolean;
                updatedAt: number;
                updatesChannelId?: string;
                welcomeChannelId?: string;
                welcomeEnabled: boolean;
                welcomeStyle?: {
                  align: "left" | "center";
                  greeting: string;
                  palette: "cyan" | "orchid" | "forest" | "amber";
                  preset: "classic" | "aurora" | "spotlight" | "ribbon";
                };
                welcomeSubtext?: string;
              }
            >;
          };
        };
        guilds: {
          markOpened: {
            markOpened: FunctionReference<
              "mutation",
              "public",
              { guildId: Id<"guilds"> },
              null
            >;
          };
        };
        guildSupportConfigs: {
          update: {
            update: FunctionReference<
              "mutation",
              "public",
              {
                discordGuildId: string;
                enabled: boolean;
                escalationPolicy: "none" | "jcn-product-only";
                staffRoleIds: Array<string>;
                targetId?: string | null;
                targetType: "channel" | "thread" | "forum";
                transcriptPolicy: "metadata-only" | "explicit-messages";
              },
              {
                enabled: boolean;
                escalationPolicy: "none" | "jcn-product-only";
                staffRoleIds: Array<string>;
                supportConfigId: Id<"guildSupportConfigs">;
                targetId?: string;
                targetType: "channel" | "thread" | "forum";
                transcriptPolicy: "metadata-only" | "explicit-messages";
                updatedAt: number;
              }
            >;
          };
        };
      };
    };
  };
  premiumActions: {
    cancelCheckout: FunctionReference<
      "action",
      "public",
      { discordGuildId: string; sessionId: string },
      "expired" | "complete"
    >;
    checkout: FunctionReference<
      "action",
      "public",
      {
        announce: boolean;
        discordGuildId: string;
        displayRole: boolean;
        priceId?: string;
        resumeSessionId?: string;
      },
      {
        clientSecret: string | null;
        expiresAt: number;
        hostedUrl: string | null;
        offer: {
          currency: string;
          email: string;
          guildName: string;
          interval: "day" | "week" | "month" | "year";
          intervalCount: number;
          name: string;
          unitAmount: number;
        };
        sessionId: string;
      }
    >;
    checkoutStatus: FunctionReference<
      "action",
      "public",
      { discordGuildId: string; sessionId: string },
      { guildName: string; paymentStatus: string; status: string }
    >;
    portal: FunctionReference<
      "action",
      "public",
      {
        returnOrigin?: string;
        returnPath?:
          | "/billing"
          | "/billing/payment-details"
          | "/billing/subscriptions"
          | "/billing/invoices";
      },
      string
    >;
    setCommunityConsent: FunctionReference<
      "action",
      "public",
      { discordGuildId: string; publishIdentity: boolean },
      null
    >;
  };
  premiumPurchases: {
    preferences: FunctionReference<
      "mutation",
      "public",
      {
        activationId: Id<"paidCommunityActivations">;
        announce: boolean;
        displayRole: boolean;
      },
      null
    >;
    view: FunctionReference<
      "query",
      "public",
      { discordGuildId?: string; includeOffers?: boolean },
      {
        canManageOwnBilling: boolean;
        communityPublishIdentity: boolean | null;
        configured: boolean;
        guildPremium: null | {
          canPurchase: boolean;
          capabilities: Array<string>;
          iconUrl?: string;
          name: string;
          state: "active" | "trial" | "grace" | "expired" | "revoked";
          validUntil: number;
        };
        offers: Array<{
          currency: string;
          interval: "day" | "week" | "month" | "year";
          intervalCount: number;
          name: string;
          priceId: string;
          unitAmount: number;
        }>;
        pendingCheckout: null | {
          announce: boolean;
          displayRole: boolean;
          priceId?: string;
          sessionId?: string;
        };
        subscriptions: Array<{
          active: boolean;
          announce: boolean;
          displayRole: boolean;
          id: Id<"paidCommunityActivations">;
          testMode: boolean;
        }>;
      }
    >;
  };
  queries: {
    dashboard: {
      account: {
        currentUser: {
          get: FunctionReference<
            "query",
            "public",
            {},
            {
              _creationTime: number;
              _id: Id<"users">;
              clerkUserId: string;
              createdAt: number;
              displayName?: string | null;
              email: string;
              imageUrl?: string | null;
              onboardingCompletedAt?: number;
              onboardingProvenance?: "pre-rollout" | "post-rollout";
              onboardingVersion?: number;
              role: "user" | "staff" | "admin" | "superadmin";
              status?: "active" | "disabled";
              updatedAt: number;
            } | null
          >;
        };
        discordIdentity: {
          get: FunctionReference<
            "query",
            "public",
            {},
            {
              _creationTime: number;
              _id: Id<"linkedAccounts">;
              accessTokenSecretId?: string;
              avatarUrl?: string;
              createdAt: number;
              displayName?: string;
              expiresAt?: number;
              externalProvider?: string;
              provider: "discord" | "kick" | "twitch" | "github";
              providerAccountId: string;
              refreshTokenSecretId?: string;
              scopes: Array<string>;
              songRequestsEnabled?: boolean;
              updatedAt: number;
              userId: Id<"users">;
              username?: string;
            } | null
          >;
        };
        linkedAccounts: {
          listForCurrentUser: FunctionReference<
            "query",
            "public",
            {},
            Array<{
              _creationTime: number;
              _id: Id<"linkedAccounts">;
              accessTokenSecretId?: string;
              avatarUrl?: string;
              createdAt: number;
              displayName?: string;
              expiresAt?: number;
              externalProvider?: string;
              provider: "discord" | "kick" | "twitch" | "github";
              providerAccountId: string;
              refreshTokenSecretId?: string;
              scopes: Array<string>;
              songRequestsEnabled?: boolean;
              updatedAt: number;
              userId: Id<"users">;
              username?: string;
            }>
          >;
        };
        onboarding: {
          get: FunctionReference<
            "query",
            "public",
            {},
            | { status: "accountSyncPending" }
            | {
                account: {
                  displayName: string | null;
                  imageUrl: string | null;
                  onboardingCompletedAt: number | null;
                  onboardingProvenance: "pre-rollout" | "post-rollout" | null;
                  onboardingVersion: number | null;
                };
                discordIdentity: {
                  avatarUrl: string | null;
                  displayName: string | null;
                  username: string | null;
                } | null;
                status: "ready";
              }
          >;
        };
      };
      discord: {
        guildConfigs: {
          byGuildId: {
            get: FunctionReference<
              "query",
              "public",
              { guildId: Id<"guilds"> },
              {
                _creationTime: number;
                _id: Id<"guildConfigs">;
                aiEnabled: boolean;
                announcementChannelId?: string;
                commandPrefix?: string;
                createdAt: number;
                guildId: Id<"guilds">;
                logChannelId?: string;
                logLevel?: "none" | "minimal" | "medium" | "maximum";
                loggingEnabled: boolean;
                modLogChannelId?: string;
                moderationEnabled: boolean;
                updatedAt: number;
                updatesChannelId?: string;
                welcomeChannelId?: string;
                welcomeEnabled: boolean;
                welcomeStyle?: {
                  align: "left" | "center";
                  greeting: string;
                  palette: "cyan" | "orchid" | "forest" | "amber";
                  preset: "classic" | "aurora" | "spotlight" | "ribbon";
                };
                welcomeSubtext?: string;
              } | null
            >;
          };
        };
        guilds: {
          auditEvents: {
            list: FunctionReference<
              "query",
              "public",
              {
                discordGuildId: string;
                limit?: 5;
                source?: "dashboard" | "discord-audit-log" | "bot-action";
              },
              | { status: "notFound" }
              | { status: "forbidden" }
              | {
                  events: Array<{
                    actorDiscordUserId?: string;
                    actorDisplayName?: string;
                    auditEventId: Id<"guildAuditEvents">;
                    details: Array<string>;
                    eventType: string;
                    externalId?: string;
                    occurredAt: number;
                    source: "dashboard" | "discord-audit-log" | "bot-action";
                    summary: string;
                    targetDiscordId?: string;
                    targetType?: string;
                  }>;
                  status: "ready";
                  syncState: {
                    lastSyncError?: string;
                    lastSyncStatus:
                      | "ready"
                      | "pendingBotSync"
                      | "discordBotTokenUnavailable"
                      | "discordApiUnavailable";
                    lastSyncedAt?: number;
                    newestDiscordAuditLogId?: string;
                    newestOccurredAt?: number;
                    syncStateId: Id<"guildAuditLogSyncStates">;
                    updatedAt: number;
                  } | null;
                }
            >;
          };
          byDiscordId: {
            get: FunctionReference<
              "query",
              "public",
              { discordGuildId: string },
              {
                _creationTime: number;
                _id: Id<"guilds">;
                botInstallationVerifiedAt?: number;
                botJoinedAt?: number;
                botLeftAt?: number;
                cleanedUpForLeftAt?: number;
                createdAt: number;
                description?: string;
                discordGuildId: string;
                iconHash?: string;
                iconUrl?: string;
                lastOpenedAt?: number;
                lastSyncedAt?: number;
                memberCount?: number;
                name: string;
                ownerDiscordId?: string;
                pendingCleanupAt?: number;
                presenceCount?: number;
                readyShardCount?: number;
                readyShardId?: number;
                readyShardKey?: string;
                staffMetricsTracked?: boolean;
                updatedAt: number;
              } | null
            >;
          };
          directory: {
            list: FunctionReference<
              "query",
              "public",
              {},
              {
                clerkUserId: string | null;
                completeUntil?: number;
                guilds: Array<{
                  discordGuildId: string;
                  iconUrl?: string;
                  lastOpenedAt?: number;
                  memberCount?: number;
                  name: string;
                  verified: boolean;
                  verifiedAt?: number;
                }>;
                status:
                  | "ready"
                  | "pending"
                  | "expired"
                  | "unavailable"
                  | "missingDiscord";
              }
            >;
          };
          manageable: {
            list: FunctionReference<
              "query",
              "public",
              {},
              Array<{
                botInstallationVerifiedAt?: number;
                botJoinedAt?: number;
                description?: string;
                discordGuildId: string;
                guildId: Id<"guilds">;
                iconHash?: string;
                iconUrl?: string;
                isOwner?: boolean;
                lastOpenedAt?: number;
                lastSyncedAt?: number;
                memberCount?: number;
                name: string;
                permissions?: string;
                presenceCount?: number;
              }>
            >;
          };
          moderationActions: {
            list: FunctionReference<
              "query",
              "public",
              { discordGuildId: string },
              | { status: "notFound" }
              | { status: "forbidden" }
              | {
                  actions: Array<{
                    actionType: "ban" | "kick";
                    actorDiscordUserId: string;
                    failureCode?: string;
                    moderationActionId: Id<"discordModerationActions">;
                    occurredAt: number;
                    reason?: string;
                    result: "success" | "failed" | "denied";
                    targetDiscordUserId: string;
                  }>;
                  status: "ready";
                }
            >;
          };
          overview: {
            get: FunctionReference<
              "query",
              "public",
              { discordGuildId: string },
              | { status: "notFound" }
              | { status: "forbidden" }
              | {
                  gatewayConfirmed: boolean;
                  overview: {
                    botInstallationVerifiedAt?: number;
                    botJoinedAt?: number;
                    botLeftAt?: number;
                    description?: string;
                    discordGuildId: string;
                    guildConfig: {
                      aiEnabled: boolean;
                      announcementChannelId?: string;
                      commandPrefix?: string;
                      guildConfigId: Id<"guildConfigs">;
                      guildId: Id<"guilds">;
                      logChannelId?: string;
                      logLevel?: "none" | "minimal" | "medium" | "maximum";
                      loggingEnabled: boolean;
                      modLogChannelId?: string;
                      moderationEnabled: boolean;
                      updatedAt: number;
                      updatesChannelId?: string;
                      welcomeChannelId?: string;
                      welcomeEnabled: boolean;
                      welcomeStyle?: {
                        align: "left" | "center";
                        greeting: string;
                        palette: "cyan" | "orchid" | "forest" | "amber";
                        preset: "classic" | "aurora" | "spotlight" | "ribbon";
                      };
                      welcomeSubtext?: string;
                    } | null;
                    guildId: Id<"guilds">;
                    iconHash?: string;
                    iconUrl?: string;
                    lastOpenedAt?: number;
                    lastSyncedAt?: number;
                    memberCount?: number;
                    membership: {
                      canManage: boolean;
                      discordUserId: string;
                      guildId: Id<"guilds">;
                      isOwner?: boolean;
                      lastSyncedAt?: number;
                      managementVerificationSource?:
                        "discord-bot" | "discord-oauth" | "manual";
                      managementVerifiedAt?: number;
                      membershipId: Id<"discordGuildMemberships">;
                      permissions?: string;
                      userId?: Id<"users">;
                    };
                    name: string;
                    pendingCleanupAt?: number;
                    presenceCount?: number;
                    welcomeCardStudioAvailable: boolean;
                  };
                  status: "botLeft";
                }
              | {
                  overview: {
                    botInstallationVerifiedAt?: number;
                    botJoinedAt?: number;
                    botLeftAt?: number;
                    description?: string;
                    discordGuildId: string;
                    guildConfig: {
                      aiEnabled: boolean;
                      announcementChannelId?: string;
                      commandPrefix?: string;
                      guildConfigId: Id<"guildConfigs">;
                      guildId: Id<"guilds">;
                      logChannelId?: string;
                      logLevel?: "none" | "minimal" | "medium" | "maximum";
                      loggingEnabled: boolean;
                      modLogChannelId?: string;
                      moderationEnabled: boolean;
                      updatedAt: number;
                      updatesChannelId?: string;
                      welcomeChannelId?: string;
                      welcomeEnabled: boolean;
                      welcomeStyle?: {
                        align: "left" | "center";
                        greeting: string;
                        palette: "cyan" | "orchid" | "forest" | "amber";
                        preset: "classic" | "aurora" | "spotlight" | "ribbon";
                      };
                      welcomeSubtext?: string;
                    } | null;
                    guildId: Id<"guilds">;
                    iconHash?: string;
                    iconUrl?: string;
                    lastOpenedAt?: number;
                    lastSyncedAt?: number;
                    memberCount?: number;
                    membership: {
                      canManage: boolean;
                      discordUserId: string;
                      guildId: Id<"guilds">;
                      isOwner?: boolean;
                      lastSyncedAt?: number;
                      managementVerificationSource?:
                        "discord-bot" | "discord-oauth" | "manual";
                      managementVerifiedAt?: number;
                      membershipId: Id<"discordGuildMemberships">;
                      permissions?: string;
                      userId?: Id<"users">;
                    };
                    name: string;
                    pendingCleanupAt?: number;
                    presenceCount?: number;
                    welcomeCardStudioAvailable: boolean;
                  };
                  status: "ready";
                }
            >;
          };
          support: {
            get: FunctionReference<
              "query",
              "public",
              { discordGuildId: string },
              | { status: "notFound" }
              | { status: "forbidden" }
              | {
                  config: null | {
                    enabled: boolean;
                    escalationPolicy: "none" | "jcn-product-only";
                    staffRoleIds: Array<string>;
                    supportConfigId: Id<"guildSupportConfigs">;
                    targetId?: string;
                    targetType: "channel" | "thread" | "forum";
                    transcriptPolicy: "metadata-only" | "explicit-messages";
                    updatedAt: number;
                  };
                  status: "ready";
                  tickets: Array<{
                    createdAt: number;
                    escalationPolicy: "none" | "jcn-product-only";
                    lastActivityAt: number;
                    latestMessage?: string;
                    openCount: number;
                    requesterDiscordUserId: string;
                    status:
                      | "open"
                      | "waiting-on-requester"
                      | "waiting-on-staff"
                      | "resolved"
                      | "closed";
                    ticketId: Id<"supportTickets">;
                    transcriptPolicy: "metadata-only" | "explicit-messages";
                  }>;
                }
            >;
          };
          systemLogs: {
            list: FunctionReference<
              "query",
              "public",
              { discordGuildId: string },
              | { status: "notFound" }
              | { status: "forbidden" }
              | {
                  logs: Array<{
                    createdAt: number;
                    level: "debug" | "info" | "warn" | "error";
                    logId: Id<"errorLogs">;
                    message: string;
                    source:
                      | "dashboard"
                      | "discord-bot"
                      | "kick-bot"
                      | "ws-relay"
                      | "backend";
                  }>;
                  status: "ready";
                }
            >;
          };
        };
        install: {
          context: {
            getInstallSessionStatus: FunctionReference<
              "query",
              "public",
              { installSessionId: Id<"discordGuildInstallSessions"> },
              | { status: "missingUser" }
              | { status: "missingDiscordIdentity" }
              | { status: "notFound" }
              | { status: "forbidden" }
              | {
                  session: {
                    completedAt?: number;
                    discordGuildId: string;
                    expiresAt: number;
                    installSessionId: Id<"discordGuildInstallSessions">;
                    selectedUpdatesChannelId?: string;
                    status: "pending" | "bot_joined" | "configured" | "expired";
                  };
                  status: "ready";
                }
            >;
          };
        };
        runtimeIncidents: {
          access: {
            get: FunctionReference<
              "query",
              "public",
              {},
              | { status: "forbidden" }
              | { status: "disabled" }
              | { status: "ready" }
            >;
          };
          list: {
            list: FunctionReference<
              "query",
              "public",
              {
                discordGuildId?: string;
                guildId?: Id<"guilds">;
                lastSeenAtFrom?: number;
                lastSeenAtTo?: number;
                limit?: number;
                serviceArea?:
                  | "startup"
                  | "gateway"
                  | "command"
                  | "configuration"
                  | "permission"
                  | "backend"
                  | "transport"
                  | "welcome"
                  | "moderation"
                  | "logging"
                  | "unknown";
                severity?: "info" | "warn" | "error" | "critical";
              },
              | { status: "forbidden" }
              | { status: "disabled" }
              | {
                  incidents: Array<{
                    commandName?: string;
                    discordGuildId?: string;
                    eventName?: string;
                    fingerprint: string;
                    firstSeenAt: number;
                    guildId?: Id<"guilds">;
                    id: Id<"discordBotRuntimeErrors">;
                    lastSeenAt: number;
                    message: string;
                    metadata?:
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                            >
                        >;
                    occurrenceCount: number;
                    operation?: string;
                    serviceArea:
                      | "startup"
                      | "gateway"
                      | "command"
                      | "configuration"
                      | "permission"
                      | "backend"
                      | "transport"
                      | "welcome"
                      | "moderation"
                      | "logging"
                      | "unknown";
                    severity: "info" | "warn" | "error" | "critical";
                  }>;
                  status: "ready";
                }
            >;
          };
        };
      };
      staff: {
        access: {
          get: FunctionReference<
            "query",
            "public",
            {},
            { status: "forbidden" | "ready" }
          >;
          overview: FunctionReference<
            "query",
            "public",
            {},
            | { status: "forbidden" }
            | {
                activity: Array<{
                  discordGuildId: string;
                  eventType: string;
                  guildName: string;
                  id: string;
                  occurredAt: number;
                  summary: string;
                }>;
                metrics: { guildCount: number; userCount: number };
                status: "ready";
              }
          >;
        };
        guilds: {
          list: FunctionReference<
            "query",
            "public",
            {
              paginationOpts: {
                cursor: string | null;
                endCursor?: string | null;
                id?: number;
                maximumBytesRead?: number;
                maximumRowsRead?: number;
                numItems: number;
              };
            },
            {
              continueCursor: string;
              isDone: boolean;
              page: Array<{
                discordGuildId: string;
                installedAt?: number;
                lastSyncedAt?: number;
                memberCount?: number;
                name: string;
              }>;
              pageStatus?: "SplitRecommended" | "SplitRequired" | null;
              splitCursor?: string | null;
            }
          >;
        };
      };
      supportTickets: {
        listJcn: {
          list: FunctionReference<
            "query",
            "public",
            {},
            | { status: "forbidden" }
            | {
                status: "ready";
                tickets: Array<{
                  createdAt: number;
                  escalationPolicy: "none" | "jcn-product-only";
                  lastActivityAt: number;
                  latestMessage?: string;
                  openCount: number;
                  requesterDiscordUserId: string;
                  status:
                    | "open"
                    | "waiting-on-requester"
                    | "waiting-on-staff"
                    | "resolved"
                    | "closed";
                  ticketId: Id<"supportTickets">;
                }>;
              }
          >;
        };
      };
      twitch: {
        connection: {
          get: FunctionReference<
            "query",
            "public",
            {},
            null | {
              avatarUrl?: string;
              clerkUserId: string;
              displayName?: string;
              hasBootstrapPermission: boolean;
              providerAccountId: string;
              songRequestsEnabled?: boolean;
              syncedAt: number;
              username?: string;
            }
          >;
        };
      };
    };
  };
  releaseHealth: {
    read: FunctionReference<
      "query",
      "public",
      {},
      { healthy: boolean; sha: string | null }
    >;
  };
  twitchChat: {
    status: FunctionReference<
      "query",
      "public",
      { broadcasterId?: string },
      {
        activated: boolean;
        authorization: string;
        chat:
          | "disabled"
          | "connecting"
          | "ready"
          | "failed"
          | "providerUnavailable"
          | "revoked"
          | "notConnected";
        checkedAt?: number;
        clerkUserId: string;
        lastVerifiedAt?: number;
      }
    >;
    workerChanges: FunctionReference<
      "query",
      "public",
      { proof: ArrayBuffer },
      { pending: boolean; revision: number }
    >;
  };
  twitchChatActions: {
    reportReadiness: FunctionReference<
      "action",
      "public",
      { botId: string; clientId: string; secret: string },
      null
    >;
    retry: FunctionReference<"action", "public", {}, string>;
  };
  twitchConsentActions: {
    begin: FunctionReference<"action", "public", {}, string>;
    finish: FunctionReference<
      "action",
      "public",
      { code: string; state: string },
      null
    >;
  };
  twitchEventSub: {
    settings: FunctionReference<
      "query",
      "public",
      {},
      {
        configs: Array<{
          enabled: boolean;
          key: string;
          template?: string;
          updatedAt?: number;
        }>;
        subscriptions: Array<{
          failure?: string;
          key: string;
          status:
            | "disabled"
            | "connecting"
            | "ready"
            | "failed"
            | "providerUnavailable"
            | "revoked";
        }>;
      }
    >;
  };
  twitchEventSubActions: {
    beginDispatch: FunctionReference<
      "action",
      "public",
      { attempt: string; messageId: string; secret: string },
      boolean
    >;
    finishDispatch: FunctionReference<
      "action",
      "public",
      { attempt: string; messageId: string; secret: string; sent: boolean },
      null
    >;
    pendingEvents: FunctionReference<
      "action",
      "public",
      { cursor?: string; secret: string },
      {
        cursor: string | null;
        events: Array<{
          broadcasterId: string;
          eventJson: string;
          key: string;
          messageId: string;
        }>;
      }
    >;
    reserveEvent: FunctionReference<
      "action",
      "public",
      {
        broadcasterId: string;
        eventJson?: string;
        key: string;
        messageId: string;
        secret: string;
      },
      { kind: "pending"; template?: string } | { kind: "ignored" | "terminal" }
    >;
    updateAnnouncement: FunctionReference<
      "action",
      "public",
      {
        enabled: boolean;
        key: string;
        retry?: boolean;
        template?: string | null;
      },
      number
    >;
    webhookState: FunctionReference<
      "action",
      "public",
      {
        broadcasterId?: string;
        key?: string;
        reason?: string;
        revoked: boolean;
        secret: string;
        subscriptionId: string;
      },
      null
    >;
  };
  twitchMusic: {
    setEnabled: FunctionReference<
      "mutation",
      "public",
      { broadcasterId: string; enabled: boolean },
      null
    >;
    workerEnabled: FunctionReference<
      "query",
      "public",
      { broadcasterId: string; nonce: string; proof: ArrayBuffer },
      boolean
    >;
  };
  twitchMusicActions: {
    accessToken: FunctionReference<
      "action",
      "public",
      { broadcasterId: string; secret: string },
      string | null
    >;
  };
  twitchTimerActions: {
    begin: FunctionReference<
      "action",
      "public",
      {
        executionId: string;
        id: Id<"twitchTimerGroups">;
        secret: string;
        streamId: string;
      },
      boolean
    >;
    claim: FunctionReference<
      "action",
      "public",
      {
        id: Id<"twitchTimerGroups">;
        revision: number;
        secret: string;
        streamId: string;
      },
      null | { executionId: string; expiresAt: number; message: string }
    >;
    diagnose: FunctionReference<
      "action",
      "public",
      {
        id: Id<"twitchTimerGroups">;
        revision: number;
        secret: string;
        state:
          | "ready"
          | "waitingForStream"
          | "waitingForActivity"
          | "intervalPending"
          | "rateLimited"
          | "queueBusy"
          | "queueExpired"
          | "providerUnavailable"
          | "authorizationRevoked"
          | "failed"
          | "uncertain";
      },
      null
    >;
    page: FunctionReference<
      "action",
      "public",
      { cursor?: string; secret: string; since?: number; until?: number },
      {
        cursor: string | null;
        groups: Array<{
          broadcasterId: string;
          cursor: number;
          enabled: boolean;
          id: Id<"twitchTimerGroups">;
          intervalMinutes: number;
          lastAttemptAt?: number;
          lastSentAt?: number;
          messages: Array<string>;
          minimumMessages: number;
          name: string;
          revision: number;
          sessionLive?: boolean;
          sessionStartedAt?: number;
          streamId?: string;
        }>;
        startedAt: number;
      }
    >;
    session: FunctionReference<
      "action",
      "public",
      {
        broadcasterId: string;
        eventAt?: number;
        observedAt: number;
        secret: string;
        startedAt?: number;
        streamId?: string;
      },
      boolean
    >;
    settle: FunctionReference<
      "action",
      "public",
      {
        definite?: boolean;
        executionId: string;
        id: Id<"twitchTimerGroups">;
        secret: string;
        sent: boolean;
        state?:
          | "ready"
          | "waitingForStream"
          | "waitingForActivity"
          | "intervalPending"
          | "rateLimited"
          | "queueBusy"
          | "queueExpired"
          | "providerUnavailable"
          | "authorizationRevoked"
          | "failed"
          | "uncertain";
      },
      number | null
    >;
  };
  twitchTimers: {
    list: FunctionReference<
      "query",
      "public",
      {},
      {
        connected: boolean;
        draftScope: { broadcasterId: string; userId: Id<"users"> } | null;
        entitlement: {
          expiresAt: number | null;
          limit: number;
          source: "free" | "testGrant";
        };
        groups: Array<{
          broadcasterChanged: boolean;
          cursor: number;
          diagnostic?:
            | "ready"
            | "waitingForStream"
            | "waitingForActivity"
            | "intervalPending"
            | "rateLimited"
            | "queueBusy"
            | "queueExpired"
            | "providerUnavailable"
            | "authorizationRevoked"
            | "failed"
            | "uncertain";
          diagnosticAt?: number;
          enabled: boolean;
          id: Id<"twitchTimerGroups">;
          intervalMinutes: number;
          lastAttemptAt?: number;
          lastSentAt?: number;
          locked: boolean;
          messages: Array<string>;
          minimumMessages: number;
          name: string;
          revision: number;
          sessionLive?: boolean;
        }>;
      }
    >;
    remove: FunctionReference<
      "mutation",
      "public",
      { id: Id<"twitchTimerGroups"> },
      null
    >;
    save: FunctionReference<
      "mutation",
      "public",
      {
        enabled: boolean;
        id?: Id<"twitchTimerGroups">;
        intervalMinutes: number;
        messages: Array<string>;
        minimumMessages: number;
        name: string;
        revision?: number;
      },
      Id<"twitchTimerGroups">
    >;
  };
};

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: {
  accountBilling: {
    pricePage: FunctionReference<
      "query",
      "internal",
      {
        paginationOpts: {
          cursor: string | null;
          endCursor?: string | null;
          id?: number;
          maximumBytesRead?: number;
          maximumRowsRead?: number;
          numItems: number;
        };
      },
      { next: string | null; priceIds: Array<string> }
    >;
  };
  billingCatalogue: {
    authority: FunctionReference<
      "query",
      "internal",
      { write: boolean },
      { clerkUserId: string; sessionId: string }
    >;
    claim: FunctionReference<
      "mutation",
      "internal",
      { accountId: string; key: string; request: string; worker: string },
      "first" | "retry" | { result: string } | { rejection: string }
    >;
    complete: FunctionReference<
      "mutation",
      "internal",
      {
        key: string;
        outcome:
          | {
              mapping?: { priceId: string; productId: string };
              product?: { active: boolean; id: string; name: string };
              result: string;
              sale?: {
                priceId: string;
                productId: string;
                terms: {
                  currency: string;
                  interval: "day" | "week" | "month" | "year";
                  intervalCount: number;
                  name: string;
                  unitAmount: number;
                } | null;
              };
            }
          | { rejection: string };
        worker: string;
      },
      null | string
    >;
    mappings: FunctionReference<
      "query",
      "internal",
      { priceIds: Array<string>; productId: string },
      Array<{ priceId: string; productId: string; published: boolean }>
    >;
    rejectUnclaimed: FunctionReference<
      "mutation",
      "internal",
      { accountId: string; key: string; rejection: string; request: string },
      boolean
    >;
    startDispatch: FunctionReference<
      "mutation",
      "internal",
      { accountId: string; key: string; worker: string },
      null
    >;
  };
  communityActions: {
    publishLinkedRoles: FunctionReference<
      "action",
      "internal",
      {
        attempt?: number;
        refresh?: { id: Id<"discordGuildRefreshes">; revision: number };
        userId: Id<"users">;
      },
      null
    >;
  };
  communityRecognition: {
    claim: FunctionReference<
      "mutation",
      "internal",
      { attempt: string },
      {
        discordUserId: string;
        id: Id<"communityAnnouncementOutbox">;
        key: string;
        name: string;
        purchaserKind: "owner" | "administrator";
      } | null
    >;
    investigation: FunctionReference<
      "query",
      "internal",
      { id: Id<"communityAnnouncementOutbox"> },
      { _id: Id<"communityAnnouncementOutbox">; key: string } | null
    >;
    investigations: FunctionReference<
      "query",
      "internal",
      { cursor?: string },
      {
        count: number;
        entries: Array<{
          id: Id<"communityAnnouncementOutbox">;
          updatedAt: number;
        }>;
        nextCursor: string | null;
      }
    >;
    reconciled: FunctionReference<
      "mutation",
      "internal",
      { id: Id<"communityAnnouncementOutbox">; messageId?: string },
      null
    >;
    recover: FunctionReference<"mutation", "internal", {}, null>;
    settle: FunctionReference<
      "mutation",
      "internal",
      {
        attempt: string;
        id: Id<"communityAnnouncementOutbox">;
        messageId?: string;
      },
      null
    >;
    uncertain: FunctionReference<
      "query",
      "internal",
      {},
      Array<{
        _creationTime: number;
        _id: Id<"communityAnnouncementOutbox">;
        activationId: Id<"paidCommunityActivations">;
        attempt?: string;
        key: string;
        messageId?: string;
        state:
          | "pending"
          | "waiting"
          | "sending"
          | "sent"
          | "uncertain"
          | "investigation"
          | "suppressed";
        updatedAt: number;
      }>
    >;
    wakeWaiting: FunctionReference<
      "mutation",
      "internal",
      { cursor?: string; guildId: Id<"guilds"> },
      null
    >;
  };
  communityRoles: {
    account: FunctionReference<
      "query",
      "internal",
      { userId?: Id<"users"> },
      {
        discord: {
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        };
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        };
      }
    >;
    bootstrap: FunctionReference<
      "mutation",
      "internal",
      { cursor?: string },
      null
    >;
    claim: FunctionReference<
      "mutation",
      "internal",
      { worker: string },
      Array<{
        discordUserId: string;
        id: Id<"communityRoleJobs">;
        leaseUntil: number;
        revision: number;
      }>
    >;
    continueGuildRefresh: FunctionReference<
      "mutation",
      "internal",
      { id: Id<"discordGuildRefreshes">; revision: number },
      null
    >;
    dispatch: FunctionReference<
      "mutation",
      "internal",
      {
        jobs: Array<{ id: Id<"communityRoleJobs">; revision: number }>;
        worker: string;
      },
      Array<{
        discordUserId: string;
        eligibility: {
          communityManager:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          communityOwner:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          creatorPro:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          discordBotUser:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          member:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          personalPremium:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          premiumCommunityManager:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          premiumCommunityOwner:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          premiumSupporter:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
          twitchBotUser:
            "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        };
        id: Id<"communityRoleJobs">;
        leaseUntil: number;
        revision: number;
      }>
    >;
    eligibility: FunctionReference<
      "query",
      "internal",
      { discordUserId: string },
      {
        communityManager:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        communityOwner:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        creatorPro:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        discordBotUser:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        member:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        personalPremium:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumCommunityManager:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumCommunityOwner:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumSupporter:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        twitchBotUser:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
      }
    >;
    enqueue: FunctionReference<
      "mutation",
      "internal",
      {
        cursor?: string;
        discordUserId?: string;
        guildId?: string;
        transition?: "join" | "leave";
        transitionAt?: number;
      },
      null
    >;
    forDiscord: FunctionReference<
      "query",
      "internal",
      { discordUserId: string },
      {
        discord: {
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        };
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        };
      } | null
    >;
    publication: FunctionReference<
      "query",
      "internal",
      {
        connectionRevision: number;
        discordUserId: string;
        ticket?: { id: Id<"discordGuildRefreshes">; revision: number };
        userId: Id<"users">;
      },
      {
        communityManager:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        communityOwner:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        creatorPro:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        discordBotUser:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        member:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        personalPremium:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumCommunityManager:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumCommunityOwner:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        premiumSupporter:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
        twitchBotUser:
          "eligible" | "notEligible" | "verificationNeeded" | "unavailable";
      } | null
    >;
    refreshGuilds: FunctionReference<
      "mutation",
      "internal",
      {
        discordUserId: string;
        guilds: Array<{ id: string; owner?: boolean; permissions?: string }>;
        observedAt: number;
        reconciliation?: boolean;
        userId: Id<"users">;
      },
      | { state: "superseded" }
      | {
          observedAt: number;
          state: "pending" | "complete" | "failed" | "expired";
          ticket: { id: Id<"discordGuildRefreshes">; revision: number };
        }
    >;
    refreshStatus: FunctionReference<
      "query",
      "internal",
      {
        discordUserId: string;
        ticket?: { id: Id<"discordGuildRefreshes">; revision: number };
        userId: Id<"users">;
      },
      | { state: "superseded" }
      | {
          observedAt: number;
          state: "pending" | "complete" | "failed" | "expired";
          ticket: { id: Id<"discordGuildRefreshes">; revision: number };
        }
      | null
    >;
    settle: FunctionReference<
      "mutation",
      "internal",
      {
        id: Id<"communityRoleJobs">;
        revision: number;
        success: boolean;
        worker: string;
      },
      null
    >;
    validateRoleJob: FunctionReference<
      "query",
      "internal",
      { id: Id<"communityRoleJobs">; revision: number; worker: string },
      boolean
    >;
  };
  communityRoleTesting: {
    expire: FunctionReference<
      "mutation",
      "internal",
      { id: Id<"communityRoleTestGrants"> },
      null
    >;
  };
  discordApplicationWebhooks: {
    receive: FunctionReference<
      "action",
      "internal",
      { body: string; signature: string; timestamp: string },
      boolean
    >;
  };
  discordConnections: {
    begin: FunctionReference<
      "mutation",
      "internal",
      {
        discordUserId: string;
        purpose: "install" | "roles";
        stateHash: string;
        userId: Id<"users">;
      },
      null
    >;
    connectClerk: FunctionReference<
      "mutation",
      "internal",
      { discordUserId: string; expiresAt: number; userId: Id<"users"> },
      null
    >;
    connection: FunctionReference<
      "query",
      "internal",
      { userId: Id<"users"> },
      {
        _creationTime: number;
        _id: Id<"discordRoleConnections">;
        authorizedAt?: number;
        discordUserId: string;
        encryptedTokens: string;
        expiresAt: number;
        leaseUntil?: number;
        publishedMetadata?: string;
        revision: number;
        revokedAt?: number;
        tokenSource?: "clerk";
        updatedAt: number;
        userId: Id<"users">;
      } | null
    >;
    consume: FunctionReference<
      "mutation",
      "internal",
      { stateHash: string; userId: Id<"users"> },
      string
    >;
    grantForDiscord: FunctionReference<
      "mutation",
      "internal",
      { authorized: boolean; discordUserId: string; evidenceAt?: number },
      null
    >;
    installation: FunctionReference<
      "mutation",
      "internal",
      {
        discordUserId: string;
        eventKey: string;
        evidenceAt: number;
        state: "active" | "uncertain" | "revoked";
      },
      null
    >;
    lease: FunctionReference<
      "mutation",
      "internal",
      { expectedRevision?: number; userId: Id<"users"> },
      {
        _creationTime: number;
        _id: Id<"discordRoleConnections">;
        authorizedAt?: number;
        discordUserId: string;
        encryptedTokens: string;
        expiresAt: number;
        leaseUntil?: number;
        publishedMetadata?: string;
        revision: number;
        revokedAt?: number;
        tokenSource?: "clerk";
        updatedAt: number;
        userId: Id<"users">;
      } | null
    >;
    markPending: FunctionReference<
      "mutation",
      "internal",
      { userId: Id<"users"> },
      null
    >;
    published: FunctionReference<
      "mutation",
      "internal",
      {
        expectedRevision: number;
        metadata: string;
        ticket?: { id: Id<"discordGuildRefreshes">; revision: number };
        userId: Id<"users">;
      },
      null
    >;
    reconcile: FunctionReference<
      "mutation",
      "internal",
      { cursor?: string; rollout?: boolean },
      null
    >;
    release: FunctionReference<
      "mutation",
      "internal",
      { revision: number; userId: Id<"users"> },
      null
    >;
    revoke: FunctionReference<
      "mutation",
      "internal",
      { expectedRevision?: number; userId: Id<"users"> },
      null
    >;
    storeTokens: FunctionReference<
      "mutation",
      "internal",
      {
        discordUserId: string;
        encryptedTokens: string;
        expectedRevision?: number;
        expiresAt: number;
        userId: Id<"users">;
      },
      null
    >;
  };
  liveNotificationActions: {
    begin: FunctionReference<
      "action",
      "internal",
      {
        claim: string;
        configUpdatedAt: number;
        deliveryId: Id<"twitchLiveDeliveries">;
      },
      boolean
    >;
    deliver: FunctionReference<
      "action",
      "internal",
      { deliveryId: Id<"twitchLiveDeliveries"> },
      null
    >;
    migrateConsumers: FunctionReference<
      "action",
      "internal",
      { cursor?: string },
      { cursor: string | null; migrated: number; skipped: number }
    >;
    processEvent: FunctionReference<
      "action",
      "internal",
      { eventId: Id<"twitchLiveEvents"> },
      null
    >;
  };
  liveNotifications: {
    begin: FunctionReference<
      "mutation",
      "internal",
      {
        claim: string;
        configUpdatedAt: number;
        deliveryId: Id<"twitchLiveDeliveries">;
        expectedOwnerEvidenceKey: string;
      },
      boolean
    >;
    claim: FunctionReference<
      "mutation",
      "internal",
      { claim: string; deliveryId: Id<"twitchLiveDeliveries"> },
      null | {
        _creationTime: number;
        _id: Id<"twitchLiveDeliveries">;
        attempts: number;
        avatarUrl?: string;
        broadcasterId: string;
        category?: string;
        claim: string;
        claimExpiresAt?: number;
        config: {
          _creationTime: number;
          _id: Id<"guildLiveNotificationConfigs">;
          broadcasterId?: string;
          createdAt: number;
          guildId: Id<"guilds">;
          liveNotificationChannelId?: string;
          liveNotificationMentionMode: "none" | "everyone" | "role";
          liveNotificationRoleId?: string;
          liveNotificationsEnabled: boolean;
          ownerDiscordId?: string;
          ownerUserId?: Id<"users">;
          updatedAt: number;
        };
        createdAt: number;
        discordGuildId: string;
        displayName: string;
        eventId: Id<"twitchLiveEvents">;
        failure?: string;
        guildId: Id<"guilds">;
        login: string;
        messageId?: string;
        ownerDiscordId?: string;
        previewUrl?: string;
        startedAt: string;
        state:
          | "pending"
          | "claimed"
          | "sending"
          | "sent"
          | "failed"
          | "uncertain"
          | "cancelled";
        streamId: string;
        title?: string;
        updatedAt: number;
        viewerCount?: number;
      }
    >;
    cleanup: FunctionReference<"mutation", "internal", {}, null>;
    configured: FunctionReference<
      "query",
      "internal",
      { broadcasterId?: string; cursor?: null | string },
      {
        continueCursor: string;
        isDone: boolean;
        targets: Array<{
          config: {
            _creationTime: number;
            _id: Id<"guildLiveNotificationConfigs">;
            broadcasterId?: string;
            createdAt: number;
            guildId: Id<"guilds">;
            liveNotificationChannelId?: string;
            liveNotificationMentionMode: "none" | "everyone" | "role";
            liveNotificationRoleId?: string;
            liveNotificationsEnabled: boolean;
            ownerDiscordId?: string;
            ownerUserId?: Id<"users">;
            updatedAt: number;
          };
          owner: {
            discord: {
              _creationTime: number;
              _id: Id<"linkedAccounts">;
              accessTokenSecretId?: string;
              avatarUrl?: string;
              createdAt: number;
              displayName?: string;
              expiresAt?: number;
              externalProvider?: string;
              provider: "discord" | "kick" | "twitch" | "github";
              providerAccountId: string;
              refreshTokenSecretId?: string;
              scopes: Array<string>;
              songRequestsEnabled?: boolean;
              updatedAt: number;
              userId: Id<"users">;
              username?: string;
            };
            guild: {
              _creationTime: number;
              _id: Id<"guilds">;
              botInstallationVerifiedAt?: number;
              botJoinedAt?: number;
              botLeftAt?: number;
              cleanedUpForLeftAt?: number;
              createdAt: number;
              description?: string;
              discordGuildId: string;
              iconHash?: string;
              iconUrl?: string;
              lastOpenedAt?: number;
              lastSyncedAt?: number;
              memberCount?: number;
              name: string;
              ownerDiscordId?: string;
              pendingCleanupAt?: number;
              presenceCount?: number;
              readyShardCount?: number;
              readyShardId?: number;
              readyShardKey?: string;
              staffMetricsTracked?: boolean;
              updatedAt: number;
            };
            status: "linked";
            twitch: {
              _creationTime: number;
              _id: Id<"linkedAccounts">;
              accessTokenSecretId?: string;
              avatarUrl?: string;
              createdAt: number;
              displayName?: string;
              expiresAt?: number;
              externalProvider?: string;
              provider: "discord" | "kick" | "twitch" | "github";
              providerAccountId: string;
              refreshTokenSecretId?: string;
              scopes: Array<string>;
              songRequestsEnabled?: boolean;
              updatedAt: number;
              userId: Id<"users">;
              username?: string;
            };
            twitchAccounts: Array<{
              _creationTime: number;
              _id: Id<"linkedAccounts">;
              accessTokenSecretId?: string;
              avatarUrl?: string;
              createdAt: number;
              displayName?: string;
              expiresAt?: number;
              externalProvider?: string;
              provider: "discord" | "kick" | "twitch" | "github";
              providerAccountId: string;
              refreshTokenSecretId?: string;
              scopes: Array<string>;
              songRequestsEnabled?: boolean;
              updatedAt: number;
              userId: Id<"users">;
              username?: string;
            }>;
            user: {
              _creationTime: number;
              _id: Id<"users">;
              clerkUserId: string;
              createdAt: number;
              displayName?: string | null;
              email: string;
              imageUrl?: string | null;
              onboardingCompletedAt?: number;
              onboardingProvenance?: "pre-rollout" | "post-rollout";
              onboardingVersion?: number;
              role: "user" | "staff" | "admin" | "superadmin";
              status?: "active" | "disabled";
              updatedAt: number;
            };
          };
        }>;
      }
    >;
    delivery: FunctionReference<
      "query",
      "internal",
      { deliveryId: Id<"twitchLiveDeliveries"> },
      null | {
        _creationTime: number;
        _id: Id<"twitchLiveDeliveries">;
        attempts: number;
        avatarUrl?: string;
        broadcasterId: string;
        category?: string;
        claim?: string;
        claimExpiresAt?: number;
        createdAt: number;
        discordGuildId?: string;
        displayName: string;
        eventId: Id<"twitchLiveEvents">;
        failure?: string;
        guildId: Id<"guilds">;
        login: string;
        messageId?: string;
        previewUrl?: string;
        startedAt: string;
        state:
          | "pending"
          | "claimed"
          | "sending"
          | "sent"
          | "failed"
          | "uncertain"
          | "cancelled";
        streamId: string;
        title?: string;
        updatedAt: number;
        viewerCount?: number;
      }
    >;
    dispatch: FunctionReference<
      "mutation",
      "internal",
      {
        complete?: boolean;
        eventId: Id<"twitchLiveEvents">;
        retry: boolean;
        targets: Array<{
          avatarUrl?: string;
          category?: string;
          displayName: string;
          guildId: Id<"guilds">;
          login: string;
          ownerDiscordId: string;
          previewUrl?: string;
          title?: string;
          viewerCount?: number;
        }>;
      },
      null
    >;
    ensureConsumer: FunctionReference<
      "mutation",
      "internal",
      {
        botId: string;
        broadcasterId: string;
        callback: string;
        configId: Id<"guildLiveNotificationConfigs">;
        expectedOwnerEvidenceKey: string;
      },
      Array<Id<"twitchEventSubscriptions">>
    >;
    ensureConsumerBatch: FunctionReference<
      "mutation",
      "internal",
      {
        targets: Array<{
          botId: string;
          broadcasterId: string;
          callback: string;
          configId: Id<"guildLiveNotificationConfigs">;
          expectedOwnerEvidenceKey: string;
        }>;
      },
      Array<Id<"twitchEventSubscriptions">>
    >;
    event: FunctionReference<
      "query",
      "internal",
      { eventId: Id<"twitchLiveEvents"> },
      null | {
        _creationTime: number;
        _id: Id<"twitchLiveEvents">;
        attempts: number;
        broadcasterId: string;
        createdAt: number;
        displayName: string;
        failure?: string;
        login: string;
        messageId: string;
        startedAt: string;
        state: "pending" | "processed" | "failed";
        streamId: string;
      }
    >;
    expire: FunctionReference<
      "mutation",
      "internal",
      { claim: string; deliveryId: Id<"twitchLiveDeliveries"> },
      null
    >;
    finish: FunctionReference<
      "mutation",
      "internal",
      {
        claim: string;
        deliveryId: Id<"twitchLiveDeliveries">;
        failure?: string;
        messageId?: string;
      },
      null | boolean
    >;
    managed: FunctionReference<
      "query",
      "internal",
      { discordGuildId: string },
      {
        config:
          | {
              _creationTime: number;
              _id: Id<"guildLiveNotificationConfigs">;
              broadcasterId?: string;
              createdAt: number;
              guildId: Id<"guilds">;
              liveNotificationChannelId?: string;
              liveNotificationMentionMode: "none" | "everyone" | "role";
              liveNotificationRoleId?: string;
              liveNotificationsEnabled: boolean;
              ownerDiscordId?: string;
              ownerUserId?: Id<"users">;
              updatedAt: number;
            }
          | {
              liveNotificationChannelId?: string;
              liveNotificationMentionMode: "none" | "everyone" | "role";
              liveNotificationRoleId?: string;
              liveNotificationsEnabled: boolean;
            };
        guild: {
          _creationTime: number;
          _id: Id<"guilds">;
          botInstallationVerifiedAt?: number;
          botJoinedAt?: number;
          botLeftAt?: number;
          cleanedUpForLeftAt?: number;
          createdAt: number;
          description?: string;
          discordGuildId: string;
          iconHash?: string;
          iconUrl?: string;
          lastOpenedAt?: number;
          lastSyncedAt?: number;
          memberCount?: number;
          name: string;
          ownerDiscordId?: string;
          pendingCleanupAt?: number;
          presenceCount?: number;
          readyShardCount?: number;
          readyShardId?: number;
          readyShardKey?: string;
          staffMetricsTracked?: boolean;
          updatedAt: number;
        };
        isOwner: boolean;
        owner:
          | {
              discord: {
                _creationTime: number;
                _id: Id<"linkedAccounts">;
                accessTokenSecretId?: string;
                avatarUrl?: string;
                createdAt: number;
                displayName?: string;
                expiresAt?: number;
                externalProvider?: string;
                provider: "discord" | "kick" | "twitch" | "github";
                providerAccountId: string;
                refreshTokenSecretId?: string;
                scopes: Array<string>;
                songRequestsEnabled?: boolean;
                updatedAt: number;
                userId: Id<"users">;
                username?: string;
              };
              guild: {
                _creationTime: number;
                _id: Id<"guilds">;
                botInstallationVerifiedAt?: number;
                botJoinedAt?: number;
                botLeftAt?: number;
                cleanedUpForLeftAt?: number;
                createdAt: number;
                description?: string;
                discordGuildId: string;
                iconHash?: string;
                iconUrl?: string;
                lastOpenedAt?: number;
                lastSyncedAt?: number;
                memberCount?: number;
                name: string;
                ownerDiscordId?: string;
                pendingCleanupAt?: number;
                presenceCount?: number;
                readyShardCount?: number;
                readyShardId?: number;
                readyShardKey?: string;
                staffMetricsTracked?: boolean;
                updatedAt: number;
              };
              status: "linked";
              twitch: {
                _creationTime: number;
                _id: Id<"linkedAccounts">;
                accessTokenSecretId?: string;
                avatarUrl?: string;
                createdAt: number;
                displayName?: string;
                expiresAt?: number;
                externalProvider?: string;
                provider: "discord" | "kick" | "twitch" | "github";
                providerAccountId: string;
                refreshTokenSecretId?: string;
                scopes: Array<string>;
                songRequestsEnabled?: boolean;
                updatedAt: number;
                userId: Id<"users">;
                username?: string;
              };
              twitchAccounts: Array<{
                _creationTime: number;
                _id: Id<"linkedAccounts">;
                accessTokenSecretId?: string;
                avatarUrl?: string;
                createdAt: number;
                displayName?: string;
                expiresAt?: number;
                externalProvider?: string;
                provider: "discord" | "kick" | "twitch" | "github";
                providerAccountId: string;
                refreshTokenSecretId?: string;
                scopes: Array<string>;
                songRequestsEnabled?: boolean;
                updatedAt: number;
                userId: Id<"users">;
                username?: string;
              }>;
              user: {
                _creationTime: number;
                _id: Id<"users">;
                clerkUserId: string;
                createdAt: number;
                displayName?: string | null;
                email: string;
                imageUrl?: string | null;
                onboardingCompletedAt?: number;
                onboardingProvenance?: "pre-rollout" | "post-rollout";
                onboardingVersion?: number;
                role: "user" | "staff" | "admin" | "superadmin";
                status?: "active" | "disabled";
                updatedAt: number;
              };
            }
          | { status: "needsLink" }
          | { status: "unavailable" };
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        };
      }
    >;
    migrateDeliveries: FunctionReference<
      "mutation",
      "internal",
      { cursor?: string },
      { cursor: string | null; scheduled: number; uncertain: number }
    >;
    owner: FunctionReference<
      "query",
      "internal",
      { guildId: Id<"guilds"> },
      | {
          discord: {
            _creationTime: number;
            _id: Id<"linkedAccounts">;
            accessTokenSecretId?: string;
            avatarUrl?: string;
            createdAt: number;
            displayName?: string;
            expiresAt?: number;
            externalProvider?: string;
            provider: "discord" | "kick" | "twitch" | "github";
            providerAccountId: string;
            refreshTokenSecretId?: string;
            scopes: Array<string>;
            songRequestsEnabled?: boolean;
            updatedAt: number;
            userId: Id<"users">;
            username?: string;
          };
          guild: {
            _creationTime: number;
            _id: Id<"guilds">;
            botInstallationVerifiedAt?: number;
            botJoinedAt?: number;
            botLeftAt?: number;
            cleanedUpForLeftAt?: number;
            createdAt: number;
            description?: string;
            discordGuildId: string;
            iconHash?: string;
            iconUrl?: string;
            lastOpenedAt?: number;
            lastSyncedAt?: number;
            memberCount?: number;
            name: string;
            ownerDiscordId?: string;
            pendingCleanupAt?: number;
            presenceCount?: number;
            readyShardCount?: number;
            readyShardId?: number;
            readyShardKey?: string;
            staffMetricsTracked?: boolean;
            updatedAt: number;
          };
          status: "linked";
          twitch: {
            _creationTime: number;
            _id: Id<"linkedAccounts">;
            accessTokenSecretId?: string;
            avatarUrl?: string;
            createdAt: number;
            displayName?: string;
            expiresAt?: number;
            externalProvider?: string;
            provider: "discord" | "kick" | "twitch" | "github";
            providerAccountId: string;
            refreshTokenSecretId?: string;
            scopes: Array<string>;
            songRequestsEnabled?: boolean;
            updatedAt: number;
            userId: Id<"users">;
            username?: string;
          };
          twitchAccounts: Array<{
            _creationTime: number;
            _id: Id<"linkedAccounts">;
            accessTokenSecretId?: string;
            avatarUrl?: string;
            createdAt: number;
            displayName?: string;
            expiresAt?: number;
            externalProvider?: string;
            provider: "discord" | "kick" | "twitch" | "github";
            providerAccountId: string;
            refreshTokenSecretId?: string;
            scopes: Array<string>;
            songRequestsEnabled?: boolean;
            updatedAt: number;
            userId: Id<"users">;
            username?: string;
          }>;
          user: {
            _creationTime: number;
            _id: Id<"users">;
            clerkUserId: string;
            createdAt: number;
            displayName?: string | null;
            email: string;
            imageUrl?: string | null;
            onboardingCompletedAt?: number;
            onboardingProvenance?: "pre-rollout" | "post-rollout";
            onboardingVersion?: number;
            role: "user" | "staff" | "admin" | "superadmin";
            status?: "active" | "disabled";
            updatedAt: number;
          };
        }
      | { status: "needsLink" }
      | { status: "unavailable" }
    >;
    receive: FunctionReference<
      "mutation",
      "internal",
      {
        broadcasterId: string;
        displayName: string;
        login: string;
        messageId: string;
        startedAt: string;
        streamId: string;
      },
      Id<"twitchLiveEvents"> | null
    >;
    save: FunctionReference<
      "mutation",
      "internal",
      {
        discordGuildId: string;
        expectedBroadcasterId?: string;
        expectedOwnerDiscordId?: string;
        liveNotificationChannelId?: string;
        liveNotificationMentionMode: "none" | "everyone" | "role";
        liveNotificationRoleId?: string;
        liveNotificationsEnabled: boolean;
      },
      { revision: number; subscriptions: Array<Id<"twitchEventSubscriptions">> }
    >;
    verificationOutcome: FunctionReference<
      "query",
      "internal",
      { discordGuildId: string },
      "retry" | "lost"
    >;
  };
  moderationPolicies: {
    claimEnforcement: FunctionReference<
      "mutation",
      "internal",
      {
        messageId: string;
        platform: "discord" | "twitch";
        revision: number;
        scopeId: string;
        worker: string;
      },
      boolean
    >;
    enforcementContext: FunctionReference<
      "mutation",
      "internal",
      { revision: number; scopeId: string; worker: string },
      null | {
        discord: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        policyJSON: string;
        twitch: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        } | null;
      }
    >;
    runtime: FunctionReference<
      "mutation",
      "internal",
      {
        health?: string;
        platform: "discord" | "twitch";
        scopeId: string;
        worker: string;
      },
      null | {
        authorityUntil: number;
        enforcement: boolean;
        leaseDurationMs: number;
        policyJSON: string;
        revision: number;
      }
    >;
  };
  mutations: {
    bot: {
      discord: {
        guildConfigs: {
          ensure: {
            forGuild: FunctionReference<
              "mutation",
              "internal",
              { guildId: Id<"guilds"> },
              Id<"guildConfigs">
            >;
          };
        };
        guildEvents: {
          record: {
            record: FunctionReference<
              "mutation",
              "internal",
              {
                event: {
                  actorDiscordUserId?: string;
                  channelId?: string;
                  dedupeKey?: string;
                  discordGuildId: string;
                  eventType:
                    | "guildMemberAdd"
                    | "guildMemberRemove"
                    | "guildBanAdd"
                    | "guildBanRemove"
                    | "channelCreate"
                    | "channelDelete"
                    | "roleCreate"
                    | "roleDelete"
                    | "messageDelete";
                  metadata?:
                    | null
                    | boolean
                    | number
                    | string
                    | Array<
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                      >;
                  occurredAt: number;
                  reason?: string;
                  roleId?: string;
                  targetDiscordId?: string;
                  targetDisplayName?: string;
                  targetType:
                    "member" | "user" | "channel" | "role" | "message";
                };
              },
              { deduplicated: boolean; id: Id<"discordGuildEvents"> }
            >;
          };
        };
        guildMemberships: {
          upsertVerified: {
            upsert: FunctionReference<
              "mutation",
              "internal",
              {
                canManage: boolean;
                discordUserId: string;
                guildId: Id<"guilds">;
                isOwner?: boolean;
                lastSyncedAt?: number;
                managementVerificationSource:
                  "discord-bot" | "discord-oauth" | "manual";
                managementVerifiedAt: number;
                permissions?: string;
                userId?: Id<"users">;
              },
              Id<"discordGuildMemberships">
            >;
          };
        };
        guilds: {
          markBotLeft: {
            due: FunctionReference<
              "query",
              "internal",
              { cursor: string | null; cutoff: number },
              {
                departures: Array<{
                  discordGuildId: string;
                  guildId: Id<"guilds">;
                  leftAt: number;
                  pendingCleanupAt: number;
                }>;
                next: string | null;
              }
            >;
            finish: FunctionReference<
              "mutation",
              "internal",
              {
                discordGuildId: string;
                guildId: Id<"guilds">;
                leftAt: number;
                pendingCleanupAt: number;
              },
              null
            >;
            mark: FunctionReference<
              "mutation",
              "internal",
              { discordGuildId: string; leftAt: number; name?: string },
              boolean
            >;
            sweep: FunctionReference<
              "action",
              "internal",
              { cursor?: string; cutoff?: number },
              null
            >;
          };
          syncReadyBatch: {
            sync: FunctionReference<
              "mutation",
              "internal",
              {
                guilds: Array<{
                  botJoinedAt?: number;
                  description?: string;
                  discordGuildId: string;
                  iconHash?: string;
                  iconUrl?: string;
                  memberCount?: number;
                  name: string;
                  ownerDiscordId?: string;
                  presenceCount?: number;
                  readyShardCount: number;
                  readyShardId: number;
                  readyShardKey: string;
                }>;
                lastSyncedAt: number;
              },
              {
                insertedConfigs: number;
                insertedGuilds: number;
                patchedGuilds: number;
                processed: number;
                skippedStaleGuilds: number;
                skippedUnchangedGuilds: number;
              }
            >;
          };
          upsertFromGateway: {
            upsert: FunctionReference<
              "mutation",
              "internal",
              {
                botJoinedAt?: number;
                description?: string;
                discordGuildId: string;
                iconHash?: string;
                iconUrl?: string;
                lastSyncedAt: number;
                memberCount?: number;
                name: string;
                ownerDiscordId?: string;
                presenceCount?: number;
              },
              Id<"guilds"> | null
            >;
          };
        };
        moderationActions: {
          record: {
            record: FunctionReference<
              "mutation",
              "internal",
              {
                action: {
                  actionType: "ban" | "kick";
                  actorDiscordUserId: string;
                  discordGuildId: string;
                  failureCode?: string;
                  metadata?:
                    | null
                    | boolean
                    | number
                    | string
                    | Array<
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                                | Record<
                                    string,
                                    | null
                                    | boolean
                                    | number
                                    | string
                                    | Array<null | boolean | number | string>
                                    | Record<
                                        string,
                                        null | boolean | number | string
                                      >
                                  >
                              >
                          >
                      >;
                  occurredAt: number;
                  operationId: string;
                  reason?: string;
                  result: "success" | "failed" | "denied";
                  targetDiscordUserId: string;
                };
              },
              { deduplicated: boolean; id: Id<"discordModerationActions"> }
            >;
          };
        };
        runtimeErrors: {
          record: {
            record: FunctionReference<
              "mutation",
              "internal",
              {
                commandName?: string;
                discordGuildId?: string;
                eventName?: string;
                fingerprint?: string;
                guildId?: Id<"guilds">;
                message: string;
                metadata?:
                  | null
                  | boolean
                  | number
                  | string
                  | Array<
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                    >
                  | Record<
                      string,
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                    >;
                occurredAt?: number;
                operation?: string;
                serviceArea:
                  | "startup"
                  | "gateway"
                  | "command"
                  | "configuration"
                  | "permission"
                  | "backend"
                  | "transport"
                  | "welcome"
                  | "moderation"
                  | "logging"
                  | "unknown";
                severity: "info" | "warn" | "error" | "critical";
                stack?: string;
              },
              {
                deduplicated: boolean;
                id: Id<"discordBotRuntimeErrors">;
                occurrenceCount: number;
              }
            >;
          };
        };
        supportTickets: {
          openOrResume: {
            openOrResume: FunctionReference<
              "mutation",
              "internal",
              {
                discordGuildId?: string;
                message?: string;
                requesterDiscordUserId: string;
              },
              | {
                  reason:
                    "notConfigured" | "disabled" | "unknownGuild" | "botLeft";
                  status: "guildSupportUnavailable";
                }
              | {
                  messageStored: boolean;
                  route?: {
                    staffRoleIds: Array<string>;
                    targetId: string;
                    targetType: "channel" | "thread" | "forum";
                    threadId?: string;
                  };
                  scope: "jcn" | "guild";
                  status: "opened" | "resumed";
                  submittedMessage?: string;
                  ticketId: Id<"supportTickets">;
                }
            >;
          };
          setRoutingThread: {
            set: FunctionReference<
              "mutation",
              "internal",
              { threadId: string; ticketId: Id<"supportTickets"> },
              null
            >;
          };
        };
      };
    };
    dashboard: {
      discord: {
        guildAuditEvents: {
          upsertDiscordAuditLogs: {
            createBotAction: FunctionReference<
              "mutation",
              "internal",
              {
                actorDiscordUserId?: string;
                actorDisplayName?: string;
                eventType: string;
                externalId?: string;
                guildId: Id<"guilds">;
                metadata?:
                  | null
                  | boolean
                  | number
                  | string
                  | Array<
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                    >
                  | Record<
                      string,
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                    >;
                occurredAt?: number;
                summary: string;
                targetDiscordId?: string;
                targetType?: string;
              },
              Id<"guildAuditEvents">
            >;
            createDashboardAction: FunctionReference<
              "mutation",
              "internal",
              {
                eventType: string;
                guildId: Id<"guilds">;
                metadata?:
                  | null
                  | boolean
                  | number
                  | string
                  | Array<
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                    >
                  | Record<
                      string,
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<null | boolean | number | string>
                                  | Record<
                                      string,
                                      null | boolean | number | string
                                    >
                                >
                            >
                        >
                    >;
                occurredAt?: number;
                summary: string;
                userId?: Id<"users">;
              },
              Id<"guildAuditEvents">
            >;
            upsertMany: FunctionReference<
              "mutation",
              "internal",
              {
                entries: Array<{
                  actionType: number;
                  actorDiscordUserId?: string;
                  actorDisplayName?: string;
                  changes?: Array<
                    Record<
                      string,
                      | null
                      | boolean
                      | number
                      | string
                      | Array<
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                            >
                        >
                      | Record<
                          string,
                          | null
                          | boolean
                          | number
                          | string
                          | Array<
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                            >
                          | Record<
                              string,
                              | null
                              | boolean
                              | number
                              | string
                              | Array<
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                              | Record<
                                  string,
                                  | null
                                  | boolean
                                  | number
                                  | string
                                  | Array<
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                  | Record<
                                      string,
                                      | null
                                      | boolean
                                      | number
                                      | string
                                      | Array<null | boolean | number | string>
                                      | Record<
                                          string,
                                          null | boolean | number | string
                                        >
                                    >
                                >
                            >
                        >
                    >
                  >;
                  discordAuditLogId: string;
                  occurredAt: number;
                  options?: Record<
                    string,
                    | null
                    | boolean
                    | number
                    | string
                    | Array<null | boolean | number | string>
                    | Record<string, null | boolean | number | string>
                  >;
                  reason?: string;
                  summary: string;
                  targetDiscordId?: string;
                }>;
                guildId: Id<"guilds">;
              },
              { inserted: number; skipped: number }
            >;
          };
        };
        guildAuditLogSyncStates: {
          upsert: {
            upsert: FunctionReference<
              "mutation",
              "internal",
              {
                guildId: Id<"guilds">;
                lastSyncError?: string;
                lastSyncedAt?: number;
                newestDiscordAuditLogId?: string;
                newestOccurredAt?: number;
                status:
                  | "ready"
                  | "pendingBotSync"
                  | "discordBotTokenUnavailable"
                  | "discordApiUnavailable";
              },
              null
            >;
          };
        };
        guilds: {
          upsertRestVerified: {
            upsert: FunctionReference<
              "mutation",
              "internal",
              {
                canManage: boolean;
                description?: string;
                discordGuildId: string;
                discordUserId: string;
                iconHash?: string;
                iconUrl?: string;
                isOwner?: boolean;
                lastSyncedAt: number;
                managementVerificationSource:
                  "discord-bot" | "discord-oauth" | "manual";
                managementVerifiedAt: number;
                memberCount?: number;
                name: string;
                ownerDiscordId?: string;
                permissions?: string;
                presenceCount?: number;
                userId: Id<"users">;
              },
              {
                _creationTime: number;
                _id: Id<"guilds">;
                botInstallationVerifiedAt?: number;
                botJoinedAt?: number;
                botLeftAt?: number;
                cleanedUpForLeftAt?: number;
                createdAt: number;
                description?: string;
                discordGuildId: string;
                iconHash?: string;
                iconUrl?: string;
                lastOpenedAt?: number;
                lastSyncedAt?: number;
                memberCount?: number;
                name: string;
                ownerDiscordId?: string;
                pendingCleanupAt?: number;
                presenceCount?: number;
                readyShardCount?: number;
                readyShardId?: number;
                readyShardKey?: string;
                staffMetricsTracked?: boolean;
                updatedAt: number;
              } | null
            >;
          };
        };
        installSessions: {
          upsert: {
            botJoined: FunctionReference<
              "mutation",
              "internal",
              { discordGuildId: string },
              number
            >;
            configured: FunctionReference<
              "mutation",
              "internal",
              { installSessionId: Id<"discordGuildInstallSessions"> },
              {
                _creationTime: number;
                _id: Id<"discordGuildInstallSessions">;
                completedAt?: number;
                createdAt: number;
                discordGuildId: string;
                discordUserId: string;
                expiresAt: number;
                oauthState?: string;
                selectedUpdatesChannelId?: string;
                status: "pending" | "bot_joined" | "configured" | "expired";
                updatedAt: number;
                userId: Id<"users">;
              }
            >;
            pending: FunctionReference<
              "mutation",
              "internal",
              {
                discordGuildId: string;
                discordUserId: string;
                expiresAt: number;
                userId: Id<"users">;
              },
              {
                _creationTime: number;
                _id: Id<"discordGuildInstallSessions">;
                completedAt?: number;
                createdAt: number;
                discordGuildId: string;
                discordUserId: string;
                expiresAt: number;
                oauthState?: string;
                selectedUpdatesChannelId?: string;
                status: "pending" | "bot_joined" | "configured" | "expired";
                updatedAt: number;
                userId: Id<"users">;
              }
            >;
          };
        };
      };
    };
    integrations: {
      clerk: {
        users: {
          deleteFromWebhook: FunctionReference<
            "mutation",
            "internal",
            { clerkUserId: string },
            null
          >;
          upsertFromWebhook: FunctionReference<
            "mutation",
            "internal",
            {
              data: {
                emailAddresses?: Array<{
                  emailAddress?: string;
                  email_address?: string;
                  id?: string;
                }>;
                email_addresses?: Array<{
                  emailAddress?: string;
                  email_address?: string;
                  id?: string;
                }>;
                externalAccounts?: Array<{
                  approvedScopes?: string | Array<string> | null;
                  approved_scopes?: string | Array<string> | null;
                  avatarUrl?: string | null;
                  avatar_url?: string | null;
                  emailAddress?: string | null;
                  email_address?: string | null;
                  externalAccountId?: string | null;
                  external_account_id?: string | null;
                  firstName?: string | null;
                  first_name?: string | null;
                  id?: string | null;
                  imageUrl?: string | null;
                  image_url?: string | null;
                  lastName?: string | null;
                  last_name?: string | null;
                  provider?: string | null;
                  providerUserId?: string | null;
                  provider_user_id?: string | null;
                  username?: string | null;
                }>;
                external_accounts?: Array<{
                  approvedScopes?: string | Array<string> | null;
                  approved_scopes?: string | Array<string> | null;
                  avatarUrl?: string | null;
                  avatar_url?: string | null;
                  emailAddress?: string | null;
                  email_address?: string | null;
                  externalAccountId?: string | null;
                  external_account_id?: string | null;
                  firstName?: string | null;
                  first_name?: string | null;
                  id?: string | null;
                  imageUrl?: string | null;
                  image_url?: string | null;
                  lastName?: string | null;
                  last_name?: string | null;
                  provider?: string | null;
                  providerUserId?: string | null;
                  provider_user_id?: string | null;
                  username?: string | null;
                }>;
                firstName?: string | null;
                first_name?: string | null;
                id: string;
                imageUrl?: string | null;
                image_url?: string | null;
                lastName?: string | null;
                last_name?: string | null;
                primaryEmailAddressId?: string | null;
                primary_email_address_id?: string | null;
                username?: string | null;
              };
            },
            Id<"users">
          >;
        };
      };
    };
    internal: {
      guildBilling: {
        associateCustomer: FunctionReference<
          "mutation",
          "internal",
          { clerkUserId: string; stripeCustomerId: string },
          Id<"billingCustomers">
        >;
        configurePrice: FunctionReference<
          "mutation",
          "internal",
          { enabled: boolean; stripePriceId: string; stripeProductId: string },
          null
        >;
        issueGrant: FunctionReference<
          "mutation",
          "internal",
          {
            capabilities: Array<
              "guild.welcome.premium-style" | "guild.twitch.premium-style"
            >;
            category: "complimentary" | "staff" | "test";
            discordGuildId: string;
            endsAt: number;
            grantKey: string;
            issuedBy: Id<"users">;
            reason: string;
            startsAt: number;
          },
          Id<"guildEntitlementGrants">
        >;
        reconcileSubscription: FunctionReference<
          "mutation",
          "internal",
          {
            cancelAtPeriodEnd: boolean;
            canceledAt?: number;
            discordGuildId: string;
            endsAt: number;
            eventCreatedAt: number;
            eventId: string;
            graceEndsAt?: number;
            paymentFailedAt?: number;
            revision: number;
            revokedAt?: number;
            startsAt: number;
            status:
              | "active"
              | "trialing"
              | "past_due"
              | "canceled"
              | "unpaid"
              | "incomplete"
              | "incomplete_expired"
              | "paused"
              | "expired"
              | "revoked";
            stripeCustomerId: string;
            stripePriceId: string;
            stripeProductId: string;
            stripeSubscriptionId: string;
            trialEndsAt?: number;
          },
          "applied" | "duplicate" | "stale"
        >;
        revokeGrant: FunctionReference<
          "mutation",
          "internal",
          { grantKey: string; reason: string; revokedBy: Id<"users"> },
          null
        >;
      };
    };
    system: {
      logs: {
        create: {
          create: FunctionReference<
            "mutation",
            "internal",
            {
              level: "debug" | "info" | "warn" | "error";
              message: string;
              metadata?:
                | null
                | boolean
                | number
                | string
                | Array<
                    | null
                    | boolean
                    | number
                    | string
                    | Array<
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                          >
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                          >
                      >
                  >
                | Record<
                    string,
                    | null
                    | boolean
                    | number
                    | string
                    | Array<
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                          >
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                          >
                        | Record<
                            string,
                            | null
                            | boolean
                            | number
                            | string
                            | Array<
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                            | Record<
                                string,
                                | null
                                | boolean
                                | number
                                | string
                                | Array<null | boolean | number | string>
                                | Record<
                                    string,
                                    null | boolean | number | string
                                  >
                              >
                          >
                      >
                  >;
              source:
                | "dashboard"
                | "discord-bot"
                | "kick-bot"
                | "ws-relay"
                | "backend";
              stack?: string;
            },
            Id<"errorLogs">
          >;
        };
      };
    };
  };
  premiumActions: {
    reconcile: FunctionReference<
      "action",
      "internal",
      {
        eventId: string;
        paidInvoiceId?: string;
        revoked: boolean;
        subscriptionId: string;
      },
      null
    >;
    reconcileKnown: FunctionReference<
      "action",
      "internal",
      { cursor?: string },
      null
    >;
    recoverCheckout: FunctionReference<
      "action",
      "internal",
      { attempt: number; key: string },
      null
    >;
    webhook: FunctionReference<
      "action",
      "internal",
      { body: string; signature: string },
      boolean
    >;
  };
  premiumPurchases: {
    acquire: FunctionReference<
      "mutation",
      "internal",
      { subscriptionId: string; worker: string },
      boolean
    >;
    apply: FunctionReference<
      "mutation",
      "internal",
      {
        associatedInvoices?: Array<{
          id: string;
          paidUntil: number;
          payments: Array<{ chargeId: string; paymentIntentId: string }>;
        }>;
        cancelAtPeriodEnd: boolean;
        checkoutKey: string;
        customerId: string;
        endsAt: number;
        eventId: string;
        paidInvoice?: {
          id: string;
          paidUntil: number;
          payments: Array<{ chargeId: string; paymentIntentId: string }>;
        };
        priceId: string;
        productId: string;
        revoked: boolean;
        startsAt: number;
        status:
          | "active"
          | "trialing"
          | "past_due"
          | "canceled"
          | "unpaid"
          | "incomplete"
          | "incomplete_expired"
          | "paused"
          | "expired"
          | "revoked";
        subscriptionId: string;
        testMode: boolean;
        trialEndsAt?: number;
        verifiedLegacySession?: string;
        worker: string;
      },
      null | string
    >;
    backfillReconciliation: FunctionReference<
      "mutation",
      "internal",
      { cursor?: string },
      null
    >;
    beginCheckout: FunctionReference<
      "mutation",
      "internal",
      { key: string },
      null
    >;
    billingUser: FunctionReference<
      "query",
      "internal",
      {},
      {
        customer: {
          _creationTime: number;
          _id: Id<"billingCustomers">;
          clerkUserId: string;
          createdAt: number;
          stripeCustomerId: string;
          userId: Id<"users">;
        } | null;
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        };
      }
    >;
    checkoutByKey: FunctionReference<
      "query",
      "internal",
      { key: string },
      {
        _creationTime: number;
        _id: Id<"premiumCheckouts">;
        announce: boolean;
        closedAt?: number;
        createdAt: number;
        creationStartedAt?: number;
        discordUserId: string;
        displayRole: boolean;
        expiresAt: number;
        guildId: Id<"guilds">;
        key: string;
        purchaserKind: "owner" | "administrator";
        selection?: { priceId: string; productId: string };
        sessionId?: string;
        url?: string;
        userId: Id<"users">;
      } | null
    >;
    checkoutBySession: FunctionReference<
      "query",
      "internal",
      { sessionId: string },
      {
        _creationTime: number;
        _id: Id<"premiumCheckouts">;
        announce: boolean;
        closedAt?: number;
        createdAt: number;
        creationStartedAt?: number;
        discordUserId: string;
        displayRole: boolean;
        expiresAt: number;
        guildId: Id<"guilds">;
        key: string;
        purchaserKind: "owner" | "administrator";
        selection?: { priceId: string; productId: string };
        sessionId?: string;
        url?: string;
        userId: Id<"users">;
      } | null
    >;
    checkoutCreated: FunctionReference<
      "mutation",
      "internal",
      { expiresAt: number; key: string; sessionId: string; url?: string },
      null
    >;
    closeCheckout: FunctionReference<
      "mutation",
      "internal",
      { key: string },
      null
    >;
    communityConsent: FunctionReference<
      "mutation",
      "internal",
      { discordGuildId: string; publishIdentity: boolean },
      null
    >;
    context: FunctionReference<
      "query",
      "internal",
      {
        checkout?: boolean;
        discordGuildId: string;
        priceId?: string;
        userId: Id<"users">;
      },
      {
        customer: {
          _creationTime: number;
          _id: Id<"billingCustomers">;
          clerkUserId: string;
          createdAt: number;
          stripeCustomerId: string;
          userId: Id<"users">;
        } | null;
        guild: {
          _creationTime: number;
          _id: Id<"guilds">;
          botInstallationVerifiedAt?: number;
          botJoinedAt?: number;
          botLeftAt?: number;
          cleanedUpForLeftAt?: number;
          createdAt: number;
          description?: string;
          discordGuildId: string;
          iconHash?: string;
          iconUrl?: string;
          lastOpenedAt?: number;
          lastSyncedAt?: number;
          memberCount?: number;
          name: string;
          ownerDiscordId?: string;
          pendingCleanupAt?: number;
          presenceCount?: number;
          readyShardCount?: number;
          readyShardId?: number;
          readyShardKey?: string;
          staffMetricsTracked?: boolean;
          updatedAt: number;
        } | null;
        pending: {
          _creationTime: number;
          _id: Id<"premiumCheckouts">;
          announce: boolean;
          closedAt?: number;
          createdAt: number;
          creationStartedAt?: number;
          discordUserId: string;
          displayRole: boolean;
          expiresAt: number;
          guildId: Id<"guilds">;
          key: string;
          purchaserKind: "owner" | "administrator";
          selection?: { priceId: string; productId: string };
          sessionId?: string;
          url?: string;
          userId: Id<"users">;
        } | null;
        price: {
          _creationTime: number;
          _id: Id<"guildBillingPrices">;
          enabled: boolean;
          sale?: {
            accountId: string;
            terms: {
              currency: string;
              interval: "day" | "week" | "month" | "year";
              intervalCount: number;
              name: string;
              unitAmount: number;
            };
          };
          stripePriceId: string;
          stripeProductId: string;
          updatedAt: number;
        } | null;
      }
    >;
    managedPaymentCustomer: FunctionReference<
      "query",
      "internal",
      { customerId: string },
      boolean
    >;
    paymentSubscription: FunctionReference<
      "query",
      "internal",
      { chargeId?: string; paymentIntentId?: string },
      string | null
    >;
    reconciliationPage: FunctionReference<
      "mutation",
      "internal",
      { cursor?: string },
      { cursor: string | null; ids: Array<string> }
    >;
    release: FunctionReference<
      "mutation",
      "internal",
      { subscriptionId: string; worker: string },
      null
    >;
    reserve: FunctionReference<
      "mutation",
      "internal",
      {
        announce: boolean;
        discordGuildId: string;
        discordUserId: string;
        displayRole: boolean;
        key: string;
        priceId: string;
        purchaserKind: "owner" | "administrator";
        resumeKey?: string;
        userId: Id<"users">;
      },
      {
        _creationTime: number;
        _id: Id<"premiumCheckouts">;
        announce: boolean;
        closedAt?: number;
        createdAt: number;
        creationStartedAt?: number;
        discordUserId: string;
        displayRole: boolean;
        expiresAt: number;
        guildId: Id<"guilds">;
        key: string;
        purchaserKind: "owner" | "administrator";
        selection?: { priceId: string; productId: string };
        sessionId?: string;
        url?: string;
        userId: Id<"users">;
      }
    >;
  };
  queries: {
    bot: {
      discord: {
        guildConfigs: {
          runtimeConfigByDiscordId: {
            get: FunctionReference<
              "query",
              "internal",
              { discordGuildId: string },
              | {
                  config: {
                    announcementChannelId?: string;
                    discordGuildId: string;
                    liveNotificationChannelId?: string;
                    liveNotificationMentionMode?: "none" | "everyone" | "role";
                    liveNotificationRoleId?: string;
                    liveNotificationsEnabled?: boolean;
                    logChannelId?: string;
                    logLevel?: "none" | "minimal" | "medium" | "maximum";
                    loggingEnabled: boolean;
                    modLogChannelId?: string;
                    moderationEnabled: boolean;
                    premiumWelcomeValidUntil?: number;
                    supportEnabled: boolean;
                    supportEscalationPolicy?: "none" | "jcn-product-only";
                    supportStaffRoleIds?: Array<string>;
                    supportTargetId?: string;
                    supportTargetType?: "channel" | "thread" | "forum";
                    supportTranscriptPolicy?:
                      "metadata-only" | "explicit-messages";
                    updatesChannelId?: string;
                    welcomeChannelId?: string;
                    welcomeEnabled: boolean;
                    welcomeStyle?: {
                      align: "left" | "center";
                      greeting: string;
                      palette: "cyan" | "orchid" | "forest" | "amber";
                      preset: "classic" | "aurora" | "spotlight" | "ribbon";
                    };
                    welcomeSubtext?: string;
                  };
                  status: "ready";
                }
              | {
                  reason: "unknownGuild" | "botLeft" | "missingConfig";
                  status: "disabled";
                }
            >;
          };
        };
      };
    };
    dashboard: {
      discord: {
        guilds: {
          accessContext: {
            getManagedGuildContext: FunctionReference<
              "query",
              "internal",
              { discordGuildId: string },
              | { status: "missingUser" }
              | { status: "notFound" }
              | { status: "forbidden" }
              | {
                  guild: {
                    _creationTime: number;
                    _id: Id<"guilds">;
                    botInstallationVerifiedAt?: number;
                    botJoinedAt?: number;
                    botLeftAt?: number;
                    cleanedUpForLeftAt?: number;
                    createdAt: number;
                    description?: string;
                    discordGuildId: string;
                    iconHash?: string;
                    iconUrl?: string;
                    lastOpenedAt?: number;
                    lastSyncedAt?: number;
                    memberCount?: number;
                    name: string;
                    ownerDiscordId?: string;
                    pendingCleanupAt?: number;
                    presenceCount?: number;
                    readyShardCount?: number;
                    readyShardId?: number;
                    readyShardKey?: string;
                    staffMetricsTracked?: boolean;
                    updatedAt: number;
                  };
                  status: "ready";
                }
            >;
          };
          auditSyncState: {
            getByGuildId: FunctionReference<
              "query",
              "internal",
              { guildId: Id<"guilds"> },
              {
                lastSyncedAt?: number;
                newestDiscordAuditLogId?: string;
                newestOccurredAt?: number;
              } | null
            >;
          };
        };
        install: {
          context: {
            getCreateServerInstallContext: FunctionReference<
              "query",
              "internal",
              { discordGuildId: string },
              | { status: "missingUser" }
              | { status: "missingDiscordIdentity" }
              | {
                  discordAccount: {
                    _creationTime: number;
                    _id: Id<"linkedAccounts">;
                    accessTokenSecretId?: string;
                    avatarUrl?: string;
                    createdAt: number;
                    displayName?: string;
                    expiresAt?: number;
                    externalProvider?: string;
                    provider: "discord" | "kick" | "twitch" | "github";
                    providerAccountId: string;
                    refreshTokenSecretId?: string;
                    scopes: Array<string>;
                    songRequestsEnabled?: boolean;
                    updatedAt: number;
                    userId: Id<"users">;
                    username?: string;
                  };
                  discordGuildId: string;
                  status: "ready";
                  user: {
                    _creationTime: number;
                    _id: Id<"users">;
                    clerkUserId: string;
                    createdAt: number;
                    displayName?: string | null;
                    email: string;
                    imageUrl?: string | null;
                    onboardingCompletedAt?: number;
                    onboardingProvenance?: "pre-rollout" | "post-rollout";
                    onboardingVersion?: number;
                    role: "user" | "staff" | "admin" | "superadmin";
                    status?: "active" | "disabled";
                    updatedAt: number;
                  };
                }
            >;
            getInstallableGuildsContext: FunctionReference<
              "query",
              "internal",
              {},
              | { status: "missingUser" }
              | {
                  discordAccount: {
                    _creationTime: number;
                    _id: Id<"linkedAccounts">;
                    accessTokenSecretId?: string;
                    avatarUrl?: string;
                    createdAt: number;
                    displayName?: string;
                    expiresAt?: number;
                    externalProvider?: string;
                    provider: "discord" | "kick" | "twitch" | "github";
                    providerAccountId: string;
                    refreshTokenSecretId?: string;
                    scopes: Array<string>;
                    songRequestsEnabled?: boolean;
                    updatedAt: number;
                    userId: Id<"users">;
                    username?: string;
                  } | null;
                  guilds: Array<{
                    dashboardHref?: string;
                    discordGuildId: string;
                    iconHash?: string;
                    iconUrl?: string;
                    installSessionExpiresAt?: number;
                    installSessionId?: Id<"discordGuildInstallSessions">;
                    installSessionStatus?:
                      "pending" | "bot_joined" | "configured" | "expired";
                    isOwner?: boolean;
                    memberCount?: number;
                    name: string;
                    permissions?: string;
                    presenceCount?: number;
                    state:
                      | "installed"
                      | "installable"
                      | "pending"
                      | "verificationNeeded"
                      | "unavailable"
                      | "forbidden";
                    unavailableReason?:
                      | "missingManageGuildPermission"
                      | "botLeft"
                      | "botSyncUnavailable"
                      | "verificationUnavailable"
                      | "discordBotTokenUnavailable"
                      | "discordApiUnavailable"
                      | "discordRestDeniedAccess";
                  }>;
                  installSessions: Array<{
                    _creationTime: number;
                    _id: Id<"discordGuildInstallSessions">;
                    completedAt?: number;
                    createdAt: number;
                    discordGuildId: string;
                    discordUserId: string;
                    expiresAt: number;
                    oauthState?: string;
                    selectedUpdatesChannelId?: string;
                    status: "pending" | "bot_joined" | "configured" | "expired";
                    updatedAt: number;
                    userId: Id<"users">;
                  }>;
                  status: "ready";
                  user: {
                    _creationTime: number;
                    _id: Id<"users">;
                    clerkUserId: string;
                    createdAt: number;
                    displayName?: string | null;
                    email: string;
                    imageUrl?: string | null;
                    onboardingCompletedAt?: number;
                    onboardingProvenance?: "pre-rollout" | "post-rollout";
                    onboardingVersion?: number;
                    role: "user" | "staff" | "admin" | "superadmin";
                    status?: "active" | "disabled";
                    updatedAt: number;
                  };
                }
            >;
            getInstallSessionContext: FunctionReference<
              "query",
              "internal",
              {
                discordGuildId?: string;
                installSessionId?: Id<"discordGuildInstallSessions">;
              },
              | { status: "missingUser" }
              | { status: "missingDiscordIdentity" }
              | { status: "notFound" }
              | { status: "forbidden" }
              | {
                  discordAccount: {
                    _creationTime: number;
                    _id: Id<"linkedAccounts">;
                    accessTokenSecretId?: string;
                    avatarUrl?: string;
                    createdAt: number;
                    displayName?: string;
                    expiresAt?: number;
                    externalProvider?: string;
                    provider: "discord" | "kick" | "twitch" | "github";
                    providerAccountId: string;
                    refreshTokenSecretId?: string;
                    scopes: Array<string>;
                    songRequestsEnabled?: boolean;
                    updatedAt: number;
                    userId: Id<"users">;
                    username?: string;
                  };
                  guild: {
                    _creationTime: number;
                    _id: Id<"guilds">;
                    botInstallationVerifiedAt?: number;
                    botJoinedAt?: number;
                    botLeftAt?: number;
                    discordGuildId: string;
                    name: string;
                  } | null;
                  session: {
                    _creationTime: number;
                    _id: Id<"discordGuildInstallSessions">;
                    completedAt?: number;
                    createdAt: number;
                    discordGuildId: string;
                    discordUserId: string;
                    expiresAt: number;
                    oauthState?: string;
                    selectedUpdatesChannelId?: string;
                    status: "pending" | "bot_joined" | "configured" | "expired";
                    updatedAt: number;
                    userId: Id<"users">;
                  };
                  status: "ready";
                  user: {
                    _creationTime: number;
                    _id: Id<"users">;
                    clerkUserId: string;
                    createdAt: number;
                    displayName?: string | null;
                    email: string;
                    imageUrl?: string | null;
                    onboardingCompletedAt?: number;
                    onboardingProvenance?: "pre-rollout" | "post-rollout";
                    onboardingVersion?: number;
                    role: "user" | "staff" | "admin" | "superadmin";
                    status?: "active" | "disabled";
                    updatedAt: number;
                  };
                }
            >;
          };
        };
      };
    };
    internal: {
      guildEntitlements: {
        resolve: FunctionReference<
          "query",
          "internal",
          { discordGuildId: string },
          {
            capabilities: Array<
              "guild.welcome.premium-style" | "guild.twitch.premium-style"
            >;
            capabilityDeadlines: {
              twitchPremiumStyle?: number;
              welcomePremiumStyle?: number;
            };
            state: "active" | "trial" | "grace" | "expired" | "revoked";
            validUntil: number;
          }
        >;
      };
    };
  };
  recognitionActions: {
    deliver: FunctionReference<"action", "internal", {}, null>;
    reconcile: FunctionReference<
      "action",
      "internal",
      {
        investigationId?: Id<"communityAnnouncementOutbox">;
        messageId?: string;
      },
      null
    >;
  };
  twitchChat: {
    cleanup: FunctionReference<
      "mutation",
      "internal",
      {
        broadcasterId: string;
        cursor?: string;
        discordIds: Array<string>;
        userId: Id<"users">;
      },
      null
    >;
    cleanupMembers: FunctionReference<
      "mutation",
      "internal",
      {
        broadcasterId: string;
        cursor?: string;
        discordIds: Array<string>;
        subscription: Id<"twitchEventSubscriptions">;
        userId: Id<"users">;
      },
      null
    >;
    context: FunctionReference<
      "query",
      "internal",
      { userId: Id<"users"> },
      {
        chatState:
          | "disabled"
          | "connecting"
          | "ready"
          | "failed"
          | "providerUnavailable"
          | "revoked"
          | "notConnected";
        discord: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        evidence: string;
        twitch: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        } | null;
      }
    >;
    contextForConsumer: FunctionReference<
      "query",
      "internal",
      { consumer: string },
      null | {
        discord: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        twitch: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        } | null;
      }
    >;
    eligiblePage: FunctionReference<
      "query",
      "internal",
      { cursor?: string },
      { cursor: string | null; userIds: Array<Id<"users">> }
    >;
    expireRuntime: FunctionReference<
      "mutation",
      "internal",
      { updatedAt: number },
      null
    >;
    reportReadiness: FunctionReference<
      "mutation",
      "internal",
      { botId: string; clientId: string },
      null
    >;
    save: FunctionReference<
      "mutation",
      "internal",
      {
        authorization: string;
        broadcasterId?: string;
        evidence: string;
        userId: Id<"users">;
      },
      Array<Id<"twitchEventSubscriptions">>
    >;
    wakeChatRoles: FunctionReference<
      "mutation",
      "internal",
      { cursor?: string; subscription: Id<"twitchEventSubscriptions"> },
      null
    >;
    wakeTwitchRoles: FunctionReference<
      "mutation",
      "internal",
      { cursor?: string },
      null
    >;
  };
  twitchChatActions: {
    migrate: FunctionReference<
      "action",
      "internal",
      { cursor?: string },
      { cursor: string | null; deferred: number; processed: number }
    >;
    retire: FunctionReference<
      "action",
      "internal",
      { cursor?: string },
      { cursor: string | null; processed: number }
    >;
    syncUser: FunctionReference<
      "action",
      "internal",
      { attempt?: number; userId: Id<"users"> },
      null
    >;
  };
  twitchConsent: {
    authorized: FunctionReference<
      "query",
      "internal",
      { subscription: Id<"twitchEventSubscriptions"> },
      boolean
    >;
    begin: FunctionReference<
      "mutation",
      "internal",
      {
        evidence: string;
        nonceHash: string;
        stateHash: string;
        userId: Id<"users">;
      },
      null
    >;
    claim: FunctionReference<
      "mutation",
      "internal",
      { stateHash: string; userId: Id<"users"> },
      {
        _creationTime: number;
        _id: Id<"twitchChatConsents">;
        broadcasterId: string;
        clerkUserId: string;
        clientId: string;
        expiresAt: number;
        issuedAt: number;
        linkedAccount: Id<"linkedAccounts">;
        nonceHash: string;
        revocationVersion: number;
        state: "pending" | "exchanging" | "consumed";
        stateHash: string;
        subscription: Id<"twitchEventSubscriptions">;
        userId: Id<"users">;
      }
    >;
    consume: FunctionReference<
      "mutation",
      "internal",
      { consent: Id<"twitchChatConsents">; evidence: string },
      null
    >;
    expire: FunctionReference<
      "mutation",
      "internal",
      { consent: Id<"twitchChatConsents"> },
      null
    >;
  };
  twitchEventSub: {
    account: FunctionReference<
      "query",
      "internal",
      {},
      {
        discord: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        twitch: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        };
      }
    >;
    acquire: FunctionReference<
      "mutation",
      "internal",
      { lease: string; subscription: Id<"twitchEventSubscriptions"> },
      {
        _creationTime: number;
        _id: Id<"twitchEventSubscriptions">;
        authorizationRevoked?: boolean;
        broadcasterId: string;
        callback: string;
        condition: Record<string, string>;
        consent?: Id<"twitchChatConsents">;
        consumers: Array<string>;
        failure?: string;
        identity: string;
        key: string;
        lease?: string;
        leaseExpiresAt?: number;
        revision: number;
        revocationVersion?: number;
        status:
          | "disabled"
          | "connecting"
          | "ready"
          | "failed"
          | "providerUnavailable"
          | "revoked";
        subscriptionId?: string;
        updatedAt: number;
      } | null
    >;
    announcement: FunctionReference<
      "query",
      "internal",
      { key: string },
      {
        _creationTime: number;
        _id: Id<"twitchAnnouncementConfigs">;
        broadcasterId: string;
        enabled: boolean;
        key: string;
        template?: string;
        updatedAt: number;
        userId: Id<"users">;
      } | null
    >;
    beginDispatch: FunctionReference<
      "mutation",
      "internal",
      {
        attempt: string;
        authorized: boolean;
        expectedEvidenceKey?: string;
        messageId: string;
      },
      boolean
    >;
    cleanupReceipts: FunctionReference<"mutation", "internal", {}, null>;
    confirmationFailed: FunctionReference<
      "mutation",
      "internal",
      {
        repairAttempt?: number;
        subscription: Id<"twitchEventSubscriptions">;
        subscriptionId?: string;
      },
      null
    >;
    dispatchAuthority: FunctionReference<
      "query",
      "internal",
      { broadcasterId: string; key: string },
      {
        discord: {
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        };
        status: "linked";
        twitch: {
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        };
        twitchAccounts: Array<{
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        }>;
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        };
      } | null
    >;
    dispatchRequest: FunctionReference<
      "query",
      "internal",
      { messageId: string },
      { broadcasterId: string; key: string } | null
    >;
    finishDispatch: FunctionReference<
      "mutation",
      "internal",
      { attempt: string; messageId: string; sent: boolean },
      null
    >;
    guildTargets: FunctionReference<
      "query",
      "internal",
      { broadcasterId?: string },
      Array<Id<"twitchEventSubscriptions">>
    >;
    pendingEvents: FunctionReference<
      "query",
      "internal",
      { cursor?: string },
      {
        cursor: string | null;
        events: Array<{
          broadcasterId: string;
          eventJson: string;
          key: string;
          messageId: string;
        }>;
      }
    >;
    reserveEvent: FunctionReference<
      "mutation",
      "internal",
      {
        authorized?: boolean;
        broadcasterId: string;
        eventJson?: string;
        expectedEvidenceKey?: string;
        key: string;
        messageId: string;
      },
      { kind: "pending"; template?: string } | { kind: "ignored" | "terminal" }
    >;
    retryTarget: FunctionReference<
      "query",
      "internal",
      { cursor?: string; key: string; userId: Id<"users"> },
      { cursor: string | null; targets: Array<Id<"twitchEventSubscriptions">> }
    >;
    save: FunctionReference<
      "mutation",
      "internal",
      {
        botId: string;
        broadcasterId: string;
        callback: string;
        enabled: boolean;
        key: string;
        template?: string | null;
      },
      { revision: number; subscriptions: Array<Id<"twitchEventSubscriptions">> }
    >;
    settle: FunctionReference<
      "mutation",
      "internal",
      {
        failure?: string;
        lease: string;
        revision: number;
        status:
          | "disabled"
          | "connecting"
          | "ready"
          | "failed"
          | "providerUnavailable"
          | "revoked";
        subscription: Id<"twitchEventSubscriptions">;
        subscriptionId?: string;
      },
      null
    >;
    subscription: FunctionReference<
      "query",
      "internal",
      { subscription: Id<"twitchEventSubscriptions"> },
      {
        _creationTime: number;
        _id: Id<"twitchEventSubscriptions">;
        authorizationRevoked?: boolean;
        broadcasterId: string;
        callback: string;
        condition: Record<string, string>;
        consent?: Id<"twitchChatConsents">;
        consumers: Array<string>;
        failure?: string;
        identity: string;
        key: string;
        lease?: string;
        leaseExpiresAt?: number;
        revision: number;
        revocationVersion?: number;
        status:
          | "disabled"
          | "connecting"
          | "ready"
          | "failed"
          | "providerUnavailable"
          | "revoked";
        subscriptionId?: string;
        updatedAt: number;
      } | null
    >;
    webhookState: FunctionReference<
      "mutation",
      "internal",
      {
        broadcasterId?: string;
        confirmed?: boolean;
        key?: string;
        reason?: string;
        revoked: boolean;
        subscriptionId: string;
      },
      null
    >;
  };
  twitchEventSubActions: {
    confirmSubscription: FunctionReference<
      "action",
      "internal",
      {
        attempt: number;
        repairAttempt?: number;
        subscription: Id<"twitchEventSubscriptions">;
        subscriptionId?: string;
      },
      null
    >;
    deleteRejected: FunctionReference<
      "action",
      "internal",
      {
        attempt?: number;
        callback: string;
        subscription: Id<"twitchEventSubscriptions">;
        subscriptionId: string;
      },
      null
    >;
    reconcile: FunctionReference<
      "action",
      "internal",
      { attempt?: number; subscription: Id<"twitchEventSubscriptions"> },
      null
    >;
    recover: FunctionReference<
      "action",
      "internal",
      { lease: string; subscription: Id<"twitchEventSubscriptions"> },
      null
    >;
    repairAnnouncementPage: FunctionReference<
      "action",
      "internal",
      { cursor: string; key: string; userId: Id<"users"> },
      null
    >;
  };
  twitchMusic: {
    accountEnabled: FunctionReference<
      "query",
      "internal",
      { clerkUserId: string },
      boolean
    >;
  };
  twitchTimers: {
    begin: FunctionReference<
      "mutation",
      "internal",
      { executionId: string; id: Id<"twitchTimerGroups">; streamId: string },
      boolean
    >;
    claim: FunctionReference<
      "mutation",
      "internal",
      {
        evidence: string;
        id: Id<"twitchTimerGroups">;
        revision: number;
        streamId: string;
        verifiedAt: number;
      },
      null | { executionId: string; expiresAt: number; message: string }
    >;
    claimContext: FunctionReference<
      "query",
      "internal",
      { id: Id<"twitchTimerGroups">; revision: number; streamId: string },
      null | {
        discord: {
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        };
        evidence: string;
        group: {
          _creationTime: number;
          _id: Id<"twitchTimerGroups">;
          broadcasterId: string;
          cursor: number;
          deleted: boolean;
          diagnostic?:
            | "ready"
            | "waitingForStream"
            | "waitingForActivity"
            | "intervalPending"
            | "rateLimited"
            | "queueBusy"
            | "queueExpired"
            | "providerUnavailable"
            | "authorizationRevoked"
            | "failed"
            | "uncertain";
          diagnosticAt?: number;
          enabled: boolean;
          execution?: {
            cursor: number;
            expiresAt: number;
            id: string;
            phase?: "prepared" | "sending" | "uncertain";
            priorAttemptAt?: number;
            revision: number;
            rotation?: string;
            streamId?: string;
          };
          executionSequence?: number;
          intervalMinutes: number;
          lastAttemptAt?: number;
          lastSentAt?: number;
          messages: Array<string>;
          minimumMessages: number;
          name: string;
          order: number;
          revision: number;
          sessionLive?: boolean;
          sessionStartedAt?: number;
          streamId?: string;
          updatedAt: number;
          userId: Id<"users">;
        };
        twitch: {
          _creationTime: number;
          _id: Id<"linkedAccounts">;
          accessTokenSecretId?: string;
          avatarUrl?: string;
          createdAt: number;
          displayName?: string;
          expiresAt?: number;
          externalProvider?: string;
          provider: "discord" | "kick" | "twitch" | "github";
          providerAccountId: string;
          refreshTokenSecretId?: string;
          scopes: Array<string>;
          songRequestsEnabled?: boolean;
          updatedAt: number;
          userId: Id<"users">;
          username?: string;
        };
        user: {
          _creationTime: number;
          _id: Id<"users">;
          clerkUserId: string;
          createdAt: number;
          displayName?: string | null;
          email: string;
          imageUrl?: string | null;
          onboardingCompletedAt?: number;
          onboardingProvenance?: "pre-rollout" | "post-rollout";
          onboardingVersion?: number;
          role: "user" | "staff" | "admin" | "superadmin";
          status?: "active" | "disabled";
          updatedAt: number;
        };
      }
    >;
    diagnose: FunctionReference<
      "mutation",
      "internal",
      {
        id: Id<"twitchTimerGroups">;
        revision: number;
        state:
          | "ready"
          | "waitingForStream"
          | "waitingForActivity"
          | "intervalPending"
          | "rateLimited"
          | "queueBusy"
          | "queueExpired"
          | "providerUnavailable"
          | "authorizationRevoked"
          | "failed"
          | "uncertain";
      },
      null
    >;
    provisionTestGrant: FunctionReference<
      "mutation",
      "internal",
      {
        broadcasterId: string;
        expiresAt: number;
        reason: string;
        userId: Id<"users">;
      },
      null
    >;
    refreshLifecycle: FunctionReference<
      "mutation",
      "internal",
      { userId: Id<"users"> },
      null
    >;
    revokeTestGrant: FunctionReference<
      "mutation",
      "internal",
      { userId: Id<"users"> },
      null
    >;
    runtimePage: FunctionReference<
      "query",
      "internal",
      { cursor?: string; since?: number; until?: number },
      {
        cursor: string | null;
        groups: Array<{
          broadcasterId: string;
          cursor: number;
          enabled: boolean;
          id: Id<"twitchTimerGroups">;
          intervalMinutes: number;
          lastAttemptAt?: number;
          lastSentAt?: number;
          messages: Array<string>;
          minimumMessages: number;
          name: string;
          revision: number;
          sessionLive?: boolean;
          sessionStartedAt?: number;
          streamId?: string;
        }>;
        startedAt: number;
      }
    >;
    session: FunctionReference<
      "mutation",
      "internal",
      {
        broadcasterId: string;
        eventAt?: number;
        observedAt: number;
        startedAt?: number;
        streamId?: string;
      },
      boolean
    >;
    settle: FunctionReference<
      "mutation",
      "internal",
      {
        definite?: boolean;
        executionId: string;
        id: Id<"twitchTimerGroups">;
        sent: boolean;
        state?:
          | "ready"
          | "waitingForStream"
          | "waitingForActivity"
          | "intervalPending"
          | "rateLimited"
          | "queueBusy"
          | "queueExpired"
          | "providerUnavailable"
          | "authorizationRevoked"
          | "failed"
          | "uncertain";
      },
      number | null
    >;
  };
};

export declare const components: {};
