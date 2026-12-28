import { premiumTerms, maxPublishedOffers } from "./dbTables/guildBilling"
import { ConvexError, v } from "convex/values"
import { backendEnv } from "@workspace/env/backend"
import {
  internalMutation,
  internalQuery,
  query,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server"
import { requireCurrentUser, requireStaff } from "./lib/auth"
import type { Id } from "./_generated/dataModel"

async function manager(ctx: QueryCtx | MutationCtx) {
  const user = await requireCurrentUser(ctx)
  const allowed =
    backendEnv.STRIPE_CATALOGUE_MANAGER_IDS?.split(",").map((id) =>
      id.trim()
    ) ?? []
  if (
    !allowed.includes(user.clerkUserId) ||
    !["admin", "superadmin"].includes(user.role)
  )
    throw new ConvexError("Financial management permission is required.")
  return user
}

export const access = query({
  args: {},
  returns: v.object({ canRead: v.boolean(), canWrite: v.boolean() }),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx)
    return {
      canRead: ["staff", "admin", "superadmin"].includes(user.role),
      canWrite:
        backendEnv.STRIPE_CATALOGUE_WRITES_ENABLED === "true" &&
        ["admin", "superadmin"].includes(user.role) &&
        (
          backendEnv.STRIPE_CATALOGUE_MANAGER_IDS?.split(",").map((id) =>
            id.trim()
          ) ?? []
        ).includes(user.clerkUserId),
    }
  },
})
export const authority = internalQuery({
  args: { write: v.boolean() },
  returns: v.object({ clerkUserId: v.string(), sessionId: v.string() }),
  handler: async (ctx, args) => {
    const user = args.write ? await manager(ctx) : await requireStaff(ctx)
    if (args.write && backendEnv.STRIPE_CATALOGUE_WRITES_ENABLED !== "true")
      throw new ConvexError("Sandbox catalogue writes are disabled.")
    const identity = await ctx.auth.getUserIdentity()
    return {
      clerkUserId: user.clerkUserId,
      sessionId: typeof identity?.sid === "string" ? identity.sid : "",
    }
  },
})
export const mappings = internalQuery({
  args: { productId: v.string(), priceIds: v.array(v.string()) },
  returns: v.array(
    v.object({
      productId: v.string(),
      priceId: v.string(),
      published: v.boolean(),
    })
  ),
  handler: async (ctx, args) => {
    await requireStaff(ctx)
    if (args.priceIds.length > 100)
      throw new ConvexError("Price page exceeds bounds.")
    const rows = await Promise.all(
      args.priceIds.map((id) =>
        ctx.db
          .query("guildBillingPrices")
          .withIndex("by_stripe_price_id", (q) => q.eq("stripePriceId", id))
          .unique()
      )
    )
    return rows
      .filter((row) => row !== null)
      .filter((row) => row.enabled && row.stripeProductId === args.productId)
      .map((row) => ({
        productId: row.stripeProductId,
        priceId: row.stripePriceId,
        published:
          !!row.sale &&
          row.sale.accountId === backendEnv.STRIPE_EXPECTED_ACCOUNT_ID,
      }))
  },
})
const operationArgs = {
  key: v.string(),
  request: v.string(),
  accountId: v.string(),
}

function operationByKey(ctx: MutationCtx, userId: Id<"users">, key: string) {
  return ctx.db
    .query("billingCatalogueOperations")
    .withIndex("by_user_key", (q) => q.eq("userId", userId).eq("key", key))
    .unique()
}

async function requireWriteAccount(ctx: MutationCtx, accountId: string) {
  const user = await manager(ctx)
  if (
    backendEnv.STRIPE_CATALOGUE_WRITES_ENABLED !== "true" ||
    accountId !== backendEnv.STRIPE_EXPECTED_ACCOUNT_ID
  )
    throw new ConvexError(
      "Sandbox catalogue writes are disabled or account changed."
    )
  return user
}

async function recordUnsubmitted(
  ctx: MutationCtx,
  userId: Id<"users">,
  args: { key: string; request: string; accountId: string },
  rejection: string
) {
  const now = Date.now()
  await ctx.db.insert("billingCatalogueOperations", {
    key: args.key,
    request: args.request,
    accountId: args.accountId,
    userId,
    worker: "",
    createdAt: now,
    leaseUntil: 0,
    dispatched: false,
    completedAt: now,
    rejection,
  })
}

