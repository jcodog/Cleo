import { useSyncExternalStore } from "react"

/** Check the deadline on mount and render, and wake once if no query changes. */
export function useExpired(deadline?: number) {
  return useSyncExternalStore(
    (notify) => {
      if (!deadline || deadline <= Date.now()) return () => {}
      let timer: ReturnType<typeof setTimeout>
      function check() {
        const remaining = (deadline ?? 0) - Date.now()
        if (remaining <= 0) notify()
        else timer = setTimeout(check, remaining)
      }
      check()
      return () => clearTimeout(timer)
    },
    () => !!deadline && deadline <= Date.now(),
    () => true
  )
}
