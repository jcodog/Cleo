"use client"

import { useContext, useState, type FormEvent } from "react"
import Link from "next/link"
import { IconShield } from "@tabler/icons-react"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldTitle,
} from "@workspace/ui/components/field"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Switch } from "@workspace/ui/components/switch"
import { useMutation, useQuery } from "convex/react"
import { PolicyEditor } from "@/features/moderation/PolicyEditor"
import { MODERATION_ROLLOUT_LOCKED } from "@workspace/shared/moderation"

import { ModerationDrafts } from "../ModerationDrafts"
import { toOptionalChannelValue } from "../lib/config"
import { formatDateTime, getErrorMessage, toTitleCase } from "../lib/format"
import {
  DiscordChannelSelect,
  useDiscordConfigOptions,
} from "../components/ConfigSelectors"
import { SaveStatus } from "../components/workspace-ui"
import type { GuildModerationAction, GuildOverview, SaveState } from "../types"

/** Save moderation routing with pending/error feedback and disable configuration when the bot has left. */
export function ModerationSection({
  isBotLeft,
  overview,
}: {
  isBotLeft: boolean
  overview: GuildOverview
}) {
  const updateWorkspaceSection = useMutation(
    api.mutations.dashboard.discord.guildConfigs.updateWorkspaceSection.update
  )
  const moderationActionsResult = useQuery(
    api.queries.dashboard.discord.guilds.moderationActions.list,
    { discordGuildId: overview.discordGuildId }
  )
  const optionsState = useDiscordConfigOptions(overview.discordGuildId)
  const [moderationEnabled, setModerationEnabled] = useState(
    !MODERATION_ROLLOUT_LOCKED &&
      (overview.guildConfig?.moderationEnabled ?? false)
  )
  const drafts = useContext(ModerationDrafts)
  if (!drafts) throw new Error("Missing moderation draft provider")
  const [channels, setChannels] = drafts
  const id = overview.discordGuildId
  const savedChannel = overview.guildConfig?.modLogChannelId ?? ""
  const modLogChannelId = channels[id] ?? savedChannel
  const unsaved = channels[id] !== undefined
  const [saveState, setSaveState] = useState<SaveState>("idle")
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (isBotLeft) {
      return
    }

    setSaveState("saving")
    setErrorMessage(null)

    try {
      await updateWorkspaceSection({
        discordGuildId: overview.discordGuildId,
        modules: { moderationEnabled },
        channels: {
          modLogChannelId: toOptionalChannelValue(modLogChannelId),
        },
      })
      setChannels((current) =>
        current[id] === modLogChannelId
          ? { ...current, [id]: undefined }
          : current
      )
      setSaveState("success")
    } catch (error) {
      setSaveState("error")
      setErrorMessage(getErrorMessage(error))
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-10">
      <form className="max-w-2xl" onSubmit={handleSubmit}>
        <section
          className="min-w-0 space-y-5"
          aria-labelledby="moderation-heading"
        >
          <header className="space-y-2">
            <h2
              className="font-heading text-xl font-medium"
              id="moderation-heading"
            >
              Log settings
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              You can save a log destination while moderation is off.
            </p>
          </header>
          <div className="flex flex-col gap-5">
            <FieldGroup>
              <Field orientation="horizontal">
                <Switch
                  aria-label="Moderation"
                  checked={moderationEnabled}
                  disabled={
                    MODERATION_ROLLOUT_LOCKED ||
                    isBotLeft ||
                    saveState === "saving"
                  }
                  onCheckedChange={(checked) => {
                    setModerationEnabled(checked)
                    setSaveState("idle")
                    setErrorMessage(null)
                  }}
                />
                <FieldContent>
                  <FieldTitle>Moderation</FieldTitle>
                  <FieldDescription>
                    Moderation cannot be enabled in this release.
                  </FieldDescription>
                </FieldContent>
              </Field>
            </FieldGroup>

            <DiscordChannelSelect
              description="Choose where Cleo should record ban and kick results."
              disabled={isBotLeft || saveState === "saving"}
              label="Moderation log destination"
              onChange={(value) => {
                setChannels((current) => ({
                  ...current,
                  [id]: value === savedChannel ? undefined : value,
                }))
                setSaveState("idle")
                setErrorMessage(null)
              }}
              optionsState={optionsState}
              value={modLogChannelId}
            />

            <p
              role="status"
              className="text-sm text-muted-foreground empty:sr-only"
            >
              {unsaved && saveState === "idle"
                ? "Unsaved destination. Your edit stays in this tab until you save or discard it."
                : null}
            </p>
            <SaveStatus state={saveState} errorMessage={errorMessage} />

            <div className="flex flex-wrap gap-2">
              {unsaved && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saveState === "saving"}
                  onClick={() => {
                    setChannels((current) => ({ ...current, [id]: undefined }))
                    setSaveState("idle")
                    setErrorMessage(null)
                  }}
                >
                  Discard changes
                </Button>
              )}
              <Button
                disabled={isBotLeft || saveState === "saving"}
                type="submit"
              >
                {saveState === "saving" ? "Saving…" : "Save moderation"}
              </Button>
            </div>
          </div>
        </section>
      </form>

      <RecentModerationActions
        discordGuildId={overview.discordGuildId}
        result={moderationActionsResult}
      />
      {isBotLeft ? null : (
        <PolicyEditor platform="discord" scopeId={overview.discordGuildId} />
      )}
    </div>
  )
}

