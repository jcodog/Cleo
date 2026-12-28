"use client"
import { useAction, useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { useAuth } from "@clerk/nextjs"
import type { FunctionReturnType } from "convex/server"
import { dashboardEnv } from "@workspace/env/dashboard"
import { PremiumCheckout } from "./PremiumCheckout"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { Button } from "@workspace/ui/components/button"
import { Switch } from "@workspace/ui/components/switch"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import {
  IconArrowRight,
  IconBrandDiscord,
  IconCheck,
  IconPhoto,
  IconBrandTwitch,
} from "@tabler/icons-react"
import Image from "next/image"
import { formatStripeAmount } from "./formatStripeAmount"
/** Separate guild entitlements from purchaser billing and wait for resolved billing state. */
export function PremiumPurchases({
  discordGuildId,
  workspaceName,
}: {
  discordGuildId?: string
  workspaceName?: string
}) {
  const { isLoaded, userId, sessionId } = useAuth()
  if (!isLoaded || !userId) return <p role="status">Loading billing account…</p>
  return (
    <PremiumPurchasesContent
      key={`${userId}:${sessionId}:${discordGuildId ?? "personal"}`}
      discordGuildId={discordGuildId}
      workspaceName={workspaceName}
    />
  )
}

function PremiumPurchasesContent({
  discordGuildId,
  workspaceName,
}: {
  discordGuildId?: string
  workspaceName?: string
}) {
  const view = useQuery(api.premiumPurchases.view, { discordGuildId })
  const checkout = useAction(api.premiumActions.checkout)
  const [selectedId, setSelectedId] = useState<string>()
  const offers = view?.offers ?? []
  const pending = view?.pendingCheckout
  const waiting = !!pending && !pending.sessionId && !pending.priceId
  const offer = pending
    ? offers.find((row) => row.priceId === pending.priceId)
    : selectedId === undefined && offers.length === 1
      ? offers[0]
      : offers.find((row) => row.priceId === selectedId)
  const paymentFormConfigured =
    dashboardEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith("pk_test_") ===
    true
  const guild = view?.guildPremium
  const covered = !!guild?.capabilities.length
  const eligible = !!(
    view?.configured &&
    paymentFormConfigured &&
    guild?.canPurchase &&
    !covered
  )
  const available = eligible && (!!pending || offers.length > 0)
  const cancelCheckout = useAction(api.premiumActions.cancelCheckout)
  const portal = useAction(api.premiumActions.portal)
  const communityConsent = useAction(api.premiumActions.setCommunityConsent)
  const preferences = useMutation(api.premiumPurchases.preferences)
  const [announce, setAnnounce] = useState(false)
  const [displayRole, setDisplayRole] = useState(false)
  const [publishIdentity, setPublishIdentity] = useState<boolean | null>(null)
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const [session, setSession] = useState<FunctionReturnType<
    typeof api.premiumActions.checkout
  > | null>(null)
  const checkoutAnnounce = view?.pendingCheckout?.announce ?? announce
  const checkoutDisplayRole = view?.pendingCheckout?.displayRole ?? displayRole
  async function beginCheckout() {
    if (!discordGuildId || busy || waiting) return
    setBusy(true)
    setNotice("")
    try {
      setSession(
        await checkout({
          discordGuildId,
          priceId: pending ? pending.priceId : offer?.priceId,
          ...(pending?.sessionId ? { resumeSessionId: pending.sessionId } : {}),
          announce: checkoutAnnounce,
          displayRole: checkoutDisplayRole,
        })
      )
    } catch (failure) {
      setNotice(
        failure instanceof Error
          ? failure.message
          : "Checkout is unavailable. Try again."
      )
    } finally {
      setBusy(false)
    }
  }
  /** Report billing progress and provider failures without clearing saved preferences. */
  async function perform(operation: () => Promise<unknown>) {
    setBusy(true)
    setNotice("")
    try {
      const result = await operation()
      if (typeof result === "string") window.location.assign(result)
      else setNotice("Preferences saved.")
    } catch (failure) {
      setNotice(
        failure instanceof Error ? failure.message : "Billing is unavailable."
      )
    } finally {
      setBusy(false)
    }
  }
  if (view === undefined)
    return (
      <p role="status" className="py-6 text-sm text-muted-foreground">
        Loading Premium details…
      </p>
    )
  if (session && discordGuildId)
    return (
      <PremiumCheckout
        session={session}
        showGuildName={workspaceName !== session.offer.guildName}
        discordGuildId={discordGuildId}
        announce={checkoutAnnounce}
        displayRole={checkoutDisplayRole}
        onCancel={() => setSession(null)}
      />
    )
  return (
    <section className="@container mx-auto w-full max-w-4xl min-w-0 space-y-5">
      {discordGuildId ? (
        <>
          <header className="flex flex-wrap items-center gap-3">
            {!workspaceName &&
              (guild?.iconUrl ? (
                <Image
                  src={guild.iconUrl}
                  alt=""
                  width={44}
                  height={44}
                  className="size-11 rounded-xl"
                  unoptimized
                />
              ) : (
                <IconBrandDiscord
                  aria-hidden
                  className="size-11 rounded-xl bg-muted p-2.5"
                />
              ))}
            <div className="min-w-0 flex-1">
              <h2 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">
                {!workspaceName
                  ? (guild?.name ?? "Server Premium")
                  : "Premium coverage"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {!guild ? (
                  "Server unavailable"
                ) : !covered ? (
                  "No active Premium"
                ) : (
                  <>
                    <span
                      className={
                        guild.state === "grace"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-700 dark:text-emerald-400"
                      }
                    >
                      {guild.state === "grace"
                        ? "Payment grace period"
                        : guild.state === "trial"
                          ? "Premium trial"
                          : "Premium active"}
                    </span>{" "}
                    · Covered until{" "}
                    {new Date(guild.validUntil).toLocaleDateString(undefined, {
                      dateStyle: "medium",
                    })}
                  </>
                )}
              </p>
            </div>
          </header>
          <div className="grid overflow-hidden rounded-xl border bg-card @2xl:grid-cols-2">
            <section
              aria-label="Premium entitlement"
              className="min-w-0 space-y-5 border-b bg-muted/40 p-5 @2xl:border-r @2xl:border-b-0 @2xl:p-7"
            >
              {!pending &&
              (offers.length > 1 ||
                (offers.length === 1 && selectedId !== undefined)) ? (
                <fieldset disabled={busy || !eligible} className="min-w-0">
                  <legend className="mb-2 font-heading text-lg font-medium">
                    Choose a subscription
                  </legend>
                  {offers.map((row) => (
                    <label
                      key={row.priceId}
                      className="mt-2 flex cursor-pointer items-center gap-3 rounded-lg border bg-background px-4 py-3 transition-colors focus-within:ring-2 focus-within:ring-ring hover:border-primary/60 has-checked:border-primary has-checked:bg-primary/5"
                    >
                      <input
                        className="size-4 shrink-0 accent-primary"
                        type="radio"
                        name="premium-price"
                        checked={offer?.priceId === row.priceId}
                        onChange={() => setSelectedId(row.priceId)}
                      />
                      <span className="min-w-0 text-sm [overflow-wrap:anywhere]">
                        {row.name}
                        <span className="mt-1 block font-heading text-lg font-semibold tabular-nums">
                          {formatStripeAmount(row.unitAmount, row.currency)}{" "}
                          {row.currency.toUpperCase()} /{" "}
                          {row.intervalCount === 1
                            ? row.interval
                            : `${row.intervalCount} ${row.interval}s`}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              ) : (
                <div className="space-y-2">
                  <h3 className="font-heading text-lg font-medium [overflow-wrap:anywhere]">
                    {offer
                      ? offer.name
                      : pending
                        ? "Reserved checkout"
                        : "Server Premium"}
                  </h3>
                  {offer ? (
                    <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
                      {formatStripeAmount(offer.unitAmount, offer.currency)}
                      <span className="text-base font-normal tracking-normal text-muted-foreground">
                        {" / "}
                        {offer.intervalCount === 1
                          ? offer.interval
                          : `${offer.intervalCount} ${offer.interval}s`}
                      </span>
                    </p>
                  ) : eligible ? (
                    <p role="status" className="text-sm text-muted-foreground">
                      {waiting
                        ? "This checkout can’t be resumed. Wait for it to expire before starting another."
                        : pending
                          ? "Resume to review your original price before paying."
                          : "No Premium subscriptions are currently on sale."}
                    </p>
                  ) : null}
                </div>
              )}
              <ul className="space-y-3 border-t pt-5 text-sm">
                {(
                  [
                    [
                      "guild.welcome.premium-style",
                      "Premium welcome card styles",
                      IconPhoto,
                    ],
                    [
                      "guild.twitch.premium-style",
                      "Premium Twitch notification styles",
                      IconBrandTwitch,
                    ],
                  ] as const
                ).map(([capability, label, Icon]) => (
                  <li key={capability} className="flex items-center gap-3">
                    <Icon
                      aria-hidden
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                    <span>{label}</span>
                    {covered ? (
                      guild?.capabilities.includes(capability) ? (
                        <IconCheck
                          aria-label="Available"
                          className="ml-auto size-5 shrink-0 text-emerald-600"
                        />
                      ) : (
                        <span className="ml-auto text-xs">Unavailable</span>
                      )
                    ) : null}
                  </li>
                ))}
              </ul>
              {available ? (
                <p className="text-xs leading-5 text-muted-foreground">
                  Renews automatically. Only the purchaser can change payment
                  details or cancel in My billing.
                </p>
              ) : null}
            </section>
            <section
              className="flex min-w-0 flex-col gap-4 p-5 @2xl:p-7"
              aria-labelledby="guild-upgrade"
            >
              <h3
                id="guild-upgrade"
                className="font-heading text-lg font-medium"
              >
                {covered
                  ? "Subscription"
                  : available
                    ? "Your recognition"
                    : "Checkout unavailable"}
              </h3>
              {available ? (
                <>
                  <Field orientation="horizontal">
                    <FieldLabel htmlFor="premium-announce">
                      Announce my support
                    </FieldLabel>
                    <Switch
                      className="ml-auto"
                      checked={checkoutAnnounce}
                      disabled={busy || !!view.pendingCheckout}
                      id="premium-announce"
                      onCheckedChange={setAnnounce}
                      aria-label="Announce support"
                    />
                  </Field>
                  <Field orientation="horizontal">
                    <FieldLabel htmlFor="premium-supporter">
                      Show my Supporter role
                    </FieldLabel>
                    <Switch
                      className="ml-auto"
                      checked={checkoutDisplayRole}
                      disabled={busy || !!view.pendingCheckout}
                      id="premium-supporter"
                      onCheckedChange={setDisplayRole}
                      aria-label="Display Supporter role"
                    />
                  </Field>
                  <p className="text-xs leading-5 text-muted-foreground">
                    {view.pendingCheckout && !view.pendingCheckout.sessionId
                      ? "Your choices are locked for this checkout."
                      : view.pendingCheckout
                        ? "Cancel this checkout to change your choices."
                        : "Both are optional and off by default."}{" "}
                    Test payments won’t publish either.
                  </p>
                </>
              ) : (
                <p className="text-sm leading-6 text-muted-foreground">
                  {covered
                    ? "This server is already covered. Only the purchaser can manage renewal in My billing."
                    : !guild?.canPurchase
                      ? "Only the owner or an administrator of a server with Cleo installed can subscribe."
                      : !view.configured || !offers.length
                        ? "New purchases are currently unavailable."
                        : "Secure test payments are not configured for this dashboard."}
                </p>
              )}
              <Button
                className="mt-auto w-full"
                size="lg"
                disabled={busy || waiting || !eligible || (!offer && !pending)}
                onClick={beginCheckout}
              >
                {waiting
                  ? "Awaiting checkout expiry"
                  : view.pendingCheckout
                    ? "Resume checkout"
                    : "Continue to checkout"}{" "}
                <IconArrowRight aria-hidden />
              </Button>
              {view.pendingCheckout?.sessionId ? (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !discordGuildId ||
                      !view.pendingCheckout?.sessionId ||
                      busy
                    )
                      return
                    setBusy(true)
                    setNotice("")
                    try {
                      const result = await cancelCheckout({
                        discordGuildId,
                        sessionId: view.pendingCheckout.sessionId,
                      })
                      setNotice(
                        result === "complete"
                          ? "This checkout has completed. Check My billing for its payment status."
                          : "Checkout cancelled."
                      )
                    } catch {
                      setNotice(
                        "We could not cancel this checkout. Check My billing before starting another payment."
                      )
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  Cancel existing checkout
                </Button>
              ) : null}
            </section>
          </div>
          {guild ? (
            <section
              className="flex flex-wrap items-center gap-3 py-1"
              aria-label="Server privacy"
            >
              <div className="min-w-0 flex-1 basis-64">
                <FieldLabel htmlFor="premium-community-consent">
                  Include this server in public announcements
                </FieldLabel>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  The purchaser must also agree to announce their support.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <Switch
                  checked={
                    publishIdentity ?? view.communityPublishIdentity ?? false
                  }
                  disabled={busy}
                  onCheckedChange={setPublishIdentity}
                  aria-label="Community identity consent"
                  id="premium-community-consent"
                />
                <Button
                  variant="outline"
                  aria-label="Save community publication consent"
                  disabled={
                    busy ||
                    publishIdentity === null ||
                    publishIdentity === view.communityPublishIdentity
                  }
                  onClick={() =>
                    perform(() =>
                      communityConsent({
                        discordGuildId,
                        publishIdentity:
                          publishIdentity ??
                          view.communityPublishIdentity ??
                          false,
                      })
                    )
                  }
                >
                  Save
                </Button>
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <>
          <h2 className="font-heading text-xl font-medium">My billing</h2>
          {!view.configured ? (
            <p role="status">New purchases are currently unavailable.</p>
          ) : null}
          <section className="space-y-5" aria-labelledby="personal-billing">
            <div className="space-y-2">
              <h3
                id="personal-billing"
                className="font-heading text-lg font-medium"
              >
                Your subscriptions
              </h3>
              <p className="text-sm text-muted-foreground">
                Billing management belongs to the purchaser, even if their
                permissions in a server change.
              </p>
            </div>
            <Button
              variant="outline"
              disabled={busy || !view?.canManageOwnBilling || !view?.configured}
              onClick={() => perform(() => portal({}))}
            >
              Manage my Stripe billing
            </Button>
            {view?.subscriptions.map((purchase) => (
              <div className="space-y-4 border-t pt-5" key={purchase.id}>
                <p className="text-sm font-medium">
                  {purchase.testMode
                    ? "Test subscription"
                    : "Community subscription"}
                  {" · "}
                  {purchase.active
                    ? "Active paid coverage"
                    : "Inactive coverage"}
                </p>
                <Field orientation="horizontal">
                  <Switch
                    aria-label="Purchase announcement consent"
                    checked={purchase.announce}
                    disabled={busy}
                    onCheckedChange={(value) =>
                      perform(() =>
                        preferences({
                          activationId: purchase.id,
                          announce: value,
                          displayRole: purchase.displayRole,
                        })
                      )
                    }
                  />
                  <FieldLabel>Public announcement consent</FieldLabel>
                </Field>
                <Field orientation="horizontal">
                  <Switch
                    aria-label="Supporter role visibility"
                    checked={purchase.displayRole}
                    disabled={busy}
                    onCheckedChange={(value) =>
                      perform(() =>
                        preferences({
                          activationId: purchase.id,
                          announce: purchase.announce,
                          displayRole: value,
                        })
                      )
                    }
                  />
                  <FieldLabel>Supporter role visibility</FieldLabel>
                </Field>
              </div>
            ))}
          </section>
        </>
      )}
      {notice ? (
        <p role="status" className="text-sm">
          {notice}
        </p>
      ) : null}
    </section>
  )
}
