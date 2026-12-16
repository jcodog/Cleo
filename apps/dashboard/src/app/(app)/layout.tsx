import type { Metadata } from "next"
import { api } from "@workspace/backend/convex/_generated/api.js"
import { preloadQuery, preloadedQueryResult } from "convex/nextjs"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { DashboardShellClient } from "@/features/app-shell"
import { OnboardingGuard } from "@/features/onboarding/OnboardingGuard"
import { getConvexAuthToken } from "@/lib/convex-auth"
import type { Preloaded } from "convex/react"
import { SessionRecovery } from "@/features/auth/SessionRecovery"
import { isRejectedConvexSession } from "@/features/auth/rejectedConvexSession"
import {
  applicationEntryPath,
  onboardingPath,
} from "@/features/auth/applicationEntry"

export const metadata: Metadata = {
  title: {
    default: "Dashboard",
    template: "%s | Cleo",
  },
  robots: {
    index: false,
    follow: false,
    noarchive: true,
  },
}

const AppLayout = async ({
  children,
}: Readonly<{ children: React.ReactNode }>) => {
  let preloads: [
    Preloaded<typeof api.queries.dashboard.account.onboarding.get>,
    Preloaded<typeof api.queries.dashboard.staff.access.get>,
  ]
  try {
    const token = await getConvexAuthToken()
    preloads = await Promise.all([
      preloadQuery(api.queries.dashboard.account.onboarding.get, {}, { token }),
      preloadQuery(api.queries.dashboard.staff.access.get, {}, { token }),
    ])
  } catch (error) {
    if (!isRejectedConvexSession(error)) throw error
    return (
      <SessionRecovery
        returnTo={(await headers()).get("x-cleo-return-path") ?? "/dashboard"}
      />
    )
  }
  const [preloadedOnboarding, preloadedStaffAccess] = preloads
  if (
    applicationEntryPath(preloadedQueryResult(preloadedOnboarding)) ===
    "/onboarding"
  ) {
    redirect(onboardingPath((await headers()).get("x-cleo-return-path")))
  }
  return (
    <OnboardingGuard preloadedOnboarding={preloadedOnboarding}>
      <DashboardShellClient preloadedStaffAccess={preloadedStaffAccess}>
        {children}
      </DashboardShellClient>
    </OnboardingGuard>
  )
}

export default AppLayout
