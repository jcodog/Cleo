import { test, expect, type Page } from "@playwright/test"

const fixture = "?community&navigation&accountUI"

function defaultDialog(page: Page) {
  return page.getByRole("dialog", { name: "Change default payment method?" })
}
async function confirmDefault(page: Page) {
  await defaultDialog(page)
    .getByRole("button", { name: "Set as default" })
    .click()
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"))
})

test("the inset clips its corners while billing scrolls under the sticky header", async ({
  page,
}) => {
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 400 })
    await page.goto(`/billing${fixture}`)
    const inset = page.getByRole("main")
    const header = inset.locator("header").filter({
      has: page.getByRole("button", { name: "Toggle color theme" }),
    })
    await expect(inset).toHaveCSS("overflow", "clip")
    if (width === 1440)
      await expect(inset).not.toHaveCSS("border-top-left-radius", "0px")
    await expect(
      page.getByRole("img", { name: /visa card ending 4242/ })
    ).toBeVisible()
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight)
    )
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0)
    await expect.poll(async () => (await header.boundingBox())?.y).toBe(0)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width)
  }
})

test("billing loading states expose quiet status text until the Stripe forms are ready", async ({
  page,
}) => {
  await page.goto(`/billing${fixture}&holdBillingProfile&holdStripe`)
  const walletStatus = page
    .getByRole("status")
    .getByText("Loading payment methods…", { exact: true })
  await expect(walletStatus).toHaveClass("sr-only")
  await page.evaluate(() =>
    window.dispatchEvent(new Event("resolve-billing-profile"))
  )
  await page.getByRole("button", { name: "Add payment method" }).click()
  await expect(walletStatus).toHaveCount(0)
  const payment = page.getByRole("dialog", { name: "Add payment method" })
  await expect(
    payment
      .getByRole("status")
      .getByText("Loading payment form…", { exact: true })
  ).toHaveClass("sr-only")
  await page.evaluate(() => window.dispatchEvent(new Event("resolve-stripe")))
  await expect(payment.getByLabel("Stripe payment collection")).toBeVisible()
  await expect(payment.getByRole("status")).toHaveCount(0)

  await page.goto(`/billing${fixture}&holdStripe`)
  await page.getByRole("button", { name: "Edit", exact: true }).click()
  const details = page.getByRole("dialog", { name: "Billing details" })
  await expect(
    details
      .getByRole("status")
      .getByText("Loading billing details form…", { exact: true })
  ).toHaveClass("sr-only")
  await page.evaluate(() => window.dispatchEvent(new Event("resolve-stripe")))
  await expect(
    details.getByLabel("Stripe billing address collection")
  ).toBeVisible()
  await expect(details.getByRole("status")).toHaveCount(0)
})

test("subscription management supplies its own return path to the billing portal", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.addEventListener("billing-portal-fixture", (event) => {
      if (event instanceof CustomEvent)
        console.debug("billing-portal-fixture", JSON.stringify(event.detail))
    })
  })
  await page.route("https://billing.stripe.com/session/fixture", (route) =>
    route.fulfill({ body: "Stripe portal fixture" })
  )
  await page.goto(`/billing/subscriptions${fixture}`)
  const returnOrigin = new URL(page.url()).origin
  const request = page.waitForEvent("console", {
    predicate: (message) =>
      message.text().startsWith("billing-portal-fixture "),
  })
  await page.getByRole("button", { name: "Manage subscriptions" }).click()
  expect(
    JSON.parse((await request).text().replace("billing-portal-fixture ", ""))
  ).toEqual({ returnOrigin, returnPath: "/billing/subscriptions" })
  await expect(page).toHaveURL("https://billing.stripe.com/session/fixture")
})

test("incomplete method lists block setup and hand off to the Stripe portal", async ({
  page,
}) => {
  const portal = "https://billing.stripe.com/session/fixture"
  await page.route(portal, (route) =>
    route.fulfill({ body: "Stripe portal fixture" })
  )
  await page.goto(`/billing/payment-details${fixture}&moreMethods`)
  await expect(
    page.getByText(/Manage your full payment method list/)
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Add payment method" })
  ).toHaveCount(0)
  await page.getByRole("button", { name: "Manage saved methods" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "View all methods in Stripe" })
    .click()
  await expect(page).toHaveURL(portal)
  await expect(page.getByText("Stripe portal fixture")).toBeVisible()
})

