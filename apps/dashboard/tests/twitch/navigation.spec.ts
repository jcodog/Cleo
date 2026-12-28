import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { test, expect } from "@playwright/test"

test("slow sign-in and reload never paint a denial before verified access", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const sample = () => {
      if (
        document.body &&
        /Access not available|Verification unavailable|Verification expired|couldn’t verify Discord|Connect Discord in your account/.test(
          document.body.innerText
        )
      )
        document.body.dataset.denial = "true"
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.goto(
    "/dashboard/333333333333333333/settings?community&navigation&workspaceGate&workspacePending"
  )
  for (const reload of [false, true]) {
    if (reload) await page.reload()
    await expect(
      page.getByRole("region", { name: "Server overview" })
    ).toBeVisible()
    await page.evaluate(() =>
      window.dispatchEvent(new Event("resolve-workspace-auth"))
    )
    for (const status of ["unavailable", "expired", "pending", "ready"]) {
      await page.evaluate(async (status) => {
        window.dispatchEvent(
          new CustomEvent("directory-fixture", {
            detail: {
              status,
              overview: status === "ready" ? "ready" : "forbidden",
            },
          })
        )
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        )
      }, status)
    }
    await expect(
      page.getByRole("heading", { name: "Cleo community", level: 1 })
    ).toBeVisible()
    await expect(page.locator("body")).not.toHaveAttribute(
      "data-denial",
      "true"
    )
  }
})

test("idle time alone does not close an authorised workspace", async ({
  page,
}) => {
  await page.clock.install()
  await page.goto(
    "/dashboard/333333333333333333/settings?community&navigation&workspaceGate&overview=ready&olderEvidence"
  )
  const server = page.getByRole("heading", { name: "Cleo community", level: 1 })
  await expect(server).toBeVisible()
  await expect(page.getByText("Bot synced", { exact: true })).toHaveCount(0)
  await page.clock.fastForward(241000)
  await expect(server).toBeVisible()
  await expect(
    page.getByText("Verification expired", { exact: true })
  ).toHaveCount(0)
})

test("audit sync after idle verifies once and sends a single request", async ({
  page,
}) => {
  await page.clock.install()
  await page.goto(
    "/dashboard/333333333333333333/logs?community&navigation&workspaceGate&overview=ready"
  )
  const sync = page.getByRole("button", { name: "Sync audit log" })
  await expect(sync).toBeEnabled()
  await page.clock.fastForward(301000)
  const calls = page.getByTestId("community-calls")
  await expect(calls).not.toContainText("refreshEligibility")
  await sync.click()
  await expect(page.getByText("Audit log synced")).toBeVisible()
  const paths = JSON.parse(await calls.innerText()).map(
    (call: { path: string }) => call.path
  )
  expect(
    paths.filter((path: string) =>
      /refreshEligibility|syncAuditLogs/.test(path)
    )
  ).toEqual([
    "communityActions:refreshEligibility",
    "actions/dashboard/discord/guilds/syncAuditLogs:sync",
  ])
})

test("live toggle and subscription retry after idle each send once", async ({
  page,
}) => {
  await page.clock.install()
  for (const retry of [false, true]) {
    await page.goto(
      "/dashboard/333333333333333333/live-notifications?community&navigation&workspaceGate&overview=ready&liveActions"
    )
    const control = retry
      ? page.getByRole("button", { name: "Retry subscription" })
      : page.getByRole("switch", { name: "Twitch live notifications" })
    await expect(control).toBeEnabled()
    await page.clock.fastForward(301000)
    const calls = page.getByTestId("community-calls")
    await expect(calls).not.toContainText("refreshEligibility")
    await control.click()
    await expect(page.getByText("Your changes were saved.")).toBeVisible()
    const operations = JSON.parse(await calls.innerText()) as {
      path: string
      args: { retry?: boolean }
    }[]
    expect(
      operations.filter(({ path }) => path === "liveNotificationActions:get")
    ).toHaveLength(1)
    expect(
      operations.filter(
        ({ path }) => path === "communityActions:refreshEligibility"
      )
    ).toHaveLength(1)
    const writes = operations.filter(
      ({ path }) => path === "liveNotificationActions:update"
    )
    expect(writes).toHaveLength(1)
    expect(!!writes[0]?.args.retry).toBe(retry)
  }
})

