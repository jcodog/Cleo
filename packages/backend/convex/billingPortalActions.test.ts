import assert from "node:assert/strict"
import { test } from "node:test"
import { convexTest } from "convex-test"
import schema from "./schema"
import { api } from "./_generated/api"
import { stripeBillingUrl } from "./lib/billingPortalModels"

process.env.STRIPE_EXPECTED_ACCOUNT_ID = "acct_fixture"
process.env.STRIPE_SECRET_KEY = "sk_test_fixture"
process.env.STRIPE_TEST_CHECKOUT_ENABLED = "false"
process.env.CLEO_DASHBOARD_ORIGIN = "https://dashboard.example"

const modules = {
  "./_generated/server.js": () => import("./_generated/server.js"),
  "./billingPortalActions.ts": () => import("./billingPortalActions"),
  "./premiumPurchases.ts": () => import("./premiumPurchases"),
  "./mutations/internal/guildBilling.ts": () =>
    import("./mutations/internal/guildBilling"),
}
const key = "f60ad7cc-c959-4f01-a621-edb0f7831bb7"
const card = {
  id: "pm_alice",
  customer: "cus_alice",
  livemode: false,
  type: "card",
  card: {
    brand: "visa",
    last4: "4242",
    exp_month: 12,
    exp_year: 2030,
    fingerprint: "never-return-this",
  },
}
const customer = {
  sources: { data: [], has_more: false },
  id: "cus_alice",
  livemode: false,
  name: "Alice Billing",
  email: "billing@example.com",
  address: {
    line1: "1 Test Street",
    line2: null,
    city: "Test City",
    state: null,
    postal_code: "SW1A 1AA",
    country: "GB",
  },
  invoice_settings: { default_payment_method: "pm_alice" },
}
async function fixture() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const now = Date.now()
    const alice = await ctx.db.insert("users", {
      clerkUserId: "alice",
      email: "alice@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    const bob = await ctx.db.insert("users", {
      clerkUserId: "bob",
      email: "bob@example.com",
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.insert("billingCustomers", {
      userId: alice,
      clerkUserId: "alice",
      stripeCustomerId: "cus_alice",
      createdAt: now,
    })
    return { alice, bob }
  })
  return {
    t,
    ...ids,
    payer: t.withIdentity({ subject: "alice" }),
    other: t.withIdentity({ subject: "bob" }),
  }
}
function transport(
  t: { after: (callback: () => void) => void },
  respond: (
    path: string,
    fields: URLSearchParams,
    init?: RequestInit
  ) => unknown
) {
  const previous = globalThis.fetch
  const requests: {
    path: string
    fields: URLSearchParams
    headers: Headers
    method: string
  }[] = []
  t.after(() => {
    globalThis.fetch = previous
  })
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input))
    assert.equal(url.origin, "https://api.stripe.com")
    const path = url.pathname.replace(/^\/v1/, "") + url.search
    const fields = new URLSearchParams(String(init?.body ?? ""))
    requests.push({
      path,
      fields,
      headers: new Headers(init?.headers),
      method: init?.method ?? "GET",
    })
    if (path === "/account") return Response.json({ id: "acct_fixture" })
    const result = respond(path, fields, init)
    return result instanceof Response ? result : Response.json(result)
  }
  return requests
}

test("empty billing remains readable without creating a Stripe customer or requiring Discord authority", async (t) => {
  const f = await fixture()
  const calls = transport(t, () => {
    throw new Error("Unexpected Stripe request")
  })
  const result = await f.other.action(api.billingPortalActions.profile, {})
  assert.equal(result.clerkUserId, "bob")
  assert.equal(result.customer, null)
  assert.deepEqual(result.methods, [])
  assert.deepEqual(result.invoices, [])
  assert.equal(calls.length, 0)
  await assert.rejects(
    f.t.action(api.billingPortalActions.profile, {}),
    /signed in/
  )
  await f.t.run((ctx) => ctx.db.patch(f.alice, { status: "disabled" }))
  await assert.rejects(
    f.payer.action(api.billingPortalActions.profile, {}),
    /disabled/
  )
  assert.equal(calls.length, 0)
})

