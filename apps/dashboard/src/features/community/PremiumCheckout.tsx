"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useAction } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { loadStripe } from "@stripe/stripe-js/pure"
import type { StripeExpressCheckoutElementConfirmEvent } from "@stripe/stripe-js"
import {
  CheckoutElementsProvider,
  ExpressCheckoutElement,
  PaymentElement,
  useCheckoutElements,
} from "@stripe/react-stripe-js/checkout"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { dashboardEnv } from "@workspace/env/dashboard"
import { Button } from "@workspace/ui/components/button"
import { IconCircleCheck, IconLock } from "@tabler/icons-react"
import { formatStripeAmount } from "./formatStripeAmount"
import Link from "next/link"
import { useAuth } from "@clerk/nextjs"
import { useTheme } from "@/components/providers/theme-provider"

type Checkout = FunctionReturnType<typeof api.premiumActions.checkout>

function focusHeading(node: HTMLHeadingElement | null) {
  node?.focus()
}

export function PremiumCheckout({
  session,
  showGuildName,
  discordGuildId,
  announce,
  displayRole,
  onCancel,
}: {
  session: Checkout
  showGuildName: boolean
  discordGuildId: string
  announce: boolean
  displayRole: boolean
  onCancel: () => void
}) {
  const [returning, setReturning] = useState(false)
  const [retry, setRetry] = useState(0)
  const cancel = useAction(api.premiumActions.cancelCheckout)
  const [legacyError, setLegacyError] = useState("")
  const [canceling, setCanceling] = useState(false)
  const { resolvedTheme } = useTheme()
  const key = dashboardEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  const stripe = useMemo(
    () => (key?.startsWith("pk_test_") ? loadStripe(key) : null),
    [key]
  )
  if (session.hostedUrl)
    return (
      <section className="mx-auto max-w-lg space-y-4 rounded-xl border bg-card p-6">
        <h2
          ref={focusHeading}
          tabIndex={-1}
          className="font-heading text-2xl font-medium"
        >
          Resume checkout
        </h2>
        <p>
          This checkout was started on Stripe. You can continue there or cancel
          it before starting again.
        </p>
        <a href={session.hostedUrl} className="mr-4 underline">
          Continue on Stripe
        </a>
        <Button
          disabled={canceling}
          variant="outline"
          onClick={async () => {
            setCanceling(true)
            try {
              const result = await cancel({
                discordGuildId,
                sessionId: session.sessionId,
              })
              if (result === "complete")
                setLegacyError(
                  "This checkout completed. Check your billing account."
                )
              else onCancel()
            } catch {
              setLegacyError(
                "Checkout could not be canceled. Check its status before trying again."
              )
            } finally {
              setCanceling(false)
            }
          }}
        >
          Cancel checkout
        </Button>
        {legacyError ? <p role="alert">{legacyError}</p> : null}
      </section>
    )
  if (returning)
    return (
      <CheckoutReturn
        discordGuildId={discordGuildId}
        sessionId={session.sessionId}
        onDone={onCancel}
      />
    )
  return (
    <section
      className="mx-auto w-full max-w-4xl space-y-6"
      aria-labelledby="checkout-heading"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2
          ref={focusHeading}
          tabIndex={-1}
          id="checkout-heading"
          className="font-heading text-2xl font-medium"
        >
          Premium checkout
        </h2>
        <p className="rounded-md bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-800 dark:text-amber-300">
          Test mode · No real charge
        </p>
      </header>
      {stripe && session.clientSecret ? (
        <CheckoutElementsProvider
          key={retry}
          stripe={stripe}
          options={{
            clientSecret: session.clientSecret,
            defaultValues: { email: session.offer.email },
            elementsOptions: {
              appearance: {
                theme: resolvedTheme === "dark" ? "night" : "stripe",
                labels: "above",
                rules: {
                  ".Input": { boxShadow: "none", padding: "12px" },
                  ".Label": { fontWeight: "500", marginBottom: "6px" },
                },
                variables: {
                  colorPrimary:
                    resolvedTheme === "dark" ? "#22d3ee" : "#0e7490",
                  colorBackground:
                    resolvedTheme === "dark" ? "#171717" : "#ffffff",
                  colorText: resolvedTheme === "dark" ? "#fafafa" : "#171717",
                  colorDanger: resolvedTheme === "dark" ? "#f87171" : "#dc2626",
                  fontFamily: "Geist, system-ui, sans-serif",
                  spacingUnit: "4px",
                  borderRadius: "8px",
                },
              },
            },
          }}
        >
          <PaymentForm
            session={session}
            showGuildName={showGuildName}
            discordGuildId={discordGuildId}
            announce={announce}
            displayRole={displayRole}
            onCancel={onCancel}
            onComplete={() => setReturning(true)}
            onRetry={() => setRetry((value) => value + 1)}
          />
        </CheckoutElementsProvider>
      ) : (
        <p role="alert">
          Secure test payments are not configured. Contact Cleo support before
          continuing.
        </p>
      )}
    </section>
  )
}

