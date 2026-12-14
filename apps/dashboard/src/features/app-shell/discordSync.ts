import { createContext, useContext } from "react"
export type DashboardDiscordSyncStatus = "idle" | "syncing" | "ready" | "error"

export const DiscordSyncContext =
  createContext<DashboardDiscordSyncStatus>("idle")

export function useDiscordSyncPending() {
  const status = useContext(DiscordSyncContext)
  return status === "idle" || status === "syncing"
}
