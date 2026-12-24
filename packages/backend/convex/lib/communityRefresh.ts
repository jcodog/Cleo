"use node"
import { ConvexError } from "convex/values"
import type { ActionCtx } from "../_generated/server"
import type { Id } from "../_generated/dataModel"
import { internal } from "../_generated/api"
import {
  DiscordCapabilityError,
  DiscordTokenError,
  verifiedDiscordGuilds,
} from "./communityDiscord"
import type { RefreshLifecycle } from "./discordRefreshLifecycle"

// Only an explicit Discord 401 warrants another Clerk token lookup.
// Restart the read from /users/@me so the replacement identity is checked too.
export async function readDiscordMemberships(
  clerkUserId: string,
  discordUserId: string
) {
  try {
    return await verifiedDiscordGuilds(clerkUserId, discordUserId)
  } catch (error) {
    if (!(error instanceof DiscordCapabilityError) || error.status !== 401)
      throw error
    return verifiedDiscordGuilds(clerkUserId, discordUserId)
  }
}

export function throwDiscordCredentialError(error: unknown) {
  if (
    (error instanceof DiscordCapabilityError && error.status === 401) ||
    (error instanceof DiscordTokenError &&
      error.reason === "discordAccessTokenUnavailable")
  ) {
    throw new ConvexError(
      "Reconnect Discord in Connected accounts, then try again."
    )
  }
}

export async function prepareCommunityRefresh(
  ctx: ActionCtx,
  account: {
    userId: Id<"users">
    discordUserId: string
    clerkUserId: string
  },
  force = false
): Promise<RefreshLifecycle> {
  const { clerkUserId, ...identity } = account
  const current = await ctx.runQuery(
    internal.communityRoles.refreshStatus,
    identity
  )
  if (current?.state === "pending") {
    // Recover a missed/failed scheduled continuation without another provider request.
    await ctx
      .runMutation(internal.communityRoles.continueGuildRefresh, current.ticket)
      .catch(() => undefined)
    return (
      (await ctx.runQuery(internal.communityRoles.refreshStatus, {
        ...identity,
        ticket: current.ticket,
      })) ?? { state: "superseded" }
    )
  }
  if (!force && current?.state === "complete") return current
  const observedAt = Date.now()
  const guilds = await readDiscordMemberships(
    clerkUserId,
    identity.discordUserId
  )
  return ctx.runMutation(internal.communityRoles.refreshGuilds, {
    ...identity,
    observedAt,
    guilds,
  })
}
