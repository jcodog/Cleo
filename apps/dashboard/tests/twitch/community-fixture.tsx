import { ConvexError } from "convex/values"
import type { FunctionArgs } from "convex/server"
import React, {
  StrictMode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react"
import { resolveCleoRoleEligibility } from "@workspace/shared/cleoRoleEligibility"
import { AccountRoles } from "../../src/features/community/AccountRoles"
import { LinkedRoleCallback } from "../../src/features/community/LinkedRoleCallback"
import { PremiumPurchases } from "../../src/features/community/PremiumPurchases"
import { PersonalBilling } from "../../src/features/account/PersonalBilling"
import { billingFixture } from "./billing-fixture"
import { AccountConnections } from "../../src/features/account/AccountConnections"
import { BillingProducts } from "../../src/features/staff/BillingProducts"
import { CheckoutReturn } from "../../src/features/community/PremiumCheckout"
import { DiscordAddServerPageShell } from "../../src/features/add-server/DiscordAddServerPageShell"
import { LinkedRoleTesting } from "../../src/features/staff/LinkedRoleTesting"
import { DashboardDiscordHydrator } from "../../src/features/app-shell/DashboardDiscordHydrator"
import { DashboardShellClient } from "../../src/features/app-shell/DashboardShellClient"
import { GuildWorkspaceLayout } from "../../src/features/discord-guild-workspace/DiscordGuildWorkspacePageShell"
import { ChatTimers } from "../../src/features/twitch/ChatTimers"
import { TwitchWorkspace } from "../../src/features/twitch/TwitchWorkspace"
import { DashboardEntry } from "../../src/features/dashboard/DashboardEntry"
import { SessionRecovery } from "../../src/features/auth/SessionRecovery"
import { useAppShellStore } from "../../src/components/stores/app-shell-store"
import { DiscordDashboardPageShell } from "../../src/features/dashboard/DiscordDashboardPageShell"
import { SettingsSection } from "../../src/features/discord-guild-workspace/sections/SettingsSection"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { getRouteDiscordGuildId } from "../../src/features/app-shell/routes"
import { usePathname } from "./navigation-fixture"
import { preloadQuery } from "convex/nextjs"
import type { Preloaded } from "convex/react"

const params = new URLSearchParams(location.search)
export const communityFixtureMode = params.has("community")
const calls: { path: string; args: unknown }[] = []
const observers = new Set<() => void>()
let discoveryRequests = 0
let syncAccountRequests = 0
let linkedRolesConnected = params.has("linkedRolesConnected")
let verifiedAt = Date.now()
let progress: {
  state: "pending" | "complete"
  ticket: { id: string; revision: number }
  observedAt: number
} | null = null
const liveProjection = {
  ownerKey: "owner",
  isOwner: true,
  botLeft: false,
  config: {
    liveNotificationsEnabled: true,
    liveNotificationMentionMode: "none",
    liveNotificationChannelId: "555555555555555555",
  },
  subscriptionStatus: "providerUnavailable",
}
let discordIdentity = { providerAccountId: "111111111111111111" }
const cleoCommunity = {
  discordGuildId: "333333333333333333",
  name: "Cleo community",
  iconUrl: "/favicon-32x32.png?guild-icon=cleo",
  verified: true,
  verifiedAt,
  memberCount: 240,
  lastOpenedAt: 100,
}
const directoryGuilds = [
  cleoCommunity,
  {
    discordGuildId: "444444444444444444",
    name: "Second server",
    verified: true,
    verifiedAt,
    memberCount: 72,
    lastOpenedAt: 200,
  },
]
let directory = {
  completeUntil: (verifiedAt + 300000) as number | undefined,
  clerkUserId: "fixture-clerk" as string | null,
  status: "ready",
  guilds: directoryGuilds,
}
if (params.has("savedServer"))
  useAppShellStore.setState({
    selectionClerkUserId: "fixture-clerk",
    selectedDiscordGuildId: params.get("savedServer") ?? undefined,
  })
if (params.has("unverifiedGuild"))
  directory.guilds = directoryGuilds.map((guild) => ({
    ...guild,
    verified: false,
  }))
if (params.has("emptyDirectory")) directory.guilds = []
if (params.has("pendingDirectory")) directory.status = "pending"
const guildConfigs = new Map<string, Record<string, unknown>>()
let installJoined = false
let gatewayConfirmed: boolean | undefined
let overviewStatus = params.get("overview")
window.addEventListener("directory-fixture", (event) => {
  if (!(event instanceof CustomEvent)) return
  if (event.detail.identity)
    discordIdentity = { providerAccountId: event.detail.identity }
  if (event.detail.staleEvidence) verifiedAt = Date.now() - 400000
  if (event.detail.refresh) {
    verifiedAt = event.detail.staleEvidence ? Date.now() - 400000 : Date.now()
    progress = {
      state: event.detail.refresh,
      observedAt: verifiedAt,
      ticket: { id: "fixture-refresh", revision: 2 },
    }
  }
  if (event.detail.installJoined) installJoined = true
  gatewayConfirmed = event.detail.gatewayConfirmed
  if (event.detail.overview) overviewStatus = event.detail.overview
  directory = {
    completeUntil: event.detail.partial
      ? undefined
      : event.detail.expired
        ? verifiedAt - 1
        : verifiedAt + 300000,
    clerkUserId: event.detail.unavailableAccount ? null : "fixture-clerk",
    status: event.detail.status,
    guilds: event.detail.empty
      ? []
      : event.detail.removed
        ? directoryGuilds.slice(1)
        : directoryGuilds,
  }
  window.dispatchEvent(new Event("fixture-update"))
})
window.addEventListener("config-fixture", (event) => {
  if (!(event instanceof CustomEvent) || !event.detail) return
  const guildId = "333333333333333333"
  guildConfigs.set(guildId, {
    ...guildConfigs.get(guildId),
    ...event.detail,
  })
  window.dispatchEvent(new Event("fixture-update"))
})
let testGrant: { roles: string[]; expiresAt: number; reason: string } | null =
  null
const premiumGuildName = params.has("workspaceGate")
  ? cleoCommunity.name
  : "Premium Guild"
const monthlyOffer = {
  priceId: "price_premium",
  name: "Cleo Server Premium",
  currency: "gbp",
  interval: "month",
  intervalCount: 1,
  unitAmount: 499,
}
const annualOffer = {
  ...monthlyOffer,
  priceId: "price_annual",
  interval: "year",
  unitAmount: 4990,
}
let purchaseView = {
  offers:
    params.has("noOffer") ||
    (location.pathname.startsWith("/staff/") &&
      !params.has("published") &&
      !params.has("multiOffer"))
      ? []
      : params.has("multiOffer")
        ? [monthlyOffer, annualOffer]
        : [monthlyOffer],
  pendingCheckout: params.has("pendingCheckout")
    ? {
        sessionId: params.has("legacyWaiting") ? undefined : "cs_test_fixture",
        priceId: params.has("pendingAnnual") ? annualOffer.priceId : undefined,
        announce: true,
        displayRole: false,
      }
    : null,
  configured: !params.has("checkoutDisabled"),
  canManageOwnBilling: true,
  communityPublishIdentity: false,
  guildPremium: {
    name: premiumGuildName,
    state: params.has("premiumActive") ? "active" : "expired",
    capabilities: params.has("premiumActive")
      ? ["guild.welcome.premium-style", "guild.twitch.premium-style"]
      : [],
    validUntil: params.has("premiumActive") ? Date.now() + 86400000 : 0,
    canPurchase: !params.has("cannotPurchase"),
  },
  subscriptions: params.has("existing")
    ? [
        {
          id: "paid-fixture",
          announce: false,
          displayRole: false,
          active: true,
          testMode: false,
        },
      ]
    : [],
}
window.addEventListener("withdraw-annual", () => {
  purchaseView = { ...purchaseView, offers: [monthlyOffer] }
  window.dispatchEvent(new Event("fixture-update"))
})

export function communityQuery(path: string, args?: unknown) {
  if (
    path === "queries/dashboard/discord/install/context:getInstallSessionStatus"
  ) {
    if (params.has("sessionExpired")) return { status: "notFound" }
    return {
      status: "ready",
      session: { status: installJoined ? "bot_joined" : "pending" },
    }
  }
  if (path === "queries/dashboard/discord/guilds/auditEvents:list") {
    if (params.has("legacyAudit") && args && typeof args === "object") {
      if ("limit" in args) throw new Error("Unexpected field limit")
      if ("source" in args && args.source === "dashboard")
        return {
          status: "ready",
          syncState: null,
          events: Array.from({ length: 50 }, (_, index) => ({
            auditEventId: String(index),
            summary: `Change ${50 - index}`,
            source: "dashboard",
            eventType: "edit",
            details: [],
            occurredAt: 1700000000000 - index,
          })),
        }
    }
    return params.has("auditDenied") || directory.status === "expired"
      ? { status: "forbidden" }
      : { status: "ready", events: [], syncState: null }
  }
  if (path === "queries/dashboard/discord/guilds/systemLogs:list")
    return { status: "ready", logs: [] }
  if (path === "queries/dashboard/discord/guilds/support:get")
    return { status: "ready", config: null }
  if (path === "queries/dashboard/discord/guilds/moderationActions:list")
    return { status: "ready", actions: [] }
  if (path === "moderationPolicies:get")
    return { status: "unavailable", message: "No policy configured." }
  if (path === "liveNotifications:projection")
    return params.has("liveActions") ? liveProjection : undefined
  if (path === "queries/dashboard/discord/guilds/overview:get") {
    const guildId =
      args && typeof args === "object" && "discordGuildId" in args
        ? args.discordGuildId
        : undefined
    const resultGuildId = params.get("overviewGuildId") ?? guildId
    const guild = directoryGuilds.find(
      (row) => row.discordGuildId === resultGuildId
    )
    return (overviewStatus === "ready" || overviewStatus === "botLeft") && guild
      ? {
          status: overviewStatus,
          gatewayConfirmed,
          overview: {
            guildConfig: guildConfigs.get(guild.discordGuildId),
            discordGuildId: guild.discordGuildId,
            name: guild.name,
            iconUrl: "iconUrl" in guild ? guild.iconUrl : undefined,
            botJoinedAt: verifiedAt,
            membership: {
              managementVerifiedAt: params.has("olderEvidence")
                ? verifiedAt - 60000
                : verifiedAt,
            },
          },
        }
      : { status: overviewStatus === "notFound" ? "notFound" : "forbidden" }
  }
  if (path === "billingCatalogue:access")
    return {
      canRead: !params.has("nonStaff"),
      canWrite: !params.has("readOnly"),
    }
  if (path === "billingCatalogue:history")
    return params.has("rejectedCatalogueHistory")
      ? [
          {
            key: "rejected-operation",
            request: '{"kind":"createPrice","currency":"zzz"}',
            createdAt: 1,
            completedAt: 2,
            rejected: true,
            canRetry: true,
          },
        ]
      : []
  if (path === "accountBilling:overview")
    return {
      clerkUserId: "fixture-clerk",
      canManageBilling: !params.has("emptyBilling"),
      hasMore: false,
      subscriptions: params.has("emptyBilling")
        ? []
        : [
            {
              id: "subscription-fixture",
              stripeSubscriptionId: "sub_fixture",
              priceId: "price_premium",
              guildName: "Piano Club",
              status: "active",
              startsAt: Date.now() - 10000,
              endsAt: Date.now() + 86400000,
              reconciledAt: Date.now(),
              cancelAtPeriodEnd: false,
              recognition: {
                id: "paid-fixture",
                announce: false,
                displayRole: false,
                testMode: true,
              },
            },
          ],
    }
  if (path === "discordConnections:status")
    return linkedRolesConnected ? { metadataPublished: true } : null
  if (path === "queries/dashboard/discord/guilds/directory:list")
    return params.has("loadingDirectory") ? undefined : directory
  if (path === "queries/dashboard/discord/guilds/manageable:list")
    return directory.status === "ready" ? directory.guilds : []
  if (path === "queries/dashboard/staff/access:get") return null
  if (path === "queries/dashboard/account/discordIdentity:get")
    return discordIdentity
  if (path === "communityRoles:refreshProgress") return progress
  if (path === "queries/dashboard/account/currentUser:get")
    return { _id: "fixture-user", clerkUserId: "fixture-clerk" }
  if (path === "communityRoleTesting:access") return !params.has("nonAdmin")
  if (path === "communityRoleTesting:users")
    return {
      page: [{ id: "fixture-user", name: "Jason", disabled: false }],
      continueCursor: "",
      isDone: true,
    }
  if (path === "communityRoleTesting:current") return testGrant
  if (path === "premiumPurchases:view") return purchaseView
  if (path === "communityRoles:current")
    return resolveCleoRoleEligibility({
      now: Date.now(),
      verifiedAccount: true,
      communities: [],
      twitchActive: false,
      paidSupporter: false,
    })
  throw new Error(`Unexpected community query ${path}`)
}
export async function communityWrite(
  path: string,
  args: unknown,
  notify: () => void
) {
  if (path.startsWith("billingPortalActions:")) {
    if (path !== "billingPortalActions:profile") calls.push({ path, args })
    if (
      path === "billingPortalActions:profile" &&
      params.has("holdBillingProfile")
    ) {
      await new Promise<void>((resolve) => {
        window.addEventListener("resolve-billing-profile", () => resolve(), {
          once: true,
        })
      })
    }
    return billingFixture(path, args)
  }
  if (path === "accountBillingActions:prices")
    return {
      next: null,
      prices: [
        {
          id: "price_premium",
          name: "Cleo Server Premium",
          amount: 499,
          currency: "gbp",
          interval: "month",
          intervalCount: 1,
        },
      ],
    }
  if (path === "billingCatalogueActions:list")
    return {
      accountId: "acct_1RGgwvE1e1YdqDQQ",
      next: null,
      products: [
        {
          id: "prod_fixture",
          name: "Cleo Server Premium",
          description: "Premium server tools",
          active: true,
          defaultPrice: "price_premium",
        },
      ],
    }
  if (path === "billingCatalogueActions:detail")
    return {
      product: {
        id: "prod_fixture",
        name: "Cleo Server Premium",
        description: "Premium server tools",
        active: true,
        defaultPrice: "price_premium",
      },
      next: null,
      prices: [
        ...(params.has("ineligiblePrice")
          ? [
              {
                id: "price_once",
                amount: 100,
                currency: "gbp",
                interval: null,
                intervalCount: 1,
                usageType: null,
                active: true,
                approved: false,
              },
            ]
          : []),
        {
          id: "price_premium",
          amount: 499,
          currency: "gbp",
          interval: "month",
          intervalCount: 1,
          usageType: "licensed",
          active: true,
          approved: true,
          published: purchaseView.offers.includes(monthlyOffer),
        },
        {
          id: "price_annual",
          amount: 4990,
          currency: "gbp",
          interval: "year",
          intervalCount: 1,
          usageType: "licensed",
          active: true,
          approved: params.has("multiOffer"),
          published: purchaseView.offers.includes(annualOffer),
        },
      ],
    }
  calls.push({ path, args })
  if (
    path ===
    "mutations/dashboard/discord/guildConfigs/updateWorkspaceSection:update"
  ) {
    const { discordGuildId, channels, modules, logging, welcome } =
      args as FunctionArgs<
        typeof api.mutations.dashboard.discord.guildConfigs.updateWorkspaceSection.update
      >
    const config = { ...guildConfigs.get(discordGuildId) }
    const patch = {
      ...channels,
      ...modules,
      logLevel: logging?.level,
      welcomeStyle: welcome?.style,
      welcomeSubtext: welcome?.subtext,
    }
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) delete config[key]
      else if (value !== undefined) config[key] = value
    }
    guildConfigs.set(discordGuildId, config)
    notify()
    return null
  }
  if (path === "actions/dashboard/discord/guilds/configOptions:get")
    return {
      status: "ready",
      channels: [{ id: "555555555555555555", type: "text", name: "mod-log" }],
      roles: [],
    }
  if (path === "billingCatalogueActions:change") {
    notify()
    if (params.has("uncertainCatalogue")) {
      sessionStorage.setItem("catalogue-fixture-attempt", JSON.stringify(args))
      throw new Error("Uncertain catalogue response")
    }
    const change = JSON.parse((args as { request: string }).request)
    if (change.kind === "setPremiumSale") {
      const offer =
        change.priceId === annualOffer.priceId ? annualOffer : monthlyOffer
      const rest = purchaseView.offers.filter(
        (row) => row.priceId !== offer.priceId
      )
      purchaseView = {
        ...purchaseView,
        offers: change.published ? [...rest, offer] : rest,
      }
    }
    return "prod_fixture"
  }
  observers.forEach((callback) => callback())
  if (path === "liveNotificationActions:get")
    return {
      ...liveProjection,
      verifiedAt,
      discordStatus: "ready",
      source: {
        status: "ready",
        broadcasterId: "123",
        login: "owner",
        displayName: "Owner",
      },
    }
  if (path === "liveNotificationActions:update") {
    if (params.has("managementLost"))
      throw new ConvexError({ code: "MANAGEMENT_LOST" })
    if (params.has("supersededSave"))
      throw new ConvexError(
        "Cleo couldn’t check your Discord permissions. Try again."
      )
    return Date.now()
  }
  if (path === "communityActions:refreshEligibility") {
    if (params.has("refreshFailure")) throw new Error("Provider unavailable")
    const queued = params.has("queuedRefresh")
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: {
          refresh: queued ? "pending" : "complete",
          status: queued ? "pending" : "ready",
          overview: queued ? "forbidden" : "ready",
        },
      })
    )
    return null
  }
  if (path === "actions/dashboard/discord/guilds/syncAuditLogs:sync")
    return { status: "ready", inserted: 1, skipped: 0 }
  if (path === "actions/dashboard/account/syncLinkedAccounts:sync")
    return {
      status:
        params.has("syncAccountsUnavailable") && ++syncAccountRequests === 1
          ? "unavailable"
          : "ready",
    }
  if (path === "actions/dashboard/discord/guilds/syncDashboardGuilds:sync") {
    const snapshot = {
      ticket: { id: "fixture-refresh", revision: 1 },
      observedAt: verifiedAt,
    }
    if (params.has("hydration") || params.has("workspacePending")) {
      progress = { ...snapshot, state: "pending" }
      notify()
      setTimeout(
        () => {
          progress = { ...snapshot, state: "complete" }
          notify()
        },
        params.has("workspacePending") ? 500 : 50
      )
      return { status: "verificationPending", guilds: [] }
    }
    progress = { ...snapshot, state: "complete" }
    notify()
    return { status: "ready", verifiedAt, guilds: [] }
  }
  if (path === "premiumActions:portal") {
    window.dispatchEvent(
      new CustomEvent("billing-portal-fixture", { detail: args })
    )
    return "https://billing.stripe.com/session/fixture"
  }
  if (path === "communityActions:disconnectLinkedRoles") {
    if (params.has("disconnectRolesFailure"))
      throw new Error("Provider unavailable")
    linkedRolesConnected = false
    notify()
    return null
  }
  if (path === "communityActions:beginLinkedRoles")
    return "https://discord.com/oauth2/authorize?client_id=fixture&state=fixture-state"
  if (path === "communityActions:connectClerkLinkedRoles")
    return params.has("consented")
      ? "ready"
      : params.has("appMismatch")
        ? "applicationMismatch"
        : "consentRequired"
  if (path === "communityActions:installAccount")
    return "https://discord.com/oauth2/authorize?integration_type=1&scope=applications.commands"
  if (
    path === "actions/dashboard/discord/install/completeServerInstall:complete"
  )
    return installJoined
      ? { status: "completed", targetPath: "/dashboard/444444444444444444" }
      : { status: "notInstalled" }
  if (path === "actions/dashboard/discord/install/createServerInstall:create") {
    if (params.has("installSession"))
      return {
        status: "created",
        discordGuildId: "444444444444444444",
        installSessionId: "fixture-session",
        expiresAt: Date.now() + 60000,
        installUrl: "about:blank",
      }
    return {
      status: "pendingBotSync",
      discordGuildId: (args as { discordGuildId: string }).discordGuildId,
    }
  }
  if (path === "actions/dashboard/discord/guilds/verifyInstalled:verify") {
    const { discordGuildId } = args as { discordGuildId: string }
    const status = params.get("recheck")
    if (status === "installed")
      return {
        status,
        discordGuildId,
        targetPath: "/dashboard/" + discordGuildId,
      }
    if (status === "forbidden")
      return { status, discordGuildId, reason: "missingManageGuildPermission" }
    if (status === "botVerificationUnavailable")
      return { status, discordGuildId, reason: "discordApiUnavailable" }
    return { status, discordGuildId }
  }
  if (path === "actions/dashboard/discord/install/listInstallableGuilds:list") {
    discoveryRequests++
    if (params.has("discoveryFailure")) throw new Error("Provider unavailable")
    if (
      !params.has("recheck") &&
      (discoveryRequests <= 2 || params.has("discoveryPending"))
    )
      return { status: "verificationPending", guilds: [] }
    return {
      status: "ready",
      verifiedAt: Date.now(),
      guilds: [
        {
          discordGuildId: "333333333333333333",
          name: "Installed community",
          state: "installed",
          dashboardHref: "/dashboard/333333333333333333",
        },
        {
          discordGuildId: "444444444444444444",
          name: "Available community",
          state: "installable",
        },
        ...(params.has("secondInstall")
          ? [
              {
                discordGuildId: "555555555555555555",
                name: "Another community",
                state: "installable",
              },
            ]
          : []),
      ],
    }
  }
  if (path === "communityRoleTesting:set") {
    const input = args as { roles: string[]; hours: number; reason: string }
    testGrant = input.roles.length
      ? {
          roles: input.roles,
          expiresAt: Date.now() + input.hours * 3600000,
          reason: input.reason,
        }
      : null
    notify()
    return null
  }
  if (path === "communityActions:finishLinkedRoles") {
    if (params.has("wrongAccount"))
      throw new Error("Wrong linked Discord identity")
    return null
  }
  if (path === "premiumPurchases:preferences") {
    if (params.has("failPreferences")) throw new Error("Preference save failed")
    const input = args as {
      activationId: string
      announce: boolean
      displayRole: boolean
    }
    purchaseView = {
      ...purchaseView,
      subscriptions: purchaseView.subscriptions.map((p) =>
        p.id === input.activationId
          ? { ...p, announce: input.announce, displayRole: input.displayRole }
          : p
      ),
    }
  } else if (path === "premiumActions:setCommunityConsent") {
    if (params.has("failConsent"))
      throw new Error("Community consent save failed")
    purchaseView = {
      ...purchaseView,
      communityPublishIdentity: (args as { publishIdentity: boolean })
        .publishIdentity,
    }
  } else if (path === "premiumActions:checkout") {
    const annual =
      (args as { priceId?: string }).priceId === annualOffer.priceId
    return {
      sessionId: "cs_test_fixture",
      clientSecret: annual
        ? "cs_test_annual_secret_fixture"
        : "cs_test_fixture_secret_fixture",
      expiresAt: params.has("expiredCheckout")
        ? Date.now() - 1
        : Date.now() + 1800000,
      offer: {
        ...(annual ? annualOffer : monthlyOffer),
        guildName: premiumGuildName,
        email: "alice@example.com",
      },
    }
  } else if (path === "premiumActions:checkoutStatus") {
    if (params.has("statusError")) throw new Error("Status unavailable")
    return {
      status: params.has("expiredCheckout")
        ? "expired"
        : params.has("openCheckout")
          ? "open"
          : "complete",
      paymentStatus:
        params.has("asyncPayment") || params.has("openCheckout")
          ? "unpaid"
          : params.has("freeCheckout")
            ? "no_payment_required"
            : "paid",
      guildName: premiumGuildName,
    }
  } else if (path === "premiumActions:cancelCheckout") {
    if (params.has("cancelError")) throw new Error("Expiration uncertain")
    if (params.has("completeRace")) return "complete"
    purchaseView = { ...purchaseView, pendingCheckout: null }
    notify()
    return "expired"
  } else throw new Error(`Unexpected community operation ${path}`)
  notify()
  observers.forEach((callback) => callback())
  return null
}
export function CommunityFixture() {
  const [revision, setRevision] = useState(0)
  const operations = useSyncExternalStore(
    (callback) => {
      observers.add(callback)
      return () => {
        observers.delete(callback)
      }
    },
    () => JSON.stringify(calls)
  )
  if (params.has("sessionRecovery"))
    return <SessionRecovery returnTo="/dashboard/333333333333333333/welcome" />
  if (params.has("navigation"))
    return (
      <>
        <NavigationFixture />
        <output hidden data-testid="community-calls">
          {operations}
        </output>
      </>
    )
  return (
    <main>
      <StrictMode>
        {params.has("hydration") ? (
          <DashboardDiscordHydrator />
        ) : params.has("discovery") ? (
          <DiscordAddServerPageShell />
        ) : params.has("adminRoles") ? (
          <LinkedRoleTesting />
        ) : location.pathname === "/discord/linked-role" ? (
          <LinkedRoleCallback
            code={params.get("code") ?? undefined}
            state={params.get("state") ?? undefined}
            error={params.get("error") ?? undefined}
          />
        ) : location.pathname.startsWith("/account/roles") ? (
          <AccountRoles />
        ) : null}
        {location.pathname === "/account/billing" ? (
          <PremiumPurchases />
        ) : location.pathname.endsWith("/premium") ? (
          <PremiumPurchases discordGuildId="333333333333333333" />
        ) : location.pathname.endsWith("/checkout") ? (
          <CheckoutReturn
            discordGuildId="333333333333333333"
            sessionId="cs_test_fixture"
          />
        ) : null}
      </StrictMode>
      <button onClick={() => setRevision((value) => value + 1)}>
        Rerender fixture {revision}
      </button>
      <output hidden data-testid="community-calls">
        {operations}
      </output>
      <output hidden data-testid="community-view">
        {JSON.stringify(purchaseView)}
      </output>
    </main>
  )
}