export const rejectUnclaimed = internalMutation({
  args: { ...operationArgs, rejection: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const user = await requireWriteAccount(ctx, args.accountId)
    const existing = await operationByKey(ctx, user._id, args.key)
    if (existing)
      return (
        existing.accountId === args.accountId &&
        existing.request === args.request &&
        existing.rejection !== undefined
      )
    await recordUnsubmitted(ctx, user._id, args, args.rejection)
    return true
  },
})

export const claim = internalMutation({
  args: {
    ...operationArgs,
    worker: v.string(),
  },
  returns: v.union(
    v.literal("first"),
    v.literal("retry"),
    v.object({ result: v.string() }),
    v.object({ rejection: v.string() })
  ),
  handler: async (ctx, args) => {
    const user = await requireWriteAccount(ctx, args.accountId)
    const row = await operationByKey(ctx, user._id, args.key)
    if (row) {
      if (row.request !== args.request || row.accountId !== args.accountId)
        throw new ConvexError(
          "Operation key cannot be reused with different terms."
        )
      if (row.result !== undefined) return { result: row.result }
      if (row.rejection !== undefined) return { rejection: row.rejection }
      if (row.leaseUntil > Date.now())
        throw new ConvexError(
          "This operation is already processing. Retry with the same request."
        )
      if (row.createdAt < Date.now() - 23 * 3600000)
        throw new ConvexError(
          "This uncertain operation needs investigation in Stripe before retrying."
        )
      await ctx.db.patch(row._id, {
        worker: args.worker,
        leaseUntil: Date.now() + 60000,
      })
      // A legacy operation without a dispatch receipt may have reached Stripe.
      return row.dispatched === false ? "first" : "retry"
    } else {
      const pending = await ctx.db
        .query("billingCatalogueOperations")
        .withIndex("by_user_completed", (q) =>
          q.eq("userId", user._id).eq("completedAt", undefined)
        )
        .first()
      if (pending) {
        const rejection =
          "Resolve the recorded operation before starting another change."
        await recordUnsubmitted(ctx, user._id, args, rejection)
        return { rejection }
      }
      await ctx.db.insert("billingCatalogueOperations", {
        ...args,
        userId: user._id,
        createdAt: Date.now(),
        leaseUntil: Date.now() + 60000,
        dispatched: false,
      })
    }
    return "first" as const
  },
})
export const startDispatch = internalMutation({
  args: { key: v.string(), worker: v.string(), accountId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireWriteAccount(ctx, args.accountId)
    const row = await operationByKey(ctx, user._id, args.key)
    if (
      !row ||
      row.completedAt !== undefined ||
      row.worker !== args.worker ||
      row.leaseUntil <= Date.now() ||
      row.accountId !== args.accountId
    )
      throw new ConvexError(
        "Catalogue operation authority expired. Retry the same operation."
      )
    if (row.dispatched !== true)
      await ctx.db.patch(row._id, { dispatched: true })
    return null
  },
})

