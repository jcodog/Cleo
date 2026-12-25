import { v } from "convex/values"
import { internalQuery } from "./_generated/server"

export const accountEnabled = internalQuery({
  args: { clerkUserId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { clerkUserId }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", clerkUserId))
      .unique()

    return !!user && user.status !== "disabled"
  },
})