test("Stripe profile reads are purchaser-scoped, redacted and independent of checkout activation", async (t) => {
  const f = await fixture()
  let failProducts = false
  const calls = transport(t, (path) => {
    assert.ok(
      !path.includes("expand[]=data.items.data.price.product"),
      "Stripe rejects list expansions deeper than four levels"
    )
    if (path.startsWith("/products?")) {
      if (failProducts) throw new Error("Temporary product lookup failure")
      return {
        data: [
          { id: "prod_premium", name: "Cleo Server Premium", livemode: false },
          { id: "prod_unavailable", name: "Live product", livemode: true },
        ],
      }
    }
    if (
      path === "/customers/cus_alice" ||
      path.startsWith("/customers/cus_alice?")
    )
      return customer
    if (path.startsWith("/customers/cus_alice/payment_methods"))
      return {
        data: [
          card,
          {
            id: "pm_bank",
            customer: "cus_alice",
            livemode: false,
            type: "us_bank_account",
            us_bank_account: { last4: "6789", bank_name: "Test Bank" },
          },
        ],
        has_more: false,
      }
    if (path.startsWith("/invoices?customer=cus_alice"))
      return {
        data: [
          {
            id: "in_alice",
            customer: "cus_alice",
            livemode: false,
            number: "TEST-001",
            created: 1700000000,
            total: 499,
            currency: "gbp",
            status: "paid",
            hosted_invoice_url: "https://invoice.stripe.com/i/test",
            invoice_pdf: "https://attacker.example/invoice.pdf",
          },
        ],
        has_more: false,
      }
    if (path.startsWith("/subscriptions?customer=cus_alice"))
      return {
        data: [
          {
            id: "sub_alice",
            customer: "cus_alice",
            livemode: false,
            status: "active",
            cancel_at_period_end: false,
            items: {
              data: [
                {
                  current_period_end: 1800000000,
                  quantity: 1,
                  price: {
                    unit_amount: 499,
                    currency: "gbp",
                    recurring: { interval: "month", interval_count: 1 },
                    product: "prod_premium",
                  },
                },
                {
                  current_period_end: 1800000000,
                  quantity: 1,
                  price: {
                    unit_amount: 499,
                    currency: "gbp",
                    recurring: { interval: "month", interval_count: 1 },
                    product: "prod_unavailable",
                  },
                },
              ],
            },
          },
        ],
        has_more: false,
      }
    throw new Error(`Unexpected request: ${path}`)
  })
  const result = await f.payer.action(api.billingPortalActions.profile, {})
  assert.equal(result.customer?.name, "Alice Billing")
  assert.equal(result.customer?.address.postalCode, "SW1A 1AA")
  assert.equal(result.customer?.defaultMethodId, "pm_alice")
  assert.equal(result.methods[0]?.last4, "4242")
  assert.equal(result.methods[1]?.last4, "6789")
  assert.ok(!JSON.stringify(result).includes("never-return-this"))
  assert.equal(result.invoices[0]?.pdf, null)
  assert.equal(result.subscriptions[0]?.items[0]?.amount, 499)
  assert.equal(result.subscriptions[0]?.items[0]?.name, "Cleo Server Premium")
  assert.equal(result.subscriptions[0]?.items[1]?.name, "Subscription")
  assert.equal(result.subscriptions[0]?.items[1]?.amount, 499)
  assert.equal(result.subscriptions[0]?.status, "active")
  const invoiceStart = calls.length
  const invoiceOnly = await f.payer.action(api.billingPortalActions.profile, {
    view: "invoices",
  })
  assert.deepEqual(invoiceOnly.invoices, result.invoices)
  assert.deepEqual(
    calls.slice(invoiceStart).map(({ path }) => path),
    ["/account", "/invoices?customer=cus_alice&limit=12"]
  )
  const productCalls = calls.filter(({ path }) => path.startsWith("/products"))
  assert.equal(productCalls.length, 1)
  const params = new URL(productCalls[0]!.path, "https://api.stripe.com")
    .searchParams
  assert.deepEqual(params.getAll("ids[]"), ["prod_premium", "prod_unavailable"])
  assert.equal(params.get("limit"), "2")
  failProducts = true
  const fallback = await f.payer.action(api.billingPortalActions.profile, {})
  assert.deepEqual(fallback.methods, result.methods)
  assert.deepEqual(fallback.invoices, result.invoices)
  assert.equal(fallback.subscriptions[0]?.items[0]?.name, "Subscription")
  assert.equal(fallback.subscriptions[0]?.items[0]?.amount, 499)
  assert.ok(calls.every((call) => call.method === "GET"))
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("guildSubscriptions").first()),
    null
  )
})