test("welcome and logging keep dirty fields while untouched remote fields reconcile", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/333333333333333333/welcome?community&navigation&workspaceGate&overview=ready"
  )
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("config-fixture", {
        detail: {
          welcomeEnabled: true,
          welcomeChannelId: "555555555555555555",
          welcomeSubtext: "Hello",
          loggingEnabled: false,
          logChannelId: "555555555555555555",
          logLevel: "medium",
          updatedAt: 10,
        },
      })
    )
  )
  const subtext = page.getByLabel("Card subtext")
  await expect(subtext).toHaveValue("Hello")
  await subtext.fill("Keep this draft")
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("config-fixture", {
        detail: {
          welcomeEnabled: false,
          welcomeChannelId: "555555555555555555",
          welcomeSubtext: "Remote subtext",
          updatedAt: 11,
        },
      })
    )
  )
  await expect(subtext).toHaveValue("Keep this draft")
  await expect(
    page.getByRole("switch", { name: "Welcome messages" })
  ).toHaveAttribute("aria-checked", "false")
  await page.getByRole("button", { name: "Save Welcome" }).click()
  const welcomeWrites = JSON.parse(
    (await page.getByTestId("community-calls").innerText()) ?? "[]"
  ).filter((call: { path: string }) =>
    call.path.includes("updateWorkspaceSection")
  )
  expect(welcomeWrites.at(-1)?.args.welcome.subtext).toBe("Keep this draft")
  expect(welcomeWrites.at(-1)?.args.modules.welcomeEnabled).toBe(false)

  await page.goto(
    "/dashboard/333333333333333333/logs?community&navigation&workspaceGate&overview=ready"
  )
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("config-fixture", {
        detail: {
          loggingEnabled: false,
          logChannelId: "555555555555555555",
          logLevel: "medium",
          updatedAt: 20,
        },
      })
    )
  )
  const level = page.getByLabel("Minimum log level")
  await expect(level).toHaveValue("medium")
  await level.selectOption("maximum")
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("config-fixture", {
        detail: {
          loggingEnabled: true,
          logChannelId: "555555555555555555",
          logLevel: "medium",
          updatedAt: 20,
        },
      })
    )
  )
  await expect(level).toHaveValue("maximum")
  await expect(
    page.getByRole("switch", { name: "Discord logging" })
  ).toHaveAttribute("aria-checked", "true")
  await page.getByRole("button", { name: "Save logging" }).click()
  const loggingWrites = JSON.parse(
    (await page.getByTestId("community-calls").innerText()) ?? "[]"
  ).filter((call: { path: string }) =>
    call.path.includes("updateWorkspaceSection")
  )
  expect(loggingWrites.at(-1)?.args.logging.level).toBe("maximum")
  expect(loggingWrites.at(-1)?.args.modules.loggingEnabled).toBe(true)
})

test("a superseded live notification save keeps the draft and stays on the server", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/333333333333333333/live-notifications?community&navigation&workspaceGate&overview=ready&liveActions&supersededSave"
  )
  await page.getByLabel("Mention").click()
  await page.getByRole("option", { name: "@everyone" }).click()
  await page.getByRole("button", { name: "Save live notifications" }).click()
  await expect(page).toHaveURL(/live-notifications/)
  await expect(page.getByLabel("Mention")).toContainText("everyone")
  await expect(
    page.getByText("You no longer have access to this server.")
  ).toHaveCount(0)
  await expect(
    page.getByText("Cleo couldn’t check your Discord permissions. Try again.")
  ).toBeVisible()
})

test("a pending save waits through the informational timeout and a terminal stale result recovers", async ({
  page,
}) => {
  await page.clock.install()
  await page.goto(
    "/dashboard/333333333333333333/welcome?community&navigation&workspaceGate&overview=ready&queuedRefresh"
  )
  await page.getByLabel("Card subtext").fill("Timeout draft")
  await page.clock.fastForward(301000)
  await page.getByRole("button", { name: "Save Welcome" }).click()
  const calls = page.getByTestId("community-calls")
  await expect(calls).toContainText("refreshEligibility")
  await page.clock.fastForward(21_000)
  await expect(calls).not.toContainText("updateWorkspaceSection")
  await expect(page.getByLabel("Card subtext")).toHaveValue("Timeout draft")
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: {
          status: "ready",
          overview: "ready",
          refresh: "complete",
          staleEvidence: true,
        },
      })
    )
  )
  await expect(calls).not.toContainText("updateWorkspaceSection")
  await expect(
    page.getByText("Cleo couldn't check your Discord permissions. Try again.")
  ).toBeVisible()
  await expect(page.getByLabel("Card subtext")).toHaveValue("Timeout draft")
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", overview: "ready", refresh: "complete" },
      })
    )
  )
  await page.getByRole("button", { name: "Save Welcome" }).click()
  await expect(calls).toContainText("updateWorkspaceSection")
  await expect(page.getByLabel("Card subtext")).toHaveValue("Timeout draft")
})

test("bot departure is shown to a manager and hidden from a forbidden identity", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/333333333333333333/settings?community&navigation&workspaceGate&overview=botLeft"
  )
  await expect(
    page.getByRole("alert").filter({ hasText: "Bot Not Present" })
  ).toBeVisible()
  await page.goto(
    "/dashboard/333333333333333333/settings?community&navigation&workspaceGate&overview=forbidden"
  )
  await expect(
    page.getByText("Access not available", { exact: true })
  ).toBeVisible()
  await expect(page.getByText("Bot Not Present")).toHaveCount(0)
})

test("a live action reporting management loss conceals the editor and reports once", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/333333333333333333/live-notifications?community&navigation&workspaceGate&overview=ready&liveActions&managementLost"
  )
  const toggle = page.getByRole("switch", { name: "Twitch live notifications" })
  await toggle.click()
  await expect(page).toHaveURL(/dashboard\/servers/)
  await expect(toggle).toHaveCount(0)
  await expect(
    page.getByText("You no longer have access to this server.")
  ).toHaveCount(1)
})

