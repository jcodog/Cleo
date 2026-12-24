"use client"

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react"

import { DiscordVerificationContext } from "@/features/app-shell/discordSync"
import { useExpired } from "@/features/app-shell/useExpired"

type Drafts = Record<string, string | undefined>

export const ModerationDrafts = createContext<
  [Drafts, Dispatch<SetStateAction<Drafts>>] | null
>(null)

// Keep edits through client navigation without intercepting access redirects.
export function ModerationDraftProvider({
  children,
  activeGuildId,
  readyDirectory,
}: {
  children: ReactNode
  activeGuildId: string | null | undefined
  readyDirectory?: {
    completeUntil?: number
    guilds: readonly { discordGuildId: string }[]
  }
}) {
  const { discordUserId } = useContext(DiscordVerificationContext)
  const [owner, setOwner] = useState(discordUserId)
  const [drafts, setDrafts] = useState<Drafts>({})
  if (owner !== discordUserId) {
    setOwner(discordUserId)
    if (owner !== "unlinked") setDrafts({})
  }
  const state = useMemo<[Drafts, Dispatch<SetStateAction<Drafts>>]>(
    () => [drafts, setDrafts],
    [drafts]
  )
  // The open workspace reconciles its directory and overview before clearing.
  const expired = useExpired(readyDirectory?.completeUntil)
  if (owner === discordUserId && readyDirectory?.completeUntil && !expired) {
    const removed = Object.keys(drafts).filter(
      (id) =>
        drafts[id] !== undefined &&
        id !== activeGuildId &&
        !readyDirectory.guilds.some((guild) => guild.discordGuildId === id)
    )
    if (removed.length) {
      const next = { ...drafts }
      for (const id of removed) delete next[id]
      setDrafts(next)
    }
  }
  const unsaved = Object.values(drafts).some((value) => value !== undefined)
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [unsaved])

  return <ModerationDrafts value={state}>{children}</ModerationDrafts>
}
