import { queueRoleSync } from "../../../lib/cleoRoleEligibility"
import { ConvexError, v } from "convex/values"
import type { Id } from "../../../_generated/dataModel"
import { internalMutation, type MutationCtx } from "../../../_generated/server"
import { getClerkLinkedProvider } from "../../../lib/clerkProviders"
import {
  clerkUserData,
  type ClerkExternalAccount,
  type ClerkUserData,
} from "../../../lib/clerkUserData"
import { internal } from "../../../_generated/api"
import { removeTwitchConsumers } from "../../../twitchChat"
import { backendEnv } from "@workspace/env/backend"

export const upsertFromWebhook = internalMutation({
  args: {
    data: clerkUserData,
  },
  returns: v.id("users"),
  handler: async (ctx, { data }): Promise<Id<"users">> => {
    const now = Date.now()
    const email = getPrimaryEmail(data)
    const displayName = getDisplayName(data)
    const imageUrl = data.image_url ?? data.imageUrl ?? undefined
    let userId: Id<"users">

    if (!email) {
      throw new ConvexError({
        code: "EMAIL_REQUIRED",
        message: "A Clerk user email address is required.",
      })
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", data.id))
      .unique()

    if (existing) {
      await ctx.db.patch(existing._id, {
        email,
        displayName: displayName ?? null,
        imageUrl: imageUrl ?? null,
        updatedAt: now,
      })

      userId = existing._id
    } else {
      userId = await ctx.db.insert("users", {
        clerkUserId: data.id,
        email,
        displayName: displayName ?? null,
        imageUrl: imageUrl ?? null,
        role: "user",
        status: "active",
        onboardingProvenance: "post-rollout",
        createdAt: now,
        updatedAt: now,
      })
    }

    if (
      data.external_accounts !== undefined ||
      data.externalAccounts !== undefined
    )
      await syncExternalAccounts(
        ctx,
        userId,
        data.external_accounts ?? data.externalAccounts ?? [],
        now
      )

    if (
      backendEnv.TWITCH_CHAT_PRESENCE_ENABLED === "true" &&
      (data.external_accounts !== undefined ||
        data.externalAccounts !== undefined)
    )
      await ctx.scheduler.runAfter(0, internal.twitchChatActions.syncUser, {
        userId,
      })

    return userId
  },
})

export const deleteFromWebhook = internalMutation({
  args: {
    clerkUserId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { clerkUserId }): Promise<null> => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", clerkUserId))
      .unique()

    if (!user) {
      return null
    }

    await ctx.db.patch(user._id, {
      status: "disabled",
      updatedAt: Date.now(),
    })
    await removeTwitchConsumers(ctx, user._id)
    const discord = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_user_provider", (q) =>
        q.eq("userId", user._id).eq("provider", "discord")
      )
      .take(2)
    for (const account of discord)
      await queueRoleSync(ctx, account.providerAccountId)
    const connection = await ctx.db
      .query("discordRoleConnections")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique()
    if (connection && connection.revokedAt === undefined)
      await ctx.scheduler.runAfter(
        0,
        internal.communityActions.publishLinkedRoles,
        { userId: user._id }
      )

    return null
  },
})

function getPrimaryEmail(data: ClerkUserData): string {
  const emailAddresses = data.email_addresses ?? data.emailAddresses ?? []
  const primaryEmailAddressId =
    data.primary_email_address_id ?? data.primaryEmailAddressId
  const primaryEmail = emailAddresses.find(
    (email) => email.id === primaryEmailAddressId
  )

  return (
    primaryEmail?.email_address ??
    primaryEmail?.emailAddress ??
    emailAddresses[0]?.email_address ??
    emailAddresses[0]?.emailAddress ??
    ""
  )
}

function getDisplayName(data: ClerkUserData): string | undefined {
  const name = [
    data.first_name ?? data.firstName,
    data.last_name ?? data.lastName,
  ]
    .filter(Boolean)
    .join(" ")

  return name || data.username || undefined
}