test("expired log reads retain the draft across sections and queue one save until reconciliation", async ({
  page,
}) => {
  await page.clock.install()
  await page.goto(
    "/dashboard/333333333333333333/logs?community&navigation&workspaceGate&overview=ready&queuedRefresh"
  )
  const level = page.getByLabel("Minimum log level")
  await level.selectOption("maximum")
  await page.clock.fastForward(301000)
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "expired", overview: "forbidden" },
      })
    )
  )
  await expect(
    page.getByRole("button", { name: "Sync audit log" })
  ).toBeEnabled()
  await page.evaluate(() => {
    history.pushState({}, "", "/dashboard/333333333333333333/welcome")
    dispatchEvent(new PopStateEvent("popstate"))
  })
  await expect(page.getByLabel("Card subtext")).toBeVisible()
  await page.goBack()
  await expect(level).toHaveValue("maximum")
  await page.getByRole("button", { name: "Save logging" }).click()
  const calls = page.getByTestId("community-calls")
  await expect(calls).toContainText("refreshEligibility")
  await expect(calls).not.toContainText("updateWorkspaceSection")
  await page.clock.fastForward(21_000)
  await expect(
    page.getByRole("button", { name: "Verify Discord access" })
  ).toBeVisible()
  await expect(calls).not.toContainText("updateWorkspaceSection")
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", overview: "ready", refresh: "complete" },
      })
    )
  )
  await expect(calls).toContainText("updateWorkspaceSection")
  const writes = JSON.parse(await calls.innerText()).filter(
    (call: { path: string }) => call.path.includes("updateWorkspaceSection")
  )
  expect(writes).toHaveLength(1)
  expect(writes[0].args.logging.level).toBe("maximum")
})

for (const outcome of ["navigate", "identity", "failed", "revoked"] as const)
  test(`queued save cancels on ${outcome}`, async ({ page }) => {
    await page.clock.install()
    await page.goto(
      "/dashboard/333333333333333333/welcome?community&navigation&workspaceGate&overview=ready&queuedRefresh"
    )
    await page.getByLabel("Card subtext").fill("Unsent draft")
    await page.clock.fastForward(301000)
    await page.getByRole("button", { name: "Save Welcome" }).click()
    const calls = page.getByTestId("community-calls")
    await expect(calls).toContainText("refreshEligibility")
    if (outcome === "navigate") {
      await page.evaluate(() => {
        history.pushState({}, "", "/dashboard/333333333333333333/logs")
        dispatchEvent(new PopStateEvent("popstate"))
      })
      await expect(
        page.getByRole("region", { name: "Server overview" })
      ).toBeVisible()
    }
    await page.evaluate(
      (result) =>
        dispatchEvent(
          new CustomEvent("directory-fixture", {
            detail: {
              status: result === "failed" ? "unavailable" : "ready",
              identity:
                result === "identity" ? "222222222222222222" : undefined,
              overview:
                result === "navigate" || result === "identity"
                  ? "ready"
                  : "forbidden",
              removed: result === "revoked",
              refresh: result === "failed" ? "failed" : "complete",
            },
          })
        ),
      outcome
    )
    if (outcome === "revoked") {
      await expect(page).toHaveURL(/dashboard\/servers/)
      await expect(
        page.getByText("You no longer have access to this server.")
      ).toHaveCount(1)
    } else if (outcome === "identity") {
      await expect(page.getByLabel("Card subtext")).toHaveValue("")
    } else if (outcome === "failed") {
      await expect(
        page.getByRole("button", { name: "Verify Discord access" })
      ).toBeVisible()
      await page.evaluate(() =>
        dispatchEvent(
          new CustomEvent("directory-fixture", {
            detail: { status: "ready", overview: "ready", refresh: "complete" },
          })
        )
      )
      await expect(page.getByLabel("Card subtext")).toHaveValue("Unsent draft")
    } else await expect(page.getByLabel("Minimum log level")).toBeVisible()
    await expect(calls).not.toContainText("updateWorkspaceSection")
  })

test("verification recovery preserves an open welcome draft without exposing controls during a gap", async ({
  page,
}) => {
  await page.clock.install()
  await page.goto(
    "/dashboard/333333333333333333/welcome?community&navigation&workspaceGate&overview=ready&refreshFailure"
  )
  const subtext = page.getByLabel("Card subtext")
  await subtext.fill("Keep this draft")
  await page.clock.fastForward(301000)
  await page.getByRole("button", { name: "Save Welcome" }).click()
  await expect(
    page.getByText(/couldn't check your Discord permissions/)
  ).toBeVisible()
  await expect(subtext).toHaveValue("Keep this draft")
  const change = (status: string, overview: string) =>
    page.evaluate(
      (detail) =>
        dispatchEvent(new CustomEvent("directory-fixture", { detail })),
      { status, overview }
    )
  await change("expired", "forbidden")
  await expect(subtext).toBeVisible()
  await expect(page.getByTestId("community-calls")).not.toContainText(
    "updateWorkspaceSection"
  )
  await expect(page.getByText("Verification expired")).toHaveCount(0)
  await change("unavailable", "forbidden")
  await expect(
    page.getByText("Verification unavailable", { exact: true })
  ).toBeVisible()
  await expect(subtext).toBeHidden()
  const calls = page.getByTestId("community-calls")
  const before = await calls.innerText()
  await page.getByRole("button", { name: "Verify Discord access" }).click()
  await expect(calls).not.toHaveText(before)
  await change("ready", "ready")
  await expect(subtext).toHaveValue("Keep this draft")
})

test("a ready overview without directory proof settles without protected access", async ({
  page,
}) => {
  for (const state of ["emptyDirectory", "unverifiedGuild"]) {
    await page.goto(
      `/dashboard/333333333333333333/settings?community&navigation&workspaceGate&overview=ready&${state}`
    )
    await expect(
      page.getByText("Verification unavailable", { exact: true })
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Cleo community", level: 1 })
    ).toHaveCount(0)
  }
})

test("permission gaps stay on the workspace and confirmed loss redirects with a toast", async ({
  page,
}, info) => {
  await page.goto(
    "/dashboard/333333333333333333?community&navigation&workspaceGate&pendingDirectory"
  )
  await expect(
    page.getByRole("region", { name: "Server overview" })
  ).toBeVisible()
  await expect(page.getByText("Checking Discord permissions")).toHaveCount(0)
  await expect(page.getByRole("button", { name: /save/i })).toHaveCount(0)
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "unavailable" },
      })
    )
  )
  await expect(
    page.getByText("Verification unavailable", { exact: true })
  ).toBeVisible()
  await expect(page).toHaveURL(/333333333333333333/)
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", { detail: { status: "ready" } })
    )
  )
  await expect(
    page.getByText("Access not available", { exact: true })
  ).toBeVisible()
  await expect(page).toHaveURL(/333333333333333333/)
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", removed: true },
      })
    )
  )
  await expect(page).toHaveURL(/\/dashboard\/servers/)
  await expect(
    page.getByText("You no longer have access to this server.", { exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole("searchbox", { name: "Find a server" })
  ).toBeVisible()
  await page.screenshot({
    path: info.outputPath("access-loss-notice.png"),
    fullPage: true,
  })
})

