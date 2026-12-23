import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import type { GuildOverview } from "../types"

type Props = {
  children?: React.ReactNode
  id?: string
  value?: string
  checked?: boolean
  disabled?: boolean
  optionsState?: { status: string }
  "aria-label"?: string
  onChange?: (event: { target: { value: string } }) => void
  onCheckedChange?: (checked: boolean) => void
  onSubmit?: (event: { preventDefault: () => void }) => Promise<void>
}

function nodes(node: React.ReactNode): React.ReactElement<Props>[] {
  if (!React.isValidElement<Props>(node)) return []
  const rendered =
    typeof node.type === "function"
      ? (node.type as (props: Props) => React.ReactNode)(node.props)
      : node
  return rendered === node
    ? [node, ...React.Children.toArray(node.props.children).flatMap(nodes)]
    : nodes(rendered)
}

test("logging keeps dirty fields, reconciles clean subscribed updates, and waits for ready log access", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "React")
  Object.defineProperty(globalThis, "React", {
    configurable: true,
    value: React,
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "React", previous)
    else Reflect.deleteProperty(globalThis, "React")
  })
  const slots: unknown[] = []
  let cursor = 0
  let logsStatus: string | undefined
  const optionCalls: boolean[] = []
  t.mock.module("react", {
    exports: {
      ...React,
      useContext: () => (request: () => Promise<unknown>) => request(),
      useState: (initial: unknown) => {
        const index = cursor++
        if (!(index in slots)) slots[index] = initial
        return [
          slots[index],
          (value: unknown) => {
            slots[index] = value
          },
        ]
      },
    },
  })
  t.mock.module("convex/react", {
    exports: {
      useMutation: () => async () => undefined,
      useQuery: () =>
        logsStatus === undefined
          ? undefined
          : { status: logsStatus, logs: [], events: [] },
      useAction: () => async () => undefined,
    },
  })
  t.mock.module("../components/ConfigSelectors.tsx", {
    exports: {
      DiscordChannelSelect: "DiscordChannelSelect",
      useDiscordConfigOptions: (
        _guild: string,
        _unused: number,
        accessReady: boolean
      ) => {
        optionCalls.push(accessReady)
        return { status: accessReady ? "ready" : "loading" }
      },
    },
  })
  t.mock.module("../components/workspace-ui.tsx", {
    exports: {
      SaveStatus: "SaveStatus",
      SystemLogRow: "SystemLogRow",
      WorkspaceState: "WorkspaceState",
      IconInfoCircle: "IconInfoCircle",
    },
  })
  t.mock.module("@workspace/ui/components/sonner", {
    exports: { toast: { error: () => undefined } },
  })
  for (const [module, exports] of [
    ["alert", ["Alert", "AlertDescription", "AlertTitle"]],
    ["button", ["Button"]],
    [
      "field",
      [
        "Field",
        "FieldContent",
        "FieldDescription",
        "FieldGroup",
        "FieldLabel",
        "FieldTitle",
      ],
    ],
    ["native-select", ["NativeSelect", "NativeSelectOption"]],
    ["empty", ["Empty", "EmptyDescription", "EmptyHeader", "EmptyTitle"]],
    ["skeleton", ["Skeleton"]],
    ["switch", ["Switch"]],
  ] satisfies [string, string[]][])
    t.mock.module(`@workspace/ui/components/${module}`, {
      exports: Object.fromEntries(exports.map((name) => [name, name])),
    })
  const { LogsSection } = await import("./LogsSection")
  const overview = {
    discordGuildId: "123456789012345678",
    guildConfig: {
      loggingEnabled: false,
      logChannelId: "234567890123456789",
      logLevel: "medium",
      updatedAt: 10,
    },
  } as GuildOverview
  const render = () => {
    cursor = 0
    return LogsSection({
      discordGuildId: overview.discordGuildId,
      isBotLeft: false,
      overview,
    })
  }
  const find = (label: string) => {
    const result = nodes(render()).find(
      (node) => node.props["aria-label"] === label || node.props.id === label
    )
    assert.ok(result, label)
    return result.props
  }
  logsStatus = undefined
  nodes(render())
  assert.equal(optionCalls.at(-1), false)
  logsStatus = "ready"
  nodes(render())
  assert.equal(optionCalls.at(-1), true)
  assert.equal(find("Discord logging").checked, false)
  overview.guildConfig = {
    ...overview.guildConfig!,
    loggingEnabled: true,
    updatedAt: 11,
  }
  nodes(render())
  assert.equal(find("Discord logging").checked, true)
  find("Discord logging").onCheckedChange?.(false)
  overview.guildConfig = {
    ...overview.guildConfig!,
    loggingEnabled: true,
    logLevel: "maximum",
    updatedAt: 12,
  }
  assert.equal(find("Discord logging").checked, false)
  assert.equal(
    nodes(render()).some(
      (node) => node.type === "NativeSelect" && node.props.value === "maximum"
    ),
    true
  )
  const submission = nodes(render())
    .find((node) => node.type === "form")
    ?.props.onSubmit?.({ preventDefault() {} })
  await submission
  overview.guildConfig = {
    ...overview.guildConfig!,
    loggingEnabled: false,
    updatedAt: 13,
  }
  assert.equal(find("Discord logging").checked, false)
})
