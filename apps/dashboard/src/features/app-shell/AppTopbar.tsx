"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { UserButton, useClerk } from "@clerk/nextjs"
import {
  IconArrowLeft,
  IconCreditCard,
  IconHome,
  IconLogout,
  IconShieldLock,
} from "@tabler/icons-react"

import { SidebarTrigger } from "@workspace/ui/components/sidebar"
import { Separator } from "@workspace/ui/components/separator"
import { buttonVariants } from "@workspace/ui/components/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { ThemeToggle } from "@/components/ThemeToggle"
import { getAppShellAreaFromPathname } from "@/features/app-shell/routes"
import type { StaffTopbarEntry } from "@/features/app-shell/staffAccess"
import {
  getStaffUserButtonLink,
  type StaffUserButtonLink,
} from "@/features/app-shell/staffUserButton"

export function AppTopbar({
  staffEntry = null,
}: {
  staffEntry?: StaffTopbarEntry | null
}) {
  const pathname = usePathname()
  const area = getAppShellAreaFromPathname(pathname)
  const showDashboardReturn =
    area === "account" || area === "billing" || area === "staff"
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 sm:gap-3 sm:px-4">
      <SidebarTrigger />
      {showDashboardReturn ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Link
                href="/dashboard"
                prefetch={false}
                aria-label="Dashboard"
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "w-8 shrink-0 px-0 sm:w-auto sm:px-2.5",
                })}
              />
            }
          >
            <IconArrowLeft aria-hidden />
            <span className="hidden sm:inline">Dashboard</span>
          </TooltipTrigger>
          <TooltipContent side="bottom">Return to dashboard</TooltipContent>
        </Tooltip>
      ) : null}
      <Separator orientation="vertical" className="my-auto h-5" />

      <div className="min-w-0 flex-1">
        {pathname.startsWith("/dashboard") ? (
          <nav aria-label="Breadcrumb" className="text-sm">
            <Link
              href="/dashboard/servers"
              prefetch={false}
              aria-current={
                pathname === "/dashboard/servers" ? "page" : undefined
              }
              className="text-muted-foreground hover:text-foreground"
            >
              Servers
            </Link>
          </nav>
        ) : (
          <p className="truncate text-sm font-medium">
            {area === "account"
              ? "Account settings"
              : area === "billing"
                ? "Billing"
                : area === "staff"
                  ? "Staff"
                  : area === "twitch"
                    ? "Twitch"
                    : "Cleo"}
          </p>
        )}
      </div>

      <MountedUserButton staffEntry={staffEntry} pathname={pathname} />
      <ThemeToggle />
    </header>
  )
}

function MountedUserButton({
  staffEntry,
  pathname,
}: {
  staffEntry: StaffTopbarEntry | null
  pathname: string
}) {
  const [mounted, setMounted] = useState(false)
  const staffLink = getStaffUserButtonLink(staffEntry)

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      setMounted(true)
    })

    return () => {
      window.cancelAnimationFrame(frameId)
    }
  }, [])

  if (!mounted) {
    return <div aria-hidden="true" className="size-8 shrink-0 sm:w-28" />
  }

  return <StaffUserButton staffLink={staffLink} pathname={pathname} />
}

export function StaffUserButton({
  staffLink,
  pathname = "/dashboard",
}: {
  staffLink: StaffUserButtonLink | null
  pathname?: string
}) {
  const clerk = useClerk()
  const area = getAppShellAreaFromPathname(pathname)
  const hasDashboardNavigation =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/")
  const showDashboardLink =
    !hasDashboardNavigation &&
    area !== "account" &&
    area !== "billing" &&
    area !== "staff"

  const handleSignOut = () => {
    const signOut = () => clerk.signOut()
    const viewTransitionDocument = document as Document & {
      startViewTransition?: (update: () => Promise<void>) => void
    }

    if (viewTransitionDocument.startViewTransition) {
      viewTransitionDocument.startViewTransition(signOut)
      return
    }

    void signOut()
  }

  return (
    <UserButton
      userProfileMode="navigation"
      userProfileUrl="/account"
      appearance={{
        elements: {
          userButtonPopoverActionButton__signOut: { display: "none" },
          userButtonOuterIdentifier: "hidden sm:block",
        },
      }}
      showName
    >
      <UserButton.MenuItems>
        {showDashboardLink ? (
          <UserButton.Link
            href="/dashboard"
            label="Back to dashboard"
            labelIcon={<IconHome aria-hidden size={16} />}
          />
        ) : null}
        {area !== "billing" && area !== "account" ? (
          <UserButton.Link
            href="/billing"
            label="Billing"
            labelIcon={<IconCreditCard aria-hidden size={16} />}
          />
        ) : null}
        {staffLink ? (
          <UserButton.Link
            href={staffLink.href}
            label={staffLink.label}
            labelIcon={<IconShieldLock aria-hidden size={16} />}
          />
        ) : null}
        <UserButton.Action label="manageAccount" />
        <UserButton.Action
          label="Sign out"
          labelIcon={<IconLogout aria-hidden size={16} />}
          onClick={handleSignOut}
        />
      </UserButton.MenuItems>
    </UserButton>
  )
}