test("partial directory loss redirects a previously verified manager but preserves the draft", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/333333333333333333/moderation?community&navigation&workspaceGate&overview=ready"
  )
  const destination = page.getByRole("combobox", {
    name: /Moderation log destination/,
  })
  await destination.click()
  await page.getByRole("option", { name: /mod-log/ }).click()
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: {
          status: "ready",
          removed: true,
          partial: true,
          overview: "forbidden",
        },
      })
    )
  )
  await expect(page).toHaveURL(/\/dashboard\/servers/)
  await expect(destination).toHaveCount(0)
  expect(
    await page.evaluate(
      () => !dispatchEvent(new Event("beforeunload", { cancelable: true }))
    )
  ).toBe(true)
})

test("a forbidden workspace stays loading until authentication resolves", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/444444444444444444/settings?community&navigation&workspaceGate&workspacePending"
  )
  await expect(
    page.getByRole("heading", { name: "Cleo status", exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Settings", level: 1, exact: true })
  ).toBeVisible()
  await expect(page.getByText("Access not available")).toHaveCount(0)
  await page.evaluate(() =>
    window.dispatchEvent(new Event("resolve-workspace-auth"))
  )
  await expect(
    page.getByText("Access not available", { exact: true })
  ).toBeVisible()
})

test("a workspace never renders another guild's overview", async ({ page }) => {
  for (const status of ["ready", "botLeft"]) {
    await page.goto(
      `/dashboard/333333333333333333/settings?community&navigation&workspaceGate&overview=${status}&overviewGuildId=444444444444444444`
    )
    await expect(
      page.getByRole("region", { name: "Server overview" })
    ).toBeVisible()
    await expect(
      page.getByRole("heading", {
        name: "Second server",
        exact: true,
        level: 1,
      })
    ).toHaveCount(0)
    await expect(
      page.getByRole("link", { name: "Open Premium Guild" })
    ).toHaveCount(0)
  }
})

test("the guild selector keeps its labels specific to the directory state", async ({
  page,
}) => {
  for (const [path, query, label] of [
    ["/dashboard/333333333333333333", "&loadingDirectory", "Select a server"],
    [
      "/dashboard/333333333333333333",
      "&pendingDirectory&emptyDirectory",
      "Select a server",
    ],
    ["/dashboard/333333333333333333", "&emptyDirectory", "No servers"],
    ["/dashboard/333333333333333333", "", "Cleo community"],
    ["/dashboard/servers", "&savedServer=333333333333333333", "All servers"],
  ] as const) {
    await page.goto(`${path}?community&navigation${query}`)
    await expect(
      page.getByRole("button", { name: "Select Discord guild" })
    ).toHaveText(label)
  }
})

test("the top bar exposes a named Dashboard link only in account, billing and staff", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  for (const [path, showsReturn] of [
    ["/account/connections", true],
    ["/billing/subscriptions", true],
    ["/staff/billing/products", true],
    ["/dashboard/333333333333333333", false],
    ["/dashboard/servers", false],
    ["/twitch", false],
    ["/kick", false],
  ] as const) {
    await page.goto(`${path}?community&navigation&accountUI`)
    const header = page.locator("header").filter({
      has: page.getByRole("button", { name: "Toggle color theme" }),
    })
    const dashboard = header.getByRole("link", {
      name: "Dashboard",
      exact: true,
    })
    if (showsReturn) {
      await expect(dashboard).toBeVisible()
      await expect(dashboard).toHaveAttribute("href", "/dashboard")
      await expect(dashboard.getByText("Dashboard")).toBeHidden()
      await dashboard.focus()
      await expect(dashboard).toBeFocused()
    } else {
      await expect(header).toBeVisible()
      await expect(dashboard).toHaveCount(0)
    }
  }
})

