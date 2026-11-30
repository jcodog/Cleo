import type { StaffTopbarEntry } from "@/features/app-shell/staffAccess"

export type StaffUserButtonLink = {
  href: string
  label: "Staff Dashboard"
}

export function getStaffUserButtonLink(
  staffEntry: StaffTopbarEntry | null
): StaffUserButtonLink | null {
  if (!staffEntry) {
    return null
  }

  return {
    href: staffEntry.href,
    label: "Staff Dashboard",
  }
}