test("a foreign payment method or Stripe customer result cannot leak through the purchaser profile", async (t) => {
  const f = await fixture()
  transport(t, (path) =>
    path === "/customers/cus_alice" || path.startsWith("/customers/cus_alice?")
      ? customer
      : path.includes("/payment_methods")
        ? { data: [{ ...card, customer: "cus_bob" }], has_more: false }
        : { data: [], has_more: false }
  )
  await assert.rejects(
    f.payer.action(api.billingPortalActions.profile, {}),
    /identity could not be verified/
  )
})

test("the invoices-only profile rejects an invoice owned by another customer", async (t) => {
  const f = await fixture()
  transport(t, (path) => {
    assert.equal(path, "/invoices?customer=cus_alice&limit=12")
    return {
      data: [
        {
          id: "in_bob",
          customer: "cus_bob",
          livemode: false,
          number: "TEST-002",
          created: 1700000000,
          total: 499,
          currency: "gbp",
          status: "paid",
          hosted_invoice_url: null,
          invoice_pdf: null,
        },
      ],
      has_more: false,
    }
  })
  await assert.rejects(
    f.payer.action(api.billingPortalActions.profile, { view: "invoices" }),
    /Stripe billing account identity could not be verified/
  )
})

test("Elements setup creates one bound customer and uses dynamic methods with stable idempotency", async (t) => {
  const f = await fixture()
  const calls = transport(t, (path, fields) => {
    if (path === "/customers") {
      assert.equal(fields.get("metadata[cleo_user]"), f.bob)
      return { id: "cus_bob", livemode: false }
    }
    if (path.startsWith("/customers/cus_bob?"))
      return {
        ...customer,
        id: "cus_bob",
        invoice_settings: { default_payment_method: null },
      }
    if (
      path.startsWith("/customers/cus_bob/payment_methods") ||
      path.startsWith("/setup_intents?customer=cus_bob")
    )
      return { data: [], has_more: false }
    if (path === "/setup_intents") {
      assert.equal(fields.get("customer"), "cus_bob")
      return {
        id: "seti_bob",
        customer: "cus_bob",
        livemode: false,
        client_secret: "setup_secret_fixture",
        status: "requires_payment_method",
        payment_method: null,
        metadata: { cleo_user: f.bob },
      }
    }
    throw new Error(`Unexpected request: ${path}`)
  })
  for (let i = 0; i < 2; i++) {
    const result = await f.other.action(api.billingPortalActions.beginSetup, {
      key,
    })
    assert.equal(
      result.returnUrl,
      "https://dashboard.example/billing/payment-details"
    )
    assert.equal(result.id, "seti_bob")
  }
  assert.equal(calls.filter((call) => call.path === "/customers").length, 1)
  const setups = calls.filter((call) => call.path === "/setup_intents")
  assert.equal(
    setups[0]?.fields.get("automatic_payment_methods[enabled]"),
    "true"
  )
  assert.equal(
    setups[0]?.fields.get("automatic_payment_methods[allow_redirects]"),
    "never"
  )
  assert.equal(setups[0]?.fields.get("usage"), "off_session")
  assert.equal(setups[0]?.fields.has("payment_method_types"), false)
  assert.equal(
    setups[0]?.headers.get("Idempotency-Key"),
    setups[1]?.headers.get("Idempotency-Key")
  )
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("guildSubscriptions").first()),
    null
  )
})

