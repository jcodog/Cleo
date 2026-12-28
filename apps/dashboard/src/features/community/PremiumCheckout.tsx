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
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  IconCircleCheck,
  IconLock,
  IconBrandDiscord,
  IconMail,
  IconCalendarRepeat,
  IconSpeakerphone,
} from "@tabler/icons-react"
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
  const dark = resolvedTheme === "dark"
  const accent = dark ? "#22d3ee" : "#0e7490"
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
      className="@container mx-auto w-full max-w-4xl space-y-5 py-2 @2xl:space-y-8"
      aria-labelledby="checkout-heading"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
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
              loader: "auto",
              appearance: {
                theme: dark ? "night" : "stripe",
                labels: "above",
                variables: {
                  colorPrimary: accent,
                  colorBackground: dark ? "#171717" : "#ffffff",
                  colorText: dark ? "#fafafa" : "#171717",
                  colorTextSecondary: dark ? "#a3a3a3" : "#525252",
                  colorDanger: dark ? "#fca5a5" : "#b91c1c",
                  fontFamily: "Geist, system-ui, sans-serif",
                  spacingUnit: "4px",
                  borderRadius: "8px",
                },
                rules: {
                  ".Input, .Tab": {
                    border: dark ? "1px solid #525252" : "1px solid #d4d4d4",
                    boxShadow: "none",
                  },
                  ".Input": { padding: "11px 12px" },
                  ".Label": {
                    fontSize: "14px",
                    fontWeight: "500",
                    marginBottom: "6px",
                  },
                  ".Input:focus, .Tab:focus": {
                    borderColor: accent,
                    boxShadow: `0 0 0 3px ${accent}30`,
                  },
                  ".Tab--selected": {
                    borderColor: accent,
                    color: accent,
                    boxShadow: `0 0 0 1px ${accent}`,
                  },
                  ".Input--invalid": {
                    borderColor: "var(--colorDanger)",
                    boxShadow: "none",
                  },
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
  const [walletAvailable, setWalletAvailable] = useState(false)
  const [interrupted, setInterrupted] = useState(false)
  const [formFailed, setFormFailed] = useState(false)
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
    if (
      state.type !== "success" ||
      inFlight.current ||
      expired ||
      interrupted ||
      formFailed
    )
      return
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
      setInterrupted(true)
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
  const checkout = state.type === "success" ? state.checkout : null
  const terms = checkout?.recurring ?? session.offer
  const period =
    terms.intervalCount === 1
      ? terms.interval
      : `${terms.intervalCount} ${terms.interval}s`
  const renewal =
    checkout?.recurring?.dueNext.total.amount ??
    formatStripeAmount(session.offer.unitAmount, session.offer.currency)
  const currency = (checkout?.currency ?? session.offer.currency).toUpperCase()
  const loadError =
    state.type === "error"
      ? state.error.message
      : formFailed
        ? "The payment form could not load. Reload it to try again."
        : null
  return (
    <div className="grid items-start gap-6 @2xl:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] @2xl:gap-10 @4xl:gap-16">
      <aside
        className="min-w-0 space-y-5 [overflow-wrap:anywhere] @2xl:space-y-8 @2xl:pt-6"
        aria-label="Order summary"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <IconBrandDiscord aria-hidden className="size-6" />
          </span>
          <div>
            <h3 className="font-heading text-xl font-semibold">
              {showGuildName ? session.offer.guildName : session.offer.name}
            </h3>
            {showGuildName ? (
              <p className="text-sm text-muted-foreground">
                {session.offer.name}
              </p>
            ) : null}
          </div>
        </div>
        <div>
          <p className="text-sm font-medium text-muted-foreground">Due today</p>
          {checkout ? (
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <span className="font-heading text-4xl font-semibold tracking-tight tabular-nums @2xl:text-5xl">
                {checkout.total.total.amount}
              </span>
              <span className="text-sm font-medium text-muted-foreground">
                {currency}
              </span>
            </div>
          ) : state.type === "error" || expired ? (
            <p className="mt-1 text-sm">Total unavailable</p>
          ) : (
            <Skeleton aria-hidden className="mt-2 h-11 w-36" />
          )}
        </div>
        <div className="space-y-4 border-t pt-5 text-sm">
          <div className="flex gap-3">
            <IconCalendarRepeat
              aria-hidden
              className="size-5 shrink-0 text-muted-foreground"
            />
            <dl>
              <dt className="text-muted-foreground">Renews every {period}</dt>
              <dd className="mt-0.5 font-medium tabular-nums">
                {renewal} {currency}
              </dd>
            </dl>
          </div>
          <div className="flex gap-3">
            <IconMail
              aria-hidden
              className="size-5 shrink-0 text-muted-foreground"
            />
            <dl>
              <dt className="text-muted-foreground">Receipt email</dt>
              <dd className="mt-0.5 font-medium">{session.offer.email}</dd>
            </dl>
          </div>
          {announce || displayRole ? (
            <div className="flex gap-3">
              <IconSpeakerphone
                aria-hidden
                className="size-5 shrink-0 text-muted-foreground"
              />
              <dl>
                <dt className="text-muted-foreground">Public recognition</dt>
                <dd className="mt-0.5 font-medium">
                  {[
                    announce && "Server announcement",
                    displayRole && "Supporter role",
                  ]
                    .filter(Boolean)
                    .join(" and ")}
                </dd>
              </dl>
            </div>
          ) : null}
        </div>
      </aside>
      <form
        className="min-w-0 space-y-5 rounded-2xl bg-card p-5 text-card-foreground shadow-lg ring-1 shadow-black/5 ring-border @2xl:p-7"
        aria-label="Payment details"
        onSubmit={(event) => {
          event.preventDefault()
          if (checkout?.canConfirm && !loadError) void confirm()
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-heading text-xl font-semibold">
            Payment details
          </h3>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <IconLock aria-hidden className="size-4" />
            Secure with Stripe
          </span>
        </div>
        {interrupted ? (
          <div className="space-y-4">
            <p role="alert" className="text-sm">
              Payment confirmation was interrupted. Check your payment status
              before retrying.
            </p>
            <Button type="button" disabled={busy} onClick={onComplete}>
              Check payment status
            </Button>
          </div>
        ) : expired ? (
          <p role="alert" className="text-sm">
            This checkout has expired. Cancel it to start a new checkout.
          </p>
        ) : loadError ? (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" disabled={busy} onClick={onRetry}>
              Reload payment form
            </Button>
          </div>
        ) : !checkout ? (
          <div role="status" className="space-y-4">
            <span className="sr-only">Loading secure payment form…</span>
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-11 w-full" />
            <div className="flex gap-3">
              <Skeleton className="h-11 flex-1" />
              <Skeleton className="h-11 flex-1" />
            </div>
            <Skeleton className="h-11 w-full" />
          </div>
        ) : (
          <div className="relative">
            <div
              className={
                walletAvailable ? "mb-5" : "invisible absolute inset-x-0 top-0"
              }
              aria-hidden={!walletAvailable}
            >
              <ExpressCheckoutElement
                onConfirm={confirm}
                onReady={({ availablePaymentMethods }) =>
                  setWalletAvailable(
                    Object.values(availablePaymentMethods ?? {}).some(Boolean)
                  )
                }
                onLoadError={() => setWalletAvailable(false)}
              />
              {walletAvailable ? (
                <div className="mt-5 flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or pay another way
                  <span className="h-px flex-1 bg-border" />
                </div>
              ) : null}
            </div>
            <PaymentElement
              options={{ layout: "tabs" }}
              onLoadError={() => setFormFailed(true)}
            />
          </div>
        )}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {checkout && !loadError && !expired && !interrupted ? (
          <div className="space-y-3">
            <p className="text-xs leading-5 text-muted-foreground">
              By subscribing, you authorise recurring payments every {period}{" "}
              until you cancel. Premium doesn’t change Discord ownership or
              permissions.
            </p>
            <Button
              type="submit"
              className="h-11 w-full text-base"
              disabled={busy || !checkout.canConfirm}
            >
              {busy
                ? "Processing…"
                : `Subscribe · ${checkout.total.total.amount}`}
            </Button>
          </div>
        ) : null}
        <Button
          type="button"
          className="w-full text-muted-foreground"
          variant="ghost"
          disabled={busy}
          onClick={cancelPayment}
        >
          Cancel checkout
        </Button>
      </form>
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
      className="mx-auto mt-6 w-full max-w-lg space-y-5 rounded-2xl bg-card p-6 [overflow-wrap:anywhere] shadow-lg ring-1 shadow-black/5 ring-border sm:p-8"
      aria-labelledby="payment-heading"
    >
      {result?.status === "complete" && result.paymentStatus === "paid" ? (
        <IconCircleCheck
          aria-hidden
          className="size-14 rounded-full bg-emerald-500/10 p-2.5 text-emerald-600 dark:text-emerald-400"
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
