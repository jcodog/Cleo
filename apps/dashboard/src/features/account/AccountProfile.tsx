"use client"

import { UserProfile, useAuth } from "@clerk/nextjs"
import { IconPlug } from "@tabler/icons-react"
import { AccountConnections } from "./AccountConnections"
import { BackendBoundary } from "@/features/app-shell/BackendBoundary"
import { Skeleton } from "@workspace/ui/components/skeleton"

/** Clerk owns credentials, verification, session controls and security subroutes. */
export function AccountProfile() {
  const { userId, sessionId } = useAuth()
  return (
    <section
      className="mx-auto w-full max-w-5xl min-w-0"
      aria-label="Account settings"
    >
      <UserProfile
        routing="path"
        path="/account"
        fallback={
          <div
            aria-busy="true"
            aria-label="Account settings"
            className="flex gap-6"
          >
            <Skeleton className="hidden h-64 w-48 shrink-0 md:block" />
            <div className="min-w-0 flex-1 space-y-5 py-4">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          </div>
        }
        appearance={{
          elements: {
            rootBox: "w-full min-w-0",
            cardBox: "w-full max-w-full min-w-0 shadow-none",
            card: "w-full min-w-0 bg-transparent shadow-none",
          },
        }}
      >
        <UserProfile.Page label="account" />
        <UserProfile.Page label="security" />
        <UserProfile.Page
          label="Connected accounts"
          url="connections"
          labelIcon={<IconPlug aria-hidden size={16} />}
        >
          <BackendBoundary
            key={`${userId}:${sessionId}:connections`}
            feature="Connections"
          >
            <AccountConnections />
          </BackendBoundary>
        </UserProfile.Page>
      </UserProfile>
    </section>
  )
}
