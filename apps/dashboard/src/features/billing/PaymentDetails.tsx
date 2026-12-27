"use client"

import { useRef, useState, type CSSProperties } from "react"
import { useAction } from "convex/react"
import { toast } from "@workspace/ui/components/sonner"
import { Input } from "@workspace/ui/components/input"
import type { FunctionReturnType } from "convex/server"
import {
  IconBrandMastercard,
  IconBrandVisa,
  IconWallet,
  IconPencil,
  IconPlus,
  IconDownload,
} from "@tabler/icons-react"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { maxSavedCards } from "@workspace/shared/billingCatalogue"
import { dashboardEnv } from "@workspace/env/dashboard"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@workspace/ui/components/dialog"
import { formatStripeAmount } from "@/features/community/formatStripeAmount"
import {
  billingError,
  BillingDetailsDialog,
  PaymentSetupDialog,
  type BillingProfile,
} from "./PaymentForms"

type Method = BillingProfile["methods"][number]
function Wallet({
  methods,
  defaultId,
  busy,
  pendingId,
  onDefault,
}: {
  methods: Method[]
  defaultId?: string | null
  busy: boolean
  pendingId?: string
  onDefault: (method: Method) => void
}) {
  const [preview, setPreview] = useState<{
    id: string
    pointer: boolean
  } | null>(null)
  const ordered = [...methods]
    .sort((a, b) => Number(b.id === defaultId) - Number(a.id === defaultId))
    .slice(0, maxSavedCards)
  const front = busy
    ? 0
    : Math.max(
        0,
        ordered.findIndex((method) => method.id === preview?.id)
      )
  return (
    <ul
      className="payment-stack"
      onPointerLeave={() => setPreview(null)}
      style={{ "--backs": ordered.length - 1 } as CSSProperties}
    >
      {ordered.map((method, index) => {
        const position = index === front ? 0 : index === 0 ? front : index
        const current = method.id === defaultId
        const selectable = method.manageable && !current
        const expiry =
          method.expiryMonth && method.expiryYear
            ? `${String(method.expiryMonth).padStart(2, "0")}/${String(method.expiryYear).slice(-2)}`
            : null
        const description = [
          method.label + (method.last4 ? ` ending ${method.last4}` : ""),
          expiry && `expires ${expiry}`,
          method.nickname,
          current && "Default",
        ]
          .filter(Boolean)
          .join(", ")
        const Network =
          method.brand === "visa"
            ? IconBrandVisa
            : method.brand === "mastercard"
              ? IconBrandMastercard
              : IconWallet
        return (
          <li
            key={method.id}
            data-front={position === 0 || undefined}
            style={
              { "--position": position, "--origin": index } as CSSProperties
            }
          >
            <button
              type="button"
              aria-label={
                selectable ? `Set ${description} as default` : description
              }
              aria-disabled={!selectable || busy}
              aria-busy={pendingId === method.id}
              aria-haspopup={selectable ? "dialog" : undefined}
              data-preview={
                (front === index && preview?.pointer && index > 0) || undefined
              }
              onPointerMove={(event) => {
                if (
                  !busy &&
                  event.pointerType === "mouse" &&
                  index > 0 &&
                  (index !== front || !preview?.pointer)
                )
                  setPreview({ id: method.id, pointer: true })
              }}
              onFocus={(event) => {
                if (
                  !busy &&
                  event.currentTarget.matches(":focus-visible") &&
                  !event.relatedTarget?.closest?.('[role="dialog"]')
                )
                  setPreview({ id: method.id, pointer: false })
              }}
              onBlur={() =>
                setPreview((active) => (active?.pointer ? active : null))
              }
              onKeyDown={(event) => {
                if (event.key === "Escape") setPreview(null)
              }}
              onClick={() => {
                setPreview(null)
                if (selectable && !busy) onDefault(method)
              }}
              className={cn(
                "rounded-2xl text-left outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
                selectable && !busy ? "cursor-pointer" : "cursor-default"
              )}
            >
              {position === 0 ? (
                <span
                  role="img"
                  aria-label={description}
                  className="payment-face flex flex-col justify-between overflow-hidden rounded-2xl border border-white/15 px-5 pt-5 pb-3 text-white"
                >
                  <svg
                    aria-hidden="true"
                    className="absolute inset-0 size-full text-white/10"
                    viewBox="0 0 400 220"
                    preserveAspectRatio="none"
                    fill="none"
                    stroke="currentColor"
                  >
                    {Array.from({ length: 16 }, (_, i) => (
                      <path
                        key={i}
                        d={`M ${40 + i * 8} -10 C ${80 + i * 6} 140 290 ${20 + i * 6} 420 ${94 + i * 4}`}
                      />
                    ))}
                  </svg>
                  <span className="relative flex items-center justify-between gap-2">
                    <span className="font-heading text-xl font-semibold tracking-tight">
                      Cleo
                    </span>
                    {current ? (
                      <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
                        Default
                      </span>
                    ) : null}
                  </span>
                  <span className="relative flex items-center gap-3">
                    {Network !== IconWallet ? (
                      <Network aria-hidden className="size-11 shrink-0" />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      {method.nickname || Network === IconWallet ? (
                        <span
                          className="block text-sm leading-4 font-medium break-words"
                          title={method.nickname}
                        >
                          {method.nickname ?? method.label}
                        </span>
                      ) : null}
                      {method.last4 ? (
                        <span className="font-mono text-lg tracking-widest">
                          •••• {method.last4}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      {selectable ? (
                        <span className="shrink-0 text-xs">
                          {pendingId === method.id
                            ? "Updating…"
                            : "Set as default"}
                        </span>
                      ) : null}
                      {expiry ? (
                        <span className="shrink-0 text-xs text-white/85 tabular-nums">
                          Expires {expiry}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </span>
              ) : (
                <span
                  className="payment-edge"
                  role="img"
                  aria-label={description}
                >
                  <Network className="size-8 shrink-0" />
                  <span className="truncate">
                    {current
                      ? "Default"
                      : method.nickname ||
                        (Network !== IconWallet && expiry
                          ? `Exp ${expiry}`
                          : method.label)}
                  </span>
                  {method.last4 ? (
                    <span className="font-mono">
                      <span>•• </span>
                      {method.last4}
                    </span>
                  ) : null}
                  {selectable ? (
                    <span className="payment-edge-action text-xs">
                      {pendingId === method.id ? "Updating…" : "Set as default"}
                    </span>
                  ) : null}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function PaymentDetails({
  profile,
  loading,
  refreshing,
  failed,
  onRefresh,
  onNotice,
  onSetupPending,
  onManage,
}: {
  profile: BillingProfile | null
  loading: boolean
  refreshing: boolean
  failed: boolean
  onRefresh: () => void
  onNotice: (notice: string) => void
  onSetupPending: (id: string | null) => void
  onManage: () => void
}) {
  const begin = useAction(api.billingPortalActions.beginSetup)
  const makeDefault = useAction(api.billingPortalActions.makeDefault)
  const [setup, setSetup] = useState<FunctionReturnType<
    typeof api.billingPortalActions.beginSetup
  > | null>(null)
  const [setupKey, setSetupKey] = useState(() => crypto.randomUUID())
  const [editing, setEditing] = useState(false)
  const addButton = useRef<HTMLButtonElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const manageButton = useRef<HTMLButtonElement>(null)
  const [showMethods, setShowMethods] = useState(false)
  const rename = useAction(api.billingPortalActions.renameMethod)
  const [renaming, setRenaming] = useState<Method | null>(null)
  const [nickname, setNickname] = useState("")
  const changing = useRef(false)
  const [nicknameKey, setNicknameKey] = useState(() => crypto.randomUUID())
  const [working, setWorking] = useState<
    "setup" | "default" | "nickname" | null
  >(null)
  const busy = !!working || refreshing
  const [methodNotice, setMethodNotice] = useState("")
  const [removing, setRemoving] = useState<Method | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [pending, setPending] = useState<{
    key: string
    id: string
    kind: "default"
  } | null>(null)
  const customer = profile?.customer
  const methods = profile?.methods ?? []
  const candidate = methods.find((method) => method.id === confirmId)
  const atLimit =
    methods.filter((method) => method.type === "card").length >= maxSavedCards
  const canCollect =
    dashboardEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith("pk_test_") ===
    true
  async function startSetup() {
    if (busy || atLimit || profile?.hasMoreMethods || changing.current) return
    changing.current = true
    setWorking("setup")
    setMethodNotice("")
    onNotice("")
    const key = setupKey
    try {
      const value = await begin({ key, returnOrigin: window.location.origin })
      setSetup(value)
      onSetupPending(value.id)
    } catch (error) {
      onNotice(
        billingError(
          error,
          "Payment-method setup could not be opened. Please try again."
        )
      )
    } finally {
      changing.current = false
      setWorking(null)
    }
  }
  async function saveNickname(method: Method) {
    if (busy || changing.current || nickname.trim() === (method.nickname ?? ""))
      return
    changing.current = true
    setWorking("nickname")
    setMethodNotice("")
    try {
      await rename({
        paymentMethodId: method.id,
        nickname: nickname.trim(),
        key: nicknameKey,
      })
      setRenaming(null)
      setMethodNotice("Nickname saved.")
      onRefresh()
    } catch (error) {
      setMethodNotice(
        billingError(error, "Could not save this nickname. Try again.")
      )
    } finally {
      changing.current = false
      setWorking(null)
    }
  }
  function requestDefault(method: Method) {
    setMethodNotice("")
    setConfirmId(method.id)
  }
  async function changeMethod(method: Method, kind: "default") {
    if (
      busy ||
      changing.current ||
      method.id === customer?.defaultMethodId ||
      !method.manageable
    )
      return
    changing.current = true
    setConfirmId(null)
    setWorking("default")
    setMethodNotice("")
    setRenaming(null)
    const operation =
      pending?.id === method.id && pending.kind === kind
        ? pending
        : { id: method.id, key: crypto.randomUUID(), kind }
    setPending(operation)
    try {
      await makeDefault({
        paymentMethodId: method.id,
        key: operation.key,
      })
      setPending(null)
      setRemoving(null)
      if (showMethods) setMethodNotice("Default payment method updated.")
      else toast.success("Default payment method updated.")
      onRefresh()
    } catch (error) {
      setMethodNotice(
        billingError(
          error,
          "The payment method could not be updated. Refresh your billing details and try again."
        )
      )
    } finally {
      changing.current = false
      setWorking(null)
    }
  }
  if (failed)
    return (
      <section className="flex flex-wrap items-center justify-between gap-4 border-y py-6">
        <p role="alert" className="text-sm">
          Payment details could not be loaded from Stripe.
        </p>
        <Button variant="outline" onClick={onRefresh}>
          Retry payment details
        </Button>
      </section>
    )
  if (loading)
    return (
      <div role="status" className="max-w-md">
        <span className="sr-only">Loading payment methods…</span>
        <Skeleton
          aria-hidden="true"
          className="aspect-[1.85] w-full rounded-2xl"
        />
      </div>
    )
  return (
    <>
      <div className="@container">
        <div className="grid items-start gap-8 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] @3xl:gap-8">
          <section
            aria-label="Saved payment methods"
            className="@container min-w-0 space-y-4"
          >
            {methods.length ? (
              <>
                <Wallet
                  methods={methods}
                  defaultId={customer?.defaultMethodId}
                  busy={busy}
                  pendingId={working === "default" ? pending?.id : undefined}
                  onDefault={requestDefault}
                />
                {methods.some(
                  (method) =>
                    method.manageable && method.id !== customer?.defaultMethodId
                ) ? (
                  <p className="text-sm leading-5 text-muted-foreground">
                    Select a payment method to make it the default for future
                    invoices. Subscription-specific settings stay unchanged.
                  </p>
                ) : null}
              </>
            ) : (
              <div className="rounded-xl border border-dashed p-6">
                <IconWallet
                  aria-hidden
                  className="mb-4 size-7 text-muted-foreground"
                />
                <p className="font-medium">No payment method saved</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add one to use for future invoices.
                </p>
              </div>
            )}
            {!showMethods &&
            (methodNotice || working === "default" || refreshing) ? (
              <p role="status" className="text-sm">
                {working === "default"
                  ? "Updating default…"
                  : refreshing
                    ? "Refreshing payment methods…"
                    : methodNotice}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {canCollect && !atLimit && !profile?.hasMoreMethods ? (
                <Button
                  ref={addButton}
                  aria-haspopup="dialog"
                  disabled={busy}
                  onClick={() => void startSetup()}
                >
                  <IconPlus aria-hidden />
                  {working === "setup"
                    ? "Opening payment form…"
                    : "Add payment method"}
                </Button>
              ) : null}
              {methods.length ? (
                <Button
                  ref={manageButton}
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setMethodNotice("")
                    setShowMethods(true)
                  }}
                >
                  Manage saved methods
                </Button>
              ) : null}
            </div>
            {atLimit ? (
              <p className="text-sm text-muted-foreground">
                You can save up to {maxSavedCards} cards. Remove one in Stripe
                to add another.
              </p>
            ) : null}
            {profile?.hasMoreMethods && !atLimit ? (
              <p className="text-sm text-muted-foreground">
                Manage your full payment method list in Stripe before adding
                another card.
              </p>
            ) : null}
            {!canCollect ? (
              <p className="text-sm text-muted-foreground">
                Adding payment methods is currently unavailable.
              </p>
            ) : null}
          </section>
          <section
            aria-labelledby="billing-details-heading"
            className="min-w-0 space-y-4 border-t pt-5 wrap-anywhere @3xl:border-t-0 @3xl:border-l @3xl:pt-0 @3xl:pl-8"
          >
            <header className="flex items-center justify-between gap-3">
              <h2
                id="billing-details-heading"
                className="font-heading text-lg font-medium"
              >
                Billing details
              </h2>
              <Button
                ref={editButton}
                variant="ghost"
                size="sm"
                disabled={!canCollect || busy}
                onClick={() => setEditing(true)}
              >
                <IconPencil aria-hidden />
                Edit
              </Button>
            </header>
            {customer?.name || customer?.email || customer?.address.line1 ? (
              <div className="space-y-2 text-sm leading-6">
                <p className="font-medium">{customer.name}</p>
                <p className="text-muted-foreground">{customer.email}</p>
                {customer.address.line1 ? (
                  <address className="mt-5 border-t pt-4 text-muted-foreground not-italic">
                    {[
                      customer.address.line1,
                      customer.address.line2,
                      [
                        customer.address.city,
                        customer.address.state,
                        customer.address.postalCode,
                      ]
                        .filter(Boolean)
                        .join(", "),
                      customer.address.country,
                    ]
                      .filter(Boolean)
                      .map((line, index) => (
                        <span key={index} className="block">
                          {line}
                        </span>
                      ))}
                  </address>
                ) : (
                  <p className="text-muted-foreground">
                    No billing address added
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm leading-6 text-muted-foreground">
                Add the name, email and address you want on future invoices.
              </p>
            )}
          </section>
        </div>
      </div>
      {setup ? (
        <PaymentSetupDialog
          setup={setup}
          returnFocus={addButton}
          onClose={() => {
            setSetup(null)
            setSetupKey(crypto.randomUUID())
            onSetupPending(null)
          }}
          onSaved={(result) => {
            setSetup(null)
            setSetupKey(crypto.randomUUID())
            if (result !== "processing") onSetupPending(null)
            onNotice(
              result === "processing"
                ? "Your bank is confirming the payment method. Check its status below before trying again."
                : result === "saved"
                  ? "Payment method saved."
                  : "Payment setup was not completed. Please try again."
            )
            onRefresh()
          }}
        />
      ) : null}
      {editing ? (
        <BillingDetailsDialog
          customer={customer ?? null}
          returnFocus={editButton}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            onRefresh()
            onNotice("Billing details updated.")
          }}
        />
      ) : null}
      <Dialog
        open={showMethods}
        onOpenChange={(open) => {
          if (!busy) {
            setRenaming(null)
            setMethodNotice("")
            setShowMethods(open)
            setRemoving(null)
          }
        }}
      >
        <DialogContent
          finalFocus={manageButton}
          className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
        >
          <DialogHeader>
            <DialogTitle>Saved payment methods</DialogTitle>
            <DialogDescription>
              Choose the default for future invoices. Existing
              subscription-specific payment methods stay unchanged.
            </DialogDescription>
          </DialogHeader>
          {methodNotice || working ? (
            <p role="status" className="text-sm">
              {working === "nickname"
                ? "Saving nickname…"
                : working === "default"
                  ? "Updating default…"
                  : methodNotice}
            </p>
          ) : null}
          <div className="divide-y">
            {profile?.methods.map((method) => (
              <div
                key={method.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <p className="text-sm font-medium capitalize">
                    {method.label}
                    {method.last4 ? ` •••• ${method.last4}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {method.id === customer?.defaultMethodId
                      ? "Default"
                      : "Saved payment method"}
                    {method.nickname ? ` · ${method.nickname}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {method.manageable ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setNicknameKey(crypto.randomUUID())
                        setRenaming(method)
                        setRemoving(null)
                        setNickname(method.nickname ?? "")
                        setMethodNotice("")
                      }}
                    >
                      Nickname
                    </Button>
                  ) : null}
                  {!method.manageable ? (
                    <Button size="sm" variant="outline" onClick={onManage}>
                      Manage in Stripe
                    </Button>
                  ) : null}
                  {method.manageable &&
                  method.id !== customer?.defaultMethodId ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => requestDefault(method)}
                    >
                      Make default
                    </Button>
                  ) : null}
                  {method.manageable ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy || method.id === customer?.defaultMethodId}
                      title={
                        method.id === customer?.defaultMethodId
                          ? "Choose another default before removing this method."
                          : undefined
                      }
                      onClick={() => {
                        setRenaming(null)
                        setRemoving(method)
                        setMethodNotice("")
                      }}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          {renaming ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                void saveNickname(renaming)
              }}
            >
              <label className="text-sm" htmlFor="method-nickname">
                Nickname for {renaming.label} {renaming.last4}
              </label>
              <Input
                id="method-nickname"
                value={nickname}
                disabled={busy}
                maxLength={24}
                onChange={(event) => {
                  setNickname(event.target.value)
                  setNicknameKey(crypto.randomUUID())
                }}
                autoComplete="off"
                aria-describedby="nickname-help"
              />
              <p id="nickname-help" className="text-xs text-muted-foreground">
                Use up to 24 letters, spaces, apostrophes or hyphens. Leave
                blank to clear. Avoid personal information.
              </p>
              <Button
                type="submit"
                disabled={
                  busy ||
                  nickname.trim() === (renaming.nickname ?? "") ||
                  !/^(?:\p{L}[\p{L} '-]*)?$/u.test(nickname.trim())
                }
              >
                Save nickname
              </Button>
            </form>
          ) : null}
          {removing ? (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-sm">
                Remove {removing.label}
                {removing.last4 ? ` ending ${removing.last4}` : ""}? Continue to
                Stripe to review removal and any active subscription defaults.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={onManage}
                >
                  Continue in Stripe
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => setRemoving(null)}
                >
                  Keep payment method
                </Button>
              </div>
            </div>
          ) : null}
          {profile?.hasMoreMethods ? (
            <Button variant="outline" onClick={onManage}>
              View all methods in Stripe
            </Button>
          ) : null}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!candidate}
        onOpenChange={(open) => {
          if (!open) setConfirmId(null)
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Change default payment method?</DialogTitle>
            <DialogDescription>
              Future invoices will use this payment method. Subscriptions with
              their own payment method will keep using it.
            </DialogDescription>
          </DialogHeader>
          {candidate ? (
            <p className="flex items-center justify-between gap-3 font-medium">
              <span className="min-w-0 break-words">
                {candidate.nickname || candidate.label}
              </span>
              {candidate.last4 ? (
                <span className="shrink-0 font-mono">
                  •••• {candidate.last4}
                </span>
              ) : null}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmId(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                busy ||
                !candidate?.manageable ||
                candidate.id === customer?.defaultMethodId
              }
              onClick={() =>
                candidate && void changeMethod(candidate, "default")
              }
            >
              Set as default
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function BillingInvoices({
  profile,
  failed,
  onManage,
}: {
  profile: BillingProfile | null
  failed: boolean
  onManage: () => void
}) {
  return (
    <section aria-label="Invoices" className="space-y-5">
      {profile?.hasMoreInvoices ? (
        <Button variant="ghost" size="sm" onClick={onManage}>
          View all invoices
        </Button>
      ) : null}
      {failed ? (
        <p className="text-sm text-muted-foreground">
          Invoices could not be loaded. Please try again.
        </p>
      ) : !profile ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading invoices…
        </p>
      ) : !profile.invoices.length ? (
        <p className="text-sm text-muted-foreground">
          Your invoices will appear here after your first purchase.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Billing invoices</caption>
            <thead className="border-b bg-muted/50 text-muted-foreground">
              <tr>
                <th className="py-3 pl-3 font-medium">Invoice</th>
                <th className="hidden px-3 font-medium sm:table-cell">Date</th>
                <th className="px-3 font-medium">Amount</th>
                <th className="px-3 font-medium">Status</th>
                <th className="sr-only">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {profile.invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td className="py-4 pl-3 font-medium wrap-anywhere">
                    {invoice.url ? (
                      <a
                        href={invoice.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        {invoice.number ?? "Invoice"}
                      </a>
                    ) : (
                      (invoice.number ?? "Draft invoice")
                    )}
                    <span className="mt-1 block text-xs text-muted-foreground sm:hidden">
                      {new Date(invoice.createdAt).toLocaleDateString(
                        undefined,
                        { dateStyle: "medium" }
                      )}
                    </span>
                  </td>
                  <td className="hidden px-3 whitespace-nowrap text-muted-foreground sm:table-cell">
                    {new Date(invoice.createdAt).toLocaleDateString(undefined, {
                      dateStyle: "medium",
                    })}
                  </td>
                  <td className="px-2 font-medium whitespace-nowrap tabular-nums">
                    {formatStripeAmount(invoice.amount, invoice.currency)}{" "}
                    <span className="text-xs text-muted-foreground">
                      {invoice.currency.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-1 capitalize sm:px-3">
                    <span
                      className={cn(
                        "inline-flex rounded-md px-2 py-1 text-xs font-medium",
                        invoice.status === "paid"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "bg-muted"
                      )}
                    >
                      {invoice.status.replaceAll("_", " ")}
                    </span>
                  </td>
                  <td className="pr-1 text-right sm:pr-3">
                    {invoice.pdf ? (
                      <a
                        href={invoice.pdf}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Download invoice ${invoice.number ?? invoice.id}`}
                        className="inline-flex p-2 text-muted-foreground hover:text-foreground"
                      >
                        <IconDownload aria-hidden size={17} />
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