function PaymentForm({
  session,
  showGuildName,
  discordGuildId,
  announce,
  displayRole,
  onCancel,
  onComplete,
  onRetry,
}: {
  session: Checkout
  showGuildName: boolean
  discordGuildId: string
  announce: boolean
  displayRole: boolean
  onCancel: () => void
  onComplete: () => void
  onRetry: () => void
}) {
  const state = useCheckoutElements()
  const cancel = useAction(api.premiumActions.cancelCheckout)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const [error, setError] = useState("")
  const [expired, setExpired] = useState(() => session.expiresAt <= Date.now())
  useEffect(() => {
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, session.expiresAt - Date.now())
    )
    return () => clearTimeout(timer)
  }, [session.expiresAt])
  async function confirm(event?: StripeExpressCheckoutElementConfirmEvent) {
    if (state.type !== "success" || inFlight.current || expired) return
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      const result = await state.checkout.confirm({
        redirect: "if_required",
        ...(state.checkout.email === session.offer.email
          ? {}
          : { email: session.offer.email }),
        ...(event ? { expressCheckoutConfirmEvent: event } : {}),
      })
      if (result.type === "error") setError(result.error.message)
      else onComplete()
    } catch {
      setError(
        "Payment confirmation was interrupted. Check your payment status before retrying."
      )
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  async function cancelPayment() {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      const result = await cancel({
        discordGuildId,
        sessionId: session.sessionId,
      })
      if (result === "complete") onComplete()
      else onCancel()
    } catch {
      setError(
        "We could not cancel this checkout. Check My billing before starting another payment."
      )
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  if (state.type === "loading")
    return <p role="status">Loading secure payment form…</p>
  if (state.type === "error")
    return (
      <div className="space-y-4">
        <p role="alert">{error || state.error.message}</p>
        <Button onClick={onRetry}>Reload payment form</Button>
        <Button variant="outline" disabled={busy} onClick={cancelPayment}>
          Cancel checkout
        </Button>
      </div>
    )
  const checkout = state.checkout
  const terms = checkout.recurring ?? session.offer
  const period =
    terms.intervalCount === 1
      ? terms.interval
      : `${terms.intervalCount} ${terms.interval}s`
  return (
    <div className="@container">
      <div className="grid overflow-hidden rounded-xl border bg-card @2xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <aside
          className="min-w-0 space-y-5 border-b bg-muted/40 p-5 [overflow-wrap:anywhere] @2xl:border-r @2xl:border-b-0 @2xl:p-7"
          aria-label="Order summary"
        >
          <h3 className="sr-only">Order summary</h3>
          <div>
            {showGuildName ? (
              <p className="font-heading text-xl font-semibold">
                {session.offer.guildName}
              </p>
            ) : null}
            <p
              className={
                showGuildName
                  ? "mt-1 text-sm text-muted-foreground"
                  : "font-heading text-xl font-semibold"
              }
            >
              {session.offer.name}
            </p>
          </div>
          <dl className="space-y-3 border-t pt-5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="font-medium">Due today</dt>
              <dd className="font-heading text-3xl font-semibold tabular-nums">
                {checkout.total.total.amount}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-3">
              <dt className="text-muted-foreground">Renews every {period}</dt>
              <dd className="font-medium tabular-nums">
                {checkout.recurring?.dueNext.total.amount ??
                  formatStripeAmount(
                    session.offer.unitAmount,
                    session.offer.currency
                  )}{" "}
                {(checkout.currency ?? session.offer.currency).toUpperCase()}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">Email</dt>
              <dd>{checkout.email ?? session.offer.email}</dd>
            </div>
          </dl>
          <p className="text-xs leading-5 text-muted-foreground">
            Recognition · announcements {announce ? "on" : "off"}, Supporter
            role {displayRole ? "on" : "off"}.
          </p>
        </aside>
        <form
          className="min-w-0 space-y-4 p-5 @2xl:p-7"
          aria-label="Payment details"
          onSubmit={(event) => {
            event.preventDefault()
            void confirm()
          }}
        >
          <h3 className="flex items-center gap-2 font-heading text-lg font-medium">
            <IconLock aria-hidden className="size-5 text-muted-foreground" />
            Payment details
          </h3>
          {!expired ? <ExpressCheckoutElement onConfirm={confirm} /> : null}
          <PaymentElement
            onLoadError={() =>
              setError(
                "The payment form could not load. Reload it to try again."
              )
            }
          />
          {expired ? (
            <p role="alert">
              This checkout has expired. Cancel it before starting again.
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <p className="text-xs leading-5 text-muted-foreground">
            By subscribing, you authorise recurring payments every {period}{" "}
            until you cancel.
          </p>
          <div className="grid gap-2">
            <Button
              type="submit"
              size="lg"
              disabled={busy || expired || !checkout.canConfirm}
            >
              {busy
                ? "Processing…"
                : `Subscribe · ${checkout.total.total.amount}`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={cancelPayment}
            >
              Cancel checkout
            </Button>
          </div>
          {error ? (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={onRetry}
            >
              Reload payment form
            </Button>
          ) : null}
        </form>
      </div>
    </div>
  )
}

/** Report authenticated Stripe status only. Entitlements are applied by signed webhook reconciliation. */
export function CheckoutReturn({
  discordGuildId,
  sessionId,
  onDone,
}: {
  discordGuildId: string
  sessionId: string
  onDone?: () => void
}) {
  const auth = useAuth()
  if (!auth.isLoaded || !auth.userId)
    return <p role="status">Loading billing account…</p>
  return (
    <CheckoutReturnContent
      key={`${auth.userId}:${auth.sessionId}:${discordGuildId}:${sessionId}`}
      discordGuildId={discordGuildId}
      sessionId={sessionId}
      onDone={onDone}
    />
  )
}

function CheckoutReturnContent({
  discordGuildId,
  sessionId,
  onDone,
}: {
  discordGuildId: string
  sessionId: string
  onDone?: () => void
}) {
  const status = useAction(api.premiumActions.checkoutStatus)
  const [response, setResponse] = useState<
    | {
        attempt: number
        value: FunctionReturnType<typeof api.premiumActions.checkoutStatus>
      }
    | { attempt: number; error: string }
    | null
  >(null)
  const [attempt, setAttempt] = useState(0)
  const current = response?.attempt === attempt ? response : null
  const result = current && "value" in current ? current.value : null
  const error = current && "error" in current ? current.error : ""
  const busy = current === null
  useEffect(() => {
    let active = true
    void status({ discordGuildId, sessionId })
      .then((value) => {
        if (active) setResponse({ attempt, value })
      })
      .catch(() => {
        if (active)
          setResponse({
            attempt,
            error:
              "We could not verify this checkout. Check My billing or retry the status check.",
          })
      })
    return () => {
      active = false
    }
  }, [attempt, discordGuildId, sessionId, status])
  return (
    <section
      className="mx-auto w-full max-w-lg space-y-5 rounded-xl border bg-card p-6 [overflow-wrap:anywhere] sm:p-8"
      aria-labelledby="payment-heading"
    >
      {result?.status === "complete" && result.paymentStatus === "paid" ? (
        <IconCircleCheck
          aria-hidden
          className="size-10 text-emerald-600 dark:text-emerald-400"
        />
      ) : null}
      <h1
        ref={focusHeading}
        tabIndex={-1}
        id="payment-heading"
        className="font-heading text-2xl font-medium"
      >
        {error
          ? "Payment status unavailable"
          : result?.status === "expired"
            ? "Checkout cancelled or expired"
            : result?.status === "complete" &&
                result.paymentStatus === "no_payment_required"
              ? "Checkout complete"
              : result?.status === "complete" && result.paymentStatus === "paid"
                ? "Payment confirmed"
                : "Payment status"}
      </h1>
      {result ? (
        <div className="flex flex-wrap justify-between gap-2 border-y py-4 text-sm">
          <strong>{result.guildName}</strong>
          <span className="text-muted-foreground">Premium · Test mode</span>
        </div>
      ) : null}
      <p role="status" className="text-sm leading-6 text-muted-foreground">
        {error
          ? null
          : busy
            ? "Checking your payment securely with Stripe…"
            : result?.status === "complete"
              ? result.paymentStatus === "no_payment_required"
                ? "No payment was due. We’ll check the subscription before activating Premium. Free coverage does not grant paid Supporter recognition."
                : result.paymentStatus === "paid"
                  ? `Stripe confirmed your test payment. Premium appears once Cleo verifies the subscription.`
                  : "Your payment is processing. Some methods take longer to confirm. Premium starts once Cleo verifies payment."
              : result?.status === "expired"
                ? "No new payment can be made through this checkout."
                : "Checkout has not completed. Return to the community to resume your existing checkout."}
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {result?.status === "complete" && result.paymentStatus !== "unpaid" ? (
        <Link
          href="/billing/subscriptions"
          className="inline-block text-sm font-medium underline underline-offset-4"
        >
          View my subscriptions
        </Link>
      ) : null}
      <div className="flex flex-wrap gap-4 text-sm">
        {result?.status !== "complete" || result.paymentStatus === "unpaid" ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setAttempt((value) => value + 1)}
          >
            Refresh payment status
          </Button>
        ) : null}
        {onDone ? (
          <Button variant="ghost" onClick={onDone}>
            Return to community
          </Button>
        ) : (
          <Link
            className="self-center underline underline-offset-4"
            href={`/dashboard/${discordGuildId}/premium`}
          >
            Return to community
          </Link>
        )}
        {result?.status !== "complete" || result.paymentStatus === "unpaid" ? (
          <Link
            className="self-center underline underline-offset-4"
            href="/billing"
          >
            My billing
          </Link>
        ) : null}
      </div>
    </section>
  )
}
