import { SidebarInset, SidebarProvider } from "@workspace/ui/components/sidebar"
import { Toaster } from "@workspace/ui/components/sonner"

import { AppSidebar } from "@/features/app-shell/AppSidebar"
import { AppTopbar } from "@/features/app-shell/AppTopbar"
import type { AppShellProps } from "@/features/app-shell/types"

export function AppShell({
  children,
  navSections,
  footerNavSections,
  showDiscordGuildSelect,
  showPlatformSelector,
  staffEntry,
  showLinkedRoles = true,
}: AppShellProps) {
  return (
    <SidebarProvider>
      <Toaster />
      <AppSidebar
        navSections={navSections}
        footerNavSections={footerNavSections}
        showDiscordGuildSelect={showDiscordGuildSelect}
        showPlatformSelector={showPlatformSelector}
        showLinkedRoles={showLinkedRoles}
      />

      <SidebarInset className="min-h-0 min-w-0 overflow-clip">
        <div className="flex min-h-0 flex-1 flex-col">
          <AppTopbar staffEntry={staffEntry} />
          <section
            id="dashboard-page"
            className="flex min-h-0 flex-1 p-4 md:p-6"
          >
            {children}
          </section>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
