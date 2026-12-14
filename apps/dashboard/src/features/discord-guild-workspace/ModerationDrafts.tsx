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
export function ModerationDraftProvider({ children }: { children: ReactNode }) {
  const state = useState<Drafts>({})
  const unsaved = Object.values(state[0]).some((value) => value !== undefined)
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [unsaved])

  return <ModerationDrafts value={state}>{children}</ModerationDrafts>
}