test("setup completion trusts verified Stripe status and ownership, never a client success screen", async (t) => {
  const f = await fixture()
  let status = "processing",
    owner = f.alice,
    paymentCustomer = "cus_alice"
  const calls = transport(t, (path) => {
    if (path === "/setup_intents/seti_alice")
      return {
        id: "seti_alice",
        customer: "cus_alice",
        livemode: false,
        client_secret: null,
        status,
        payment_method: "pm_alice",
        metadata: { cleo_user: owner },
      }
    if (path === "/payment_methods/pm_alice")
      return { ...card, customer: paymentCustomer }
    if (
      path === "/customers/cus_alice" ||
      path.startsWith("/customers/cus_alice?")
    )
      return customer
    throw new Error(`Unexpected request: ${path}`)
  })
  assert.equal(
    await f.payer.action(api.billingPortalActions.completeSetup, {
      setupIntentId: "seti_alice",
    }),
    "processing"
  )
  assert.ok(calls.every((call) => call.method === "GET"))
  for (const terminal of ["requires_payment_method", "canceled"]) {
    status = terminal
    assert.equal(
      await f.payer.action(api.billingPortalActions.completeSetup, {
        setupIntentId: "seti_alice",
      }),
      "failed"
    )
  }
  assert.ok(calls.every((call) => call.method === "GET"))
  status = "succeeded"
  owner = f.bob
  await assert.rejects(
    f.payer.action(api.billingPortalActions.completeSetup, {
      setupIntentId: "seti_alice",
    }),
    /does not belong/
  )
  owner = f.alice
  paymentCustomer = "cus_bob"
  await assert.rejects(
    f.payer.action(api.billingPortalActions.completeSetup, {
      setupIntentId: "seti_alice",
    }),
    /does not belong/
  )
  paymentCustomer = "cus_alice"
  assert.equal(
    await f.payer.action(api.billingPortalActions.completeSetup, {
      setupIntentId: "seti_alice",
    }),
    "saved"
  )
  assert.ok(calls.every((call) => call.method === "GET"))
  assert.equal(
    await f.t.run((ctx) => ctx.db.query("paidCommunityActivations").first()),
    null
  )
})

test("delayed and replayed setup completions preserve the default selected in another session or Portal", async (t) => {
  const f = await fixture()
  const anotherSession = f.t.withIdentity({ subject: "alice" })
  let olderStatus = "processing"
  let failRead = true
  let defaultMethod = "pm_alice"
  const calls = transport(t, (path, fields, init) => {
    if (path === "/customers/cus_alice" && init?.method === "POST") {
      defaultMethod = fields.get("invoice_settings[default_payment_method]")!
      return customer
    }
    if (path.startsWith("/setup_intents/")) {
      const id = path.split("/").at(-1)
      return {
        id,
        customer: "cus_alice",
        livemode: false,
        client_secret: null,
        status: id === "seti_older" ? olderStatus : "succeeded",
        payment_method: id === "seti_older" ? "pm_older" : "pm_newer",
        metadata: { cleo_user: f.alice },
      }
    }
    if (path.startsWith("/payment_methods/")) {
      const id = path.split("/").at(-1)
      if (id === "pm_older" && failRead) throw new Error("Stripe unavailable")
      return { ...card, id }
    }
    throw new Error(`Unexpected request: ${path}`)
  })
  const olderSetup = { setupIntentId: "seti_older" }
  assert.equal(
    await f.payer.action(api.billingPortalActions.completeSetup, olderSetup),
    "processing"
  )
  await anotherSession.action(api.billingPortalActions.makeDefault, {
    paymentMethodId: "pm_selected",
    key,
  })
  olderStatus = "succeeded"
  await assert.rejects(
    f.payer.action(api.billingPortalActions.completeSetup, olderSetup)
  )
  assert.equal(defaultMethod, "pm_selected")
  failRead = false
  assert.deepEqual(
    await Promise.all([
      anotherSession.action(api.billingPortalActions.completeSetup, olderSetup),
      f.payer.action(api.billingPortalActions.completeSetup, {
        setupIntentId: "seti_newer",
      }),
    ]),
    ["saved", "saved"]
  )
  assert.equal(defaultMethod, "pm_selected")
  defaultMethod = "pm_portal"
  assert.equal(
    await f.payer.action(api.billingPortalActions.completeSetup, olderSetup),
    "saved"
  )
  await assert.rejects(
    f.other.action(api.billingPortalActions.completeSetup, olderSetup),
    /billing account is unavailable/
  )
  assert.equal(defaultMethod, "pm_portal")
  const writes = calls.filter((call) => call.method === "POST")
  assert.equal(writes.length, 1)
  assert.equal(
    writes[0]?.headers.get("Idempotency-Key"),
    `cleo-default:${f.alice}:${key}`
  )
})

