"use node"

import { maxSavedCards } from "@workspace/shared/billingCatalogue"
import { z } from "zod"
import { ConvexError, v } from "convex/values"
import { billingOrigin } from "./lib/billingOrigin"
import { action, type ActionCtx } from "./_generated/server"
import { internal } from "./_generated/api"
import {
  StripeRequestError,
  stripeRequest,
  verifyStripeAccount,
} from "./lib/stripeCommunity"
import {
  billingAddress,
  billingInvoice,
  billingMethod,
  billingSubscription,
  stripeBillingSubscription,
  legacySources,
  methodId,
  methodSummary,
  methodNickname,
  operationKey,
  setupId,
  setupIntent,
  stripeBillingUrl,
  stripeCustomer,
  stripeInvoiceSummary,
  stripeMethod,
} from "./lib/billingPortalModels"

async function purchaser(ctx: ActionCtx) {
  const context = await ctx.runQuery(internal.premiumPurchases.billingUser, {})
  await verifyStripeAccount()
  return context
}
async function customerFor(ctx: ActionCtx) {
  const context = await purchaser(ctx)
  if (context.customer)
    return { ...context, customerId: context.customer.stripeCustomerId }
  const customer = z
    .object({ id: z.string(), livemode: z.literal(false) })
    .parse(
      await stripeRequest(
        "/customers",
        { email: context.user.email, "metadata[cleo_user]": context.user._id },
        `cleo-customer:${context.user._id}`
      )
    )
  await ctx.runMutation(
    internal.mutations.internal.guildBilling.associateCustomer,
    { clerkUserId: context.user.clerkUserId, stripeCustomerId: customer.id }
  )
  return { ...context, customerId: customer.id }
}
async function ownMethod(customerId: string, id: string) {
  const method = stripeMethod.parse(
    await stripeRequest(
      `/payment_methods/${encodeURIComponent(methodId.parse(id))}`
    )
  )
  if (method.id !== id || method.customer !== customerId)
    throw new ConvexError(
      "This payment method does not belong to your billing account."
    )
  return method
}
async function setCustomerDefault(customerId: string, id: string, key: string) {
  await ownMethod(customerId, id)
  await stripeRequest(
    `/customers/${encodeURIComponent(customerId)}`,
    { "invoice_settings[default_payment_method]": id },
    key
  )
}

async function invoicePage(customerId: string) {
  const invoices = z
    .object({
      data: z.array(stripeInvoiceSummary).max(12),
      has_more: z.boolean(),
    })
    .parse(
      await stripeRequest(
        `/invoices?customer=${encodeURIComponent(customerId)}&limit=12`
      )
    )
  if (invoices.data.some((row) => row.customer !== customerId))
    throw new ConvexError(
      "Stripe billing account identity could not be verified."
    )
  return {
    invoices: invoices.data.map((row) => ({
      id: row.id,
      number: row.number,
      createdAt: row.created * 1000,
      amount: row.total,
      currency: row.currency,
      status: row.status ?? "draft",
      url: stripeBillingUrl(row.hosted_invoice_url),
      pdf: stripeBillingUrl(row.invoice_pdf),
    })),
    hasMoreInvoices: invoices.has_more,
  }
}

