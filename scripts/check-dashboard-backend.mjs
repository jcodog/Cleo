import { pathToFileURL } from "node:url"

const functions = [
  ["query", "accountBilling:overview", {}],
  ["query", "billingCatalogue:access", {}],
  ["action", "billingPortalActions:profile", {}],
  ["action", "premiumActions:offer", { discordGuildId: "000000000000000000" }],
]

/** Preview-only origin when the project has no Preview NEXT_PUBLIC_APP_URL. */
export function dashboardPreviewAppUrl(env) {
  if (env.VERCEL_ENV !== "preview" || env.NEXT_PUBLIC_APP_URL) return undefined
  const host = env.VERCEL_BRANCH_URL || env.VERCEL_URL
  if (typeof host !== "string" || host.length === 0) return undefined
  const hostname = host.replace(/^https:\/\//, "").replace(/\/$/, "")
  if (!hostname || /[/?#:@]/.test(hostname)) return undefined
  return `https://${hostname}`
}

export function checkDashboardPreviewEnvironment(env) {
  const missingConvex = []
  if (
    env.NEXT_PUBLIC_CONVEX_URL !==
    "https://compassionate-goose-199.convex.cloud"
  )
    missingConvex.push("NEXT_PUBLIC_CONVEX_URL")
  if (
    env.NEXT_PUBLIC_CONVEX_SITE_URL !==
    "https://compassionate-goose-199.convex.site"
  )
    missingConvex.push("NEXT_PUBLIC_CONVEX_SITE_URL")
  if (missingConvex.length > 0)
    throw new Error(
      `Vercel Preview requires the shared development ${missingConvex.join(" and ")}.`
    )
  const appUrl = env.NEXT_PUBLIC_APP_URL || dashboardPreviewAppUrl(env)
  if (env.VERCEL_ENV === "production" && !env.NEXT_PUBLIC_APP_URL)
    throw new Error("Production requires NEXT_PUBLIC_APP_URL.")
  if (!appUrl)
    throw new Error(
      "Vercel Preview requires NEXT_PUBLIC_APP_URL or VERCEL_BRANCH_URL."
    )
  const app = URL.parse(appUrl)
  if (app?.protocol !== "https:" || app.origin !== appUrl)
    throw new Error("NEXT_PUBLIC_APP_URL must be an HTTPS origin.")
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
