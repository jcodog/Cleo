import { createContext, useContext, useEffect, type ReactNode } from "react"
import { IconCreditCard, IconChevronDown } from "@tabler/icons-react"
import type { StripeExpressCheckoutElementConfirmEvent } from "@stripe/stripe-js"

const params = new URLSearchParams(location.search)
export const loadStripe = () =>
  params.has("holdStripe")
    ? new Promise((resolve) => {
        window.addEventListener("resolve-stripe", () => resolve({}), {
          once: true,
        })
      })
    : Promise.resolve(params.has("stripeUnavailable") ? null : {})
const Annual = createContext(false)
export function CheckoutElementsProvider({
  options,
  children,
}: {
  children: ReactNode
  options: { clientSecret: string }
}) {
  return (
    <Annual value={options.clientSecret === "cs_test_annual_secret_fixture"}>
      {children}
    </Annual>
  )
}
export function PaymentElement({ onLoadError }: { onLoadError?: () => void }) {
  useEffect(() => {
    if (params.has("elementError")) onLoadError?.()
  }, [onLoadError])
  if (!onLoadError)
    return (
      <div aria-label="Stripe payment collection">
        Secure payment form fixture
      </div>
    )
  return (
    <div aria-label="Stripe payment collection" className="space-y-4 text-sm">
      <div className="flex items-center gap-2 rounded-lg border border-primary px-3 py-3 font-medium text-primary">
        <IconCreditCard className="size-5" /> Card
      </div>
      {["Card number", "Expiry date", "Country or region"].map((label) => (
        <div key={label} className="flex gap-3">
          {(label === "Expiry date" ? [label, "Security code"] : [label]).map(
            (field) => (
              <div
                key={field}
                className="min-w-0 flex-1 space-y-1.5 font-medium"
              >
                <div>{field}</div>
                <div className="flex h-11 items-center justify-between rounded-lg border border-input px-3 text-base font-normal text-muted-foreground">
                  {field === "Country or region" ? (
                    <>
                      United Kingdom
                      <IconChevronDown className="size-4" />
                    </>
                  ) : field === "Expiry date" ? (
                    "MM / YY"
                  ) : field === "Security code" ? (
                    "CVC"
                  ) : (
                    "1234 1234 1234 1234"
                  )}
                </div>
              </div>
            )
          )}
        </div>
      ))}
    </div>
  )
}
export function Elements({
  stripe,
  children,
}: {
  stripe: unknown
  children: ReactNode
}) {
  if (stripe && typeof stripe === "object" && "then" in stripe)
    throw new Error(
      "Billing Elements must receive an initialized Stripe instance"
    )
  return <>{children}</>
}
export function AddressElement() {
  return (
    <div aria-label="Stripe billing address collection">
      Test Billing, 1 Test Street, London
    </div>
  )
}
export function useElements() {
  return {
    getElement: () => ({
      getValue: async () => ({
        complete: true,
        value: {
          name: "Test Billing",
          address: {
            line1: "1 Test Street",
            line2: "",
            city: "London",
            state: "",
            postal_code: "SW1A 1AA",
            country: "GB",
          },
        },
      }),
    }),
  }
}
export function useStripe() {
  return {
    confirmSetup: async (options: unknown) => {
      window.dispatchEvent(
        new CustomEvent("stripe-setup-fixture", { detail: options })
      )
      return params.has("denySetup")
        ? {
            error: {
              message:
                "This payment method could not be authorised. Try another method.",
            },
          }
        : {
            setupIntent: {
              id: "seti_fixture",
              status: params.has("setupProcessing")
                ? "processing"
                : "succeeded",
            },
          }
    },
  }
}
export function ExpressCheckoutElement({
  onReady,
  onConfirm,
}: {
  onReady: (event: { availablePaymentMethods?: { applePay: boolean } }) => void
  onConfirm: (event: StripeExpressCheckoutElementConfirmEvent) => void
}) {
  const available = params.has("wallet")
  useEffect(
    () =>
      onReady({
        availablePaymentMethods: params.has("noWallet")
          ? undefined
          : { applePay: available },
      }),
    [available, onReady]
  )
  if (!available) return null
  return (
    <button
      className="h-11 w-full rounded-lg bg-foreground font-medium text-background"
      type="button"
      onClick={() => onConfirm({} as StripeExpressCheckoutElementConfirmEvent)}
    >
      Pay with eligible wallet
    </button>
  )
}
export function useCheckoutElements() {
  const annual = useContext(Annual)
  if (params.has("formLoading")) return { type: "loading" }
  if (params.has("formError") || params.has("stripeUnavailable"))
    return { type: "error", error: { message: "Payment form unavailable" } }
  const amount = annual ? "£49.90" : "£4.99"
  return {
    type: "success",
    checkout: {
      canConfirm: true,
      email: params.has("missingEmail") ? null : "alice@example.com",
      currency: "gbp",
      recurring: {
        interval: annual ? "year" : "month",
        intervalCount: 1,
        dueNext: { total: { amount } },
      },
      total: { total: { amount } },
      confirm: async (options: unknown) => {
        window.dispatchEvent(
          new CustomEvent("stripe-confirm-fixture", { detail: options })
        )
        if (params.has("interruptPayment"))
          throw new Error("Connection interrupted")
        if (params.has("denyPayment"))
          return {
            type: "error",
            error: {
              message: "Your payment was declined. Try another method.",
            },
          }
        return { type: "success" }
      },
    },
  }
}
