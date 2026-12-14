import { useSyncExternalStore } from "react"

/** Check the deadline on mount and render, and wake once if no query changes. */
export function useExpired(deadline?: number) {
  return useSyncExternalStore(
    (notify) => {
      if (!deadline || deadline <= Date.now()) return () => {}
      const timer = setTimeout(notify, deadline - Date.now())
      return () => clearTimeout(timer)
    },
    () => !!deadline && deadline <= Date.now(),
    () => true
  )
}
