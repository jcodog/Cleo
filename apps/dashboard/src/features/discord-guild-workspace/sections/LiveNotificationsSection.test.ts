import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import type { LiveNotificationsView } from "./useLiveNotifications"
import type { GuildOverview } from "../types"

type Props = {
  children?: React.ReactNode
  disabled?: boolean
  checked?: boolean
  value?: string
  type?: string
  href?: string
  optionsState?: { options: { channels: { type: string }[] } }
  onClick?: () => void
  onCheckedChange?: (value: boolean) => void
  onValueChange?: (value: string) => void
  onChange?: (value: string) => void
  onSubmit?: (event: { preventDefault: () => void }) => Promise<void>
  id?: string
  htmlFor?: string
}
function elements(node: React.ReactNode): React.ReactElement<Props>[] {
  if (!React.isValidElement<Props>(node)) return []
  return [
    node,
    ...React.Children.toArray(node.props.children).flatMap(elements),
  ]
}
function text(node: React.ReactNode): string {
  if (typeof node === "string") return node
  if (!React.isValidElement<Props>(node)) return ""
  return React.Children.toArray(node.props.children).map(text).join(" ")
}

test("live notification form fixes owner source, handles linking, destinations, mentions, saves and outages", async (t) => {
  let slots: unknown[] = []
  let index = 0
  let view: LiveNotificationsView | undefined
  let saveFailure = false
  let accountOpens = 0
  let hookError = false
  let reloads = 0
  const saves: unknown[] = []
  let optionsStatus = "ready"
  const ready: LiveNotificationsView = {
    ownerKey: "owner",
    verifiedAt: 1,
    config: {
      liveNotificationsEnabled: false,
      liveNotificationChannelId: "text",
      liveNotificationMentionMode: "none",
    },
    source: {
      status: "ready",
      broadcasterId: "222",
      login: "owner",
      displayName: "Server owner",
      avatarUrl: "https://example.com/avatar",
    },
    isOwner: false,
    botLeft: false,
    subscriptionStatus: "ready",
    discordStatus: "ready",
  }
  const options = {
    channels: [
      { id: "text", name: "live", type: "text" },
      { id: "announcement", name: "news", type: "announcement" },
      { id: "forum", name: "forum", type: "forum" },
      { id: "thread", name: "thread", type: "thread" },
    ],
    roles: [
      { id: "everyone", name: "@everyone" },
      { id: "role", name: "Viewers" },
    ],
  }
  const errors: string[] = []
  t.mock.module("@workspace/ui/components/sonner", {
    exports: { toast: { error: (message: string) => errors.push(message) } },
  })
  let attempts = 0
  t.mock.module("react", {
    exports: {
      ...React,
      useContext: () => (request: () => Promise<unknown>) => {
        attempts++
        return request()
      },
      useId: () => "channel-select",
      useState: (initial: unknown) => {
        if (
          initial &&
          typeof initial === "object" &&
          "status" in initial &&
          initial.status === "loading"
        )
          return [
            {
              ...initial,
              status: optionsStatus,
              options: optionsStatus === "ready" ? options : null,
            },
            () => {},
          ]
        const slot = index++
        if (!(slot in slots)) slots[slot] = initial
        return [
          slots[slot],
          (value: unknown) => {
            slots[slot] =
              typeof value === "function" ? value(slots[slot]) : value
          },
        ]
      },
      useEffect: () => {},
    },
  })
  t.mock.module("@clerk/nextjs", {
    exports: {
      useClerk: () => ({
        openUserProfile: () => {
          accountOpens++
        },
      }),
    },
  })
  t.mock.module("convex/react", {
    exports: {
      useAction: () => async (input: unknown) => {
        if (saveFailure) throw new Error("Save failed")
        saves.push(input)
        return 50
      },
    },
  })
  t.mock.module("./useLiveNotifications.tsx", {
    exports: {
      useLiveNotifications: () => ({
        view,
        displayKey: hookError ? undefined : view?.ownerKey,
        error: hookError,
        reload: () => {
          reloads++
        },
      }),
    },
  })
  t.mock.module("../components/workspace-ui.tsx", {
    exports: { SaveStatus: "SaveStatus" },
  })
  t.mock.module("next/link", { defaultExport: "a" })
  for (const [module, names] of [
    ["avatar", ["Avatar", "AvatarFallback", "AvatarImage"]],
    ["badge", ["Badge"]],
    ["switch", ["Switch"]],
    ["skeleton", ["Skeleton"]],
    [
      "select",
      [
        "Select",
        "SelectContent",
        "SelectGroup",
        "SelectItem",
        "SelectTrigger",
        "SelectValue",
      ],
    ],
    ["field", ["Field", "FieldLabel", "FieldDescription"]],
    [
      "combobox",
      [
        "Combobox",
        "ComboboxChip",
        "ComboboxChips",
        "ComboboxChipsInput",
        "ComboboxContent",
        "ComboboxEmpty",
        "ComboboxItem",
        "ComboboxList",
        "ComboboxValue",
      ],
    ],
  ] satisfies [string, string[]][])
    t.mock.module(`@workspace/ui/components/${module}`, {
      exports: Object.fromEntries(names.map((name) => [name, name])),
    })
  t.mock.module("@workspace/ui/components/button", {
    exports: { Button: "button", buttonVariants: () => "button" },
  })
  const previous = Object.getOwnPropertyDescriptor(globalThis, "React")
  Object.defineProperty(globalThis, "React", {
    configurable: true,
    value: React,
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "React", previous)
    else Reflect.deleteProperty(globalThis, "React")
  })
  const { LiveNotificationsSection } =
    await import("./LiveNotificationsSection")
  const selectors = await import("../components/ConfigSelectors")
  const overview = { discordGuildId: "123456789012345678" } as GuildOverview
  const render = (reset = false) => {
    if (reset) slots = []
    index = 0
    const section = LiveNotificationsSection({ overview, isBotLeft: false })
    if (typeof section.type === "function") return section.type(section.props)
    return section
  }
  assert.equal(render().type, "Skeleton")
  view = ready
  const form = () => {
    index = 0
    return LiveNotificationsSection({ overview, isBotLeft: false }).props as {
      onDraft: (
        value?: { channelId: string },
        submitted?: { channelId: string }
      ) => void
      draft?: { channelId: string }
    }
  }
  const old = form()
  old.onDraft({ channelId: "original" })
  view = { ...ready, ownerKey: "replacement" }
  form()
  form().onDraft({ channelId: "replacement" })
  old.onDraft(undefined, { channelId: "original" })
  assert.equal(form().draft?.channelId, "replacement")
  view = undefined
  view = { ...ready, source: { status: "needsLink" } }
  let tree = render(true)
  assert.match(text(tree), /server owner must connect Twitch/)
  assert.match(text(tree), /Your linked Twitch account cannot be used/)
  assert.equal(
    elements(tree).find((node) => node.type === "Switch")?.props.disabled,
    true
  )
  view = { ...view, isOwner: true }
  tree = render(true)
  assert.equal(
    elements(tree).find(
      (node) => node.props.href === "/twitch" && text(node) === "Manage Twitch"
    ),
    undefined
  )
  assert.ok(
    elements(tree).find(
      (node) => node.props.href === "/twitch" && text(node) === "Connect Twitch"
    )
  )
  assert.match(
    text(tree),
    /Destination and mention settings apply to this Discord server/
  )
  assert.match(
    text(tree),
    /chat announcements are managed in the owner's Twitch account workspace/
  )
  elements(tree)
    .find((node) => node.type === "button" && text(node) === "Manage account")
    ?.props.onClick?.()
  assert.equal(accountOpens, 1)
  for (const status of [
    "ready",
    "needsLink",
    "stale",
    "missingPermission",
    "unavailable",
    "configurationUnavailable",
  ] as const) {
    view = {
      ...ready,
      isOwner: true,
      source: status === "ready" ? ready.source : { status },
    }
    tree = render(true)
    assert.equal(
      elements(tree).find(
        (node) =>
          node.props.href === "/twitch" && text(node) === "Manage Twitch"
      ),
      undefined,
      status
    )
    const reconnect = elements(tree).find(
      (node) => text(node) === "Reconnect Twitch"
    )
    assert.equal(
      !!reconnect,
      status === "stale" || status === "missingPermission",
      status
    )
    if (reconnect) assert.equal(reconnect.props.href, "/twitch")
    const retry = elements(tree).find(
      (node) => node.type === "button" && text(node) === "Retry provider check"
    )
    assert.equal(
      !!retry,
      status === "unavailable" || status === "configurationUnavailable",
      status
    )
    if (retry) {
      const previousReloads = reloads
      retry.props.onClick?.()
      assert.equal(reloads, previousReloads + 1)
      assert.doesNotMatch(text(tree), /[Rr]econnect/)
      assert.doesNotMatch(text(tree), /Clerk/)
    }
    assert.equal(
      elements(tree).find((node) => node.type === "Switch")?.props.disabled,
      status !== "ready"
    )
    view = { ...view, isOwner: false }
    tree = render(true)
    assert.equal(
      elements(tree).some((node) => node.props.href === "/twitch"),
      false
    )
  }
  view = ready
  tree = render(true)
  const button = () =>
    elements(render()).find((node) => node.props.type === "submit")!
  const channel = (value: string) =>
    elements(render()).find(
      (node) => node.type === selectors.DiscordChannelSelect
    )!.props.onChange!(value)
  const mention = (value: string) =>
    elements(render()).find((node) => node.type === "Select")!.props
      .onValueChange!(value)
  const toggle = async (value: boolean) => {
    elements(render()).find((node) => node.type === "Switch")!.props
      .onCheckedChange!(value)
    await new Promise((resolve) => setImmediate(resolve))
  }
  const save = async () => {
    await render().props.onSubmit?.({ preventDefault() {} })
  }
  assert.equal(button().props.disabled, true)
  assert.doesNotMatch(text(tree), /Refresh connection/)
  channel("announcement")
  hookError = true
  assert.match(text(render()), /Retry verification/)
  // The form unmounts on projection failure. Only the parent draft survives.
  slots = slots.slice(0, 1)
  hookError = false
  assert.equal(button().props.disabled, false)
  await save()
  assert.deepEqual(saves.at(-1), {
    discordGuildId: overview.discordGuildId,
    liveNotificationsEnabled: false,
    liveNotificationChannelId: "announcement",
    liveNotificationMentionMode: "none",
    liveNotificationRoleId: undefined,
  })
  assert.equal(button().props.disabled, true)
  mention("everyone")
  assert.equal(button().props.disabled, false)
  await save()
  assert.equal(button().props.disabled, true)
  await toggle(true)
  assert.equal(
    (saves.at(-1) as { liveNotificationsEnabled: boolean })
      .liveNotificationsEnabled,
    true
  )
  assert.equal(button().props.disabled, true)
  channel("text")
  mention("role")
  assert.equal(button().props.disabled, true)
  elements(render()).find((node) => node.type === selectors.DiscordRoleSelect)!
    .props.onChange!("role")
  assert.equal(button().props.disabled, false)
  await toggle(false)
  assert.equal(
    (saves.at(-1) as { liveNotificationChannelId: string })
      .liveNotificationChannelId,
    "announcement"
  )
  await toggle(true)
  assert.deepEqual(saves.at(-1), {
    discordGuildId: overview.discordGuildId,
    liveNotificationsEnabled: true,
    liveNotificationChannelId: "text",
    liveNotificationMentionMode: "role",
    liveNotificationRoleId: "role",
  })
  assert.equal(button().props.disabled, true)
  channel("deleted")
  assert.equal(button().props.disabled, true)
  await toggle(false)
  const before = saves.length
  await toggle(true)
  assert.equal(saves.length, before)
  assert.equal(
    elements(render()).find((node) => node.type === "Switch")?.props.disabled,
    true
  )
  channel("text")
  mention("none")
  saveFailure = true
  await save()
  assert.match(errors.at(-1)!, /couldn't confirm/)
  saveFailure = false
  await save()
  assert.equal(button().props.disabled, true)
  saveFailure = true
  await toggle(true)
  assert.match(errors.at(-1)!, /couldn't confirm/)
  assert.equal(
    elements(render()).find((node) => node.type === "Switch")?.props.checked,
    false
  )
  saveFailure = false
  view = { ...ready, botLeft: true }
  render(true)
  assert.equal(button().props.disabled, true)
  view = {
    ...ready,
    config: { ...ready.config, liveNotificationsEnabled: true },
    subscriptionStatus: "connecting",
  }
  assert.match(text(render(true)), /confirming/)
  view = { ...view, subscriptionStatus: "providerUnavailable" }
  optionsStatus = "unavailable"
  assert.match(text(render(true)), /Retry subscription/)
  assert.match(text(render()), /Discord channels and roles are unavailable/)
  elements(render()).find((node) => text(node) === "Retry Discord selectors")!
    .props.onClick!()
  assert.equal(slots[1], 1, "Retry increments the selector revision")
  optionsStatus = "ready"
  const beforeRetry = attempts
  elements(render()).find((node) => text(node) === "Retry subscription")!.props
    .onClick!()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(attempts, beforeRetry + 1)
  assert.equal(errors.length, 2)
  assert.equal((saves.at(-1) as { retry?: boolean }).retry, true)
  hookError = true
  view = { ...ready, isOwner: true }
  assert.equal(
    elements(render()).find(
      (node) => node.props.href === "/twitch" && text(node) === "Manage Twitch"
    ),
    undefined
  )
  const beforeReload = reloads
  elements(render()).find((node) => text(node) === "Retry verification")!.props
    .onClick!()
  assert.equal(reloads, beforeReload + 1)
  hookError = false
  render(true)
  channel("announcement")
  view = { ...ready, ownerKey: "another-owner" }
  assert.equal(
    button().props.disabled,
    true,
    "Another owner cannot inherit a draft"
  )
  const state = {
    status: "ready" as const,
    options: {
      channels: [{ id: "channel", name: "Live", type: "text" as const }],
      roles: options.roles,
    },
  }
  assert.match(
    text(
      selectors.DiscordChannelSelect({
        description: "destination",
        disabled: false,
        label: "Destination",
        optionsState: state,
        value: "deleted-channel",
        onChange() {},
      })
    ),
    /Missing channel/
  )
  assert.match(
    text(
      selectors.DiscordRoleSelect({
        disabled: false,
        optionsState: state,
        value: "deleted-role",
        onChange() {},
      })
    ),
    /Missing role/
  )
})
