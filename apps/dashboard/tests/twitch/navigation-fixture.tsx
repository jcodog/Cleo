import React, { useSyncExternalStore } from "react"

const subscribe = (callback: () => void) => {
  window.addEventListener("popstate", callback)
  return () => window.removeEventListener("popstate", callback)
}
export function usePathname() {
  return useSyncExternalStore(subscribe, () => location.pathname)
}
export function useSelectedLayoutSegment() {
  return usePathname().split("/")[3] ?? null
}
export function useRouter() {
  return {
    refresh() {
      window.dispatchEvent(new Event("router-refresh-fixture"))
    },
    replace(href: string) {
      history.replaceState({}, "", href)
      window.dispatchEvent(new PopStateEvent("popstate"))
    },
    push(href: string) {
      history.pushState({}, "", href)
      window.dispatchEvent(new PopStateEvent("popstate"))
    },
  }
}
export default function Link({
  href,
  prefetch: _prefetch,
  children,
  onClick,
  ...props
}: React.ComponentProps<"a"> & { href: string; prefetch?: boolean }) {
  const router = useRouter()
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) {
          event.preventDefault()
          router.push(href)
        }
      }}
    >
      {children}
    </a>
  )
}
