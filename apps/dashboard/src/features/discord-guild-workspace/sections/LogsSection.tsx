"use client"
import { GuildActionContext, reportGuildError } from "../guildAction"

import { useContext, useState, type FormEvent } from "react"
import { toast } from "@workspace/ui/components/sonner"
import { IconRefresh } from "@tabler/icons-react"
import { api } from "@workspace/backend/convex/_generated/api.js"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@workspace/ui/components/field"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Switch } from "@workspace/ui/components/switch"
import { useAction, useMutation, useQuery } from "convex/react"

import {
  DiscordChannelSelect,
  useDiscordConfigOptions,
} from "../components/ConfigSelectors"
import { formatDateTime, toTitleCase } from "../lib/format"
import { toOptionalChannelValue } from "../lib/config"
import {
  IconInfoCircle,
  SaveStatus,
  SystemLogRow,
  WorkspaceState,
} from "../components/workspace-ui"
import type { GuildAuditEvent, GuildOverview, SaveState } from "../types"

/** Keep the editor and manual sync available while protected log reads recover. */
export function LogsSection({
  discordGuildId,
  isBotLeft,
  overview,
}: {
  discordGuildId: string
  isBotLeft: boolean
  overview: GuildOverview
}) {
  const logsResult = useQuery(
    api.queries.dashboard.discord.guilds.systemLogs.list,
    { discordGuildId }
  )
  return (
    <div className="flex max-w-3xl flex-col gap-9">
      <LoggingConfig
        key={overview.discordGuildId}
        accessReady={logsResult?.status === "ready"}
        isBotLeft={isBotLeft}
        overview={overview}
      />

      <LogEntries
        logsResult={logsResult}
        discordGuildId={discordGuildId}
        isBotLeft={isBotLeft}
      />
    </div>
  )
}

