import type { BillingProfile } from "../../src/features/billing/PaymentForms"

const params = new URLSearchParams(location.search)
let profileRequests = 0
let failNextProfile = false
let hasCustomer = !params.has("emptyBilling")
const customer = {
  name: "Cleo Tester",
  email: "billing@example.com",
  address: {
    line1: "1 Test Street",
    line2: "",
    city: "London",
    state: "",
    postalCode: "SW1A 1AA",
    country: "GB",
  },
  defaultMethodId: "pm_fixture" as string | null,
}
let methods: BillingProfile["methods"] = params.has("emptyBilling")
  ? []
  : [
      {
        id: "pm_fixture",
        type: "card",
        label: "visa card",
        last4: "4242",
        brand: "visa",
        expiryMonth: 12,
        expiryYear: 2030,
        manageable: true,
      },
      {
        id: "pm_other",
        type: "card",
        label: "mastercard card",
        last4: "4444",
        brand: "mastercard",
        expiryMonth: 6,
        expiryYear: 2031,
        manageable: true,
      },
    ]
if (params.has("oneMethod")) methods = methods.slice(0, 1)
if (params.has("fiveCards")) {
  methods.push(
    ...["Travel", "Studio", "Personal"].map((nickname, index) => ({
      ...methods[0]!,
      nickname,
      id: "pm_extra" + index,
      last4: String(1110 + index),
    }))
  )
}
if (params.has("manyMethods")) {
  customer.defaultMethodId = null
  methods.push(
    ...Array.from({ length: 6 }, (_, index) => ({
      ...methods[0]!,
      id: "pm_extra" + index,
      last4: String(1110 + index),
    })),
    {
      ...methods[0]!,
      type: "bank",
      brand: null,
      label: "Bank account",
      id: "src_bank",
      manageable: false,
      expiryMonth: null,
      expiryYear: null,
    }
  )
}
export function billingFixture(path: string, args: unknown): unknown {
  if (path === "billingPortalActions:renameMethod") {
    const { nickname, paymentMethodId } = args as {
      nickname: string
      paymentMethodId: string
    }
    const save = () => {
      methods = methods.map((method) =>
        method.id === paymentMethodId ? { ...method, nickname } : method
      )
      return null
    }
    if (params.has("holdNicknameRefresh"))
      return new Promise((resolve) =>
        window.addEventListener("confirm-rename", () => resolve(save()), {
          once: true,
        })
      )
    return save()
  }
  if (path === "billingPortalActions:profile") {
    profileRequests++
    if (params.has("holdNicknameRefresh") && profileRequests === 3)
      return new Promise((resolve) =>
        window.addEventListener(
          "refresh-nickname",
          () => resolve(billingFixture(path, args)),
          { once: true }
        )
      )
    if (
      failNextProfile ||
      new URLSearchParams(location.search).has("failBillingProfile") ||
      (params.has("failFirstProfile") && profileRequests === 1)
    ) {
      failNextProfile = false
      throw new Error("Provider unavailable")
    }
    const noSubscriptions =
      params.has("emptyBilling") || params.has("missingSubscription")
    return {
      clerkUserId: "fixture-clerk",
      customer: hasCustomer ? { ...customer } : null,
      methods: methods.map((method) => ({
        ...method,
        ...(params.has("holdNicknameRefresh") &&
        profileRequests === 2 &&
        method.id === "pm_fixture"
          ? { nickname: "Previous" }
          : {}),
      })),
      hasMoreMethods: params.has("moreMethods"),
      invoices: params.has("emptyBilling")
        ? []
        : [
            {
              id: "in_fixture",
              number: "CLEO-001",
              createdAt: Date.now() - 86400000,
              amount: 499,
              currency: "gbp",
              status: "paid",
              url: "https://invoice.stripe.com/i/fixture",
              pdf: "https://pay.stripe.com/invoice/fixture/pdf",
            },
          ],
      hasMoreInvoices: false,
      subscriptions: noSubscriptions
        ? []
        : [
            {
              id: "sub_fixture",
              status: "active",
              cancelAtPeriodEnd: false,
              periodEnd: params.has("missingPeriod")
                ? null
                : Date.now() + 86400000,
              items: params.has("hidePlans")
                ? []
                : [
                    {
                      name: "Cleo Server Premium",
                      amount: 499,
                      currency: "gbp",
                      quantity: 1,
                      interval: "month",
                      intervalCount: 1,
                    },
                    ...(params.has("multiplePlans")
                      ? [
                          {
                            name: "Storage add-on",
                            amount: 250,
                            currency: "gbp",
                            quantity: 2,
                            interval: "month",
                            intervalCount: 1,
                          },
                        ]
                      : [
                          {
                            name: "Additional seats",
                            amount: 100,
                            currency: "gbp",
                            quantity: 2,
                            interval: "month",
                            intervalCount: 1,
                          },
                        ]),
                  ],
            },
          ],
      hasMoreSubscriptions: false,
    } satisfies BillingProfile
  }
  if (path === "billingPortalActions:beginSetup") {
    hasCustomer = true
    return {
      id: "seti_fixture",
      clientSecret: "seti_fixture_secret_fixture",
      returnUrl: `${location.origin}/billing/payment-details`,
    }
  }
  if (path === "billingPortalActions:completeSetup") {
    if (
      params.has("setupRace") &&
      args &&
      typeof args === "object" &&
      "setupIntentId" in args &&
      args.setupIntentId === "seti_previous"
    ) {
      return new Promise<string>((resolve) => {
        window.addEventListener(
          "resolve-previous-setup",
          () => resolve("failed"),
          { once: true }
        )
        sessionStorage.setItem("setup-fixture-previous-waiting", "true")
      })
    }
    const save = () => {
      hasCustomer = true
      if (params.has("setupFailed")) return "failed"
      if (params.has("setupProcessing")) return "processing"
      methods = [
        {
          id: "pm_new",
          type: "card",
          label: "visa card",
          last4: "1111",
          brand: "visa",
          expiryMonth: 12,
          expiryYear: 2032,
          manageable: true,
        },
        ...methods.filter((method) => method.id !== "pm_new"),
      ]
      return "saved"
    }
    if (params.has("failFirstProfile"))
      return new Promise<string>((resolve) => {
        window.addEventListener(
          "resolve-profile-recovery-setup",
          () => resolve(save()),
          { once: true }
        )
        sessionStorage.setItem("profile-recovery-setup-waiting", "true")
      })
    return save()
  }
  if (path === "billingPortalActions:cancelSetup") return null
  if (path === "billingPortalActions:updateDetails") {
    if (
      !args ||
      typeof args !== "object" ||
      !("name" in args) ||
      !("email" in args) ||
      !("address" in args) ||
      !args.address ||
      typeof args.address !== "object" ||
      !["line1", "line2", "city", "state", "postalCode", "country"].every(
        (key) => typeof Reflect.get(args.address!, key) === "string"
      ) ||
      typeof args.name !== "string" ||
      typeof args.email !== "string"
    )
      throw new Error("Invalid billing details")
    customer.name = args.name
    customer.email = args.email
    Object.assign(customer.address, args.address)
    return null
  }
  if (
    path === "billingPortalActions:makeDefault" ||
    path === "billingPortalActions:removeMethod"
  ) {
    if (
      !args ||
      typeof args !== "object" ||
      !("paymentMethodId" in args) ||
      typeof args.paymentMethodId !== "string"
    )
      throw new Error("Invalid fixture method")
    if (params.has("failMethodChange"))
      throw new Error("Provider rejected update")
    const id = args.paymentMethodId
    if (path.endsWith(":makeDefault")) {
      const confirm = () => {
        customer.defaultMethodId = id
        failNextProfile = params.has("failBillingRefresh")
        return null
      }
      if (params.has("holdDefault"))
        return new Promise((resolve) => {
          window.addEventListener("confirm-default", () => resolve(confirm()), {
            once: true,
          })
          window.dispatchEvent(new Event("default-request"))
        })
      return confirm()
    } else methods = methods.filter((method) => method.id !== id)
    return null
  }
  return undefined
}
