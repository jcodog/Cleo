"use client"

import type { JSX } from "react"
import { useAuth } from "@clerk/nextjs"
import { IconArrowRight } from "@tabler/icons-react"
import { buttonVariants } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import Link from "next/link"

type LandingAuthActionsProps = {
  placement: "footer" | "navigation" | "hero"
  origin: string
}

export function LandingAuthActions({
  placement,
  origin,
}: LandingAuthActionsProps): JSX.Element {
  const { isLoaded, isSignedIn } = useAuth()

  if (placement === "footer") {
    if (!isLoaded) {
      return <span aria-hidden className="invisible h-5 w-32 shrink-0" />
    }

    return (
      <Link
        className="inline-block min-w-32 rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        href={isSignedIn ? `${origin}/dashboard` : `${origin}/sign-in`}
      >
        {isSignedIn ? "Open dashboard" : "Sign in"}
      </Link>
    )
  }

  if (placement === "navigation") {
    if (!isLoaded) {
      return <span aria-hidden className="invisible h-8 w-40" />
    }

    if (isSignedIn) {
      return (
        <Link
          className={buttonVariants({ size: "sm" })}
          href={`${origin}/dashboard`}
        >
          Open dashboard
        </Link>
      )
    }

    return (
      <>
        <Link
          className={buttonVariants({ variant: "ghost", size: "sm" })}
          href={`${origin}/sign-in`}
        >
          Sign in
        </Link>
        <Link
          className={buttonVariants({ size: "sm" })}
          href={`${origin}/sign-up`}
        >
          Get started
        </Link>
      </>
    )
  }

  if (!isLoaded) {
    return <div aria-hidden className="invisible h-11 w-full max-w-sm" />
  }

  if (isSignedIn) {
    return (
      <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:gap-3">
        <Link
          className={cn(
            buttonVariants({ size: "lg" }),
            "h-11 min-w-0 flex-1 justify-center px-3 sm:min-w-44 sm:flex-none sm:px-4"
          )}
          href={`${origin}/dashboard`}
        >
          Open dashboard
          <IconArrowRight aria-hidden data-icon="inline-end" />
        </Link>
        <a
          className={cn(
            buttonVariants({ variant: "ghost", size: "lg" }),
            "h-11 shrink-0 justify-center px-3 sm:min-w-32 sm:px-4"
          )}
          href="#product"
        >
          Explore product
        </a>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:gap-3">
      <Link
        className={cn(
          buttonVariants({ size: "lg" }),
          "h-11 min-w-0 flex-1 justify-center px-3 sm:min-w-44 sm:flex-none sm:px-4"
        )}
        href={`${origin}/sign-up`}
      >
        Get started
        <IconArrowRight aria-hidden data-icon="inline-end" />
      </Link>
      <Link
        className={cn(
          buttonVariants({ variant: "ghost", size: "lg" }),
          "h-11 shrink-0 justify-center px-3 sm:min-w-28 sm:px-4"
        )}
        href={`${origin}/sign-in`}
      >
        Sign in
      </Link>
    </div>
  )
}