async function syncExternalAccounts(
  ctx: MutationCtx,
  userId: Id<"users">,
  externalAccounts: ClerkExternalAccount[],
  now: number
) {
  const currentTwitchIds = new Set(
    externalAccounts
      .filter(
        (account) => getClerkLinkedProvider(account.provider) === "twitch"
      )
      .map(
        (account) =>
          account.provider_user_id ??
          account.providerUserId ??
          account.external_account_id ??
          account.externalAccountId ??
          account.id
      )
  )
  const previousTwitch = await ctx.db
    .query("linkedAccounts")
    .withIndex("by_user_provider", (q) =>
      q.eq("userId", userId).eq("provider", "twitch")
    )
    .collect()
  if (
    previousTwitch.some(
      (account) => !currentTwitchIds.has(account.providerAccountId)
    )
  ) {
    await removeTwitchConsumers(ctx, userId)
    for (const account of previousTwitch)
      if (!currentTwitchIds.has(account.providerAccountId))
        await ctx.db.delete(account._id)
  }
  for (const account of externalAccounts) {
    const provider = getClerkLinkedProvider(account.provider)
    const providerAccountId =
      account.provider_user_id ??
      account.providerUserId ??
      account.external_account_id ??
      account.externalAccountId ??
      account.id

    if (!provider || !providerAccountId) {
      continue
    }

    const existing = await ctx.db
      .query("linkedAccounts")
      .withIndex("by_provider_and_provider_account_id", (q) =>
        q.eq("provider", provider).eq("providerAccountId", providerAccountId)
      )
      .unique()

    const value = {
      userId,
      provider,
      ...(account.provider !== null && account.provider !== undefined
        ? { externalProvider: account.provider }
        : {}),
      providerAccountId,
      scopes: getExternalAccountScopes(account),
      ...(getExternalAccountUsername(account) !== undefined
        ? { username: getExternalAccountUsername(account) }
        : {}),
      ...(getExternalAccountDisplayName(account) !== undefined
        ? { displayName: getExternalAccountDisplayName(account) }
        : {}),
      ...(getExternalAccountAvatarUrl(account) !== undefined
        ? { avatarUrl: getExternalAccountAvatarUrl(account) }
        : {}),
      updatedAt: now,
    }

    if (existing) {
      if (provider === "twitch" && existing.userId !== userId)
        await removeTwitchConsumers(ctx, existing.userId)
      if (provider === "discord" && existing.userId !== userId) {
        await queueRoleSync(ctx, providerAccountId)
        const previous = await ctx.db
          .query("discordRoleConnections")
          .withIndex("by_user", (q) => q.eq("userId", existing.userId))
          .unique()
        if (previous && previous.revokedAt === undefined) {
          await ctx.db.patch(previous._id, {
            encryptedTokens: "",
            revokedAt: Date.now(),
            revision: previous.revision + 1,
            leaseUntil: 0,
          })
          await ctx.scheduler.runAfter(
            0,
            internal.communityActions.publishLinkedRoles,
            { userId: existing.userId }
          )
        }
      }
      await ctx.db.patch(existing._id, value)
      continue
    }

    if (
      provider === "discord" &&
      backendEnv.CLEO_COMMUNITY_ROLES_ENABLED === "true"
    )
      await queueRoleSync(ctx, providerAccountId)
    await ctx.db.insert("linkedAccounts", {
      ...value,
      createdAt: now,
    })
  }
}

function getExternalAccountScopes(account: ClerkExternalAccount): string[] {
  const scopes = account.approved_scopes ?? account.approvedScopes

  if (Array.isArray(scopes)) {
    return scopes
  }

  if (typeof scopes === "string") {
    return scopes.split(" ").filter(Boolean)
  }

  return []
}

function getExternalAccountUsername(
  account: ClerkExternalAccount
): string | undefined {
  return (
    account.username ??
    account.email_address ??
    account.emailAddress ??
    undefined
  )
}

function getExternalAccountDisplayName(
  account: ClerkExternalAccount
): string | undefined {
  const name = [
    account.first_name ?? account.firstName,
    account.last_name ?? account.lastName,
  ]
    .filter(Boolean)
    .join(" ")

  return name || getExternalAccountUsername(account)
}

function getExternalAccountAvatarUrl(
  account: ClerkExternalAccount
): string | undefined {
  return (
    account.image_url ??
    account.imageUrl ??
    account.avatar_url ??
    account.avatarUrl ??
    undefined
  )
}
