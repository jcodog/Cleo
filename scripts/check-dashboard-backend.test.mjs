import assert from "node:assert/strict"
import { test } from "node:test"
import {
  checkDashboardBackend,
  checkDashboardPreviewEnvironment,
  dashboardPreviewAppUrl,
} from "./check-dashboard-backend.mjs"

test("Vercel Preview accepts only the approved shared development endpoints and test credentials", () => {
  const env = {
    NEXT_PUBLIC_CONVEX_URL: "https://compassionate-goose-199.convex.cloud",
    NEXT_PUBLIC_CONVEX_SITE_URL: "https://compassionate-goose-199.convex.site",
    NEXT_PUBLIC_SITE_URL: "https://dev.cleoai.cloud",
    VERCEL_ENV: "preview",
    VERCEL_BRANCH_URL: "cleo-git-feature.vercel.app",
    VERCEL_URL: "cleo-abc123.vercel.app",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_fixture",
    CLERK_SECRET_KEY: "sk_test_fixture",
  }
  assert.doesNotThrow(() => checkDashboardPreviewEnvironment(env))
  for (const invalid of [
    { NEXT_PUBLIC_CONVEX_URL: "https://other.convex.cloud" },
    { NEXT_PUBLIC_CONVEX_SITE_URL: undefined },
    {
      VERCEL_ENV: "preview",
      VERCEL_BRANCH_URL: undefined,
      VERCEL_URL: undefined,
    },
    { NEXT_PUBLIC_APP_URL: "https://dev-app.cleoai.cloud/sign-in" },
    { NEXT_PUBLIC_SITE_URL: undefined },
    { NEXT_PUBLIC_SITE_URL: "https://dev.cleoai.cloud/sign-in" },
    { CLERK_SECRET_KEY: "sk_live_fixture" },
    { NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_fixture" },
  ])
    assert.throws(() =>
      checkDashboardPreviewEnvironment({ ...env, ...invalid })
    )
  assert.equal(
    dashboardPreviewAppUrl(env),
    "https://cleo-git-feature.vercel.app"
  )
  assert.equal(
    dashboardPreviewAppUrl({
      ...env,
      VERCEL_BRANCH_URL: undefined,
    }),
    "https://cleo-abc123.vercel.app"
  )
  assert.equal(
    dashboardPreviewAppUrl({
      ...env,
      NEXT_PUBLIC_APP_URL: "https://dev-app.cleoai.cloud",
    }),
    undefined
  )
  assert.equal(
    dashboardPreviewAppUrl({
      ...env,
      VERCEL_ENV: "production",
      NEXT_PUBLIC_APP_URL: undefined,
    }),
    undefined
  )
  assert.throws(
    () =>
      checkDashboardPreviewEnvironment({
        ...env,
        VERCEL_ENV: "production",
        NEXT_PUBLIC_APP_URL: undefined,
      }),
    /Production requires NEXT_PUBLIC_APP_URL/
  )
  assert.throws(
    () =>
      checkDashboardPreviewEnvironment({
        ...env,
        NEXT_PUBLIC_CONVEX_URL: "https://other.convex.cloud",
      }),
    /NEXT_PUBLIC_CONVEX_URL/
  )
  assert.doesNotThrow(() =>
    checkDashboardPreviewEnvironment({
      ...env,
      VERCEL_ENV: "production",
      NEXT_PUBLIC_APP_URL: "https://app.cleoai.cloud",
    })
  )
})

test("preview checks fail on missing backend functions rather than accepting a reachable deployment", async () => {
  await assert.rejects(
    checkDashboardBackend("https://dev.convex.cloud", async () =>
      Response.json({
        status: "error",
        errorMessage:
          "Could not find public function for 'accountBilling:overview'.",
      })
    ),
    /accountBilling:overview is missing/
  )
  const paths = []
  assert.equal(
    await checkDashboardBackend(
      "https://dev.convex.cloud",
      async (_url, init) => {
        const body = JSON.parse(init.body)
        paths.push(body.path)
        assert.equal(init.headers.Authorization, undefined)
        return Response.json({
          status: "error",
          errorMessage: "You must be signed in.",
        })
      }
    ),
    "dev.convex.cloud"
  )
  assert.deepEqual(paths, [
    "accountBilling:overview",
    "billingCatalogue:access",
    "billingPortalActions:profile",
    "premiumActions:offer",
  ])
  await assert.rejects(
    checkDashboardBackend("http://dev.convex.cloud"),
    /NEXT_PUBLIC_CONVEX_URL/
  )
  for (const url of [
    "https://dev.convex.cloud/wrong",
    "https://dev.convex.cloud?wrong",
    "https://dev.convex.cloud#wrong",
    "https://user:password@dev.convex.cloud",
    "https://dev.convex.cloud:8443",
  ])
    await assert.rejects(checkDashboardBackend(url), /NEXT_PUBLIC_CONVEX_URL/)
  await assert.rejects(
    checkDashboardBackend("https://dev.convex.cloud", async () =>
      Response.json({ status: "success" })
    ),
    /expected authentication guard/
  )
})
