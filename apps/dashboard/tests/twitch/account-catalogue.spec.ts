import { test, expect } from "@playwright/test"

const fixture = "?community&navigation&accountUI"
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"))
})
for (const width of [1440, 375]) {
  test(`hosted purchaser billing and connections remain independent of guild navigation at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(`/billing/subscriptions${fixture}`)
    await expect(
      page.getByRole("heading", { name: "Subscriptions" })
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Piano Club" })
    ).toBeVisible()
    await expect(page.getByText(/Cleo Server Premium · £4.99/)).toBeVisible()
    await expect(page.getByRole("combobox", { name: /server/i })).toHaveCount(0)
    await expect(page.getByText(/Additional seats · £2.00/)).toBeVisible()
    if (width < 768) {
      await page.getByRole("button", { name: "Toggle Sidebar" }).click()
    }
    await expect(
      page.getByRole("link", { name: "Payment Methods" })
    ).toHaveAttribute("href", "/billing")
    await expect(page.getByRole("link", { name: "Invoices" })).toHaveAttribute(
      "href",
      "/billing/invoices"
    )
    await expect(
      page.getByRole("button", { name: "Select Discord guild" })
    ).toHaveCount(0)
    if (width < 768) await page.keyboard.press("Escape")
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true)
    await page.screenshot({
      path: info.outputPath(`account-billing-${width}.png`),
      fullPage: true,
    })
    await page.goto(`/account/connections${fixture}`)
    await expect(
      page.getByRole("heading", { name: "Connected accounts" })
    ).toBeVisible()
    await expect(page.getByText("Cleo tester", { exact: true })).toBeVisible()
    await expect(page.getByText("cleo_channel", { exact: true })).toBeVisible()
    await page
      .getByRole("button", { name: "Disconnect Twitch", exact: true })
      .click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toContainText("verified Discord sign-in will remain")
    await page.keyboard.press("Escape")
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText("cleo_channel", { exact: true })).toBeVisible()
    await page.screenshot({
      path: info.outputPath(`account-connections-${width}.png`),
      fullPage: true,
    })
    const dashboard = page.getByRole("link", { name: "Dashboard", exact: true })
    await expect(dashboard).toHaveAttribute("href", "/dashboard")
    await expect(
      page.getByRole("main").getByRole("button", { name: "Toggle Sidebar" })
    ).toBeVisible()
    await dashboard.focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/dashboard\/(?:\d+|servers)$/)
    await expect(dashboard).toHaveCount(0)
  })
  test(`staff product and price tables and confirmation work at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(`/staff/billing/products${fixture}`)
    await expect(
      page.getByRole("link", { name: "Dashboard", exact: true })
    ).toHaveAttribute("href", "/dashboard")
    await expect(
      page.getByRole("table", { name: "Stripe products" })
    ).toBeVisible()
    await page
      .getByRole("textbox", { name: "Search this page" })
      .fill("missing")
    await expect(
      page.getByText("No matching entries on this page.")
    ).toBeVisible()
    await page.getByRole("textbox", { name: "Search this page" }).fill("cleo")
    await expect(
      page.getByRole("link", { name: "Cleo Server Premium" })
    ).toBeVisible()
    await page.screenshot({
      path: info.outputPath(`staff-products-${width}.png`),
      fullPage: true,
    })
    await page.goto(`/staff/billing/products/prod_fixture${fixture}`)
    await expect(
      page.getByRole("table", { name: "Stripe prices" })
    ).toBeVisible()
    for (const name of ["Publish to Premium Guild", "Remove from sale"]) {
      await page.getByRole("button", { name }).click()
      const confirm = page.getByRole("dialog")
      await expect(confirm).toContainText("setPremiumSale")
      await confirm
        .getByLabel("Type CONFIRM SANDBOX CHANGE")
        .fill("CONFIRM SANDBOX CHANGE")
      await confirm.getByRole("button", { name: "Confirm change" }).click()
      await expect(confirm).toHaveCount(0)
    }
    await expect(
      page.getByRole("button", { name: "Publish to Premium Guild" })
    ).toBeVisible()
    await page.getByRole("button", { name: "Make default" }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toContainText(
      "does not publish a price to Premium Guild"
    )
    await expect(
      dialog.getByRole("button", { name: "Confirm change" })
    ).toBeDisabled()
    await dialog
      .getByLabel("Type CONFIRM SANDBOX CHANGE")
      .fill("CONFIRM SANDBOX CHANGE")
    await expect(
      dialog.getByRole("button", { name: "Confirm change" })
    ).toBeEnabled()
    await dialog.getByRole("button", { name: "Confirm change" }).click()
    await expect(dialog).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true)
    await page.screenshot({
      path: info.outputPath(`staff-prices-${width}.png`),
      fullPage: true,
    })
  })
  test(`Premium overview has trusted plan hierarchy and prevents duplicate purchase at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(
      `/dashboard/333333333333333333/premium?community&navigation`
    )
    await expect(
      page.getByRole("heading", { name: "Premium Guild" })
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Cleo Server Premium" })
    ).toBeVisible()
    await expect(page.getByText("£4.99 / month", { exact: true })).toBeVisible()
    await page.screenshot({
      path: info.outputPath(`premium-overview-${width}.png`),
      fullPage: true,
    })
    await page.goto(
      `/dashboard/333333333333333333/premium?community&navigation&premiumActive`
    )
    await expect(
      page.getByRole("button", { name: "Continue to checkout" })
    ).toBeDisabled()
    await expect(page.getByText(/This server is already covered/)).toBeVisible()
    await page.screenshot({
      path: info.outputPath(`premium-covered-${width}.png`),
      fullPage: true,
    })
  })
}
test("empty purchaser billing and restricted staff catalogue have intentional states", async ({
  page,
}) => {
  const buttonErrors: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("nativeButton"))
      buttonErrors.push(message.text())
  })
  await page.goto(`/billing/subscriptions${fixture}&emptyBilling`)
  await expect(
    page.getByRole("heading", { name: "No subscriptions yet" })
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Manage subscriptions" })
  ).toHaveCount(0)
  expect(buttonErrors).toEqual([])
  await page.goto(`/staff/billing/products${fixture}&nonStaff`)
  await expect(page.getByRole("alert")).toContainText("staff only")
  await expect(page.getByRole("table")).toHaveCount(0)
  await page.goto(`/staff/billing/products${fixture}&readOnly`)
  await expect(page.getByRole("table")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Review product change" })
  ).toHaveCount(0)
})

test("disconnect failure stays visible inside the confirmation dialog", async ({
  page,
}) => {
  await page.goto(`/account/connections${fixture}&failDisconnect`)
  await page
    .getByRole("button", { name: "Disconnect Twitch", exact: true })
    .click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: "Confirm disconnect" }).click()
  await expect(dialog.getByRole("alert")).toContainText("could not be updated")
  await expect(
    dialog.getByRole("button", { name: "Confirm disconnect" })
  ).toBeEnabled()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
})

test("connection actions cover Discord reauthorisation, refresh, and Linked Roles removal", async ({
  page,
}) => {
  await page.route("https://discord.com/oauth2/authorize?**", (route) =>
    route.fulfill({ status: 200, body: "Discord provider fixture" })
  )
  await page.goto(`/account/connections${fixture}&linkedRolesConnected`)
  await page.getByRole("button", { name: "Reauthorise Discord" }).click()
  await expect(page).toHaveURL(/discord\.com\/oauth2\/authorize/)
  await page.goto(`/account/connections${fixture}&linkedRolesConnected`)
  await page.getByRole("button", { name: "Refresh server access" }).click()
  await expect(page.getByText(/Server verification requested/)).toBeVisible()
  await page
    .getByRole("button", { name: "Disconnect Linked Roles consent" })
    .click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm disconnect" })
    .click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(
    page.getByRole("status").filter({ hasText: "Connection removed." })
  ).toBeVisible()
  await expect(page.getByText(/No active Linked Roles consent/)).toBeVisible()
})

test("Twitch aliases can disconnect and retry an unavailable backend projection", async ({
  page,
}) => {
  await page.goto(
    `/account/connections${fixture}&oauthTwitch&syncAccountsUnavailable`
  )
  await page
    .getByRole("button", { name: "Disconnect Twitch", exact: true })
    .click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: "Confirm disconnect" }).click()
  await expect(dialog.getByRole("alert")).toContainText("could not be updated")
  await expect(page.getByText("Connection removed.")).toHaveCount(0)
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click()
  await page.getByRole("button", { name: "Retry linked account sync" }).click()
  await expect(page.getByText("Connection removed.")).toBeVisible()
})
