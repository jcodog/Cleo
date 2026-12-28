import { pathToFileURL } from "node:url"

const functions = [
  ["query", "accountBilling:overview", {}],
  ["query", "billingCatalogue:access", {}],
  ["action", "billingPortalActions:profile", {}],
  [
    "query",
    "premiumPurchases:view",
    { discordGuildId: "000000000000000000", includeOffers: true },
  ],
]

export function checkDashboardPreviewEnvironment(env) {
  if (
    env.NEXT_PUBLIC_CONVEX_URL !==
      "https://compassionate-goose-199.convex.cloud" ||
    env.NEXT_PUBLIC_CONVEX_SITE_URL !==
      "https://compassionate-goose-199.convex.site" ||
    env.NEXT_PUBLIC_APP_URL !== "https://dev-app.cleoai.cloud"
  )
    throw new Error(
      "Vercel Preview requires the shared development NEXT_PUBLIC_CONVEX_URL, NEXT_PUBLIC_CONVEX_SITE_URL, and NEXT_PUBLIC_APP_URL."
    )
  const landing = URL.parse(env.NEXT_PUBLIC_SITE_URL ?? "")
  if (
    landing?.protocol !== "https:" ||
    landing.origin !== env.NEXT_PUBLIC_SITE_URL
  )
    throw new Error(
      "Vercel Preview requires an HTTPS landing origin in NEXT_PUBLIC_SITE_URL."
    )
  if (
    !env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_") ||
    !env.CLERK_SECRET_KEY?.startsWith("sk_test_") ||
    (env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY &&
      !env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.startsWith("pk_test_"))
  )
    throw new Error(
      "Vercel Preview requires development Clerk and test Stripe credentials."
    )
}

/** Unauthenticated probes must reach the auth guard, never create financial objects. */
export async function checkDashboardBackend(url, request = fetch) {
  const deployment = new URL(url)
  if (
    deployment.protocol !== "https:" ||
    !/^[a-z0-9-]+\.convex\.cloud$/.test(deployment.hostname) ||
    deployment.origin !== url ||
    deployment.username ||
    deployment.password ||
    deployment.port
  )
    throw new Error(
      "NEXT_PUBLIC_CONVEX_URL must identify the intended hosted Convex deployment."
    )
  for (const [kind, name, args] of functions) {
    const response = await request(`${deployment.origin}/api/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: name, args, format: "json" }),
      signal: AbortSignal.timeout(15000),
    })
    const result = await response.json()
    if (/Could not find public function/.test(result.errorMessage ?? ""))
      throw new Error(
        `${name} is missing on ${deployment.hostname}. Sync the matching backend revision before building this preview.`
      )
    if (
      result.status !== "error" ||
      !/signed in|Unauthenticated|not authenticated/i.test(
        result.errorMessage ?? ""
      )
    )
      throw new Error(
        `${name} did not return the expected authentication guard on ${deployment.hostname}. Inspect the deployment logs.`
      )
  }
  return deployment.hostname
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href &&
  (process.env.VERCEL_ENV === "preview" || process.argv.includes("--check"))
) {
  try {
    if (process.env.VERCEL_ENV === "preview")
      checkDashboardPreviewEnvironment(process.env)
    const host = await checkDashboardBackend(process.env.NEXT_PUBLIC_CONVEX_URL)
    console.log(
      `Dashboard backend functions verified on ${host}; authenticated and Stripe acceptance checks are still required.`
    )
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Dashboard backend check failed."
    )
    process.exitCode = 1
  }
}