/** Stripe supplies billing data. Convex's verified ledger alone supplies entitlements. */
async function savedMethods(id: string) {
  const path = `/customers/${encodeURIComponent(id)}`
  const [rawCustomer, rawMethods] = await Promise.all([
    stripeRequest(`${path}?expand[]=default_source&expand[]=sources`),
    stripeRequest(`${path}/payment_methods?limit=100`),
  ])
  const customer = stripeCustomer.parse(rawCustomer)
  const methods = z
    .object({ data: z.array(stripeMethod).max(100), has_more: z.boolean() })
    .parse(rawMethods)
  if (customer.id !== id)
    throw new ConvexError(
      "Stripe billing account identity could not be verified."
    )
  const legacyPage =
    customer.sources ??
    legacySources.parse(await stripeRequest(`${path}/sources?limit=100`))
  const sources = legacyPage.data
  const source = customer.default_source
  if (typeof source === "string")
    throw new ConvexError(
      "Your saved legacy payment method could not be loaded. Please contact support."
    )
  if (source && !sources.some((row) => row.id === source.id))
    sources.push(source)
  if (
    methods.data.some((row) => row.customer !== id) ||
    (source && source.customer !== id) ||
    sources.some((row) => row.customer !== id)
  )
    throw new ConvexError(
      "Stripe billing account identity could not be verified."
    )
  const defaultId = customer.invoice_settings.default_payment_method
  if (defaultId && !methods.data.some((row) => row.id === defaultId))
    methods.data.unshift(await ownMethod(id, defaultId))
  const summaries = methods.data.map(methodSummary)
  for (const legacy of sources) {
    if (summaries.some((row) => row.id === legacy.id)) continue
    const details = legacy.card ?? legacy
    summaries.push({
      id: legacy.id,
      type:
        legacy.object === "card" || legacy.card
          ? "card"
          : (legacy.type ?? legacy.object),
      label: details.brand ? `${details.brand} card` : "Saved payment method",
      last4: details.last4 ?? null,
      brand: details.brand ?? null,
      expiryMonth: details.exp_month ?? null,
      expiryYear: details.exp_year ?? null,
      manageable: false,
    })
  }
  return {
    customer,
    methods: summaries,
    hasMoreMethods:
      methods.has_more ||
      legacyPage.has_more ||
      sources.some((row) => row.object === "source" && !row.type),
  }
}