test("default changes require a method owned by this customer and preserve subscription overrides", async (t) => {
  const f = await fixture()
  let owner = "cus_bob"
  const calls = transport(t, (path) =>
    path.startsWith("/payment_methods/")
      ? { ...card, customer: owner }
      : customer
  )
  await assert.rejects(
    f.payer.action(api.billingPortalActions.makeDefault, {
      paymentMethodId: "pm_alice",
      key,
    }),
    /does not belong/
  )
  assert.ok(calls.every((call) => call.method === "GET"))
  owner = "cus_alice"
  await f.payer.action(api.billingPortalActions.makeDefault, {
    paymentMethodId: "pm_alice",
    key,
  })
  assert.equal(calls.filter((call) => call.method === "POST").length, 1)
  assert.ok(!calls.some((call) => call.path.startsWith("/subscriptions/")))
})

test("direct removal never detaches a method that Portal could concurrently make default", async (t) => {
  const f = await fixture()
  const calls = transport(t, () => card)
  await assert.rejects(
    f.payer.action(api.billingPortalActions.removeMethod, {
      paymentMethodId: "pm_alice",
      key,
    }),
    /Manage in Stripe/
  )
  assert.ok(calls.every((call) => call.method === "GET"))
  assert.ok(!calls.some((call) => call.path.endsWith("/detach")))
})

test("billing detail edits are validated and update only the authenticated customer's invoice identity", async (t) => {
  const f = await fixture()
  const calls = transport(t, () => customer)
  const details = {
    key,
    name: "Updated Billing",
    email: "new@example.com",
    address: {
      line1: "2 Test Street",
      line2: "",
      city: "Test City",
      state: "",
      postalCode: "SW1A 1AA",
      country: "GB",
    },
  }
  await assert.rejects(
    f.payer.action(api.billingPortalActions.updateDetails, {
      ...details,
      email: "not-email",
    })
  )
  assert.equal(calls.length, 0)
  await f.payer.action(api.billingPortalActions.updateDetails, details)
  assert.equal(calls.at(-1)?.path, "/customers/cus_alice")
  assert.equal(calls.at(-1)?.fields.get("name"), "Updated Billing")
  assert.equal(calls.at(-1)?.fields.get("address[postal_code]"), "SW1A 1AA")
  assert.equal(calls.at(-1)?.fields.has("source"), false)
  assert.equal(
    calls.at(-1)?.fields.has("invoice_settings[default_payment_method]"),
    false
  )
})

test("unapproved return origins are rejected before creating a customer or SetupIntent", async (t) => {
  const f = await fixture()
  const calls = transport(t, () => {
    throw new Error("Unexpected write")
  })
  await assert.rejects(
    f.other.action(api.billingPortalActions.beginSetup, {
      key,
      returnOrigin: "https://attacker.example",
    }),
    /not configured for this dashboard address/
  )
  assert.equal(calls.length, 0)
})

test("setup cancellation verifies purchaser ownership and never cancels completed methods", async (t) => {
  const f = await fixture()
  let owner = f.bob,
    status = "requires_payment_method"
  const calls = transport(t, () => ({
    id: "seti_alice",
    customer: "cus_alice",
    livemode: false,
    client_secret: null,
    status,
    payment_method: null,
    metadata: { cleo_user: owner },
  }))
  await assert.rejects(
    f.payer.action(api.billingPortalActions.cancelSetup, {
      setupIntentId: "seti_alice",
    }),
    /does not belong/
  )
  owner = f.alice
  status = "succeeded"
  await f.payer.action(api.billingPortalActions.cancelSetup, {
    setupIntentId: "seti_alice",
  })
  assert.ok(calls.every((call) => call.method === "GET"))
  status = "requires_payment_method"
  await f.payer.action(api.billingPortalActions.cancelSetup, {
    setupIntentId: "seti_alice",
  })
  assert.equal(calls.at(-1)?.path, "/setup_intents/seti_alice/cancel")
})