function NavigationFixture() {
  const pathname = usePathname()
  const guildId = getRouteDiscordGuildId(pathname)
  const [staff, setStaff] =
    useState<Preloaded<typeof api.queries.dashboard.staff.access.get>>()
  useEffect(() => {
    let active = true
    const options = { url: location.origin, skipConvexDeploymentUrlCheck: true }
    void preloadQuery(api.queries.dashboard.staff.access.get, {}, options).then(
      (value) => {
        if (active) setStaff(value)
      }
    )
    return () => {
      active = false
    }
  }, [guildId])
  if (!staff) return <p>Loading fixture</p>
  return (
    <DashboardDiscordHydrator>
      <DashboardShellClient preloadedStaffAccess={staff}>
        <div className="w-full min-w-0">
          {pathname === "/twitch" ? (
            <TwitchWorkspace />
          ) : pathname === "/twitch/timers" ? (
            <ChatTimers />
          ) : pathname === "/dashboard" ? (
            <DashboardEntry />
          ) : pathname === "/dashboard/servers" ? (
            <DiscordDashboardPageShell />
          ) : pathname.startsWith("/billing") ||
            pathname === "/account/billing" ? (
            params.has("accountUI") ? (
              <PersonalBilling
                view={
                  pathname.endsWith("/invoices")
                    ? "invoices"
                    : pathname === "/account/billing" ||
                        pathname.endsWith("/subscriptions")
                      ? "subscriptions"
                      : "payment-details"
                }
              />
            ) : (
              <PremiumPurchases />
            )
          ) : pathname === "/account/connections" ? (
            <AccountConnections />
          ) : pathname.startsWith("/staff/billing/products") ? (
            <BillingProducts productId={pathname.split("/")[4]} />
          ) : params.has("workspaceGate") ? (
            <GuildWorkspaceLayout discordGuildId={guildId ?? ""}>
              {null}
            </GuildWorkspaceLayout>
          ) : pathname.endsWith("/premium") ? (
            <div className="mx-auto w-full max-w-4xl">
              <PremiumPurchases key={guildId} discordGuildId={guildId} />
            </div>
          ) : pathname.endsWith("/settings") ? (
            <SettingsSection discordGuildId={guildId ?? ""} />
          ) : (
            <h1>Server overview</h1>
          )}
        </div>
      </DashboardShellClient>
    </DashboardDiscordHydrator>
  )
}
