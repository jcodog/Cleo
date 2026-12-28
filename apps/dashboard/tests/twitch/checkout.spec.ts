import { test, expect } from "@playwright/test"

const premium = "/dashboard/333333333333333333/premium?community"
test("a zero-cost redirect return never claims paid recognition", async ({
  page,
}) => {
  await page.goto(
    "/dashboard/333333333333333333/checkout?community&freeCheckout"
  )
  await expect(
    page.getByRole("heading", { name: "Checkout complete" })
  ).toBeVisible()
  await expect(
    page.getByText(/Free coverage does not grant paid Supporter recognition/)
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Payment confirmed" })
  ).toHaveCount(0)
})
test("a reloaded checkout resumes its saved consent and can be cancelled before changing it", async ({
  page,
}) => {
  await page.goto(`${premium}&pendingCheckout`)
  const consent = page.getByRole("switch", {
    name: "Announce support",
    exact: true,
  })
  await expect(consent).toBeChecked()
  await expect(consent).toBeDisabled()
  await page
    .getByRole("button", { name: "Resume checkout", exact: true })
    .click()
  await expect(page.getByText("Server announcement")).toBeVisible()
  await page
    .getByRole("button", { name: "Cancel checkout", exact: true })
    .click()
  await expect(
    page.getByRole("button", { name: "Continue to checkout" })
  ).toBeVisible()
  await expect(consent).toBeEnabled()
  await page.goto(`${premium}&pendingCheckout`)
  await page.getByRole("button", { name: "Cancel existing checkout" }).click()
  await expect(consent).toBeEnabled()
  await expect(
    page.getByRole("button", { name: "Continue to checkout" })
  ).toBeVisible()
})
for (const width of [1440, 375])
  test(`branded checkout displays the selected community, recurring terms and order at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(premium)
    await page.getByRole("button", { name: "Continue to checkout" }).click()
    const summary = page.getByRole("complementary", { name: "Order summary" })
    await expect(
      summary.getByText("Premium Guild", { exact: true })
    ).toBeVisible()
    await expect(
      summary.getByText("Cleo Server Premium", { exact: true })
    ).toBeVisible()
    await expect(summary.getByText("£4.99", { exact: true })).toBeVisible()
    await expect(
      page.getByText(/authorise recurring payments every month/)
    ).toBeVisible()
    await expect(page.getByText("Public recognition")).toHaveCount(0)
    await expect(page.getByText("or pay another way")).toHaveCount(0)
    await expect(summary.getByText("alice@example.com")).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true)
    await page.screenshot({
      path: info.outputPath(`premium-checkout-${width}.png`),
      fullPage: true,
    })
    await page.getByRole("button", { name: "Subscribe · £4.99" }).click()
    await expect(
      page.getByRole("heading", { name: "Payment confirmed" })
    ).toBeVisible()
    await expect(page.getByRole("status")).toContainText(
      "once Cleo verifies the subscription"
    )
    await expect(page.getByRole("button", { name: /Subscribe/ })).toHaveCount(0)
    await page.getByRole("button", { name: "Return to community" }).click()
    await expect(
      page.getByRole("button", { name: "Continue to checkout" })
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Payment confirmed" })
    ).toHaveCount(0)
  })

test("eligible wallet confirmation uses the same checkout confirmation and authenticated receipt", async ({
  page,
}) => {
  await page.goto(premium + "&wallet")
  await page.getByRole("button", { name: "Continue to checkout" }).click()
  await page.evaluate(() =>
    window.addEventListener("stripe-confirm-fixture", (event) => {
      if (event instanceof CustomEvent)
        document.body.dataset.confirm = JSON.stringify(event.detail)
    })
  )
  await page.getByRole("button", { name: "Pay with eligible wallet" }).click()
  await expect(
    page.getByRole("heading", { name: "Payment confirmed" })
  ).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute(
    "data-confirm",
    JSON.stringify({
      redirect: "if_required",
      expressCheckoutConfirmEvent: {},
    })
  )
})

for (const [query, message] of [
  ["denyPayment", "Your payment was declined"],
  ["interruptPayment", "Payment confirmation was interrupted"],
  ["expiredCheckout", "This checkout has expired"],
] as const)
  test(`checkout ${query} is recoverable and does not report success`, async ({
    page,
  }, info) => {
    await page.goto(`${premium}&${query}`)
    await page.getByRole("button", { name: "Continue to checkout" }).click()
    const subscribe = page.getByRole("button", { name: "Subscribe · £4.99" })
    if (query === "expiredCheckout") await expect(subscribe).toHaveCount(0)
    else await subscribe.click()
    await expect(page.getByRole("alert")).toContainText(message)
    await page
      .getByRole("region", { name: "Premium checkout" })
      .screenshot({ path: info.outputPath(query + ".png") })
    await expect(
      page.getByRole("heading", { name: "Payment confirmed" })
    ).toHaveCount(0)
    await page.getByRole("button", { name: "Cancel checkout" }).click()
    await expect(
      page.getByRole("button", { name: "Continue to checkout" })
    ).toBeVisible()
  })

test("interrupted confirmation can check the same session before retrying", async ({
  page,
}) => {
  await page.goto(premium + "&interruptPayment&openCheckout")
  await page.getByRole("button", { name: "Continue to checkout" }).click()
  await page.getByRole("button", { name: /Subscribe/ }).click()
  await page.getByRole("button", { name: "Check payment status" }).click()
  await expect(page.getByText(/Checkout has not completed/)).toBeVisible()
  await expect(page.getByRole("button", { name: /Subscribe/ })).toHaveCount(0)
})

test("uncertain cancellation keeps the checkout open and a completion race checks the receipt", async ({
  page,
}) => {
  await page.goto(`${premium}&cancelError`)
  await page.getByRole("button", { name: "Continue to checkout" }).click()
  await page.getByRole("button", { name: "Cancel checkout" }).click()
  await expect(page.getByRole("alert")).toContainText("could not cancel")
  await expect(
    page.getByRole("button", { name: "Continue to checkout" })
  ).toHaveCount(0)
  await page.goto(`${premium}&completeRace`)
  await page.getByRole("button", { name: "Continue to checkout" }).click()
  await page.getByRole("button", { name: "Cancel checkout" }).click()
  await expect(
    page.getByRole("heading", { name: "Payment confirmed" })
  ).toBeVisible()
})

test("Stripe form initialization failures offer reload and cancellation", async ({
  page,
}) => {
  await page.goto(`${premium}&formError`)
  await page.getByRole("button", { name: "Continue to checkout" }).click()
  await expect(page.getByRole("alert")).toHaveText("Payment form unavailable")
  await page.getByRole("button", { name: "Reload payment form" }).click()
  await page.getByRole("button", { name: "Cancel checkout" }).click()
  await expect(
    page.getByRole("button", { name: "Continue to checkout" })
  ).toBeVisible()
})

for (const [query, message] of [
  ["openCheckout", "Checkout has not completed"],
  ["asyncPayment", "Your payment is processing"],
  ["expiredCheckout", "No new payment can be made"],
  ["statusError", "We could not verify this checkout"],
] as const)
  test(`redirect return handles ${query} without granting access`, async ({
    page,
  }) => {
    await page.goto(`/dashboard/333333333333333333/checkout?community&${query}`)
    await expect(page.getByText(new RegExp(message))).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Payment confirmed" })
    ).toHaveCount(0)
    await expect(page.getByRole("link", { name: "My billing" })).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Return to community" })
    ).toHaveAttribute("href", "/dashboard/333333333333333333/premium")
    await page.getByRole("button", { name: "Refresh payment status" }).click()
    await expect(page.getByText(new RegExp(message))).toBeVisible()
  })

test("no publication blocks new sales but keeps a withdrawn checkout resumable", async ({
  page,
}) => {
  for (const flag of [
    "premiumActive",
    "checkoutDisabled",
    "cannotPurchase",
    "noOffer",
  ]) {
    await page.goto(premium + "&" + flag)
    await expect(
      page.getByRole("button", { name: "Continue to checkout" })
    ).toBeDisabled()
  }
  await expect(page.getByText(/No Premium subscriptions/)).toBeVisible()
  await page.goto(premium + "&pendingCheckout&noOffer")
  await page.getByRole("button", { name: "Resume checkout" }).click()
  await expect(page.getByText("£4.99", { exact: true })).toBeVisible()
})
for (const width of [375, 1440])
  test(`choose a published subscription at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 950 })
    await page.goto(
      premium + "&navigation&workspaceGate&overview=ready&multiOffer"
    )
    const start = page.getByRole("button", { name: "Continue to checkout" })
    await expect(start).toBeDisabled()
    await expect(
      page.getByRole("link", { name: "My billing", exact: true })
    ).toHaveCount(0)
    await expect(
      page.getByRole("heading", { name: "Cleo community", exact: true })
    ).toHaveCount(1)
    await expect(
      page.getByRole("heading", { name: "Premium coverage" })
    ).toBeVisible()
    const annual = page.getByRole("radio", { name: /49.90 GBP/ })
    await annual.press("Space")
    await expect(annual).toBeChecked()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true)
    await page.screenshot({
      path: info.outputPath("offers.png"),
      fullPage: true,
    })
    await start.click()
    await expect(page.getByText("Renews every year")).toBeVisible()
    await expect(page.getByText("£49.90 GBP", { exact: true })).toBeVisible()
    await expect(page.getByTestId("community-calls")).toContainText(
      '"priceId":"price_annual"'
    )
  })