test("legacy default sources remain visible instead of becoming a false empty payment state", async (t) => {
  const f = await fixture()
  transport(t, (path) =>
    path.startsWith("/customers/cus_alice?")
      ? {
          ...customer,
          invoice_settings: { default_payment_method: null },
          default_source: {
            id: "card_legacy",
            customer: "cus_alice",
            object: "card",
            brand: "visa",
            last4: "1234",
            exp_month: 12,
            exp_year: 2030,
          },
        }
      : { data: [], has_more: false }
  )
  const result = await f.payer.action(api.billingPortalActions.profile, {})
  assert.equal(result.customer?.defaultMethodId, "card_legacy")
  assert.equal(result.methods[0]?.last4, "1234")
  assert.equal(result.methods[0]?.manageable, false)
})

test("invoice links accept only valid Stripe HTTPS destinations", () => {
  for (const value of [
    null,
    "not-a-url",
    "https://attacker.example/invoice",
    "https://user:password@invoice.stripe.com/test",
    "http://invoice.stripe.com/test",
  ])
    assert.equal(stripeBillingUrl(value), null)
  assert.equal(
    stripeBillingUrl("https://invoice.stripe.com/i/test"),
    "https://invoice.stripe.com/i/test"
  )
})

test("nicknames require ownership and modify only the Cleo metadata key", async (t) => {
  const f = await fixture()
  let owner = "cus_bob"
  const calls = transport(t, (_, fields) => ({
    ...card,
    customer: owner,
    metadata: { cleo_nickname: fields.get("metadata[cleo_nickname]") ?? "" },
  }))
  const rename = (nickname: string) =>
    f.payer.action(api.billingPortalActions.renameMethod, {
      paymentMethodId: "pm_alice",
      key,
      nickname,
    })
  for (const invalid of ["a".repeat(25), "4242", "a@b", "a\nb"])
    await assert.rejects(rename(invalid), /24 letters/)
  await assert.rejects(rename("Travel"), /does not belong/)
  assert.equal(calls.filter((c) => c.method === "POST").length, 0)
  owner = "cus_alice"
  await rename(" Travel ")
  assert.deepEqual(
    [...calls.at(-1)!.fields],
    [["metadata[cleo_nickname]", "Travel"]]
  )
  await rename("")
  assert.deepEqual([...calls.at(-1)!.fields], [["metadata[cleo_nickname]", ""]])
})

test("card capacity includes legacy sources once, ignores bank accounts and rejects incomplete or foreign lists", async (t) => {
  const f = await fixture()
  const legacy = { id: "card_legacy", object: "card", customer: "cus_alice" }
  const cards = [
    card,
    { ...card, id: "pm_second" },
    { ...card, id: "pm_third" },
  ]
  let more = false
  const calls = transport(t, (path) => {
    if (path.startsWith("/customers/cus_alice?"))
      return {
        ...customer,
        default_source: legacy,
        sources: { data: [legacy], has_more: false },
      }
    if (path.startsWith("/customers/cus_alice/payment_methods"))
      return {
        data: [
          ...cards,
          { ...card, id: "pm_bank", type: "sepa_debit", card: undefined },
        ],
        has_more: more,
      }
    if (path.startsWith("/setup_intents?")) return { data: [], has_more: false }
    if (path === "/setup_intents")
      return {
        id: "seti_fifth",
        customer: "cus_alice",
        livemode: false,
        client_secret: "fixture",
        metadata: { cleo_user: f.alice },
        status: "requires_payment_method",
        payment_method: null,
      }
    throw new Error(path)
  })
  const begin = () =>
    f.payer.action(api.billingPortalActions.beginSetup, { key })
  await assert.rejects(f.t.action(api.billingPortalActions.beginSetup, { key }))
  assert.equal((await begin()).id, "seti_fifth")
  cards.push({ ...card, id: "pm_fourth" })
  await assert.rejects(begin(), /five cards/)
  cards.pop()
  more = true
  await assert.rejects(begin(), /count could not be verified/)
  more = false
  legacy.customer = "cus_bob"
  await assert.rejects(begin(), /identity could not be verified/)
  assert.equal(calls.filter((c) => c.method === "POST").length, 1)
})

