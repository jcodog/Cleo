import type { AppShellArea } from "@/features/app-shell/routes"

export type StaffToolAccess =
  | {
      status: "forbidden" | "disabled" | "ready"
    }
  | undefined

export type StaffTopbarEntry = {
  href: string
}

export function canShowStaffTools(access: StaffToolAccess): boolean {
  return access?.status === "ready"
}

export function getStaffTopbarEntry(
  area: AppShellArea,
  access: StaffToolAccess
): StaffTopbarEntry | null {
  if (area === "staff" || !canShowStaffTools(access)) {
    return null
  }

  return {
    href: "/staff",
  }
}
