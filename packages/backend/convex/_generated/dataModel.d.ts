/* eslint-disable */
/**
 * Generated data model types.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type {
  DocumentByName,
  TableNamesInDataModel,
  SystemTableNames,
  AnyDataModel,
} from "convex/server";
import type { GenericId } from "convex/values";

/**
 * A type describing your Convex data model.
 *
 * This type includes information about what tables you have, the type of
 * documents stored in those tables, and the indexes defined on them.
 *
 * This type is used to parameterize methods like `queryGeneric` and
 * `mutationGeneric` to make them type-safe.
 */

export type DataModel = {
  appFeatureGates: {
    document: {
      createdAt: number;
      enabled: boolean;
      enabledForClerkUserIds?: Array<string>;
      key: "discordRuntimeIncidents" | "cleoDiscordProfileWidgetPublishing";
      updatedAt: number;
      _id: Id<"appFeatureGates">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "createdAt"
      | "enabled"
      | "enabledForClerkUserIds"
      | "key"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_key: ["key", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  billingCatalogueOperations: {
    document: {
      accountId: string;
      completedAt?: number;
      createdAt: number;
      dispatched?: boolean;
      key: string;
      leaseUntil: number;
      rejection?: string;
      request: string;
      result?: string;
      userId: Id<"users">;
      worker: string;
      _id: Id<"billingCatalogueOperations">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "accountId"
      | "completedAt"
      | "createdAt"
      | "dispatched"
      | "key"
      | "leaseUntil"
      | "rejection"
      | "request"
      | "result"
      | "userId"
      | "worker";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_created: ["createdAt", "_creationTime"];
      by_user_completed: ["userId", "completedAt", "_creationTime"];
      by_user_key: ["userId", "key", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  billingCustomers: {
    document: {
      clerkUserId: string;
      createdAt: number;
      stripeCustomerId: string;
      userId: Id<"users">;
      _id: Id<"billingCustomers">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "clerkUserId"
      | "createdAt"
      | "stripeCustomerId"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_stripe_customer_id: ["stripeCustomerId", "_creationTime"];
      by_user_id: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  billingEvents: {
    document: {
      eventCreatedAt: number;
      eventId: string;
      outcome: "applied" | "stale";
      payload: string;
      receivedAt: number;
      revision: number;
      stripeSubscriptionId: string;
      _id: Id<"billingEvents">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "eventCreatedAt"
      | "eventId"
      | "outcome"
      | "payload"
      | "receivedAt"
      | "revision"
      | "stripeSubscriptionId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_event_id: ["eventId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  cleoPetBattleRecords: {
    document: {
      createdAt: number;
      mode: "unranked" | "ranked" | "event";
      occurredAt: number;
      opponentSnapshot: { level: number; speciesKey: string };
      outcome: "win" | "loss" | "draw";
      petId: Id<"cleoPets">;
      ratingAfter: number;
      ratingBefore: number;
      rewardSnapshot: {
        bondAwarded: number;
        cosmeticKey?: string;
        xpAwarded: number;
      };
      seasonKey: string;
      streakAfter: number;
      userId: Id<"users">;
      _id: Id<"cleoPetBattleRecords">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "createdAt"
      | "mode"
      | "occurredAt"
      | "opponentSnapshot"
      | "opponentSnapshot.level"
      | "opponentSnapshot.speciesKey"
      | "outcome"
      | "petId"
      | "ratingAfter"
      | "ratingBefore"
      | "rewardSnapshot"
      | "rewardSnapshot.bondAwarded"
      | "rewardSnapshot.cosmeticKey"
      | "rewardSnapshot.xpAwarded"
      | "seasonKey"
      | "streakAfter"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_pet_id_and_occurred_at: ["petId", "occurredAt", "_creationTime"];
      by_season_key_and_rating_after: [
        "seasonKey",
        "ratingAfter",
        "_creationTime",
      ];
      by_user_id_and_occurred_at: ["userId", "occurredAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  cleoPetInventories: {
    document: {
      consumableEventEntries: number;
      consumableUnrankedEnergy: number;
      createdAt: number;
      discoveredSpeciesKeys: Array<string>;
      unlockedCosmeticKeys: Array<string>;
      updatedAt: number;
      userId: Id<"users">;
      _id: Id<"cleoPetInventories">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "consumableEventEntries"
      | "consumableUnrankedEnergy"
      | "createdAt"
      | "discoveredSpeciesKeys"
      | "unlockedCosmeticKeys"
      | "updatedAt"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_user_id: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  cleoPets: {
    document: {
      baseStats: {
        focus: number;
        guard: number;
        power: number;
        speed: number;
        vitality: number;
      };
      battleSummary: {
        bestStreak: number;
        currentStreak: number;
        draws: number;
        losses: number;
        rank:
          | "unranked"
          | "bronze"
          | "silver"
          | "gold"
          | "platinum"
          | "diamond"
          | "master";
        rating: number;
        seasonPoints: number;
        seasonTier:
          | "unranked"
          | "bronze"
          | "silver"
          | "gold"
          | "platinum"
          | "diamond"
          | "master";
        wins: number;
      };
      bond: number;
      derivedStats: {
        focus: number;
        guard: number;
        power: number;
        speed: number;
        vitality: number;
      };
      element:
        "neutral" | "ember" | "tide" | "bloom" | "spark" | "frost" | "shadow";
      equippedCosmeticKeys: Array<string>;
      evolutionStage: "base" | "evolved" | "ascended";
      growthStats: {
        focus: number;
        guard: number;
        power: number;
        speed: number;
        vitality: number;
      };
      level: number;
      mood: number;
      name?: string;
      obtainedAt: number;
      ownerUserId: Id<"users">;
      rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";
      speciesKey: string;
      updatedAt: number;
      xp: number;
      _id: Id<"cleoPets">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "baseStats"
      | "baseStats.focus"
      | "baseStats.guard"
      | "baseStats.power"
      | "baseStats.speed"
      | "baseStats.vitality"
      | "battleSummary"
      | "battleSummary.bestStreak"
      | "battleSummary.currentStreak"
      | "battleSummary.draws"
      | "battleSummary.losses"
      | "battleSummary.rank"
      | "battleSummary.rating"
      | "battleSummary.seasonPoints"
      | "battleSummary.seasonTier"
      | "battleSummary.wins"
      | "bond"
      | "derivedStats"
      | "derivedStats.focus"
      | "derivedStats.guard"
      | "derivedStats.power"
      | "derivedStats.speed"
      | "derivedStats.vitality"
      | "element"
      | "equippedCosmeticKeys"
      | "evolutionStage"
      | "growthStats"
      | "growthStats.focus"
      | "growthStats.guard"
      | "growthStats.power"
      | "growthStats.speed"
      | "growthStats.vitality"
      | "level"
      | "mood"
      | "name"
      | "obtainedAt"
      | "ownerUserId"
      | "rarity"
      | "speciesKey"
      | "updatedAt"
      | "xp";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_owner_user_id: ["ownerUserId", "_creationTime"];
      by_owner_user_id_and_obtained_at: [
        "ownerUserId",
        "obtainedAt",
        "_creationTime",
      ];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  cleoProfiles: {
    document: {
      activePetId?: Id<"cleoPets">;
      activeTitleKey?: string;
      cardFrameKey?: string;
      cardLayoutKey?: string;
      cardMode: "pet" | "battle" | "trainer" | "season" | "collection";
      cardThemeKey?: string;
      createdAt: number;
      developerForgeSnapshot?: {
        activeRelease?: string;
        blockerCount?: number;
        cachedAt: number;
        currentFocus?: string;
        progressPercent?: number;
        shippedCount?: number;
      };
      publicEnabled: boolean;
      publicSlug?: string;
      showDeveloperBadge: boolean;
      updatedAt: number;
      userId: Id<"users">;
      visibleFields: Array<
        | "display-name"
        | "active-title"
        | "pet-name"
        | "species"
        | "rarity"
        | "element"
        | "level"
        | "mood"
        | "bond"
        | "evolution-stage"
        | "rank"
        | "wins"
        | "losses"
        | "streak"
        | "season-tier"
        | "season-points"
        | "collection-progress"
        | "developer-badge"
        | "developer-active-release"
        | "developer-progress"
        | "developer-current-focus"
        | "developer-shipped-count"
        | "developer-blocker-count"
      >;
      _id: Id<"cleoProfiles">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "activePetId"
      | "activeTitleKey"
      | "cardFrameKey"
      | "cardLayoutKey"
      | "cardMode"
      | "cardThemeKey"
      | "createdAt"
      | "developerForgeSnapshot"
      | "developerForgeSnapshot.activeRelease"
      | "developerForgeSnapshot.blockerCount"
      | "developerForgeSnapshot.cachedAt"
      | "developerForgeSnapshot.currentFocus"
      | "developerForgeSnapshot.progressPercent"
      | "developerForgeSnapshot.shippedCount"
      | "publicEnabled"
      | "publicSlug"
      | "showDeveloperBadge"
      | "updatedAt"
      | "userId"
      | "visibleFields";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_public_slug: ["publicSlug", "_creationTime"];
      by_user_id: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  communityAnnouncementOutbox: {
    document: {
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
      _id: Id<"communityAnnouncementOutbox">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "activationId"
      | "attempt"
      | "key"
      | "messageId"
      | "state"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_key: ["key", "_creationTime"];
      by_state: ["state", "_creationTime"];
      by_state_updated: ["state", "updatedAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  communityPayments: {
    document: {
      chargeId?: string;
      invoiceId: string;
      paymentIntentId?: string;
      subscriptionId: string;
      _id: Id<"communityPayments">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "chargeId"
      | "invoiceId"
      | "paymentIntentId"
      | "subscriptionId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_charge: ["chargeId", "_creationTime"];
      by_invoice: ["invoiceId", "_creationTime"];
      by_payment_intent: ["paymentIntentId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  communityPreferences: {
    document: {
      guildId: Id<"guilds">;
      publishIdentity: boolean;
      revision: number;
      updatedAt: number;
      _id: Id<"communityPreferences">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "guildId"
      | "publishIdentity"
      | "revision"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_guild: ["guildId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  communityRoleJobs: {
    document: {
      attemptedAccountId?: Id<"linkedAccounts">;
      attemptedRefreshId?: Id<"discordGuildRefreshes">;
      attemptedRefreshRevision?: number;
      attemptedRevision?: number;
      attempts: number;
      authorityUntil?: number;
      discordUserId: string;
      lastSuccessfulRevision?: number;
      leaseUntil: number;
      nextAt: number;
      recoverAt?: number;
      refreshQueuedRevision?: number;
      revision: number;
      worker?: string;
      _id: Id<"communityRoleJobs">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "attemptedAccountId"
      | "attemptedRefreshId"
      | "attemptedRefreshRevision"
      | "attemptedRevision"
      | "attempts"
      | "authorityUntil"
      | "discordUserId"
      | "lastSuccessfulRevision"
      | "leaseUntil"
      | "nextAt"
      | "recoverAt"
      | "refreshQueuedRevision"
      | "revision"
      | "worker";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_due: ["nextAt", "_creationTime"];
      by_user: ["discordUserId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  communityRoleTestGrants: {
    document: {
      createdAt: number;
      discordUserId: string;
      expiresAt: number;
      grantedBy: Id<"users">;
      linkedAccountId: Id<"linkedAccounts">;
      reason: string;
      revocationReason?: string;
      revokedAt?: number;
      revokedBy?: Id<"users">;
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
      _id: Id<"communityRoleTestGrants">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "createdAt"
      | "discordUserId"
      | "expiresAt"
      | "grantedBy"
      | "linkedAccountId"
      | "reason"
      | "revocationReason"
      | "revokedAt"
      | "revokedBy"
      | "roles"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_user: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordBotRuntimeErrors: {
    document: {
      commandName?: string;
      createdAt: number;
      discordGuildId?: string;
      eventName?: string;
      fingerprint: string;
      firstSeenAt: number;
      guildId?: Id<"guilds">;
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
      stack?: string;
      updatedAt: number;
      _id: Id<"discordBotRuntimeErrors">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "commandName"
      | "createdAt"
      | "discordGuildId"
      | "eventName"
      | "fingerprint"
      | "firstSeenAt"
      | "guildId"
      | "lastSeenAt"
      | "message"
      | "metadata"
      | `metadata.${string}`
      | "occurrenceCount"
      | "operation"
      | "serviceArea"
      | "severity"
      | "stack"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_discord_guild_id_and_last_seen_at: [
        "discordGuildId",
        "lastSeenAt",
        "_creationTime",
      ];
      by_fingerprint: ["fingerprint", "_creationTime"];
      by_guild_id_and_last_seen_at: ["guildId", "lastSeenAt", "_creationTime"];
      by_last_seen_at: ["lastSeenAt", "_creationTime"];
      by_service_area_and_last_seen_at: [
        "serviceArea",
        "lastSeenAt",
        "_creationTime",
      ];
      by_severity_and_last_seen_at: ["severity", "lastSeenAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordConnectionSessions: {
    document: {
      consumed: boolean;
      discordUserId: string;
      expiresAt: number;
      purpose: "install" | "roles";
      stateHash: string;
      userId: Id<"users">;
      _id: Id<"discordConnectionSessions">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "consumed"
      | "discordUserId"
      | "expiresAt"
      | "purpose"
      | "stateHash"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_state: ["stateHash", "_creationTime"];
      by_user: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordGuildEvents: {
    document: {
      actorDiscordUserId?: string;
      channelId?: string;
      createdAt: number;
      dedupeKey: string;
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
      guildId?: Id<"guilds">;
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
                      >
                  >
              >
          >;
      occurredAt: number;
      reason?: string;
      roleId?: string;
      targetDiscordId?: string;
      targetDisplayName?: string;
      targetType: "member" | "user" | "channel" | "role" | "message";
      _id: Id<"discordGuildEvents">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "actorDiscordUserId"
      | "channelId"
      | "createdAt"
      | "dedupeKey"
      | "discordGuildId"
      | "eventType"
      | "guildId"
      | "metadata"
      | `metadata.${string}`
      | "occurredAt"
      | "reason"
      | "roleId"
      | "targetDiscordId"
      | "targetDisplayName"
      | "targetType";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_dedupe_key: ["dedupeKey", "_creationTime"];
      by_discord_guild_id_and_occurred_at: [
        "discordGuildId",
        "occurredAt",
        "_creationTime",
      ];
      by_event_type_and_occurred_at: [
        "eventType",
        "occurredAt",
        "_creationTime",
      ];
      by_guild_id_and_occurred_at: ["guildId", "occurredAt", "_creationTime"];
      by_occurred_at: ["occurredAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordGuildInstallSessions: {
    document: {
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
      _id: Id<"discordGuildInstallSessions">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "completedAt"
      | "createdAt"
      | "discordGuildId"
      | "discordUserId"
      | "expiresAt"
      | "oauthState"
      | "selectedUpdatesChannelId"
      | "status"
      | "updatedAt"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_discord_guild_id: ["discordGuildId", "_creationTime"];
      by_discord_user_id_and_status: [
        "discordUserId",
        "status",
        "_creationTime",
      ];
      by_guild_user_discord_user_status_expires_at: [
        "discordGuildId",
        "userId",
        "discordUserId",
        "status",
        "expiresAt",
        "_creationTime",
      ];
      by_user_id_and_status: ["userId", "status", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordGuildMemberships: {
    document: {
      canManage: boolean;
      createdAt: number;
      discordGuildId?: string;
      discordUserId: string;
      guildId: Id<"guilds">;
      isOwner?: boolean;
      lastOpenedAt?: number;
      lastSyncedAt?: number;
      managementVerificationSource?: "discord-bot" | "discord-oauth" | "manual";
      managementVerifiedAt?: number;
      permissions?: string;
      revokedAt?: number;
      updatedAt: number;
      userId?: Id<"users">;
      _id: Id<"discordGuildMemberships">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "canManage"
      | "createdAt"
      | "discordGuildId"
      | "discordUserId"
      | "guildId"
      | "isOwner"
      | "lastOpenedAt"
      | "lastSyncedAt"
      | "managementVerificationSource"
      | "managementVerifiedAt"
      | "permissions"
      | "revokedAt"
      | "updatedAt"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_discord_management: [
        "discordUserId",
        "canManage",
        "managementVerifiedAt",
        "_creationTime",
      ];
      by_discord_user_and_discord_guild_id: [
        "discordUserId",
        "discordGuildId",
        "_creationTime",
      ];
      by_discord_user_id: ["discordUserId", "_creationTime"];
      by_guild_id: ["guildId", "_creationTime"];
      by_guild_id_and_discord_user_id: [
        "guildId",
        "discordUserId",
        "_creationTime",
      ];
      by_user_id: ["userId", "_creationTime"];
      by_user_id_and_guild_id: ["userId", "guildId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordGuildRefreshes: {
    document: {
      cursor?: string;
      discordUserId: string;
      guilds: Array<{ id: string; owner?: boolean; permissions?: string }>;
      invalidatedAt?: number;
      linkedAccountId: Id<"linkedAccounts">;
      offset: number;
      phase: "existing" | "incoming";
      reconciliation: boolean;
      revision: number;
      startedAt: number;
      state: "pending" | "complete" | "failed";
      userId: Id<"users">;
      _id: Id<"discordGuildRefreshes">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "cursor"
      | "discordUserId"
      | "guilds"
      | "invalidatedAt"
      | "linkedAccountId"
      | "offset"
      | "phase"
      | "reconciliation"
      | "revision"
      | "startedAt"
      | "state"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_discord_user: ["discordUserId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordModerationActions: {
    document: {
      actionType: "ban" | "kick";
      actorDiscordUserId: string;
      createdAt: number;
      discordGuildId: string;
      failureCode?: string;
      guildId?: Id<"guilds">;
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
                      >
                  >
              >
          >;
      occurredAt: number;
      operationId: string;
      reason?: string;
      result: "success" | "failed" | "denied";
      targetDiscordUserId: string;
      _id: Id<"discordModerationActions">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "actionType"
      | "actorDiscordUserId"
      | "createdAt"
      | "discordGuildId"
      | "failureCode"
      | "guildId"
      | "metadata"
      | `metadata.${string}`
      | "occurredAt"
      | "operationId"
      | "reason"
      | "result"
      | "targetDiscordUserId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_action_type_and_occurred_at: [
        "actionType",
        "occurredAt",
        "_creationTime",
      ];
      by_actor_discord_user_id_and_occurred_at: [
        "actorDiscordUserId",
        "occurredAt",
        "_creationTime",
      ];
      by_discord_guild_id_and_occurred_at: [
        "discordGuildId",
        "occurredAt",
        "_creationTime",
      ];
      by_guild_id_and_occurred_at: ["guildId", "occurredAt", "_creationTime"];
      by_occurred_at: ["occurredAt", "_creationTime"];
      by_operation_id: ["operationId", "_creationTime"];
      by_target_discord_user_id_and_occurred_at: [
        "targetDiscordUserId",
        "occurredAt",
        "_creationTime",
      ];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordModerationPolicies: {
    document: {
      enforcement: boolean;
      health?: string;
      leaseUntil?: number;
      policyJSON: string;
      revision: number;
      scopeId: string;
      updatedAt: number;
      userId: Id<"users">;
      worker?: string;
      _id: Id<"discordModerationPolicies">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "enforcement"
      | "health"
      | "leaseUntil"
      | "policyJSON"
      | "revision"
      | "scopeId"
      | "updatedAt"
      | "userId"
      | "worker";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_scope: ["scopeId", "_creationTime"];
      by_updated: ["updatedAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordRoleConnections: {
    document: {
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
      _id: Id<"discordRoleConnections">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "authorizedAt"
      | "discordUserId"
      | "encryptedTokens"
      | "expiresAt"
      | "leaseUntil"
      | "publishedMetadata"
      | "revision"
      | "revokedAt"
      | "tokenSource"
      | "updatedAt"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_active_due: ["revokedAt", "updatedAt", "_creationTime"];
      by_updated: ["updatedAt", "_creationTime"];
      by_user: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  discordUserInstallations: {
    document: {
      discordUserId: string;
      eventKey: string;
      evidenceAt: number;
      expiresAt: number;
      state: "active" | "uncertain" | "revoked";
      _id: Id<"discordUserInstallations">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "discordUserId"
      | "eventKey"
      | "evidenceAt"
      | "expiresAt"
      | "state";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_discord_user: ["discordUserId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  errorLogs: {
    document: {
      createdAt: number;
      discordGuildId?: string;
      guildId?: string;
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
                      >
                  >
              >
          >;
      source: "dashboard" | "discord-bot" | "kick-bot" | "ws-relay" | "backend";
      stack?: string;
      _id: Id<"errorLogs">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "createdAt"
      | "discordGuildId"
      | "guildId"
      | "level"
      | "message"
      | "metadata"
      | `metadata.${string}`
      | "source"
      | "stack";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_level_and_created_at: ["level", "createdAt", "_creationTime"];
      by_source_and_created_at: ["source", "createdAt", "_creationTime"];
      by_source_and_discord_guild_id_and_created_at: [
        "source",
        "discordGuildId",
        "createdAt",
        "_creationTime",
      ];
      by_source_and_guild_id_and_created_at: [
        "source",
        "guildId",
        "createdAt",
        "_creationTime",
      ];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guildAuditEvents: {
    document: {
      actorDiscordUserId?: string;
      actorDisplayName?: string;
      actorUserId?: Id<"users">;
      createdAt: number;
      discordGuildId: string;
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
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
                        | Record<string, null | boolean | number | string>
                      >
                    | Record<
                        string,
                        | null
                        | boolean
                        | number
                        | string
                        | Array<null | boolean | number | string>
                        | Record<string, null | boolean | number | string>
                      >
                  >
              >
          >;
      occurredAt: number;
      source: "dashboard" | "discord-audit-log" | "bot-action";
      summary: string;
      targetDiscordId?: string;
      targetType?: string;
      _id: Id<"guildAuditEvents">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "actorDiscordUserId"
      | "actorDisplayName"
      | "actorUserId"
      | "createdAt"
      | "discordGuildId"
      | "eventType"
      | "externalId"
      | "guildId"
      | "metadata"
      | `metadata.${string}`
      | "occurredAt"
      | "source"
      | "summary"
      | "targetDiscordId"
      | "targetType";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_guild_id_and_external_id: ["guildId", "externalId", "_creationTime"];
      by_guild_id_and_occurred_at: ["guildId", "occurredAt", "_creationTime"];
      by_guild_id_and_source_and_occurred_at: [
        "guildId",
        "source",
        "occurredAt",
        "_creationTime",
      ];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guildAuditLogSyncStates: {
    document: {
      createdAt: number;
      discordGuildId: string;
      guildId: Id<"guilds">;
      lastSyncError?: string;
      lastSyncStatus:
        | "ready"
        | "pendingBotSync"
        | "discordBotTokenUnavailable"
        | "discordApiUnavailable";
      lastSyncedAt?: number;
      newestDiscordAuditLogId?: string;
      newestOccurredAt?: number;
      updatedAt: number;
      _id: Id<"guildAuditLogSyncStates">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "createdAt"
      | "discordGuildId"
      | "guildId"
      | "lastSyncedAt"
      | "lastSyncError"
      | "lastSyncStatus"
      | "newestDiscordAuditLogId"
      | "newestOccurredAt"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_discord_guild_id: ["discordGuildId", "_creationTime"];
      by_guild_id: ["guildId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guildBillingPrices: {
    document: {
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
      _id: Id<"guildBillingPrices">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "enabled"
      | "sale"
      | "sale.accountId"
      | "sale.terms"
      | "sale.terms.currency"
      | "sale.terms.interval"
      | "sale.terms.intervalCount"
      | "sale.terms.name"
      | "sale.terms.unitAmount"
      | "stripePriceId"
      | "stripeProductId"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_product: ["stripeProductId", "_creationTime"];
      by_sale_account: ["sale.accountId", "_creationTime"];
      by_stripe_price_id: ["stripePriceId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guildConfigs: {
    document: {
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
      _id: Id<"guildConfigs">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "aiEnabled"
      | "announcementChannelId"
      | "commandPrefix"
      | "createdAt"
      | "guildId"
      | "logChannelId"
      | "loggingEnabled"
      | "logLevel"
      | "moderationEnabled"
      | "modLogChannelId"
      | "updatedAt"
      | "updatesChannelId"
      | "welcomeChannelId"
      | "welcomeEnabled"
      | "welcomeStyle"
      | "welcomeStyle.align"
      | "welcomeStyle.greeting"
      | "welcomeStyle.palette"
      | "welcomeStyle.preset"
      | "welcomeSubtext";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_guild_id: ["guildId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guildEntitlementGrants: {
    document: {
      capabilities: Array<
        "guild.welcome.premium-style" | "guild.twitch.premium-style"
      >;
      category: "complimentary" | "staff" | "test";
      createdAt: number;
      discordGuildId: string;
      endsAt: number;
      grantKey: string;
      guildId: Id<"guilds">;
      issuedBy: Id<"users">;
      reason: string;
      revocationReason?: string;
      revokedAt?: number;
      revokedBy?: Id<"users">;
      startsAt: number;
      _id: Id<"guildEntitlementGrants">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "capabilities"
      | "category"
      | "createdAt"
      | "discordGuildId"
      | "endsAt"
      | "grantKey"
      | "guildId"
      | "issuedBy"
      | "reason"
      | "revocationReason"
      | "revokedAt"
      | "revokedBy"
      | "startsAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_grant_key: ["grantKey", "_creationTime"];
      by_guild_id: ["guildId", "_creationTime"];
      by_guild_revocation_end: [
        "guildId",
        "revokedAt",
        "endsAt",
        "_creationTime",
      ];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guildLiveNotificationConfigs: {
    document: {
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
      _id: Id<"guildLiveNotificationConfigs">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "broadcasterId"
      | "createdAt"
      | "guildId"
      | "liveNotificationChannelId"
      | "liveNotificationMentionMode"
      | "liveNotificationRoleId"
      | "liveNotificationsEnabled"
      | "ownerDiscordId"
      | "ownerUserId"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_broadcaster: [
        "broadcasterId",
        "liveNotificationsEnabled",
        "_creationTime",
      ];
      by_enabled: ["liveNotificationsEnabled", "_creationTime"];
      by_guild_id: ["guildId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guilds: {
    document: {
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
      _id: Id<"guilds">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "botInstallationVerifiedAt"
      | "botJoinedAt"
      | "botLeftAt"
      | "cleanedUpForLeftAt"
      | "createdAt"
      | "description"
      | "discordGuildId"
      | "iconHash"
      | "iconUrl"
      | "lastOpenedAt"
      | "lastSyncedAt"
      | "memberCount"
      | "name"
      | "ownerDiscordId"
      | "pendingCleanupAt"
      | "presenceCount"
      | "readyShardCount"
      | "readyShardId"
      | "readyShardKey"
      | "staffMetricsTracked"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_bot_installation_verified_at: [
        "botInstallationVerifiedAt",
        "_creationTime",
      ];
      by_bot_joined_at: ["botJoinedAt", "_creationTime"];
      by_bot_left_at: ["botLeftAt", "_creationTime"];
      by_bot_left_at_and_member_count: [
        "botLeftAt",
        "memberCount",
        "_creationTime",
      ];
      by_discord_guild_id: ["discordGuildId", "_creationTime"];
      by_pending_cleanup: ["pendingCleanupAt", "_creationTime"];
      by_ready_shard_key: ["readyShardKey", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guildSubscriptions: {
    document: {
      cancelAtPeriodEnd: boolean;
      canceledAt?: number;
      createdAt: number;
      customerId: Id<"billingCustomers">;
      discordGuildId: string;
      endsAt: number;
      eventCreatedAt: number;
      graceEndsAt?: number;
      guildId: Id<"guilds">;
      lastEventId: string;
      nextReconcileAt?: number | null;
      paymentFailedAt?: number;
      reconciledAt: number;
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
      stripePriceId: string;
      stripeProductId: string;
      stripeSubscriptionId: string;
      trialEndsAt?: number;
      updatedAt: number;
      _id: Id<"guildSubscriptions">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "cancelAtPeriodEnd"
      | "canceledAt"
      | "createdAt"
      | "customerId"
      | "discordGuildId"
      | "endsAt"
      | "eventCreatedAt"
      | "graceEndsAt"
      | "guildId"
      | "lastEventId"
      | "nextReconcileAt"
      | "paymentFailedAt"
      | "reconciledAt"
      | "revision"
      | "revokedAt"
      | "startsAt"
      | "status"
      | "stripePriceId"
      | "stripeProductId"
      | "stripeSubscriptionId"
      | "trialEndsAt"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_customer_id: ["customerId", "_creationTime"];
      by_guild_id: ["guildId", "_creationTime"];
      by_guild_status_end: ["guildId", "status", "endsAt", "_creationTime"];
      by_guild_status_grace: [
        "guildId",
        "status",
        "graceEndsAt",
        "_creationTime",
      ];
      by_reconcile_due: ["nextReconcileAt", "_creationTime"];
      by_stripe_subscription_id: ["stripeSubscriptionId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  guildSupportConfigs: {
    document: {
      createdAt: number;
      enabled: boolean;
      escalationPolicy: "none" | "jcn-product-only";
      guildId: Id<"guilds">;
      staffRoleIds: Array<string>;
      targetId?: string;
      targetType: "channel" | "thread" | "forum";
      transcriptPolicy: "metadata-only" | "explicit-messages";
      updatedAt: number;
      _id: Id<"guildSupportConfigs">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "createdAt"
      | "enabled"
      | "escalationPolicy"
      | "guildId"
      | "staffRoleIds"
      | "targetId"
      | "targetType"
      | "transcriptPolicy"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_guild_id: ["guildId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  integrationReceipts: {
    document: {
      createdAt: number;
      key: string;
      provider: string;
      _id: Id<"integrationReceipts">;
      _creationTime: number;
    };
    fieldPaths: "_creationTime" | "_id" | "createdAt" | "key" | "provider";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_created: ["createdAt", "_creationTime"];
      by_provider_key: ["provider", "key", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  linkedAccounts: {
    document: {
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
      _id: Id<"linkedAccounts">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "accessTokenSecretId"
      | "avatarUrl"
      | "createdAt"
      | "displayName"
      | "expiresAt"
      | "externalProvider"
      | "provider"
      | "providerAccountId"
      | "refreshTokenSecretId"
      | "scopes"
      | "songRequestsEnabled"
      | "updatedAt"
      | "userId"
      | "username";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_provider_and_provider_account_id: [
        "provider",
        "providerAccountId",
        "_creationTime",
      ];
      by_user_id: ["userId", "_creationTime"];
      by_user_provider: ["userId", "provider", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  paidCommunityActivations: {
    document: {
      announce: boolean;
      discordUserId: string;
      displayRole: boolean;
      firstPaidInvoiceId: string;
      guildId: Id<"guilds">;
      paidUntil: number;
      purchaserKind: "owner" | "administrator";
      revoked: boolean;
      subscriptionId: string;
      testMode: boolean;
      updatedAt: number;
      userId: Id<"users">;
      _id: Id<"paidCommunityActivations">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "announce"
      | "discordUserId"
      | "displayRole"
      | "firstPaidInvoiceId"
      | "guildId"
      | "paidUntil"
      | "purchaserKind"
      | "revoked"
      | "subscriptionId"
      | "testMode"
      | "updatedAt"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_guild: ["guildId", "_creationTime"];
      by_guild_active_end: ["guildId", "revoked", "paidUntil", "_creationTime"];
      by_subscription: ["subscriptionId", "_creationTime"];
      by_user: ["userId", "_creationTime"];
      by_user_recognition: [
        "userId",
        "discordUserId",
        "revoked",
        "testMode",
        "displayRole",
        "paidUntil",
        "_creationTime",
      ];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  premiumCheckouts: {
    document: {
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
      _id: Id<"premiumCheckouts">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "announce"
      | "closedAt"
      | "createdAt"
      | "creationStartedAt"
      | "discordUserId"
      | "displayRole"
      | "expiresAt"
      | "guildId"
      | "key"
      | "purchaserKind"
      | "selection"
      | "selection.priceId"
      | "selection.productId"
      | "sessionId"
      | "url"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_guild: ["guildId", "_creationTime"];
      by_key: ["key", "_creationTime"];
      by_session: ["sessionId", "_creationTime"];
      by_user_open: ["userId", "closedAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  staffDiscordMetrics: {
    document: {
      activeGuildCount: number;
      key: "discord";
      memberCount: number;
      updatedAt: number;
      _id: Id<"staffDiscordMetrics">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "activeGuildCount"
      | "key"
      | "memberCount"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_key: ["key", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  stripeReconciliationLocks: {
    document: {
      leaseUntil: number;
      subscriptionId: string;
      worker: string;
      _id: Id<"stripeReconciliationLocks">;
      _creationTime: number;
    };
    fieldPaths:
      "_creationTime" | "_id" | "leaseUntil" | "subscriptionId" | "worker";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_subscription: ["subscriptionId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  supportTicketMessages: {
    document: {
      authorDiscordUserId: string;
      authorType: "requester";
      body: string;
      createdAt: number;
      ticketId: Id<"supportTickets">;
      _id: Id<"supportTicketMessages">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "authorDiscordUserId"
      | "authorType"
      | "body"
      | "createdAt"
      | "ticketId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_ticket_id_and_created_at: ["ticketId", "createdAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  supportTickets: {
    document: {
      activeKey?: string;
      closedAt?: number;
      createdAt: number;
      discordGuildId?: string;
      escalationPolicy: "none" | "jcn-product-only";
      guildId?: Id<"guilds">;
      lastActivityAt: number;
      lastOpenedAt: number;
      openCount: number;
      requesterDiscordUserId: string;
      requesterUserId?: Id<"users">;
      resolvedAt?: number;
      routingTargetId?: string;
      routingTargetType?: "channel" | "thread" | "forum";
      routingThreadId?: string;
      scope: "jcn" | "guild";
      source: "discord-help";
      status:
        | "open"
        | "waiting-on-requester"
        | "waiting-on-staff"
        | "resolved"
        | "closed";
      transcriptPolicy: "metadata-only" | "explicit-messages";
      updatedAt: number;
      _id: Id<"supportTickets">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "activeKey"
      | "closedAt"
      | "createdAt"
      | "discordGuildId"
      | "escalationPolicy"
      | "guildId"
      | "lastActivityAt"
      | "lastOpenedAt"
      | "openCount"
      | "requesterDiscordUserId"
      | "requesterUserId"
      | "resolvedAt"
      | "routingTargetId"
      | "routingTargetType"
      | "routingThreadId"
      | "scope"
      | "source"
      | "status"
      | "transcriptPolicy"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_active_key: ["activeKey", "_creationTime"];
      by_guild_id_and_updated_at: ["guildId", "updatedAt", "_creationTime"];
      by_requester_discord_user_id_and_updated_at: [
        "requesterDiscordUserId",
        "updatedAt",
        "_creationTime",
      ];
      by_scope_and_updated_at: ["scope", "updatedAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchAnnouncementConfigs: {
    document: {
      broadcasterId: string;
      enabled: boolean;
      key: string;
      template?: string;
      updatedAt: number;
      userId: Id<"users">;
      _id: Id<"twitchAnnouncementConfigs">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "broadcasterId"
      | "enabled"
      | "key"
      | "template"
      | "updatedAt"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_broadcaster_key: ["broadcasterId", "key", "_creationTime"];
      by_user_key: ["userId", "key", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchBotRuntime: {
    document: {
      botId: string;
      clientId: string;
      key: "chat-v1";
      updatedAt: number;
      _id: Id<"twitchBotRuntime">;
      _creationTime: number;
    };
    fieldPaths:
      "_creationTime" | "_id" | "botId" | "clientId" | "key" | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_key: ["key", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchChatConnections: {
    document: {
      authorization: string;
      checkedAt: number;
      lastVerifiedAt?: number;
      userId: Id<"users">;
      verifiedAccountId?: Id<"linkedAccounts">;
      _id: Id<"twitchChatConnections">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "authorization"
      | "checkedAt"
      | "lastVerifiedAt"
      | "userId"
      | "verifiedAccountId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_user: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchChatConsents: {
    document: {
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
      _id: Id<"twitchChatConsents">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "broadcasterId"
      | "clerkUserId"
      | "clientId"
      | "expiresAt"
      | "issuedAt"
      | "linkedAccount"
      | "nonceHash"
      | "revocationVersion"
      | "state"
      | "stateHash"
      | "subscription"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_user: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchEventConsumers: {
    document: {
      consumer: string;
      subscription: Id<"twitchEventSubscriptions">;
      _id: Id<"twitchEventConsumers">;
      _creationTime: number;
    };
    fieldPaths: "_creationTime" | "_id" | "consumer" | "subscription";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_consumer: ["consumer", "_creationTime"];
      by_subscription: ["subscription", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchEventSubscriptions: {
    document: {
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
      _id: Id<"twitchEventSubscriptions">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "authorizationRevoked"
      | "broadcasterId"
      | "callback"
      | "condition"
      | `condition.${string}`
      | "consent"
      | "consumers"
      | "failure"
      | "identity"
      | "key"
      | "lease"
      | "leaseExpiresAt"
      | "revision"
      | "revocationVersion"
      | "status"
      | "subscriptionId"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_broadcaster: ["broadcasterId", "_creationTime"];
      by_broadcaster_key: ["broadcasterId", "key", "_creationTime"];
      by_identity: ["identity", "_creationTime"];
      by_subscription: ["subscriptionId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchLiveDeliveries: {
    document: {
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
      _id: Id<"twitchLiveDeliveries">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "attempts"
      | "avatarUrl"
      | "broadcasterId"
      | "category"
      | "claim"
      | "claimExpiresAt"
      | "createdAt"
      | "discordGuildId"
      | "displayName"
      | "eventId"
      | "failure"
      | "guildId"
      | "login"
      | "messageId"
      | "previewUrl"
      | "startedAt"
      | "state"
      | "streamId"
      | "title"
      | "updatedAt"
      | "viewerCount";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_created: ["createdAt", "_creationTime"];
      by_guild_state: ["guildId", "state", "_creationTime"];
      by_guild_stream: [
        "guildId",
        "broadcasterId",
        "streamId",
        "_creationTime",
      ];
      by_state: ["state", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchLiveEvents: {
    document: {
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
      _id: Id<"twitchLiveEvents">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "attempts"
      | "broadcasterId"
      | "createdAt"
      | "displayName"
      | "failure"
      | "login"
      | "messageId"
      | "startedAt"
      | "state"
      | "streamId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_broadcaster_stream: ["broadcasterId", "streamId", "_creationTime"];
      by_created: ["createdAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchModerationPolicies: {
    document: {
      enforcement: boolean;
      health?: string;
      leaseUntil?: number;
      policyJSON: string;
      revision: number;
      scopeId: string;
      updatedAt: number;
      userId: Id<"users">;
      worker?: string;
      _id: Id<"twitchModerationPolicies">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "enforcement"
      | "health"
      | "leaseUntil"
      | "policyJSON"
      | "revision"
      | "scopeId"
      | "updatedAt"
      | "userId"
      | "worker";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_scope: ["scopeId", "_creationTime"];
      by_updated: ["updatedAt", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchTimerChanges: {
    document: {
      revision: number;
      _id: Id<"twitchTimerChanges">;
      _creationTime: number;
    };
    fieldPaths: "_creationTime" | "_id" | "revision";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchTimerGrants: {
    document: {
      broadcasterId: string;
      expiresAt: number;
      reason: string;
      revokedAt?: number;
      userId: Id<"users">;
      _id: Id<"twitchTimerGrants">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "broadcasterId"
      | "expiresAt"
      | "reason"
      | "revokedAt"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_user: ["userId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchTimerGroups: {
    document: {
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
      _id: Id<"twitchTimerGroups">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "broadcasterId"
      | "cursor"
      | "deleted"
      | "diagnostic"
      | "diagnosticAt"
      | "enabled"
      | "execution"
      | "execution.cursor"
      | "execution.expiresAt"
      | "execution.id"
      | "execution.phase"
      | "execution.priorAttemptAt"
      | "execution.revision"
      | "execution.rotation"
      | "execution.streamId"
      | "executionSequence"
      | "intervalMinutes"
      | "lastAttemptAt"
      | "lastSentAt"
      | "messages"
      | "minimumMessages"
      | "name"
      | "order"
      | "revision"
      | "sessionLive"
      | "sessionStartedAt"
      | "streamId"
      | "updatedAt"
      | "userId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_broadcaster: ["broadcasterId", "deleted", "_creationTime"];
      by_enabled: ["enabled", "deleted", "_creationTime"];
      by_updated: ["updatedAt", "_creationTime"];
      by_user: ["userId", "deleted", "order", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchTimerSessions: {
    document: {
      broadcasterId: string;
      lastCompleted?: {
        observedAt: number;
        startedAt: number;
        streamId: string;
      };
      live: boolean;
      observedAt: number;
      startedAt?: number;
      streamId?: string;
      _id: Id<"twitchTimerSessions">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "broadcasterId"
      | "lastCompleted"
      | "lastCompleted.observedAt"
      | "lastCompleted.startedAt"
      | "lastCompleted.streamId"
      | "live"
      | "observedAt"
      | "startedAt"
      | "streamId";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_broadcaster: ["broadcasterId", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  twitchWebhookReceipts: {
    document: {
      attempt?: string;
      broadcasterId?: string;
      createdAt: number;
      eventJson?: string;
      key?: string;
      messageId: string;
      state?: "pending" | "sending" | "sent" | "uncertain" | "ignored";
      _id: Id<"twitchWebhookReceipts">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "attempt"
      | "broadcasterId"
      | "createdAt"
      | "eventJson"
      | "key"
      | "messageId"
      | "state";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_created: ["createdAt", "_creationTime"];
      by_message: ["messageId", "_creationTime"];
      by_state: ["state", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
  users: {
    document: {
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
      _id: Id<"users">;
      _creationTime: number;
    };
    fieldPaths:
      | "_creationTime"
      | "_id"
      | "clerkUserId"
      | "createdAt"
      | "displayName"
      | "email"
      | "imageUrl"
      | "onboardingCompletedAt"
      | "onboardingProvenance"
      | "onboardingVersion"
      | "role"
      | "status"
      | "updatedAt";
    indexes: {
      by_id: ["_id"];
      by_creation_time: ["_creationTime"];
      by_clerk_user_id: ["clerkUserId", "_creationTime"];
      by_email: ["email", "_creationTime"];
      by_role: ["role", "_creationTime"];
    };
    searchIndexes: {};
    vectorIndexes: {};
  };
};

/**
 * The names of all of your Convex tables.
 */
export type TableNames = TableNamesInDataModel<DataModel>;

/**
 * The type of a document stored in Convex.
 *
 * @typeParam TableName - A string literal type of the table name (like "users").
 */
export type Doc<TableName extends TableNames> = DocumentByName<
  DataModel,
  TableName
>;

/**
 * An identifier for a document in Convex.
 *
 * Convex documents are uniquely identified by their `Id`, which is accessible
 * on the `_id` field. To learn more, see [Document IDs](https://docs.convex.dev/using/document-ids).
 *
 * Documents can be loaded using `db.get(tableName, id)` in query and mutation functions.
 *
 * IDs are just strings at runtime, but this type can be used to distinguish them from other
 * strings when type checking.
 *
 * @typeParam TableName - A string literal type of the table name (like "users").
 */
export type Id<TableName extends TableNames | SystemTableNames> =
  GenericId<TableName>;
