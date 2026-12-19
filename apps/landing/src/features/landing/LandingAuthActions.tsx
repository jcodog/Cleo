"use client"

import { useAuth } from "@clerk/nextjs"
import { IconArrowRight } from "@tabler/icons-react"
import { buttonVariants } from "@workspace/ui/components/button"
import Link from "next/link"

type LandingAuthActionsProps = {
  placement: "navigation" | "hero"
  origin: string
}

export function LandingAuthActions({
  placement,
  origin,
}: LandingAuthActionsProps) {
  const { isLoaded, isSignedIn } = useAuth()
  const navigation = placement === "navigation"

  if (!isLoaded) {
    return (
      <span
        aria-hidden
        className={
          navigation ? "invisible h-9 w-44" : "invisible block h-12 w-44"
        }
      />
    )
  }

  if (navigation) {
    return (
      <>
        <Link href={origin + (isSignedIn ? "/dashboard/servers" : "/sign-in")}>
          {isSignedIn ? "Servers" : "Sign in"}
        </Link>
        {!isSignedIn && (
          <Link
            className={buttonVariants({
              variant: "premium-outline",
              className: "signup",
            })}
            href={origin + "/sign-up"}
          >
            Get started
          </Link>
        )}
      </>
    )
  }

  return (
    <Link
      className={buttonVariants({
        variant: isSignedIn ? "default" : "premium",
        size: "lg",
      })}
      href={origin + (isSignedIn ? "/dashboard" : "/sign-up")}
    >
      {isSignedIn ? "Open dashboard" : "Get started"}
      <IconArrowRight aria-hidden data-icon="inline-end" />
    </Link>
  )
}
