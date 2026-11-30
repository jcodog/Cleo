"use client"

import { useRef, useState } from "react"
import { useAction } from "convex/react"
import Image from "next/image"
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
import { dashboardEnv } from "@workspace/env/dashboard"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogHeader,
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
const walletGrid =
  "grid max-w-5xl grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4"
const tileSize = "aspect-[1.586] w-full max-w-sm"

function SavedPaymentMethod({
  method,
  isDefault,
}: {
  method: Method
  isDefault: boolean
}) {
  const isCard = method.type === "card"
  const expiry =
    method.expiryMonth && method.expiryYear
      ? `${String(method.expiryMonth).padStart(2, "0")}/${String(method.expiryYear).slice(-2)}`
      : null
  const network =
    method.brand === "visa" ? (
      <IconBrandVisa aria-hidden className="size-9" />
    ) : method.brand === "mastercard" ? (
      <IconBrandMastercard aria-hidden className="size-8" />
    ) : (
      <span className="text-right text-xs font-medium capitalize">
        {method.label}
      </span>
    )

  return (
    <div
      role={isCard ? "img" : undefined}
      aria-label={
        isCard
          ? [
              method.label + (method.last4 ? ` ending ${method.last4}` : ""),
              expiry && `expires ${expiry}`,
              isDefault && "Default",
            ]
              .filter(Boolean)
              .join(", ")
          : undefined
      }
      className={cn(
        tileSize,
        "flex flex-col justify-between rounded-xl border p-4 sm:p-5",
        isCard
          ? "border-white/15 bg-neutral-900 text-white shadow-sm"
          : "bg-muted/40",
        isCard &&
          (method.brand === "visa"
            ? "bg-linear-to-br from-cyan-950 to-neutral-950"
            : method.brand === "mastercard"
              ? "bg-linear-to-br from-indigo-950 to-neutral-950"
              : "bg-linear-to-br from-neutral-800 to-neutral-950")
      )}
    >
      <div className="flex items-center justify-between gap-2">
        {isCard ? (
          <span className="flex items-center gap-2 font-heading font-medium">
            <Image
              src="/favicon-32x32.png"
              width={24}
              height={24}
              alt=""
              className="rounded-full"
            />
            Cleo
          </span>
        ) : (
          <IconWallet aria-hidden className="size-6 text-muted-foreground" />
        )}
        {isDefault ? (
          <span
            className={cn(
              "rounded-md px-2 py-1 text-xs font-medium",
              isCard
                ? "bg-white/15 text-white"
                : "bg-primary/10 text-foreground"
            )}
          >
            Default
          </span>
        ) : null}
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0 space-y-1">
          {!isCard ? (
            <p className="text-sm font-medium break-words capitalize">
              {method.label}
            </p>
          ) : null}
          {method.last4 ? (
            <p className="font-mono text-sm tracking-wider">
              {isCard ? "••••  " : "Ending in "}
              {method.last4}
            </p>
          ) : null}
          {expiry ? (
            <p className="text-xs text-neutral-300">Expires {expiry}</p>
          ) : null}
        </div>
        {isCard ? network : null}
      </div>
    </div>
  )
}

export function PaymentDetails({
  profile,
  loading,
  failed,
  onRefresh,
  onNotice,
  onSetupPending,
  onManage,
}: {
  profile: BillingProfile | null
  loading: boolean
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
  const [busy, setBusy] = useState(false)
  const [methodNotice, setMethodNotice] = useState("")
  const [removing, setRemoving] = useState<Method | null>(null)
  const [pending, setPending] = useState<{
    key: string
    id: string
    kind: "default"
  } | null>(null)
  const customer = profile?.customer
  const methods = profile?.methods ?? []
  const canCollect =
    dashboardEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith("pk_test_") ===
    true
  async function startSetup() {
    if (busy) return
    setBusy(true)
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
      setBusy(false)
    }
  }
  async function changeMethod(method: Method, kind: "default") {
    if (busy) return
    setBusy(true)
    setMethodNotice("")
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
      setMethodNotice("Default payment method updated.")
      onRefresh()
    } catch (error) {
      setMethodNotice(
        billingError(
          error,
          "The payment method could not be updated. Refresh your billing details and try again."
        )
      )
    } finally {
      setBusy(false)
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
      <div role="status" className={walletGrid}>
        <span className="sr-only">Loading payment methods…</span>
        <Skeleton aria-hidden="true" className={cn(tileSize, "rounded-xl")} />
      </div>
    )
  return (
    <>
      <section aria-label="Saved payment methods" className="space-y-4">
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
        ) : (
          <p className="text-sm text-muted-foreground">
            No payment method saved. Add one to use for future invoices.
          </p>
        )}
        <div className={walletGrid}>
          {methods.map((method) => (
            <SavedPaymentMethod
              key={method.id}
              method={method}
              isDefault={method.id === customer?.defaultMethodId}
            />
          ))}
          {canCollect ? (
            <Button
              ref={addButton}
              variant="outline"
              className="h-auto min-h-24 w-full max-w-sm flex-col gap-2 rounded-xl border-dashed bg-transparent whitespace-normal sm:aspect-[1.586]"
              aria-haspopup="dialog"
              aria-busy={busy && !showMethods}
              disabled={busy}
              onClick={() => void startSetup()}
            >
              <IconPlus aria-hidden className="size-5" />
              {busy && !showMethods
                ? "Opening payment form…"
                : "Add payment method"}
            </Button>
          ) : null}
        </div>
        {!canCollect ? (
          <p className="text-sm text-muted-foreground">
            Adding payment methods is currently unavailable.
          </p>
        ) : null}
      </section>
      <section
        aria-labelledby="billing-details-heading"
        className="max-w-5xl space-y-4 border-t pt-5"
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
            disabled={!canCollect}
            onClick={() => setEditing(true)}
          >
            <IconPencil aria-hidden />
            Edit
          </Button>
        </header>
        {customer?.name || customer?.email || customer?.address.line1 ? (
          <div className="space-y-3 text-sm leading-6">
            <p className="font-medium">{customer.name}</p>
            <p className="text-muted-foreground">{customer.email}</p>
            {customer.address.line1 ? (
              <address className="text-muted-foreground not-italic">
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
              <p className="text-muted-foreground">No billing address added</p>
            )}
          </div>
        ) : (
          <p className="text-sm leading-6 text-muted-foreground">
            Add the name, email and address you want on future invoices.
          </p>
        )}
      </section>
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
          {methodNotice ? (
            <p role="status" className="text-sm">
              {methodNotice}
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
                  </p>
                </div>
                <div className="flex gap-1">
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
                      onClick={() => void changeMethod(method, "default")}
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
            <p className="text-xs text-muted-foreground">
              Showing the first 100 saved methods. Contact support for the
              remaining methods.
            </p>
          ) : null}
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
    <section aria-label="Invoices" className="space-y-5 border-t pt-7">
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
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Billing invoices</caption>
            <thead className="border-b text-muted-foreground">
              <tr>
                <th className="py-3 font-medium">Invoice</th>
                <th className="px-3 font-medium">Date</th>
                <th className="px-3 font-medium">Amount</th>
                <th className="px-3 font-medium">Status</th>
                <th className="sr-only">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {profile.invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td className="py-4 font-medium">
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
                  </td>
                  <td className="px-3 whitespace-nowrap text-muted-foreground">
                    {new Date(invoice.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-3 whitespace-nowrap">
                    {formatStripeAmount(invoice.amount, invoice.currency)}
                  </td>
                  <td className="px-3 capitalize">
                    {invoice.status.replaceAll("_", " ")}
                  </td>
                  <td className="text-right">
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
