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
    <SidebarProvider
      className={
        showPlatformSelector
          ? "[--ring:var(--primary)] dark:[--primary-foreground:var(--background)] dark:[--primary:var(--cleo-cyan)]"
          : undefined
      }
    >
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-background focus:p-3"
        href="#dashboard-page"
      >
        Skip to content
      </a>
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
            tabIndex={-1}
            className="flex min-h-0 min-w-0 flex-1 scroll-mt-16 p-4 md:p-6"
          >
            {children}
          </section>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
