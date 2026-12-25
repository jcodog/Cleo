"use node"

import { v } from "convex/values"
import { backendEnv } from "@workspace/env/backend"
import { action } from "./_generated/server"
import { internal } from "./_generated/api"
import { assertWorkerSecret } from "./twitchEventSubActions"
import { getClerkUser, getClerkProviderAccessToken } from "./lib/clerkOAuth"
import { getClerkLinkedProvider } from "./lib/clerkProviders"

const playbackScopes = [
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
]

export const accessToken = action({
  args: { secret: v.string(), broadcasterId: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { secret, broadcasterId }): Promise<string | null> => {
    assertWorkerSecret(secret)

    const channel = backendEnv.TWITCH_MUSIC_PILOT_BROADCASTER_ID
    const clerkUserId = backendEnv.TWITCH_MUSIC_PILOT_CLERK_USER_ID
    if (!channel || !clerkUserId || broadcasterId !== channel) return null

    if (
      !(await ctx.runQuery(internal.twitchMusic.accountEnabled, {
        clerkUserId,
      }))
    ) {
      return null
    }

    const result = await getClerkUser(clerkUserId)
    if (result.status !== "ready" || result.user.id !== clerkUserId) return null

    const accounts =
      result.user.external_accounts ?? result.user.externalAccounts ?? []
    const twitch = accounts.filter(
      (account) => getClerkLinkedProvider(account.provider) === "twitch"
    )
    if (
      twitch.length !== 1 ||
      (twitch[0]?.provider_user_id ?? twitch[0]?.providerUserId) !==
        broadcasterId
    ) {
      return null
    }

    const spotify = accounts.filter(
      (account) =>
        account.provider === "oauth_spotify" || account.provider === "spotify"
    )
    const account = spotify[0]
    if (spotify.length !== 1 || !account?.id?.trim()) return null

    const approved = account.approved_scopes ?? account.approvedScopes
    const scopes = Array.isArray(approved)
      ? approved
      : (approved ?? "").split(/[\s,]+/)
    if (!playbackScopes.every((scope) => scopes.includes(scope))) return null

    const token = await getClerkProviderAccessToken(clerkUserId, {
      externalAccountId: account.id,
      scopes: playbackScopes,
    })
    return token.status === "ready" ? token.accessToken : null
  },
})