function LogEntries({
  logsResult,
  discordGuildId,
  isBotLeft,
}: {
  discordGuildId: string
  logsResult:
    | import("convex/server").FunctionReturnType<
        typeof api.queries.dashboard.discord.guilds.systemLogs.list
      >
    | undefined
  isBotLeft: boolean
}) {
  const dashboardAuditResult = useQuery(
    api.queries.dashboard.discord.guilds.auditEvents.list,
    { discordGuildId, source: "dashboard" }
  )
  const serverAuditResult = useQuery(
    api.queries.dashboard.discord.guilds.auditEvents.list,
    { discordGuildId, source: "discord-audit-log" }
  )
  const liveEventResult = useQuery(
    api.queries.dashboard.discord.guilds.auditEvents.list,
    { discordGuildId, source: "bot-action" }
  )
  const syncAuditLogs = useAction(
    api.actions.dashboard.discord.guilds.syncAuditLogs.sync
  )
  const run = useContext(GuildActionContext)
  const [syncState, setSyncState] = useState<SaveState>("idle")
  const [syncMessage, setSyncMessage] = useState<string | null>(null)

  async function handleSyncAuditLogs() {
    setSyncState("saving")
    setSyncMessage(null)

    try {
      const result = await run(() =>
        syncAuditLogs({ discordGuildId, force: true })
      )

      if (result.status === "ready") {
        setSyncState("success")
        setSyncMessage(
          `Imported ${result.inserted}; skipped ${result.skipped} already stored.`
        )
        return
      }

      setSyncState("idle")
      toast.error(toSyncMessage(result.status))
    } catch (error) {
      setSyncState("idle")
      reportGuildError(error)
    }
  }

  const syncButton = (
    <Button
      disabled={isBotLeft || syncState === "saving"}
      onClick={handleSyncAuditLogs}
      type="button"
      variant="outline"
    >
      <IconRefresh aria-hidden data-icon="inline-start" />
      {syncState === "saving" ? "Syncing…" : "Sync audit log"}
    </Button>
  )
  const syncStatus = <SyncStatus state={syncState} message={syncMessage} />

  if (
    logsResult === undefined ||
    dashboardAuditResult === undefined ||
    serverAuditResult === undefined ||
    liveEventResult === undefined
  ) {
    return (
      <div className="flex max-w-4xl flex-col gap-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  if (
    logsResult.status === "notFound" ||
    dashboardAuditResult.status === "notFound" ||
    serverAuditResult.status === "notFound" ||
    liveEventResult.status === "notFound"
  ) {
    return (
      <WorkspaceState
        description="This Discord server has not been synced to Cleo yet."
        icon={IconInfoCircle}
        title="Server not found"
      />
    )
  }

  if (
    logsResult.status === "forbidden" ||
    dashboardAuditResult.status === "forbidden" ||
    serverAuditResult.status === "forbidden" ||
    liveEventResult.status === "forbidden"
  ) {
    return (
      <section className="space-y-4">
        <h2 className="font-heading text-xl font-medium">Discord audit log</h2>
        {syncButton}
        {syncStatus}
      </section>
    )
  }

  return (
    <>
      <section
        className="min-w-0 space-y-5"
        aria-labelledby="live-cleo-events-heading"
      >
        <header className="space-y-2">
          <h2
            className="font-heading text-xl font-medium"
            id="live-cleo-events-heading"
          >
            Live Cleo events
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Events Cleo receives while connected to Discord.
          </p>
        </header>
        <div className="space-y-5">
          <AuditEventList
            emptyDescription="Cleo records member, ban, channel, role and message deletion events."
            emptyTitle="No Live Cleo events"
            events={liveEventResult.events}
          />
        </div>
      </section>

      <section
        className="min-w-0 space-y-5"
        aria-labelledby="discord-server-audit-log-heading"
      >
        <header className="space-y-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2
                className="font-heading text-xl font-medium"
                id="discord-server-audit-log-heading"
              >
                Discord audit log
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Sync to import recent changes recorded by Discord.
              </p>
            </div>
            {syncButton}
          </div>
        </header>
        <div className="flex flex-col gap-4">
          {syncStatus}
          <AuditSyncSummary syncState={serverAuditResult.syncState} />

          <AuditEventList
            emptyDescription="Sync to import entries from Discord’s audit log."
            emptyTitle="No Discord audit entries"
            events={serverAuditResult.events}
          />
        </div>
      </section>

      <section
        className="min-w-0 space-y-5"
        aria-labelledby="dashboard-audit-log-heading"
      >
        <header className="space-y-2">
          <h2
            className="font-heading text-xl font-medium"
            id="dashboard-audit-log-heading"
          >
            Dashboard changes
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Settings your team changed in Cleo.
          </p>
        </header>
        <div className="space-y-5">
          <AuditEventList
            emptyDescription="Saved changes appear here with the editor’s Discord identity when available."
            emptyTitle="No dashboard changes"
            events={dashboardAuditResult.events}
          />
        </div>
      </section>

      <section
        className="min-w-0 space-y-5"
        aria-labelledby="system-logs-heading"
      >
        <header className="space-y-2">
          <h2
            className="font-heading text-xl font-medium"
            id="system-logs-heading"
          >
            System logs
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Errors and service events for this server.
          </p>
        </header>
        <div className="space-y-5">
          {logsResult.logs.length > 0 ? (
            <div className="flex min-w-0 flex-col gap-0 border-y">
              {logsResult.logs.map((log, index) => (
                <SystemLogRow
                  isLast={index === logsResult.logs.length - 1}
                  key={log.logId}
                  log={log}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No system logs for this server.
            </p>
          )}
        </div>
      </section>
    </>
  )
}

/** Save logging fields through the authenticated mutation; bot departure and pending saves disable edits. */
function LoggingConfig({
  isBotLeft,
  overview,
  accessReady,
}: {
  accessReady: boolean
  isBotLeft: boolean
  overview: GuildOverview
}) {
  const updateWorkspaceSection = useMutation(
    api.mutations.dashboard.discord.guildConfigs.updateWorkspaceSection.update
  )
  const optionsState = useDiscordConfigOptions(
    overview.discordGuildId,
    0,
    accessReady
  )
  const [enabled, setEnabled] = useState(
    overview.guildConfig?.loggingEnabled ?? false
  )
  const [channelId, setChannelId] = useState(
    overview.guildConfig?.logChannelId ?? ""
  )
  const [level, setLevel] = useState<"none" | "minimal" | "medium" | "maximum">(
    overview.guildConfig?.logLevel ?? "medium"
  )
  const run = useContext(GuildActionContext)
  const [saveState, setSaveState] = useState<SaveState>("idle")
  const remoteUpdatedAt = overview.guildConfig?.updatedAt ?? 0
  const remoteEnabled = overview.guildConfig?.loggingEnabled ?? false
  const remoteChannelId = overview.guildConfig?.logChannelId ?? ""
  const remoteLevel = overview.guildConfig?.logLevel ?? "medium"
  const [baseline, setBaseline] = useState({
    enabled: remoteEnabled,
    channelId: remoteChannelId,
    level: remoteLevel,
    updatedAt: remoteUpdatedAt,
  })
  const [seenRemote, setSeenRemote] = useState({
    enabled: remoteEnabled,
    channelId: remoteChannelId,
    level: remoteLevel,
    updatedAt: remoteUpdatedAt,
  })
  const remoteChanged =
    remoteUpdatedAt > seenRemote.updatedAt ||
    (remoteUpdatedAt === seenRemote.updatedAt &&
      (remoteEnabled !== seenRemote.enabled ||
        remoteChannelId !== seenRemote.channelId ||
        remoteLevel !== seenRemote.level))
  if (saveState !== "saving" && remoteChanged) {
    if (enabled === baseline.enabled && enabled !== remoteEnabled)
      setEnabled(remoteEnabled)
    if (channelId === baseline.channelId && channelId !== remoteChannelId)
      setChannelId(remoteChannelId)
    if (level === baseline.level && level !== remoteLevel) setLevel(remoteLevel)
    setBaseline({
      enabled: remoteEnabled,
      channelId: remoteChannelId,
      level: remoteLevel,
      updatedAt: remoteUpdatedAt,
    })
    setSeenRemote({
      enabled: remoteEnabled,
      channelId: remoteChannelId,
      level: remoteLevel,
      updatedAt: remoteUpdatedAt,
    })
  }
  const disabled = isBotLeft || saveState === "saving"

  function markDirty() {
    setSaveState("idle")
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (disabled) {
      return
    }

    setSaveState("saving")

    try {
      await run(() =>
        updateWorkspaceSection({
          discordGuildId: overview.discordGuildId,
          modules: { loggingEnabled: enabled },
          channels: {
            logChannelId: toOptionalChannelValue(channelId),
          },
          logging: { level },
        })
      )
      setBaseline({
        enabled,
        channelId,
        level,
        updatedAt: Math.max(baseline.updatedAt, remoteUpdatedAt),
      })
      setSaveState("success")
    } catch (error) {
      setSaveState("idle")
      reportGuildError(error)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <section
        className="max-w-2xl space-y-5"
        aria-labelledby="logging-heading"
      >
        <header className="space-y-2">
          <h2 className="font-heading text-xl font-medium" id="logging-heading">
            Logging
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Choose which events Cleo sends to Discord.
          </p>
        </header>
        <div className="space-y-5">
          <FieldGroup>
            <Field data-disabled={disabled} orientation="horizontal">
              <FieldContent>
                <FieldTitle>Discord logging</FieldTitle>
                <FieldDescription>
                  Send configured guild events to Discord.
                </FieldDescription>
              </FieldContent>
              <Switch
                className="mr-3"
                aria-label="Discord logging"
                checked={enabled}
                disabled={disabled}
                onCheckedChange={(checked) => {
                  setEnabled(checked)
                  markDirty()
                }}
              />
            </Field>

            <DiscordChannelSelect
              description="General Cleo events are sent to this channel."
              disabled={disabled}
              label="Log destination"
              onChange={(value) => {
                setChannelId(value)
                markDirty()
              }}
              optionsState={optionsState}
              value={channelId}
            />

            <Field data-disabled={disabled}>
              <FieldLabel htmlFor="log-level">Minimum log level</FieldLabel>
              <NativeSelect
                className="w-full"
                disabled={disabled}
                id="log-level"
                onChange={(event) => {
                  setLevel(
                    event.target.value as
                      "none" | "minimal" | "medium" | "maximum"
                  )
                  markDirty()
                }}
                value={level}
              >
                <NativeSelectOption value="none">None</NativeSelectOption>
                <NativeSelectOption value="minimal">Minimal</NativeSelectOption>
                <NativeSelectOption value="medium">Medium</NativeSelectOption>
                <NativeSelectOption value="maximum">Maximum</NativeSelectOption>
              </NativeSelect>
            </Field>

            <SaveStatus state={saveState} />

            <Button className="self-start" disabled={disabled} type="submit">
              {saveState === "saving" ? "Saving…" : "Save logging"}
            </Button>
          </FieldGroup>
        </div>
      </section>
    </form>
  )
}

/** Distinguish absent sync history from persisted status, timestamps and errors. */
function AuditSyncSummary({
  syncState,
}: {
  syncState: {
    newestDiscordAuditLogId?: string
    newestOccurredAt?: number
    lastSyncedAt?: number
    lastSyncStatus: string
    lastSyncError?: string
  } | null
}) {
  if (!syncState) {
    return <p className="text-sm text-muted-foreground">Not synced yet</p>
  }

  return (
    <div className="grid gap-4 py-2 sm:grid-cols-3">
      <AuditSummaryItem
        label="Sync status"
        value={toTitleCase(syncState.lastSyncStatus)}
      />
      <AuditSummaryItem
        label="Last sync"
        value={formatDateTime(syncState.lastSyncedAt)}
      />
      <AuditSummaryItem
        label="Newest entry"
        value={
          syncState.newestOccurredAt
            ? formatDateTime(syncState.newestOccurredAt)
            : "Not synced"
        }
      />
      {syncState.lastSyncError ? (
        <p className="text-sm text-muted-foreground sm:col-span-3">
          {syncState.lastSyncError}
        </p>
      ) : null}
    </div>
  )
}

function AuditSummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-medium">{value}</p>
    </div>
  )
}

/** Show stored audit events or an explicit empty state rather than placeholder activity. */
function AuditEventList({
  emptyDescription,
  emptyTitle,
  events,
}: {
  emptyDescription: string
  emptyTitle: string
  events: GuildAuditEvent[]
}) {
  if (events.length === 0) {
    return (
      <Empty className="items-start rounded-none border-y px-0 py-4 text-left">
        <EmptyHeader className="items-start text-left">
          <EmptyTitle>{emptyTitle}</EmptyTitle>
          <EmptyDescription>{emptyDescription}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-0 border-y">
      {events.map((event, index) => (
        <AuditEventRow
          event={event}
          isLast={index === events.length - 1}
          key={event.auditEventId}
        />
      ))}
    </div>
  )
}

function AuditEventRow({
  event,
  isLast,
}: {
  event: GuildAuditEvent
  isLast: boolean
}) {
  return (
    <div className={isLast ? "p-3" : "border-b p-3"}>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium break-words">{event.summary}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {event.actorDisplayName ??
              event.actorDiscordUserId ??
              (event.source === "dashboard" ? "Dashboard user" : "Discord")}
            {event.targetDiscordId ? ` -> ${event.targetDiscordId}` : ""}
          </p>
          {event.details.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {event.details.map((detail) => (
                <span className="text-xs text-muted-foreground" key={detail}>
                  {detail}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {toTitleCase(event.eventType)}
          </span>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {formatDateTime(event.occurredAt)}
      </p>
    </div>
  )
}

function SyncStatus({
  message,
  state,
}: {
  message: string | null
  state: SaveState
}) {
  if (state === "success") {
    return (
      <Alert>
        <IconInfoCircle aria-hidden />
        <AlertTitle>Audit log synced</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    )
  }

  return null
}

function toSyncMessage(status: string): string {
  if (status === "pendingBotSync") {
    return "Verify Cleo’s installation before syncing the audit log."
  }

  if (status === "auditLogSyncUnavailable") {
    return "Cleo couldn’t read the audit log. Try again later."
  }

  return "Audit logs could not be synced for this server."
}