test("keyboard checkout fills missing Stripe email and links to subscriptions", async ({
  page,
}) => {
  await page.goto(premium + "&missingEmail")
  await page.evaluate(() =>
    window.addEventListener("stripe-confirm-fixture", (event) => {
      if (event instanceof CustomEvent)
        document.body.dataset.email = event.detail.email
    })
  )
  const start = page.getByRole("button", { name: "Continue to checkout" })
  await expect(start).toBeEnabled()
  await start.press("Enter")
  await expect(
    page.getByRole("heading", { name: "Premium checkout" })
  ).toBeFocused()
  await page.getByRole("button", { name: /Subscribe/ }).press("Enter")
  await expect(
    page.getByRole("heading", { name: "Payment confirmed" })
  ).toBeFocused()
  await expect(page.locator("body")).toHaveAttribute(
    "data-email",
    "alice@example.com"
  )
  await expect(
    page.getByRole("link", { name: "View my subscriptions" })
  ).toHaveAttribute("href", "/billing/subscriptions")
})

test("loading Elements never offers confirmation", async ({ page }) => {
  await page.goto(premium + "&formLoading")
  await page.getByRole("button", { name: "Continue to checkout" }).click()
  await expect(page.getByRole("status")).toContainText(
    "Loading secure payment form"
  )
  await expect(page.getByRole("button", { name: /Subscribe/ })).toHaveCount(0)
})

