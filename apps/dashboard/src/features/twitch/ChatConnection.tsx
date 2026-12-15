"use client"

import { useExpired } from "../app-shell/useExpired"
import { useState } from "react"
import type { FunctionReturnType } from "convex/server"
import { useAction } from "convex/react"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { Button } from "@workspace/ui/components/button"

const authorizationLabels: Record<string, string> = {
  ready: "Verified",
  unverified: "Verification required",
  needsLink: "Connect Twitch",
  stale: "Reconnect required",
  missingPermission: "Missing chat bot permission",
  identityConflict: "Broadcaster must differ from Cleo's bot",
  unavailable: "Provider unavailable",
  configurationUnavailable: "Service configuration unavailable",
  paused: "Chat presence paused",
}
const chatLabels = {
  ready: "Chat connected",
  connecting: "Connecting",
  disabled: "Disconnected",
  notConnected: "Not connected",
  failed: "Connection failed",
  providerUnavailable: "Provider unavailable",
  revoked: "Authorization revoked. Fresh chatbot authorization is required.",
}

export function ChatConnection({
  status,
  refreshing,
}: {
  status: FunctionReturnType<typeof api.twitchChat.status> | undefined
  refreshing: boolean
}) {
  const retry = useAction(api.twitchChatActions.retry)
  const beginConsent = useAction(api.twitchConsentActions.begin)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const expired = useExpired(status?.botValidUntil)
  if (!status) return <p>Loading chatbot status…</p>
  const botReady = status.botReady && status.botValidUntil > 0 && !expired
  async function retryConnection() {
    setBusy(true)
    setResult(null)
    try {
      const outcome = await retry({})
      if (outcome !== "ready")
        setResult(
          authorizationLabels[outcome] ??
            (outcome === "connecting"
              ? "Connecting to Twitch chat."
              : outcome === "activationRequired"
                ? "Chat presence is awaiting service activation."
                : "The chatbot service is unavailable. Try again later.")
        )
    } catch {
      setResult("Cleo could not verify the connection. Try again later.")
    } finally {
      setBusy(false)
    }
  }
  async function authorizeChatbot() {
    setBusy(true)
    setResult(null)
    try {
      window.location.assign(await beginConsent({}))
    } catch {
      setResult(
        "Chatbot authorization could not start. Check the broadcaster connection or try again shortly."
      )
      setBusy(false)
    }
  }
  return (
    <section aria-label="Chatbot connection" className="flex flex-col gap-4">
      <h2 className="font-heading text-xl font-medium">Chatbot connection</h2>
      {refreshing && (
        <p role="status" className="text-sm text-muted-foreground">
          Refreshing chatbot status…
        </p>
      )}
      <dl className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-y-4">
        <dt className="text-muted-foreground">Broadcaster authorization</dt>
        <dd>
          {authorizationLabels[status.authorization] ?? "Verification required"}
          {status.lastVerifiedAt &&
          (status.authorization === "unavailable" ||
            status.authorization === "configurationUnavailable")
            ? `. Last verified ${new Date(status.lastVerifiedAt).toLocaleString()} (stale)`
            : null}
        </dd>
        <dt className="text-muted-foreground">Dedicated Cleo bot</dt>
        <dd
          className={
            botReady ? "text-emerald-800 dark:text-emerald-300" : undefined
          }
        >
          {botReady ? "Ready" : "Readiness unavailable"}
        </dd>
        <dt className="text-muted-foreground">Chat subscription</dt>
        <dd
          className={
            status.chat === "ready"
              ? "text-emerald-800 dark:text-emerald-300"
              : undefined
          }
        >
          {chatLabels[status.chat]}
        </dd>
        <dt className="text-muted-foreground">Twitch Chat Bots list</dt>
        <dd>Cleo can’t confirm whether Twitch lists the bot.</dd>
        <dt className="text-muted-foreground">Last authorization check</dt>
        <dd>
          {status.checkedAt
            ? new Date(status.checkedAt).toLocaleString()
            : "Not yet verified"}
        </dd>
      </dl>
      {!status.activated && (
        <p className="text-sm text-muted-foreground">
          Chat presence is awaiting service activation.
        </p>
      )}
      <div>
        <Button
          variant="outline"
          onClick={retryConnection}
          disabled={refreshing || busy || status.chat === "revoked"}
        >
          {busy ? "Verifying…" : "Retry chat connection"}
        </Button>
        {status.chat === "revoked" && (
          <div className="mt-3 flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground">
              Reconnect Twitch if needed, then approve chatbot access as your
              linked broadcaster.
            </p>
            <Button
              onClick={authorizeChatbot}
              disabled={
                refreshing ||
                busy ||
                !status.activated ||
                status.authorization !== "ready"
              }
            >
              {busy ? "Opening Twitch…" : "Authorize chatbot"}
            </Button>
          </div>
        )}
      </div>
      {result && (
        <p role="status" className="text-sm text-muted-foreground">
          {result}
        </p>
      )}
    </section>
  )
}
