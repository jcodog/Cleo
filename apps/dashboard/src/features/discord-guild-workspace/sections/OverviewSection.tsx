"use client"

import { api } from "@workspace/backend/convex/_generated/api.js"
import {
  IconChevronRight,
  IconBroadcast,
  IconLogs,
  IconLifebuoy,
  IconShield,
  IconMessage,
} from "@tabler/icons-react"
import { MODERATION_ROLLOUT_LOCKED } from "@workspace/shared/moderation"

import { Skeleton } from "@workspace/ui/components/skeleton"
import { useQuery } from "convex/react"
import Link from "next/link"

import { formatDateTime } from "../lib/format"
import type { GuildOverview } from "../types"
import { useLiveNotifications } from "./useLiveNotifications"
import { getLiveNotificationState } from "../lib/liveNotifications"

/** Link each feature's persisted readiness to its settings without duplicating navigation. */
export function OverviewSection({
  isBotLeft,
  overview,
}: {
  isBotLeft: boolean
  overview: GuildOverview
}) {
  const live = useLiveNotifications(overview.discordGuildId)
  // Vercel can publish before Convex accepts the optional limit.
  const dashboardAuditResult = useQuery(
    api.queries.dashboard.discord.guilds.auditEvents.list,
    { discordGuildId: overview.discordGuildId, source: "dashboard" }
  )
  const supportResult = useQuery(
    api.queries.dashboard.discord.guilds.support.get,
    { discordGuildId: overview.discordGuildId }
  )
  const recentEvents =
    dashboardAuditResult?.status === "ready"
      ? dashboardAuditResult.events.slice(0, 5)
      : []

  return (
    <div className="grid min-w-0 gap-10 xl:grid-cols-2 xl:gap-14">
      <section
        className="max-w-2xl min-w-0 space-y-5"
        aria-labelledby="cleo-status-heading"
      >
        <header className="space-y-2">
          <h2
            className="font-heading text-xl font-medium"
            id="cleo-status-heading"
          >
            Cleo status
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {isBotLeft
              ? "Cleo cannot run features or accept configuration changes for this server."
              : "Choose a feature to review its settings."}
          </p>
        </header>
        <div className="space-y-5">
          <div className="flex flex-col divide-y">
            <FeatureState
              icon={IconMessage}
              href={`/dashboard/${overview.discordGuildId}/welcome`}
              label="Welcome"
              state={getConfiguredFeatureState(
                overview.guildConfig?.welcomeEnabled ?? false,
                overview.guildConfig?.welcomeChannelId
              )}
            />
            <FeatureState
              icon={IconBroadcast}
              href={`/dashboard/${overview.discordGuildId}/live-notifications`}
              label="Live notifications"
              state={getLiveNotificationState(live.view, live.error)}
            />
            <FeatureState
              icon={IconShield}
              href={`/dashboard/${overview.discordGuildId}/moderation`}
              label="Moderation"
              state={
                MODERATION_ROLLOUT_LOCKED
                  ? "Locked"
                  : getConfiguredFeatureState(
                      overview.guildConfig?.moderationEnabled ?? false,
                      overview.guildConfig?.modLogChannelId
                    )
              }
            />
            <FeatureState
              icon={IconLifebuoy}
              href={`/dashboard/${overview.discordGuildId}/support`}
              label="Support"
              state={
                supportResult === undefined
                  ? "Loading…"
                  : supportResult.status === "ready"
                    ? getConfiguredFeatureState(
                        supportResult.config?.enabled ?? false,
                        supportResult.config?.targetId
                      )
                    : "Unavailable"
              }
            />
            <FeatureState
              icon={IconLogs}
              href={`/dashboard/${overview.discordGuildId}/logs`}
              label="Logging"
              state={getConfiguredFeatureState(
                overview.guildConfig?.loggingEnabled ?? false,
                overview.guildConfig?.logChannelId
              )}
            />
          </div>
        </div>
      </section>

      <section
        className="min-w-0 space-y-5"
        aria-labelledby="recent-configuration-changes-heading"
      >
        <header className="space-y-2">
          <h2
            className="font-heading text-xl font-medium"
            id="recent-configuration-changes-heading"
          >
            Dashboard changes
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            <Link
              className="text-primary hover:underline"
              prefetch={false}
              href={`/dashboard/${overview.discordGuildId}/logs`}
            >
              Open logs
            </Link>
          </p>
        </header>
        <div className="space-y-5">
          {dashboardAuditResult === undefined ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : dashboardAuditResult.status !== "ready" ? (
            <p role="status" className="text-sm text-muted-foreground">
              Dashboard changes are unavailable.
            </p>
          ) : recentEvents.length > 0 ? (
            <div className="min-w-0 border-y">
              {recentEvents.map((event, index) => (
                <div
                  className={
                    index === recentEvents.length - 1 ? "py-3" : "border-b py-3"
                  }
                  key={event.auditEventId}
                >
                  <p className="text-sm font-medium">{event.summary}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(event.occurredAt)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No dashboard changes have been recorded for this server.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}

function getConfiguredFeatureState(
  enabled: boolean,
  requiredTarget: string | undefined
): string {
  if (!enabled) {
    return "Disabled"
  }

  return requiredTarget ? "Ready" : "Needs channel"
}

function FeatureState({
  icon: Icon,
  href,
  label,
  state,
}: {
  icon: typeof IconMessage
  href: string
  label: string
  state: string
}) {
  return (
    <Link
      prefetch={false}
      className="flex items-center gap-3 py-4 text-sm hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
      href={href}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="flex-1 font-medium">{label}</span>
      <span
        className={
          state === "Ready"
            ? "text-emerald-800 dark:text-emerald-300"
            : state === "Locked"
              ? "text-amber-800 dark:text-amber-300"
              : "max-w-1/2 text-right text-muted-foreground"
        }
      >
        {state}
      </span>
      <IconChevronRight aria-hidden className="size-4 shrink-0" />
    </Link>
  )
}
