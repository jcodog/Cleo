"use client"

import {
  createContext,
  useEffect,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react"

type Drafts = Record<string, string | undefined>

export const ModerationDrafts = createContext<
  [Drafts, Dispatch<SetStateAction<Drafts>>] | null
>(null)

// Keep edits through client navigation without intercepting access redirects.
export function ModerationDraftProvider({
  children,
  activeGuildId,
  readyGuilds,
}: {
  children: ReactNode
  activeGuildId: string | null | undefined
  readyGuilds?: readonly { discordGuildId: string }[]
}) {
  const state = useState<Drafts>({})
  const [drafts, setDrafts] = state
  // The open workspace reconciles its directory and overview before clearing.
  if (readyGuilds) {
    const removed = Object.keys(drafts).filter(
      (id) =>
        drafts[id] !== undefined &&
        id !== activeGuildId &&
        !readyGuilds.some((guild) => guild.discordGuildId === id)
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
