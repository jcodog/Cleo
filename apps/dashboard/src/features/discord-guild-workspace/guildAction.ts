import { createContext } from "react"
import { ConvexError } from "convex/values"
import { toast } from "@workspace/ui/components/sonner"

type GuildAction = <T>(request: () => Promise<T>) => Promise<T>

export const GuildActionContext = createContext<GuildAction>((request) =>
  request()
)

export function reportManagementLoss() {
  toast.error("You no longer have access to this server.", {
    description: "Choose another server to continue.",
    id: "server-access-changed",
  })
}

export function reportGuildError(error: unknown) {
  if (error instanceof ConvexError) {
    const data = error.data
    if (data?.code === "MANAGEMENT_LOST") return reportManagementLoss()
    if (data?.code === "UNAUTHORIZED")
      return toast.error("Sign in again to continue.")
    if (data?.code === "FORBIDDEN")
      return toast.error(
        "Cleo couldn't confirm your server permissions. Try again."
      )
    if (typeof data === "string") return toast.error(data)
    if (typeof data?.message === "string") return toast.error(data.message)
  }
  if (error instanceof Error && error.name === "AbortError") return
  toast.error(
    "Cleo couldn't confirm the change. Check the server before trying again."
  )
}