test("missing and null sources use one bounded lookup and include non-default legacy cards", async (t) => {
  const f = await fixture()
  let missing = false
  let more = false
  const legacy = { id: "card_old", object: "card", customer: "cus_alice" }
  const calls = transport(t, (path) => {
    if (path.startsWith("/customers/cus_alice?"))
      return { ...customer, sources: missing ? undefined : null }
    if (path.startsWith("/customers/cus_alice/payment_methods"))
      return {
        data: [
          card,
          ...["2", "3", "4"].map((id) => ({ ...card, id: "pm_" + id })),
        ],
        has_more: false,
      }
    if (path === "/customers/cus_alice/sources?limit=100")
      return { data: missing ? [legacy] : [], has_more: more }
    if (path.startsWith("/setup_intents?")) return { data: [], has_more: false }
    if (path === "/setup_intents")
      return {
        id: "seti_fifth",
        customer: "cus_alice",
        livemode: false,
        client_secret: "fixture",
        metadata: { cleo_user: f.alice },
        status: "requires_payment_method",
        payment_method: null,
      }
    throw new Error(path)
  })
  const begin = () =>
    f.payer.action(api.billingPortalActions.beginSetup, { key })
  assert.equal((await begin()).id, "seti_fifth")
  more = true
  await assert.rejects(begin(), /count could not be verified/)
  more = false
  missing = true
  await assert.rejects(begin(), /five cards/)
  legacy.customer = "cus_bob"
  await assert.rejects(begin(), /identity could not be verified/)
  assert.equal(
    calls.filter((c) => c.path.endsWith("/sources?limit=100")).length,
    4
  )
  assert.equal(calls.filter((c) => c.method === "POST").length, 1)
})

test("different tabs share a setup generation and resume the open intent only for its owner", async (t) => {
  const f = await fixture()
  const intent = {
    id: "seti_active",
    customer: "cus_alice",
    livemode: false,
    client_secret: "fixture",
    metadata: {
      cleo_user: f.alice,
      cleo_operation: key,
      cleo_predecessor: "first",
    },
    status: "requires_payment_method",
    payment_method: null,
  }
  let listed = false
  const requests = new Map<string, string>()
  const calls = transport(t, (path, fields, init) => {
    if (path.startsWith("/customers/cus_alice?")) return customer
    if (path.startsWith("/customers/cus_alice/payment_methods"))
      return { data: [card], has_more: false }
    if (path.startsWith("/setup_intents?"))
      return { data: listed ? [intent] : [], has_more: false }
    if (path === "/setup_intents") {
      const idempotency = new Headers(init?.headers).get("Idempotency-Key")!
      const first = requests.get(idempotency)
      if (first && first !== fields.toString()) {
        listed = true
        return Response.json(
          { error: { type: "idempotency_error" } },
          { status: 400 }
        )
      }
      requests.set(idempotency, fields.toString())
      intent.metadata.cleo_operation = fields.get("metadata[cleo_operation]")!
      intent.metadata.cleo_predecessor = fields.get(
        "metadata[cleo_predecessor]"
      )!
      return intent
    }
    throw new Error(path)
  })
  const begin = (operation: string) =>
    f.payer.action(api.billingPortalActions.beginSetup, { key: operation })
  const results = await Promise.all([begin(key), begin(crypto.randomUUID())])
  assert.equal(listed, true)
  assert.equal(requests.size, 1)
  assert.deepEqual(results[0], results[1])
  assert.equal(intent.metadata.cleo_predecessor, "first")
  assert.equal((await begin(key)).id, intent.id)
  intent.status = "processing"
  await assert.rejects(begin(key), /in progress/)
  intent.status = "canceled"
  await assert.rejects(begin(intent.metadata.cleo_operation), /setup has ended/)
  listed = false
  await assert.rejects(
    begin(crypto.randomUUID()),
    /Stripe integration unavailable/
  )
  intent.status = "requires_payment_method"
  listed = false
  intent.metadata.cleo_predecessor = "seti_other"
  await assert.rejects(
    begin(crypto.randomUUID()),
    /Stripe integration unavailable/
  )
  intent.customer = "cus_bob"
  await assert.rejects(begin(key), /history could not be verified/)
  const posts = calls.filter((c) => c.method === "POST")
  assert.equal(posts.length, 4)
  assert.equal(
    new Set(posts.map((c) => c.headers.get("Idempotency-Key"))).size,
    1
  )
})