for (const width of [1440, 834, 375]) {
  test(`billing portal shows masked default method, details and invoices at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 })
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    await page.goto(`/billing${fixture}`)
    await expect(
      page.getByRole("heading", { name: "Payment methods" })
    ).toBeVisible()
    await expect(
      page.getByRole("img", { name: /visa card ending 4242.*Default/ })
    ).toBeVisible()
    await expect(
      page.getByText("billing@example.com", { exact: true })
    ).toBeVisible()
    await expect(page.getByText("1 Test Street", { exact: true })).toBeVisible()
    await expect(
      page.getByRole("table", { name: "Billing invoices" })
    ).toHaveCount(0)
    await expect(page.getByText("Billing connection details")).toHaveCount(0)
    await expect(
      page.getByRole("img", { name: /mastercard card ending 4444/ })
    ).toBeVisible()
    if (width === 834) {
      await page.getByRole("button", { name: "Toggle color theme" }).click()
      await expect(page.locator("html")).not.toHaveClass(/\bdark\b/)
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true)
    await page.screenshot({
      path: info.outputPath(`billing-portal-${width}.png`),
      fullPage: true,
    })
    expect(errors).toEqual([])
    await page.getByRole("button", { name: "Manage saved methods" }).click()
    const dialog = page.getByRole("dialog", { name: "Saved payment methods" })
    await expect(dialog).toContainText("mastercard card •••• 4444")
    await dialog.getByRole("button", { name: "Make default" }).click()
    await confirmDefault(page)
    await expect(dialog.getByRole("status")).toContainText(
      "Default payment method updated"
    )
    await page.keyboard.press("Escape")
    await expect(
      page.getByRole("img", { name: /mastercard card ending 4444.*Default/ })
    ).toBeVisible()
    await page.getByRole("button", { name: "Manage saved methods" }).click()
    await dialog
      .getByRole("button", { name: "Remove", exact: true })
      .first()
      .click()
    await expect(
      dialog.getByRole("button", { name: "Continue in Stripe" })
    ).toBeEnabled()
    await expect(
      dialog.getByText(/protect|subscription defaults/)
    ).toBeVisible()
    await expect(
      dialog.getByRole("button", { name: "Confirm removal" })
    ).toHaveCount(0)
    await page.route("https://billing.stripe.com/session/fixture", (route) =>
      route.fulfill({ body: "Stripe portal fixture" })
    )
    await dialog.getByRole("button", { name: "Continue in Stripe" }).click()
    await expect(page).toHaveURL("https://billing.stripe.com/session/fixture")
    await page.goto(`/billing/invoices${fixture}`)
    await expect(
      page.getByRole("table", { name: "Billing invoices" })
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Download invoice CLEO-001" })
    ).toHaveAttribute("href", "https://pay.stripe.com/invoice/fixture/pdf")
    await expect(
      page.getByRole("img", { name: /visa card ending/ })
    ).toHaveCount(0)
    await page.screenshot({
      path: info.outputPath(`billing-invoices-${width}.png`),
      fullPage: true,
    })
  })
}

test("Elements saves a method without granting subscriptions and handles cancellation", async ({
  page,
}, info) => {
  await page.goto(`/billing/payment-details${fixture}&emptyBilling`)
  const add = page.getByRole("button", {
    name: "Add payment method",
    exact: true,
  })
  await add.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Add payment method" })
  await expect(dialog.getByLabel("Stripe payment collection")).toBeVisible()
  await page.screenshot({ path: info.outputPath("add-payment-method.png") })
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(add).toBeFocused()
  await expect(page.getByText("No payment method saved")).toBeVisible()
  await page
    .getByRole("button", { name: "Add payment method", exact: true })
    .click()
  await dialog.getByRole("button", { name: "Save payment method" }).click()
  await expect(
    page.getByRole("img", { name: /visa card ending 1111/ })
  ).toBeVisible()
  await expect(page.getByRole("img", { name: /Default/ })).toHaveCount(0)
  await page.getByRole("button", { name: "Manage saved methods" }).click()
  await expect(
    page.getByRole("dialog", { name: "Saved payment methods" })
  ).toContainText("visa card •••• 1111")
  await page.keyboard.press("Escape")
  await expect(
    page.getByRole("heading", { name: "No subscriptions yet" })
  ).toHaveCount(0)
})

test("declined setup and method changes stay recoverable inside their dialogs", async ({
  page,
}) => {
  await page.goto(
    `/billing/payment-details${fixture}&denySetup&failMethodChange`
  )
  await page
    .getByRole("button", { name: "Add payment method", exact: true })
    .click()
  const setup = page.getByRole("dialog", { name: "Add payment method" })
  await setup.getByRole("button", { name: "Save payment method" }).click()
  await expect(setup.getByRole("alert")).toContainText(
    "could not be authorised"
  )
  await expect(
    setup.getByRole("button", { name: "Save payment method" })
  ).toBeEnabled()
  await setup.getByRole("button", { name: "Cancel", exact: true }).click()
  await page.getByRole("button", { name: "Manage saved methods" }).click()
  const methods = page.getByRole("dialog", { name: "Saved payment methods" })
  await methods.getByRole("button", { name: "Make default" }).click()
  await expect(defaultDialog(page)).toContainText("4444")
  await confirmDefault(page)
  await expect(methods.getByRole("status")).toContainText(
    "could not be updated"
  )
  await expect(
    methods.getByRole("button", { name: "Make default" })
  ).toBeEnabled()
})

test("async return strips its secret and checks server status without granting Premium", async ({
  page,
}) => {
  await page.goto(
    `/billing/payment-details${fixture}&emptyBilling&setupProcessing&setup_intent=seti_fixture&setup_intent_client_secret=never-retain-this&redirect_status=succeeded`
  )
  await expect(
    page.getByText("Your bank is still confirming the payment method.", {
      exact: true,
    })
  ).toBeVisible()
  expect(page.url()).not.toContain("setup_intent_client_secret")
  expect(page.url()).not.toContain("redirect_status")
  await page.getByRole("button", { name: "Check payment setup status" }).click()
  await expect(page.getByRole("img", { name: /card ending/ })).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: "No subscriptions yet" })
  ).toHaveCount(0)
})

test("Stripe failure preserves verified subscription history and retry controls", async ({
  page,
}) => {
  await page.goto(`/billing/payment-details${fixture}&failBillingProfile`)
  await expect(page.getByRole("alert")).toContainText(
    "Payment details could not be loaded from Stripe"
  )
  await expect(
    page.getByRole("button", { name: "Retry payment details" })
  ).toBeVisible()
  await page.goto(`/billing/subscriptions${fixture}&failBillingProfile`)
  await expect(page.getByRole("heading", { name: "Piano Club" })).toBeVisible()
  await expect(page.getByText("No payment method saved")).toHaveCount(0)
})

test("invoices recover after a failed profile request", async ({ page }) => {
  await page.goto(`/billing/invoices${fixture}&failBillingProfile`)
  await expect(
    page.getByText("Invoices could not be loaded. Please try again.")
  ).toBeVisible()
  await page.evaluate(() => {
    const url = new URL(location.href)
    url.searchParams.delete("failBillingProfile")
    history.replaceState(null, "", url)
  })
  await page.getByRole("button", { name: "Retry invoices" }).click()
  await expect(
    page.getByRole("table", { name: "Billing invoices" })
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Retry invoices" })
  ).toHaveCount(0)
})

test("a failed refresh clears stale payment details before retry", async ({
  page,
}) => {
  await page.goto(
    `/billing/payment-details${fixture}&holdDefault&failBillingRefresh`
  )
  await page.evaluate(() =>
    window.addEventListener("default-request", () =>
      window.dispatchEvent(new Event("confirm-default"))
    )
  )
  await page.getByRole("button", { name: "Manage saved methods" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Make default" })
    .click()
  await confirmDefault(page)
  await expect(page.getByRole("alert")).toContainText(
    "Payment details could not be loaded"
  )
  await expect(page.getByRole("img", { name: /card ending/ })).toHaveCount(0)
  await page.getByRole("button", { name: "Retry payment details" }).click()
  await expect(
    page.getByRole("dialog", { name: "Saved payment methods" })
  ).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(
    page.getByRole("img", { name: /mastercard card ending 4444.*Default/ })
  ).toBeVisible()
})

test("billing identity is edited through Stripe Address Element without changing subscriptions", async ({
  page,
}) => {
  await page.goto(`/billing/payment-details${fixture}`)
  await page.getByRole("button", { name: "Edit", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Billing details" })
  await expect(
    dialog.getByLabel("Stripe billing address collection")
  ).toBeVisible()
  await dialog
    .getByRole("textbox", { name: "Billing email" })
    .fill("updated@example.com")
  await dialog.getByRole("button", { name: "Save billing details" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(
    page.getByText("updated@example.com", { exact: true })
  ).toBeVisible()
  await expect(page.getByText("Test Billing", { exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Piano Club" })).toHaveCount(0)
})

test("SDK unavailability leaves an accessible cancellable form rather than an indefinite disabled form", async ({
  page,
}) => {
  await page.goto(`/billing/payment-details${fixture}&stripeUnavailable`)
  await page.getByRole("button", { name: "Edit", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Billing details" })
  await expect(dialog.getByRole("alert")).toContainText(
    "Secure address collection is unavailable"
  )
  await dialog.getByRole("button", { name: "Close", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: "Payment methods" })
  ).toBeVisible()
})

test("wallet keeps the confirmed order during a single keyboard default update", async ({
  page,
}) => {
  await page.goto("/billing" + fixture + "&holdDefault")
  await page.evaluate(() =>
    window.addEventListener("default-request", () => {
      document.body.dataset.count = String(
        Number(document.body.dataset.count ?? 0) + 1
      )
    })
  )
  const wallet = page.getByRole("region", { name: "Saved payment methods" })
  const card = wallet.getByRole("button", { name: /Set mastercard/ })
  await expect(card).toBeVisible()
  await page.screenshot({ path: test.info().outputPath("wallet-rest.png") })
  await card.hover()
  await expect(card.getByRole("img")).toHaveCSS("opacity", "1")
  await page.screenshot({
    animations: "disabled",
    path: test.info().outputPath("wallet-revealed.png"),
  })
  await card.press("Enter")
  await expect(defaultDialog(page)).toContainText("4444")
  await defaultDialog(page)
    .getByRole("button", { name: "Set as default" })
    .press("Enter")
  await expect(card).toHaveAttribute("aria-busy", "true")
  await page.keyboard.press("Enter")
  await expect(wallet.getByRole("listitem").first()).toContainText("4242")
  await expect(page.locator("body")).toHaveAttribute("data-count", "1")
  await page.evaluate(() => window.dispatchEvent(new Event("confirm-default")))
  await expect(wallet.getByRole("listitem").first()).toContainText("4444")
  await page.getByRole("button", { name: "Manage saved methods" }).click()
  await page
    .getByRole("button", { name: "Nickname", exact: true })
    .first()
    .click()
  const input = page.getByLabel(/Nickname for visa/)
  await input.fill("4242")
  const save = page.getByRole("button", { name: "Save nickname" })
  await expect(save).toBeDisabled()
  await input.fill("Travel")
  await save.click()
  await expect(page.getByText("Nickname saved.")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(
    wallet.locator(".payment-edge").getByText("Travel")
  ).toBeVisible()
})
test("wallet preserves default after failure and supports long lists without a default", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/billing" + fixture + "&failMethodChange")
  await page.getByRole("button", { name: /Set mastercard/ }).click()
  await confirmDefault(page)
  await expect(page.getByText(/could not be updated/)).toBeVisible()
  await expect(
    page.getByRole("img", { name: /visa card ending 4242.*Default/ })
  ).toBeVisible()
  await page.goto("/billing" + fixture + "&manyMethods")
  await expect(
    page.getByRole("listitem").filter({ has: page.getByRole("img") })
  ).toHaveCount(5)
  await expect(
    page.getByRole("button", { name: "Add payment method" })
  ).toHaveCount(0)
  await page.getByRole("button", { name: "Manage saved methods" }).click()
  const dialog = page.getByRole("dialog", { name: "Saved payment methods" })
  await expect(dialog).toContainText("Bank account")
  await dialog
    .getByText(/visa card.*1115/)
    .locator("../..")
    .getByRole("button", { name: "Make default" })
    .click()
  await confirmDefault(page)
  await expect(dialog).toContainText("Default payment method updated")
  await page.keyboard.press("Escape")
  await expect(page.getByRole("img", { name: /1115.*Default/ })).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true)
})

test("preview expands in place without changing card order or click identity", async ({
  page,
}, info) => {
  await page.goto("/billing" + fixture + "&fiveCards&holdDefault")
  await page.evaluate(() => {
    document.body.dataset.count = "0"
    window.addEventListener("default-request", () => {
      document.body.dataset.count = String(
        Number(document.body.dataset.count) + 1
      )
    })
  })
  const stack = page
    .getByRole("region", { name: "Saved payment methods" })
    .getByRole("list")
  const front = stack.locator(".payment-face")
  const edges = stack.locator(".payment-edge")
  const dialog = defaultDialog(page)
  const ids = ["4242", "4444", "1110", "1111", "1112"]
  await expect(front).toContainText("4242")
  await expect(
    page.getByRole("button", { name: "Add payment method" })
  ).toHaveCount(0)
  await expect(page.getByText(/up to 5 cards/)).toBeVisible()
  await page.screenshot({ path: info.outputPath("five-rest.png") })
  const buttons = stack.getByRole("button")
  const bounds = (await stack.boundingBox())!
  const width = (await front.boundingBox())!.width
  const edge = (bounds.width - width) / 4
  async function checkFan(active: number) {
    await expect(front).toContainText(ids[active]!)
    await expect(edges).toHaveCount(4)
    await expect(buttons).toContainText(ids)
    await expect
      .poll(async () => {
        const boxes = await buttons.evaluateAll((rows) =>
          rows.map((row) => {
            const { x, y, width, height } = row.getBoundingClientRect()
            return {
              x,
              y,
              width,
              hit: row.contains(
                document.elementFromPoint(x + width / 2, y + height / 2)
              ),
            }
          })
        )
        return boxes.every(
          (box, k) =>
            box.hit &&
            Math.abs(
              box.x - bounds.x - k * edge - (k > active ? width - edge : 0)
            ) < 1 &&
            Math.abs(box.width - (k === active ? width : edge)) < 1 &&
            Math.abs(box.y - bounds.y + (active > 0 && k === active ? 6 : 0)) <
              1
        )
      })
      .toBe(true)
  }
  await checkFan(0)
  const y = bounds.y + bounds.height / 2
  const middle = bounds.x + width + 1.5 * edge
  const last = bounds.x + width + 3.5 * edge
  await page.mouse.move(last, bounds.y + bounds.height - 3)
  await checkFan(4)
  await page.mouse.down()
  await page.mouse.up()
  await expect(dialog).toContainText("1112", { timeout: 1500 })
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await page.mouse.move(0, 0)
  await checkFan(0)
  await page.mouse.move(middle, y)
  await checkFan(2)
  await page.mouse.move(middle - 2, y)
  await checkFan(2)
  await page.screenshot({ path: info.outputPath("five-middle.png") })
  await page.mouse.move(last, y)
  await checkFan(4)
  await page.screenshot({ path: info.outputPath("five-last.png") })
  await page.mouse.move(10, 10)
  await checkFan(0)
  await page.mouse.move(last, y)
  await checkFan(4)
  await page.mouse.move(bounds.x + 1.5 * edge, y)
  await checkFan(1)
  await page.mouse.move(bounds.x + width + 2.5 * edge, y)
  await checkFan(3)
  await page.mouse.move(last, y)
  await checkFan(4)
  await page.mouse.move(bounds.x + 4 * edge + width / 2, y, { steps: 8 })
  await checkFan(4)
  await page.mouse.down()
  await page.mouse.up()
  await expect(dialog).toContainText("Personal")
  await expect(dialog).toContainText("1112")
  await page.screenshot({
    path: info.outputPath("five-confirm.png"),
    animations: "disabled",
  })
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await expect(front).toContainText("4242")
  const studio = stack.getByRole("button", {
    name: /Set visa card ending 1111/,
  })
  await studio.press("Tab")
  await page.keyboard.press("Shift+Tab")
  await expect(studio).toBeFocused()
  await expect(front).toContainText("1111")
  await page.keyboard.press("Enter")
  await expect(dialog).toContainText("Studio")
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(front).toContainText("4242")
  await expect(page.locator("body")).toHaveAttribute("data-count", "0")
  await page.mouse.move(last, y)
  await expect(front).toContainText("1112")
  await checkFan(4)
  await buttons.nth(4).click()
  await expect(dialog).toContainText("1112")
  await confirmDefault(page)
  await expect(page.locator("body")).toHaveAttribute("data-count", "1")
  await expect(front).toContainText("4242")
  await page.mouse.move(last, y)
  await page.evaluate(() => window.dispatchEvent(new Event("confirm-default")))
  await expect(front).toContainText("1112")
  await expect(front).toContainText("Default")
  await expect(edges).toHaveCount(4)
  await expect(page.locator("body")).toHaveAttribute("data-count", "1")
})
test("a saved nickname cannot be edited again with stale profile data", async ({
  page,
}) => {
  await page.goto(
    "/billing" +
      fixture +
      "&setupRace&setup_intent=seti_previous&holdNicknameRefresh"
  )
  await page.getByRole("button", { name: "Manage saved methods" }).click()
  const edit = page
    .getByRole("button", { name: "Nickname", exact: true })
    .first()
  await edit.click()
  const input = page.getByLabel(/Nickname for visa/)
  await input.fill("Personal")
  const save = page.getByRole("button", { name: "Save nickname" })
  await save.click()
  await page.evaluate(() =>
    window.dispatchEvent(new Event("resolve-previous-setup"))
  )
  await expect(
    page.getByRole("dialog").getByText("Previous", { exact: false })
  ).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("confirm-rename")))
  await expect(page.getByText("Nickname saved.")).toBeVisible()
  await expect(edit).toBeDisabled()
  await page.evaluate(() => window.dispatchEvent(new Event("refresh-nickname")))
  await edit.click()
  await expect(input).toHaveValue("Personal")
  await expect(save).toBeDisabled()
})

test("verification dates identify ledger fallback only", async ({ page }) => {
  for (const flag of [
    "missingPeriod",
    "missingSubscription",
    "failBillingProfile",
    "",
  ]) {
    await page.goto("/billing/subscriptions" + fixture + "&" + flag)
    await expect(
      page.getByRole("heading", { name: "Piano Club" })
    ).toBeVisible()
    if (!flag)
      await expect(page.getByText(/Cleo Server Premium/).first()).toBeVisible()
    await expect(page.getByText("Last verified")).toHaveCount(flag ? 1 : 0)
  }
})

test.describe("touch wallet", () => {
  test.use({
    hasTouch: true,
    viewport: { width: 375, height: 900 },
    reducedMotion: "reduce",
  })
  test("a compact method has a visible action and accepts a single tap", async ({
    page,
  }, info) => {
    await page.goto("/billing" + fixture + "&fiveCards")
    const card = page.getByRole("button", { name: /Set mastercard/ })
    const action = card.locator(".payment-edge").getByText("Set as default")
    await expect(action).toBeInViewport()
    await page.screenshot({ path: info.outputPath("mobile-rest.png") })
    const stack = page.locator(".payment-stack")
    const cards = stack.getByRole("button")
    const cardHeight = (await cards.first().boundingBox())!.height
    const edgeHeight = (await card.boundingBox())!.height
    const top = (await stack.boundingBox())!.y
    await card.press("Tab")
    await expect(stack.locator(".payment-face")).toContainText("1110")
    for (let i = 0; i < 5; i++) {
      const box = (await stack.locator("li").nth(i).boundingBox())!
      if (i === 2) {
        const hit = (await cards.nth(i).boundingBox())!
        expect(hit.height).toBeCloseTo(cardHeight + 6, 0)
      }
      expect(box.y).toBeCloseTo(
        top +
          i * edgeHeight +
          (i > 2 ? cardHeight - edgeHeight : 0) -
          (i === 2 ? 6 : 0),
        0
      )
      expect(box.height).toBeCloseTo(i === 2 ? cardHeight : edgeHeight, 0)
    }
    await page.screenshot({ path: info.outputPath("mobile-middle.png") })
    await page.keyboard.press("Escape")
    await action.tap()
    await expect(defaultDialog(page)).toContainText("4444")
    await page.screenshot({
      path: info.outputPath("mobile-confirm.png"),
      animations: "disabled",
    })
    await defaultDialog(page)
      .getByRole("button", { name: "Set as default" })
      .tap()
    await expect(page.getByRole("img", { name: /4444.*Default/ })).toBeVisible()
  })
})

test("one saved method leaves room to add another", async ({ page }) => {
  await page.goto("/billing" + fixture + "&oneMethod")
  await expect(page.getByRole("img", { name: /4242.*Default/ })).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Add payment method" })
  ).toBeEnabled()
})