test("withdrawing a chosen offer requires choosing the remaining price", async ({
  page,
}) => {
  await page.goto(premium + "&multiOffer")
  const start = page.getByRole("button", { name: "Continue to checkout" })
  await page.getByRole("radio", { name: /49.90 GBP/ }).check()
  await expect(start).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event("withdraw-annual")))
  const monthly = page.getByRole("radio", { name: /4.99 GBP/ })
  await expect(page.getByRole("radio")).toHaveCount(1)
  await expect(monthly).not.toBeChecked()
  await expect(start).toBeDisabled()
  await monthly.check()
  await expect(start).toBeEnabled()
})

for (const width of [1440, 375])
  for (const theme of ["dark", "light"]) {
    test(`checkout surfaces at ${width}px in ${theme}`, async ({
      page,
    }, info) => {
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      )
      await page.setViewportSize({ width, height: 1050 })
      const wallet = (width === 1440) === (theme === "dark")
      await page.goto(
        premium +
          "&navigation&workspaceGate&overview=ready&" +
          (wallet ? "wallet" : "noWallet")
      )
      await page.getByRole("button", { name: "Continue to checkout" }).click()
      await expect(page.locator("html")).toHaveClass(
        theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/
      )
      await expect(page.getByText("or pay another way")).toHaveCount(
        wallet ? 1 : 0
      )
      await expect(
        page.getByRole("button", { name: "Pay with eligible wallet" })
      ).toHaveCount(wallet ? 1 : 0)
      const pay = page.getByRole("button", { name: "Subscribe · £4.99" })
      await expect(pay).toBeEnabled()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        )
      ).toBe(true)
      await page.screenshot({
        path: info.outputPath("checkout.png"),
        animations: "disabled",
        fullPage: true,
      })
      await pay.click()
      await expect(
        page.getByRole("heading", { name: "Payment confirmed" })
      ).toBeFocused()
      await page.screenshot({
        path: info.outputPath("receipt.png"),
        animations: "disabled",
      })
    })
  }

test("failed Payment Element cannot submit and has reload and cancellation", async ({
  page,
}) => {
  await page.goto(premium + "&elementError")
  await page.getByRole("button", { name: "Continue to checkout" }).click()
  await expect(page.getByRole("alert")).toContainText(
    "payment form could not load"
  )
  await expect(page.getByRole("button", { name: /Subscribe/ })).toHaveCount(0)
  await page.getByRole("button", { name: "Reload payment form" }).click()
  await page.getByRole("button", { name: "Cancel checkout" }).click()
  await expect(
    page.getByRole("button", { name: "Continue to checkout" })
  ).toBeEnabled()
})

test("checkout uses the selected monthly price and resumes a withdrawn annual reservation", async ({
  page,
}) => {
  await page.goto(premium + "&multiOffer")
  await page.getByRole("radio", { name: /4.99 GBP/ }).check()
  await page.getByRole("button", { name: "Continue to checkout" }).click()
  await expect(page.getByText("Renews every month")).toBeVisible()
  await expect(page.getByTestId("community-calls")).toContainText(
    '"priceId":"price_premium"'
  )
  await page.goto(premium + "&pendingCheckout&pendingAnnual&noOffer")
  await page.getByRole("button", { name: "Resume checkout" }).click()
  await expect(page.getByText("£49.90 GBP", { exact: true })).toBeVisible()
  await expect(page.getByTestId("community-calls")).toContainText(
    '"priceId":"price_annual"'
  )
})
test("legacy reservations without a session or selection wait for expiry", async ({
  page,
}) => {
  await page.goto(premium + "&pendingCheckout&legacyWaiting")
  await expect(
    page.getByRole("button", { name: "Awaiting checkout expiry" })
  ).toBeDisabled()
  await expect(page.getByText(/can’t be resumed/)).toBeVisible()
  await expect(
    page.getByRole("button", { name: /Resume checkout|Cancel checkout/ })
  ).toHaveCount(0)
})