test("bot-left access is remembered until the directory confirms access loss", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/333333333333333333/settings?community&navigation&workspaceGate&pendingDirectory&overview=botLeft"
  )
  await expect(
    page.getByRole("alert").filter({ hasText: "Bot Not Present" })
  ).toBeVisible()

  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: {
          status: "unavailable",
          unavailableAccount: true,
          removed: true,
          overview: "forbidden",
        },
      })
    )
  )
  await expect(
    page.getByText("Verification unavailable", { exact: true })
  ).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard\/333333333333333333\/settings\?/)
  await expect(
    page.getByRole("link", { name: "Open Premium Guild" })
  ).toHaveCount(0)

  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", removed: true },
      })
    )
  )
  await expect(page).toHaveURL(/\/dashboard\/servers/)
  await expect(
    page.getByText("You no longer have access to this server.", { exact: true })
  ).toBeVisible()
})

for (const saved of ["333333333333333333", "999999999999999999"])
  test(`dashboard entry resumes authorised saved or recent server: ${saved}`, async ({
    page,
  }) => {
    await page.goto(`/dashboard?community&navigation&savedServer=${saved}`)
    await expect(page).toHaveURL(
      new RegExp(
        `/dashboard/${saved.startsWith("333") ? saved : "444444444444444444"}$`
      )
    )
  })

test("entry waits for verification, empty accounts open the directory, and server search works", async ({
  page,
}) => {
  await page.goto(
    "/dashboard?community&navigation&pendingDirectory&savedServer=333333333333333333"
  )
  const guildHeading = page.getByRole("heading", {
    name: "Cleo community",
    level: 1,
    exact: true,
  })
  await expect(guildHeading).toBeVisible()
  const icon = 'img[src="/favicon-32x32.png?guild-icon=cleo"]'
  await expect(guildHeading.locator("xpath=../..").locator(icon)).toBeVisible()
  await page.goto(
    "/dashboard?community&navigation&pendingDirectory&savedServer=999999999999999999"
  )
  await expect(page.getByRole("heading", { name: "Cleo status" })).toBeVisible()
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0)
  await expect(
    page.getByText("Verifying server access…", { exact: true })
  ).toHaveCount(0)
  await expect(
    page.getByRole("link", { name: "View all servers", exact: true })
  ).toHaveCount(0)
  await expect(page).toHaveURL(/pendingDirectory/)
  await page.goto("/dashboard?community&navigation&emptyDirectory")
  await expect(page).toHaveURL(/\/dashboard\/servers$/)
  await page.goto("/dashboard/servers?community&navigation")
  await page.getByRole("searchbox", { name: "Find a server" }).fill("second")
  await expect(
    page.getByRole("link").filter({ hasText: "Second server" })
  ).toBeVisible()
  await expect(
    page.getByRole("link").filter({ hasText: "Cleo community" })
  ).toHaveCount(0)
})

for (const width of [1440, 375])
  test(`guild navigation, Premium and permission gaps stay stable at ${width}px`, async ({
    page,
  }, info) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.addInitScript(() => localStorage.setItem("theme", "dark"))
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/dashboard/servers?community&navigation")
    await expect(
      page.getByRole("heading", { name: "Servers", exact: true })
    ).toBeVisible()
    await page.getByRole("link").filter({ hasText: "Cleo community" }).click()
    await expect(page).toHaveURL(/\/dashboard\/333333333333333333$/)
    if (width < 768)
      await page.getByRole("button", { name: "Toggle Sidebar" }).click()
    await page.getByRole("link", { name: "Premium Guild", exact: true }).click()
    if (width < 768) await page.keyboard.press("Escape")
    await expect(
      page.getByRole("heading", { name: "Cleo Server Premium" })
    ).toBeVisible()
    await expect(
      page.getByText("No active Premium", { exact: true })
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Manage my Stripe billing" })
    ).toHaveCount(0)
    await expect(
      page.getByRole("link", { name: "My billing", exact: true })
    ).toHaveCount(0)
    const premiumUrl = page.url()
    for (const status of ["pending", "unavailable", "expired", "ready"]) {
      await page.evaluate(
        (status) =>
          window.dispatchEvent(
            new CustomEvent("directory-fixture", { detail: { status } })
          ),
        status
      )
      await expect(page).toHaveURL(premiumUrl)
      await expect(
        page.getByRole("heading", { name: "Cleo Server Premium" })
      ).toBeVisible()
    }
    if (width < 768)
      await page.getByRole("button", { name: "Toggle Sidebar" }).click()
    await page.getByRole("button", { name: "Select Discord guild" }).click()
    await page.getByRole("menuitem", { name: "Second server" }).click()
    if (width < 768) await page.keyboard.press("Escape")
    await expect(page).toHaveURL(/\/dashboard\/444444444444444444\/premium$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/dashboard\/333333333333333333\/premium$/)
    await page.goForward()
    await expect(page).toHaveURL(/\/dashboard\/444444444444444444\/premium$/)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true)
    await page.screenshot({
      path: info.outputPath(`premium-${width}.png`),
      fullPage: true,
    })
    expect(errors).toEqual([])
  })