export const complete = internalMutation({
  args: {
    key: v.string(),
    worker: v.string(),
    outcome: v.union(
      v.object({
        result: v.string(),
        product: v.optional(
          v.object({ id: v.string(), name: v.string(), active: v.boolean() })
        ),
        sale: v.optional(
          v.object({
            priceId: v.string(),
            productId: v.string(),
            terms: v.union(premiumTerms, v.null()),
          })
        ),
        mapping: v.optional(
          v.object({ productId: v.string(), priceId: v.string() })
        ),
      }),
      v.object({ rejection: v.string() })
    ),
  },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, args) => {
    const user = await manager(ctx)
    const row = await operationByKey(ctx, user._id, args.key)
    if (
      !row ||
      row.completedAt !== undefined ||
      row.worker !== args.worker ||
      row.leaseUntil <= Date.now() ||
      row.accountId !== backendEnv.STRIPE_EXPECTED_ACCOUNT_ID ||
      backendEnv.STRIPE_CATALOGUE_WRITES_ENABLED !== "true"
    )
      throw new ConvexError(
        "Catalogue operation authority expired. Retry the same operation."
      )
    const { outcome } = args
    const mapping = "result" in outcome ? outcome.mapping : undefined
    const published = () =>
      ctx.db
        .query("guildBillingPrices")
        .withIndex("by_sale_account", (q) =>
          q.eq("sale.accountId", row.accountId)
        )
        .take(maxPublishedOffers)
    // Claim order, including same-millisecond claims, survives reversed completions.
    const revision = row._creationTime
    if ("result" in outcome && outcome.product) {
      const product = outcome.product
      for (const price of await published()) {
        if (
          !price.sale ||
          price.stripeProductId !== product.id ||
          price.updatedAt > revision
        )
          continue
        await ctx.db.patch(price._id, {
          updatedAt: revision,
          sale: product.active
            ? {
                ...price.sale,
                terms: { ...price.sale.terms, name: product.name },
              }
            : undefined,
        })
      }
    }
    if ("result" in outcome && outcome.sale) {
      const sale = outcome.sale
      const current = await ctx.db
        .query("guildBillingPrices")
        .withIndex("by_stripe_price_id", (q) =>
          q.eq("stripePriceId", sale.priceId)
        )
        .unique()
      let rejection: string | undefined
      if (
        !current ||
        current.stripeProductId !== sale.productId ||
        current.updatedAt > revision ||
        (sale.terms && !current.enabled)
      ) {
        if (sale.terms || current?.stripeProductId === sale.productId)
          rejection =
            "Premium mapping missing or changed. Refresh the catalogue before changing availability."
      } else if (
        sale.terms &&
        current.sale?.accountId !== row.accountId &&
        (await published()).length >= maxPublishedOffers
      ) {
        rejection =
          "Withdraw an existing Premium offer before publishing another."
      } else {
        await ctx.db.patch(current._id, {
          sale: sale.terms
            ? { accountId: row.accountId, terms: sale.terms }
            : undefined,
          updatedAt: revision,
        })
      }
      if (rejection) {
        await ctx.db.patch(row._id, {
          rejection,
          completedAt: Date.now(),
          leaseUntil: 0,
        })
        return rejection
      }
    }
    if (mapping) {
      const current = await ctx.db
        .query("guildBillingPrices")
        .withIndex("by_stripe_price_id", (q) =>
          q.eq("stripePriceId", mapping.priceId)
        )
        .unique()
      if (current && current.stripeProductId !== mapping.productId)
        throw new ConvexError("Price Product cannot change.")
      if (current)
        await ctx.db.patch(current._id, {
          enabled: true,
          updatedAt: Date.now(),
        })
      else
        await ctx.db.insert("guildBillingPrices", {
          stripeProductId: mapping.productId,
          stripePriceId: mapping.priceId,
          enabled: true,
          updatedAt: Date.now(),
        })
    }
    await ctx.db.patch(row._id, {
      ...("result" in outcome
        ? { result: outcome.result }
        : { rejection: outcome.rejection }),
      completedAt: Date.now(),
      leaseUntil: 0,
    })
    return null
  },
})
export const history = query({
  args: {},
  returns: v.array(
    v.object({
      key: v.string(),
      request: v.string(),
      createdAt: v.number(),
      completedAt: v.optional(v.number()),
      rejected: v.boolean(),
      canRetry: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    const staff = await requireStaff(ctx)
    const pending = await ctx.db
      .query("billingCatalogueOperations")
      .withIndex("by_user_completed", (q) =>
        q.eq("userId", staff._id).eq("completedAt", undefined)
      )
      .first()
    const recent = await ctx.db
      .query("billingCatalogueOperations")
      .withIndex("by_created")
      .order("desc")
      .take(30)
    if (pending && !recent.some((row) => row._id === pending._id))
      recent.unshift(pending)
    return recent.map(
      ({ key, request, createdAt, completedAt, rejection, userId }) => ({
        key,
        request,
        createdAt,
        completedAt,
        rejected: rejection !== undefined,
        canRetry: userId === staff._id,
      })
    )
  },
})