/** Keep forbidden, missing, loading and empty moderation history distinct from stored actions. */
function RecentModerationActions({
  result,
  discordGuildId,
}: {
  discordGuildId: string
  result:
    | {
        status: "ready"
        actions: GuildModerationAction[]
      }
    | {
        status: "notFound" | "forbidden"
      }
    | undefined
}) {
  return (
    <section
      className="min-w-0 space-y-5"
      aria-labelledby="recent-moderation-actions-heading"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2
          className="font-heading text-xl font-medium"
          id="recent-moderation-actions-heading"
        >
          Recent actions
        </h2>
        <Link
          prefetch={false}
          href={`/dashboard/${discordGuildId}/logs`}
          className="text-sm text-primary hover:underline"
        >
          Server logs
        </Link>
      </header>
      <div className="space-y-5">
        {result?.status === "notFound" ? (
          <ModerationActionsEmpty
            description="This Discord server has not been synced to Cleo yet."
            title="Server not found"
          />
        ) : result?.status === "forbidden" ? (
          <ModerationActionsEmpty
            description="Your signed-in Discord identity does not have verified management access for these moderation records."
            title="Access not available"
          />
        ) : result === undefined ? (
          <ModerationActionsSkeleton />
        ) : result.status === "ready" && result.actions.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-0 border-y">
            {result.actions.map((action, index) => (
              <ModerationActionRow
                action={action}
                isLast={index === result.actions.length - 1}
                key={action.moderationActionId}
              />
            ))}
          </div>
        ) : (
          <Empty className="items-start rounded-none border-t px-0 py-4">
            <EmptyDescription>No moderation actions recorded.</EmptyDescription>
          </Empty>
        )}
      </div>
    </section>
  )
}

function ModerationActionsEmpty({
  description,
  title,
}: {
  description: string
  title: string
}) {
  return (
    <Empty className="min-h-40 rounded-none px-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <IconShield aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function ModerationActionRow({
  action,
  isLast,
}: {
  action: GuildModerationAction
  isLast: boolean
}) {
  return (
    <div className={isLast ? "p-3" : "border-b p-3"}>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {toTitleCase(action.actionType)}
          </p>
          <p className="mt-1 text-xs break-all text-muted-foreground">
            Actor {action.actorDiscordUserId} · Target{" "}
            {action.targetDiscordUserId}
          </p>
          {action.reason ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {action.reason}
            </p>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-wrap justify-start gap-2 sm:justify-end">
          <Badge variant={getResultBadgeVariant(action.result)}>
            {toTitleCase(action.result)}
          </Badge>
          {action.failureCode ? (
            <Badge className="h-auto whitespace-normal" variant="outline">
              {toTitleCase(action.failureCode)}
            </Badge>
          ) : null}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {formatDateTime(action.occurredAt)}
      </p>
    </div>
  )
}

function ModerationActionsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  )
}

function getResultBadgeVariant(
  result: GuildModerationAction["result"]
): "default" | "secondary" | "destructive" | "outline" {
  if (result === "failed") {
    return "destructive"
  }

  if (result === "denied") {
    return "secondary"
  }

  return "outline"
}