test("directory survives slow verification, removes revoked servers and keeps absent deep links in place", async ({
  page,
}) => {
  await page.goto("/dashboard/servers?community&navigation")
  const servers = page.getByRole("link").filter({ hasText: "Cleo community" })
  await expect(servers).toBeVisible()
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", { detail: { status: "pending" } })
    )
  )
  await expect(servers).toBeVisible()
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Verifying Discord permissions" })
  ).toHaveCount(0)
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", removed: true },
      })
    )
  )
  await expect(servers).toHaveCount(0)
  for (const [state, title] of [
    ["forbidden", "Access not available"],
    ["notFound", "Server Not Found"],
  ] as const) {
    await page.goto(
      `/dashboard/999999999999999999?community&navigation&workspaceGate&overview=${state}`
    )
    await expect(page.getByText(title, { exact: true })).toBeVisible()
    await expect(page).toHaveURL(/\/dashboard\/999999999999999999\?/)
    await expect(
      page.getByText("You no longer have access to this server.")
    ).toHaveCount(0)
  }
})

test("legacy Settings leads to Premium without a Server Access presentation", async ({
  page,
}) => {
  await page.goto("/dashboard/333333333333333333/settings?community&navigation")
  await expect(page.getByText("Server access", { exact: false })).toHaveCount(0)
  await page.getByRole("link", { name: "Open Premium Guild" }).click()
  await expect(
    page.getByRole("heading", { name: "Cleo Server Premium" })
  ).toBeVisible()
})

test("a resolved unavailable account shows an error instead of an indefinite directory skeleton", async ({
  page,
}) => {
  await page.goto("/dashboard/servers?community&navigation")
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "unavailable", unavailableAccount: true },
      })
    )
  )
  await expect(page.getByRole("alert")).toHaveText(
    /This account cannot load the server directory/
  )
  await expect(
    page.getByRole("link").filter({ hasText: "Cleo community" })
  ).toHaveCount(0)
})

test("already-consented Linked Roles does not start OAuth again", async ({
  page,
}) => {
  await page.goto("/discord/linked-role?community&consented")
  await expect(page.getByRole("status")).toContainText(
    "Discord permission verified"
  )
  await expect(
    page.getByRole("button", { name: "Allow Discord Linked Roles" })
  ).toHaveCount(0)
  await page.getByRole("button", { name: /Rerender fixture/ }).click()
  const calls = JSON.parse(
    (await page.getByTestId("community-calls").textContent()) ?? "[]"
  ) as { path: string }[]
  expect(
    calls.filter(
      (call) => call.path === "communityActions:connectClerkLinkedRoles"
    )
  ).toHaveLength(1)
  expect(
    calls.filter((call) => call.path === "communityActions:beginLinkedRoles")
  ).toHaveLength(0)
})

