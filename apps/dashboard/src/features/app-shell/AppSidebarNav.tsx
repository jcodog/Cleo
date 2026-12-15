"use client"
import Link from "next/link"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@workspace/ui/components/sidebar"

import type { AppShellNavSection } from "@/features/app-shell/types"

type AppSidebarNavProps = {
  onNavigate?: () => void
  navSections: AppShellNavSection[]
}

export function AppSidebarNav({ navSections, onNavigate }: AppSidebarNavProps) {
  return (
    <>
      {navSections.map((section, sectionIndex) => {
        const sectionKey = `${section.title ?? "main"}-${sectionIndex}`

        return (
          <SidebarGroup
            key={sectionKey}
            className="p-3 group-data-[collapsible=icon]:p-2"
          >
            {section.title ? (
              <SidebarGroupLabel>{section.title}</SidebarGroupLabel>
            ) : null}

            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {section.items.map((item, itemIndex) => {
                  const Icon = item.icon
                  const itemKey = `${sectionKey}-${item.title}-${item.href}-${itemIndex}`

                  return (
                    <SidebarMenuItem key={itemKey}>
                      <SidebarMenuButton
                        render={
                          item.disabled ? undefined : (
                            <Link
                              href={item.href}
                              prefetch={false}
                              aria-current={item.isActive ? "page" : undefined}
                              onClick={onNavigate}
                            />
                          )
                        }
                        className={
                          item.disabled
                            ? "cursor-not-allowed opacity-45 hover:bg-transparent hover:text-sidebar-foreground"
                            : undefined
                        }
                        isActive={item.isActive}
                        tooltip={item.disabled ? undefined : item.title}
                        disabled={item.disabled}
                      >
                        {Icon ? <Icon aria-hidden /> : null}
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )
      })}
    </>
  )
}