export const profile = action({
  args: { view: v.optional(v.literal("invoices")) },
  returns: v.object({
    clerkUserId: v.string(),
    customer: v.union(
      v.null(),
      v.object({
        name: v.string(),
        email: v.string(),
        address: billingAddress,
        defaultMethodId: v.union(v.string(), v.null()),
      })
    ),
    methods: v.array(billingMethod),
    hasMoreMethods: v.boolean(),
    invoices: v.array(billingInvoice),
    hasMoreInvoices: v.boolean(),
    subscriptions: v.array(billingSubscription),
    hasMoreSubscriptions: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const context = await ctx.runQuery(
      internal.premiumPurchases.billingUser,
      {}
    )
    const emptyProfile = {
      clerkUserId: context.user.clerkUserId,
      customer: null,
      methods: [],
      hasMoreMethods: false,
      invoices: [],
      hasMoreInvoices: false,
      subscriptions: [],
      hasMoreSubscriptions: false,
    }
    if (!context.customer) return emptyProfile
    await verifyStripeAccount()
    const id = context.customer.stripeCustomerId
    if (args.view === "invoices")
      return { ...emptyProfile, ...(await invoicePage(id)) }
    const [
      { customer, methods: summaries, hasMoreMethods },
      invoices,
      rawSubscriptions,
    ] = await Promise.all([
      savedMethods(id),
      invoicePage(id),
      stripeRequest(
        `/subscriptions?customer=${encodeURIComponent(id)}&status=all&limit=25&expand[]=data.items.data.price`
      ),
    ])
    const subscriptions = z
      .object({
        data: z.array(stripeBillingSubscription).max(25),
        has_more: z.boolean(),
      })
      .parse(rawSubscriptions)
    if (subscriptions.data.some((row) => row.customer !== id))
      throw new ConvexError(
        "Stripe billing account identity could not be verified."
      )
    if (subscriptions.data.some((row) => row.items.has_more))
      throw new ConvexError(
        "This subscription has more items than can be displayed. Open subscription management for its full details."
      )
    // List expansions stop at four levels. Resolve product names separately.
    const productIds = [
      ...new Set(
        subscriptions.data.flatMap((row) =>
          row.items.data.flatMap((item) =>
            typeof item.price.product === "string" ? [item.price.product] : []
          )
        )
      ),
    ].slice(0, 100)
    const productNames = new Map<string, string>()
    if (productIds.length) {
      const params = new URLSearchParams({ limit: String(productIds.length) })
      for (const id of productIds) params.append("ids[]", id)
      const result = z
        .object({
          data: z
            .array(
              z.object({
                id: z.string(),
                name: z.string().optional(),
                livemode: z.boolean(),
              })
            )
            .max(100),
        })
        .safeParse(await stripeRequest(`/products?${params}`).catch(() => null))
      if (result.success) {
        const requestedIds = new Set(productIds)
        for (const { id, name, livemode } of result.data.data) {
          if (requestedIds.has(id) && !livemode && name) {
            productNames.set(id, name)
          }
        }
      }
    }
    return {
      clerkUserId: context.user.clerkUserId,
      customer: {
        name: customer.name ?? "",
        email: customer.email ?? "",
        defaultMethodId:
          customer.invoice_settings.default_payment_method ??
          (typeof customer.default_source === "string"
            ? customer.default_source
            : customer.default_source?.id) ??
          null,
        address: {
          line1: customer.address?.line1 ?? "",
          line2: customer.address?.line2 ?? "",
          city: customer.address?.city ?? "",
          state: customer.address?.state ?? "",
          postalCode: customer.address?.postal_code ?? "",
          country: customer.address?.country ?? "",
        },
      },
      methods: summaries,
      hasMoreMethods,
      ...invoices,
      subscriptions: subscriptions.data.map((row) => {
        const periods = row.items.data.flatMap((item) =>
          item.current_period_end === undefined ? [] : [item.current_period_end]
        )
        return {
          id: row.id,
          status: row.status,
          cancelAtPeriodEnd: row.cancel_at_period_end,
          periodEnd: periods.length ? Math.min(...periods) * 1000 : null,
          items: row.items.data.map((item) => ({
            name:
              typeof item.price.product === "string"
                ? (productNames.get(item.price.product) ?? "Subscription")
                : (item.price.product.name ?? "Subscription"),
            amount: item.price.unit_amount,
            currency: item.price.currency,
            quantity: item.quantity ?? 1,
            interval: item.price.recurring?.interval ?? null,
            intervalCount: item.price.recurring?.interval_count ?? 1,
          })),
        }
      }),
      hasMoreSubscriptions: subscriptions.has_more,
    }
  },
})

export const beginSetup = action({
  args: { key: v.string(), returnOrigin: v.optional(v.string()) },
  returns: v.object({
    id: v.string(),
    clientSecret: v.string(),
    returnUrl: v.string(),
  }),
  handler: async (ctx, args) => {
    const key = operationKey.parse(args.key)
    const url = `${billingOrigin(args.returnOrigin)}/billing/payment-details`
    const context = await customerFor(ctx)
    // Read the predecessor before counting. Concurrent tabs share one Stripe
    // idempotency key even when their client operation IDs differ.
    const readHistory = async () =>
      z
        .object({
          data: z.array(
            z
              .object({
                id: setupId,
                customer: z.string(),
                livemode: z.literal(false),
                status: z.string(),
                metadata: z
                  .object({
                    cleo_user: z.string().optional(),
                    cleo_operation: z.string().optional(),
                    cleo_predecessor: z.string().optional(),
                  })
                  .nullable(),
              })
              .passthrough()
          ),
          has_more: z.boolean(),
        })
        .parse(
          await stripeRequest(
            `/setup_intents?customer=${encodeURIComponent(context.customerId)}&limit=100`
          )
        )
    const history = await readHistory()
    const owned = history.data.filter(
      (row) => row.metadata?.cleo_user === context.user._id
    )
    const previous = owned[0]
    if (
      history.data.some((row) => row.customer !== context.customerId) ||
      (!previous && history.has_more)
    )
      throw new ConvexError("Payment setup history could not be verified.")
    const { methods, hasMoreMethods } = await savedMethods(context.customerId)
    if (
      methods.filter((method) => method.type === "card").length >= maxSavedCards
    )
      throw new ConvexError(
        "You can save up to five cards. Remove a card through Stripe before adding another."
      )
    if (hasMoreMethods)
      throw new ConvexError(
        "Your saved card count could not be verified. Manage payment methods through Stripe."
      )
    const active = owned.find(
      (row) => !["succeeded", "canceled"].includes(row.status)
    )
    if (active) {
      const open = setupIntent.parse(active)
      if (open.status !== "requires_payment_method" || !open.client_secret)
        throw new ConvexError(
          "Another payment setup is in progress. Check its status before trying again."
        )
      return { id: open.id, clientSecret: open.client_secret, returnUrl: url }
    }
    if (history.data.some((row) => row.metadata?.cleo_operation === key))
      throw new ConvexError(
        "This setup has ended. Refresh your payment details."
      )
    const generation = previous?.id ?? "first"
    const intent = setupIntent.parse(
      await stripeRequest(
        "/setup_intents",
        {
          customer: context.customerId,
          usage: "off_session",
          "automatic_payment_methods[enabled]": "true",
          "automatic_payment_methods[allow_redirects]": "never",
          "metadata[cleo_user]": context.user._id,
          "metadata[cleo_operation]": key,
          "metadata[cleo_predecessor]": generation,
        },
        `cleo-method:${context.user._id}:${generation}`
      ).catch(async (error: unknown) => {
        // Another tab can win this generation with a different operation ID.
        // Recover only that open setup. Never create again on a conflict.
        if (
          !(error instanceof StripeRequestError) ||
          error.type !== "idempotency_error"
        )
          throw error
        const winner = (await readHistory()).data.find(
          (row) =>
            row.customer === context.customerId &&
            row.metadata?.cleo_user === context.user._id &&
            row.metadata.cleo_predecessor === generation
        )
        if (winner?.status !== "requires_payment_method") throw error
        return winner
      })
    )
    if (
      intent.customer !== context.customerId ||
      intent.metadata.cleo_user !== context.user._id ||
      !intent.client_secret
    )
      throw new ConvexError(
        "Secure payment-method setup could not be verified."
      )
    return { id: intent.id, clientSecret: intent.client_secret, returnUrl: url }
  },
})
export const completeSetup = action({
  args: { setupIntentId: v.string() },
  returns: v.union(
    v.literal("saved"),
    v.literal("processing"),
    v.literal("failed")
  ),
  handler: async (ctx, args) => {
    const context = await purchaser(ctx)
    if (!context.customer)
      throw new ConvexError("Your billing account is unavailable.")
    const id = setupId.parse(args.setupIntentId)
    const intent = setupIntent.parse(
      await stripeRequest(`/setup_intents/${encodeURIComponent(id)}`)
    )
    if (
      intent.id !== id ||
      intent.customer !== context.customer.stripeCustomerId ||
      intent.metadata.cleo_user !== context.user._id
    )
      throw new ConvexError(
        "This payment setup does not belong to your account."
      )
    if (intent.status === "processing") return "processing"
    if (
      intent.status === "requires_payment_method" ||
      intent.status === "canceled"
    )
      return "failed"
    if (intent.status !== "succeeded" || !intent.payment_method)
      throw new ConvexError("The payment method has not been saved. Try again.")
    // SetupIntent success attaches the method. Recovering it must never change
    // a default chosen separately in Cleo or in the Stripe Customer Portal.
    await ownMethod(context.customer.stripeCustomerId, intent.payment_method)
    return "saved"
  },
})
export const cancelSetup = action({
  args: { setupIntentId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const context = await purchaser(ctx)
    if (!context.customer)
      throw new ConvexError("Your billing account is unavailable.")
    const id = setupId.parse(args.setupIntentId)
    const intent = setupIntent.parse(
      await stripeRequest(`/setup_intents/${encodeURIComponent(id)}`)
    )
    if (
      intent.id !== id ||
      intent.customer !== context.customer.stripeCustomerId ||
      intent.metadata.cleo_user !== context.user._id
    )
      throw new ConvexError(
        "This payment setup does not belong to your account."
      )
    if (!["succeeded", "canceled", "processing"].includes(intent.status))
      await stripeRequest(
        `/setup_intents/${encodeURIComponent(id)}/cancel`,
        {},
        `cleo-cancel-setup:${id}`
      )
    return null
  },
})
export const makeDefault = action({
  args: { paymentMethodId: v.string(), key: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const key = operationKey.parse(args.key),
      id = methodId.parse(args.paymentMethodId)
    const context = await purchaser(ctx)
    if (!context.customer)
      throw new ConvexError("Your billing account is unavailable.")
    await setCustomerDefault(
      context.customer.stripeCustomerId,
      id,
      `cleo-default:${context.user._id}:${key}`
    )
    return null
  },
})
export const renameMethod = action({
  args: { paymentMethodId: v.string(), nickname: v.string(), key: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const id = methodId.parse(args.paymentMethodId)
    const key = operationKey.parse(args.key)
    const name = methodNickname.safeParse(args.nickname.trim())
    if (!name.success)
      throw new ConvexError(
        "Use up to 24 letters, spaces, apostrophes or hyphens."
      )
    const { customer, user } = await purchaser(ctx)
    if (!customer) throw new ConvexError("Your billing account is unavailable.")
    await ownMethod(customer.stripeCustomerId, id)
    const result = stripeMethod.parse(
      await stripeRequest(
        `/payment_methods/${encodeURIComponent(id)}`,
        { "metadata[cleo_nickname]": name.data },
        `cleo-nickname:${user._id}:${key}`
      )
    )
    if (
      result.id !== id ||
      result.customer !== customer.stripeCustomerId ||
      (result.metadata?.cleo_nickname ?? "") !== name.data
    )
      throw new ConvexError("Stripe could not confirm this nickname.")
    return null
  },
})
export const removeMethod = action({
  args: { paymentMethodId: v.string(), key: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    operationKey.parse(args.key)
    const id = methodId.parse(args.paymentMethodId)
    const context = await purchaser(ctx)
    if (!context.customer)
      throw new ConvexError("Your billing account is unavailable.")
    await ownMethod(context.customer.stripeCustomerId, id)
    // Stripe has no conditional detach. A local lock cannot fence Portal writes.
    throw new ConvexError(
      "Remove saved payment methods through Manage in Stripe so Stripe can protect active billing defaults."
    )
  },
})
export const updateDetails = action({
  args: {
    key: v.string(),
    name: v.string(),
    email: v.string(),
    address: billingAddress,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const key = operationKey.parse(args.key)
    const details = z
      .object({
        name: z.string().trim().min(1).max(150),
        email: z.email().max(254),
        address: z.object({
          line1: z.string().trim().min(1).max(200),
          line2: z.string().max(200),
          city: z.string().trim().min(1).max(100),
          state: z.string().max(100),
          postalCode: z.string().max(32),
          country: z.string().regex(/^[A-Z]{2}$/),
        }),
      })
      .parse(args)
    const context = await customerFor(ctx)
    await stripeRequest(
      `/customers/${encodeURIComponent(context.customerId)}`,
      {
        name: details.name,
        email: details.email,
        "address[line1]": details.address.line1,
        "address[line2]": details.address.line2,
        "address[city]": details.address.city,
        "address[state]": details.address.state,
        "address[postal_code]": details.address.postalCode,
        "address[country]": details.address.country,
      },
      `cleo-details:${context.user._id}:${key}`
    )
    return null
  },
})
