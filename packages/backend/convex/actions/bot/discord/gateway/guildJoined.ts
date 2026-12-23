"use node"

import { v } from "convex/values"

import { internal } from "../../../../_generated/api"
import { action } from "../../../../_generated/server"
import { assertValidBotSecret } from "../lib/auth"
import {
  assertGatewayEventTimestamp,
  assertGatewayGuild,
  gatewayGuild,
} from "./lib/gatewayGuild"

export const sync = action({
  args: {
    secret: v.string(),
    guild: gatewayGuild,
    syncedAt: v.number(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    assertValidBotSecret(args.secret)

    const now = Date.now()
    const syncedAt = args.syncedAt

    assertGatewayEventTimestamp("syncedAt", syncedAt, now)
    assertGatewayGuild(args.guild, now)

    const guildId = await ctx.runMutation(
      internal.mutations.bot.discord.guilds.upsertFromGateway.upsert,
      {
        ...args.guild,
        lastSyncedAt: syncedAt,
      }
    )

    if (!guildId) return false

    await ctx.runMutation(
      internal.mutations.bot.discord.guildConfigs.ensure.forGuild,
      { guildId }
    )

    await ctx.runMutation(
      internal.mutations.dashboard.discord.installSessions.upsert.botJoined,
      {
        discordGuildId: args.guild.discordGuildId,
      }
    )

    await ctx.runMutation(internal.communityRoles.enqueue, {
      guildId: args.guild.discordGuildId,
    })

    return true
  },
})
