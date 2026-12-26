import { backendEnv } from "@workspace/env/backend"
import type { Doc } from "../_generated/dataModel"

export function musicAccount(
  user: Doc<"users"> | null,
  twitch: Doc<"linkedAccounts">[]
) {
  const account = twitch[0]
  if (
    !user ||
    user.status === "disabled" ||
    !backendEnv.TWITCH_MUSIC_PILOT_CLERK_USER_ID ||
    user.clerkUserId !== backendEnv.TWITCH_MUSIC_PILOT_CLERK_USER_ID ||
    !backendEnv.TWITCH_MUSIC_PILOT_BROADCASTER_ID ||
    twitch.length !== 1 ||
    !account ||
    account.provider !== "twitch" ||
    account.userId !== user._id ||
    account.providerAccountId !== backendEnv.TWITCH_MUSIC_PILOT_BROADCASTER_ID
  )
    return null
  return account
}
