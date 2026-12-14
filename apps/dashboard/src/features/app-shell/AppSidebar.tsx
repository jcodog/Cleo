"use client"
import { LinkedRolesDialog } from "@/features/community/LinkedRolesDialog"
import {
  Sidebar,
  useSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  SidebarSeparator,
} from "@workspace/ui/components/sidebar"

import { AppSidebarNav } from "@/features/app-shell/AppSidebarNav"
import { AppPlatformSelector } from "@/features/app-shell/AppPlatformSelector"
import { DiscordGuildSelect } from "@/features/app-shell/DiscordGuildSelect"
import type { AppShellNavSection } from "@/features/app-shell/types"
import Image from "next/image"

type AppSidebarProps = {
  navSections: AppShellNavSection[]
  footerNavSections: AppShellNavSection[]
  showDiscordGuildSelect?: boolean
  showPlatformSelector?: boolean
  showLinkedRoles?: boolean
}

export function AppSidebar({
  navSections,
  footerNavSections,
  showDiscordGuildSelect = true,
  showPlatformSelector = true,
  showLinkedRoles = true,
}: AppSidebarProps) {
  const { setOpenMobile } = useSidebar()
  const closeMenu = () => setOpenMobile(false)
  return (
    <Sidebar
      variant={showPlatformSelector ? "sidebar" : "inset"}
      collapsible="icon"
      className="select-none"
    >
      <SidebarHeader className="gap-2 p-3 group-data-[collapsible=icon]:p-2">
        <div className="flex items-center gap-2 rounded-lg px-1 py-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0">
          <div className="relative size-8 overflow-hidden rounded-full bg-primary/10">
            <Image
              src="/favicon-32x32.png"
              alt=""
              fill
              sizes="32px"
              className="object-cover"
              priority
            />
          </div>

          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate font-heading text-xl font-semibold">Cleo</p>
          </div>
        </div>

        {showPlatformSelector ? <AppPlatformSelector /> : null}
        {showDiscordGuildSelect ? <DiscordGuildSelect /> : null}
      </SidebarHeader>

      <SidebarSeparator className="mx-0" />

      <SidebarContent className="overscroll-contain">
        <AppSidebarNav onNavigate={closeMenu} navSections={navSections} />
      </SidebarContent>

      {showLinkedRoles || footerNavSections.length > 0 ? (
        <SidebarFooter>
          {showLinkedRoles ? <LinkedRolesDialog /> : null}
          <AppSidebarNav
            onNavigate={closeMenu}
            navSections={footerNavSections}
          />
        </SidebarFooter>
      ) : null}

      <SidebarRail className="group-data-[side=left]:right-0 ltr:translate-x-0 rtl:translate-x-0" />
    </Sidebar>
  )
}