for (const width of [390, 1440]) {
  test(`the server selector opens the directory from a guild at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto("/dashboard/333333333333333333?community&navigation")
    if (width < 768)
      await page.getByRole("button", { name: "Toggle Sidebar" }).click()
    const selector = page.getByRole("button", { name: "Select Discord guild" })
    const box = await selector.boundingBox()
    if (!box) throw new Error("Missing guild selector")
    await selector.click({ position: { x: box.width - 2, y: box.height / 2 } })
    await page.getByRole("menuitem", { name: "View all servers" }).click()
    await expect(page.getByRole("dialog")).toBeHidden()
    await expect(page).toHaveURL(/\/dashboard\/servers$/)
  })
}

test("legacy audit arguments show five changes on overview and all 50 in logs", async ({
  page,
}) => {
  const server = "/dashboard/333333333333333333"
  const query = "?community&navigation&workspaceGate&overview=ready&legacyAudit"
  await page.goto(server + query)
  const changes = page.getByText(/^Change \d+$/)
  await expect(changes).toHaveText([
    "Change 50",
    "Change 49",
    "Change 48",
    "Change 47",
    "Change 46",
  ])
  await page.goto(server + "/logs" + query)
  await expect(changes).toHaveCount(50)
})

test("server tools keep rollout, audit access and bot departure distinct", async ({
  page,
}) => {
  const server = "/dashboard/333333333333333333"
  const query = "?community&navigation&workspaceGate&overview="
  await page.goto(server + query + "ready&auditDenied")
  await expect(
    page.getByText("Dashboard changes are unavailable.")
  ).toBeVisible()
  await expect(page.getByText("Locked", { exact: true })).toBeVisible()
  await page.goto(server + "/moderation" + query + "ready")
  await expect(
    page.getByRole("switch", { name: "Moderation", exact: true })
  ).toBeDisabled()
  await expect(
    page.getByRole("button", { name: "Save moderation" })
  ).toBeEnabled()
  await page.getByRole("link", { name: "Server logs" }).click()
  await expect(
    page.getByRole("button", { name: "Sync audit log" })
  ).toBeEnabled()
  await page.goto(server + "/logs" + query + "botLeft")
  await expect(
    page.getByRole("button", { name: "Sync audit log" })
  ).toBeDisabled()
  await expect(
    page.getByRole("button", { name: "Save logging" })
  ).toBeDisabled()
})

test("creator entry opens timers without a server choice and explains the edited rule", async ({
  page,
}) => {
  await page.goto("/twitch?community&navigation&refreshing")
  await expect(
    page.getByRole("heading", { level: 1, name: "Twitch overview" })
  ).toHaveCount(1)
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("timer-fixture", { detail: { refreshing: false } })
    )
  )
  await expect(
    page.getByRole("heading", { name: "Example broadcaster" })
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Staff", exact: true })
  ).toHaveCount(0)
  await page.getByRole("link", { name: /Configure chatbot timers/ }).click()
  await expect(page).toHaveURL(/\/twitch\/timers$/)
  await page.getByRole("button", { name: /Community links/ }).click()
  await page.getByLabel("Interval in minutes").fill("25")
  await page.getByLabel("Minimum chat messages").fill("1")
  await expect(
    page.getByText("While live, wait at least 25 minutes and 1 chat message.")
  ).toBeVisible()
})

test("mobile menu restores focus and the directory searches Discord IDs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto("/dashboard/servers?community&navigation")
  await page.keyboard.press("Tab")
  await expect(
    page.getByRole("link", { name: "Skip to content" })
  ).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.locator("#dashboard-page")).toBeFocused()
  const trigger = page.getByRole("button", { name: "Toggle Sidebar" })
  await trigger.focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
  const search = page.getByRole("searchbox", { name: "Find a server" })
  await search.fill("444444444444444444")
  await expect(page.getByRole("link", { name: /Second server/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /Cleo community/ })).toHaveCount(
    0
  )
  await search.fill("missing")
  await expect(page.getByText("No matching servers")).toBeVisible()
  await trigger.click()
  const menu = page.getByRole("dialog")
  await expect(
    menu.getByRole("link", { name: "Servers", exact: true })
  ).toHaveAttribute("aria-current", "page")
  await expect(
    menu.getByRole("link", { name: /^(Account|Billing|Staff)$/ })
  ).toHaveCount(0)
  await menu.getByRole("link", { name: "Servers", exact: true }).click()
  await expect(menu).toBeHidden()
  await expect(page).toHaveURL(/\/dashboard\/servers$/)
})

test("moderation keeps unsaved destinations across routes and clears the unload warning on save", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"))
  const path = "/dashboard/333333333333333333/moderation"
  await page.goto(path + "?community&navigation&workspaceGate&overview=ready")
  const warns = () =>
    page.evaluate(
      () =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true }))
    )
  const destination = page.getByRole("combobox", {
    name: /Moderation log destination/,
  })
  await destination.click()
  const option = page.getByRole("option", { name: /mod-log/ })
  await expect(option).toBeVisible()
  const primary = (el: Element) =>
    getComputedStyle(el).getPropertyValue("--primary")
  expect(await destination.evaluate(primary)).toBe(
    await destination.evaluate((el) =>
      getComputedStyle(el).getPropertyValue("--cleo-cyan")
    )
  )
  expect(await option.evaluate(primary)).toBe(
    await destination.evaluate(primary)
  )
  await option.click()
  const warning = page.getByText(/Unsaved destination/)
  await expect(warning).toBeVisible()
  expect(await warns()).toBe(true)
  await page.getByRole("link", { name: "Server logs" }).click()
  await expect(
    page.getByText("Sync to import entries from Discord’s audit log.")
  ).toBeVisible()
  await page.goBack()
  await expect(destination).toContainText("mod-log")
  await expect(warning).toBeVisible()
  await page.getByRole("button", { name: "Save moderation" }).click()
  await expect(warning).toBeHidden()
  await expect(destination).toBeEnabled()
  await expect(destination).toContainText("mod-log")
  expect(await warns()).toBe(false)
  await page.getByRole("link", { name: "Server logs" }).click()
  const logging = page.getByRole("switch", { name: "Discord logging" })
  await logging.click()
  await page.getByRole("button", { name: "Save logging" }).click()
  await expect(logging).toBeEnabled()
  await page.goBack()
  await expect(destination).toContainText("mod-log")
  await page.goForward()
  await expect(logging).toBeChecked()
  await page.goBack()
  await expect(destination).toBeVisible()
  await page.reload()
  await destination.click()
  await option.click()
  await expect(warning).toBeVisible()
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", removed: true, overview: "forbidden" },
      })
    )
  )
  await expect(page).toHaveURL(/\/dashboard\/servers$/)
  await expect(
    page.getByText("You no longer have access to this server.", { exact: true })
  ).toBeVisible()
  expect(await warns()).toBe(false)
})

test("landing skip link focuses main and platform links open the intended tasks", async ({
  page,
}) => {
  const landing = new URL("../../../landing/", import.meta.url)
  const artifact = new URL(".next/server/app/index.html", landing)
  if (!existsSync(artifact)) {
    test.slow()
    execFileSync("bun", ["run", "build"], { cwd: landing, stdio: "inherit" })
  }
  const html = await readFile(artifact, "utf8")
  await page.route("**/*", (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname.startsWith("/_next/static/"))
      return route.fulfill({
        path: fileURLToPath(
          new URL(".next/" + pathname.slice("/_next/".length), landing)
        ),
      })
    return route.fulfill({
      contentType: "text/html",
      body:
        route.request().isNavigationRequest() &&
        route.request().url().endsWith("/landing")
          ? html
          : "",
    })
  })
  await page.goto("/landing")
  await page.keyboard.press("Tab")
  await expect(
    page.getByRole("link", { name: "Skip to content" })
  ).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("main")).toBeFocused()
  const root = page.locator("html")
  const previous = await root.getAttribute("class")
  await page.getByRole("button", { name: "Toggle color theme" }).click()
  await expect(root).not.toHaveAttribute("class", previous ?? "")
  const nav = page.getByRole("banner").getByRole("navigation")
  await nav.getByRole("link", { name: "Discord", exact: true }).click()
  await expect(page).toHaveURL(/#product$/)
  await nav.getByRole("link", { name: "Twitch", exact: true }).click()
  await expect(page).toHaveURL(/#twitch$/)
  await expect(page.getByRole("contentinfo")).toBeVisible()
})

test("failed sync stops the pending directory skeleton without claiming the server list is empty", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/servers?community&navigation&emptyDirectory&pendingDirectory&syncAccountsUnavailable"
  )
  await expect(
    page.getByRole("button", { name: "Retry verification" })
  ).toBeVisible()
  await expect(page.locator('main [data-slot="skeleton"]')).toHaveCount(0)
  await expect(page.getByText("Checking Discord access…")).toHaveCount(0)
  await expect(page.getByText("No servers yet")).toHaveCount(0)
})

test("directory keeps only available rows during verification and identity gaps", async ({
  page,
}) => {
  await page.goto("/dashboard/servers?community&navigation")
  const row = page.getByRole("link", { name: /Cleo community/ })
  await expect(row).toBeVisible()
  for (const empty of [true, false]) {
    for (const [status, message] of [
      ["pending", "Checking Discord access"],
      ["unavailable", "Refresh the page to verify Discord access"],
      ["missingDiscord", "Connect Discord in your account"],
    ] as const) {
      await page.evaluate(
        (detail) =>
          dispatchEvent(new CustomEvent("directory-fixture", { detail })),
        { status, empty }
      )
      if (empty && status === "pending")
        await expect(
          page.locator('main [data-slot="skeleton"]').first()
        ).toBeVisible()
      await expect(page.getByText(message)).toBeVisible()
      await expect(row).toHaveCount(empty ? 0 : 1)
      await expect(page.getByRole("searchbox")).toHaveCount(empty ? 0 : 1)
      await expect(page.getByText("No servers yet")).toHaveCount(0)
    }
  }
})

test("confirmed bot departure discards the active moderation draft and blocks saving", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/333333333333333333/moderation?community&navigation&workspaceGate&overview=ready"
  )
  const destination = page.getByRole("combobox", {
    name: /Moderation log destination/,
  })
  await destination.click()
  await page.getByRole("option", { name: /mod-log/ }).click()
  await expect(page.getByText(/Unsaved destination/)).toBeVisible()
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", removed: true, overview: "botLeft" },
      })
    )
  )
  await expect(
    page.getByRole("button", { name: "Save moderation" })
  ).toBeDisabled()
  // A legacy backend may infer departure from READY omission alone.
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", overview: "ready" },
      })
    )
  )
  await expect(page.getByText(/Unsaved destination/)).toBeVisible()
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: {
          status: "ready",
          removed: true,
          overview: "botLeft",
          gatewayConfirmed: true,
        },
      })
    )
  )
  await expect(
    page.getByRole("button", { name: "Save moderation" })
  ).toBeDisabled()
  await expect(page.getByText(/Unsaved destination/)).toHaveCount(0)
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("directory-fixture", {
        detail: { status: "ready", overview: "ready" },
      })
    )
  )
  await expect(destination).toContainText("Select a channel")
})

for (const away of [true, false]) {
  test(`moderation clears revoked drafts ${away ? "while on Twitch" : "on a forbidden revisit"}`, async ({
    page,
  }) => {
    await page.goto(
      "/dashboard/333333333333333333/moderation?community&navigation&workspaceGate&overview=ready"
    )
    const destination = page.getByRole("combobox", {
      name: /Moderation log destination/,
    })
    await destination.click()
    await page.getByRole("option", { name: /mod-log/ }).click()
    await page.getByRole("button", { name: "Twitch", exact: true }).click()
    await expect(page).toHaveURL(/\/twitch$/)
    const warns = () =>
      page.evaluate(
        () => !dispatchEvent(new Event("beforeunload", { cancelable: true }))
      )
    const update = (status: string, removed = true) =>
      page.evaluate(
        (detail) =>
          dispatchEvent(new CustomEvent("directory-fixture", { detail })),
        { status, removed, overview: removed ? "forbidden" : "ready" }
      )
    for (const status of ["pending", "expired", "unavailable"]) {
      await update(status)
      expect(await warns()).toBe(true)
    }
    for (const evidence of [{ partial: true }, { expired: true }]) {
      await page.evaluate(
        (detail) =>
          dispatchEvent(new CustomEvent("directory-fixture", { detail })),
        { status: "ready", removed: true, ...evidence }
      )
      expect(await warns()).toBe(true)
    }
    await update("unavailable")
    if (!away) {
      await page.goBack()
      await expect(
        page.getByText("Verification unavailable", { exact: true })
      ).toBeVisible()
      expect(await warns()).toBe(true)
      for (const evidence of [{ partial: true }, { expired: true }]) {
        await page.evaluate(
          (detail) =>
            dispatchEvent(new CustomEvent("directory-fixture", { detail })),
          { status: "ready", removed: true, overview: "forbidden", ...evidence }
        )
        await expect(
          page.getByText("Access not available", { exact: true })
        ).toBeVisible()
        await expect(destination).toHaveCount(0)
        expect(await warns()).toBe(true)
      }
    }
    await update("ready")
    await expect.poll(warns).toBe(false)
    if (!away)
      await expect(
        page.getByText("Access not available", { exact: true })
      ).toBeVisible()
    await update("ready", false)
    if (away) await page.goBack()
    await expect(destination).toContainText("Select a channel")
    await expect(page.getByText(/Unsaved destination/)).toHaveCount(0)
  })
}
