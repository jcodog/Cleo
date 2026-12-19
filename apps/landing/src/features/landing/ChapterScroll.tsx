"use client"

import { useEffect } from "react"

export function ChapterScroll() {
  useEffect(() => {
    const panels = Array.from(
      document.querySelectorAll<HTMLElement>("#main > *")
    )
    const twitch = document.getElementById("twitch")
    const footer = document.querySelector<HTMLElement>("#main + footer")
    if (!twitch || !footer) return

    const desktop = window.matchMedia(
      "(min-width: 741px) and (min-height: 621px)"
    )
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    let current = 0
    let armed = false
    let thumbPointer: number | null = null
    let frame = 0
    let direction = 0
    let returnTimer = 0

    function arm(event: WheelEvent | TouchEvent) {
      if (thumbPointer !== null) return
      if (frame && "deltaY" in event && direction * event.deltaY < 0) {
        disarm()
        // Wait for the reverse tick to move the viewport before choosing a target.
        armed = true
        return
      }
      if (frame) return
      armed = true
      // A trailing wheel tick may not produce another scroll event.
      onScroll()
    }
    function disarm() {
      armed = false
      thumbPointer = null
      window.clearTimeout(returnTimer)
      cancelAnimationFrame(frame)
      frame = 0
    }

    // Native smooth scroll can be cancelled by the next wheel tick. Advance
    // only when the gesture hasn't already moved farther than the animation.
    function handoff(delta: number) {
      armed = false
      direction = Math.sign(delta)
      const start = window.scrollY
      const began = performance.now()
      const step = (now: number) => {
        const progress = reduced.matches
          ? 1
          : Math.min(1, Math.max(0, now - began) / 460)
        const top = start + delta * progress ** 2 * (3 - 2 * progress)
        if ((top - window.scrollY) * delta > 0) {
          window.scrollTo({ top, behavior: "instant" })
        }
        frame = progress < 1 ? requestAnimationFrame(step) : 0
      }
      frame = requestAnimationFrame(step)
    }

    const updatePill = (focused: EventTarget | null) => {
      const fits =
        desktop.matches && twitch.offsetHeight <= window.innerHeight + 1
      const active =
        twitch.getBoundingClientRect().top <= 0.5 ||
        (focused instanceof Node && footer.contains(focused))
      const state = !fits ? "flow" : active ? "open" : "closed"
      if (footer.dataset.pill !== state) {
        footer.toggleAttribute(
          "data-exiting",
          footer.dataset.pill === "open" && state === "closed"
        )
        footer.inert = state === "closed"
        footer.dataset.pill = state
      }
    }

    const update = (released = false) => {
      updatePill(document.activeElement)
      const available = window.innerHeight + 1
      window.clearTimeout(returnTimer)
      if (!desktop.matches || reduced.matches) return
      const offset = (panel: HTMLElement) => panel.getBoundingClientRect().top
      // A wheel tick can cross an anchor without landing exactly on it.
      const aligned = panels.findIndex((panel) => Math.abs(offset(panel)) < 2)
      if (aligned >= 0) current = aligned
      else {
        const below = panels.findIndex((panel) => offset(panel) > 0)
        current =
          below < 0
            ? panels.length - 1
            : Math.max(below - 1, Math.min(current, below))
      }
      if (frame) return

      const panel = panels[current]
      if (!panel || (!armed && !released)) return
      const start = offset(panel)
      // Zen can emit a subpixel first frame before the wheel movement arrives.
      if (Math.abs(start) < 0.5) return
      const next = panels[current + (start < 0 ? 1 : -1)]
      if (
        !next ||
        panel.offsetHeight > available ||
        next.offsetHeight > available
      )
        return

      const progress = Math.abs(start / (offset(next) - start))
      if (progress > 0.25 && progress < 1) {
        handoff(offset(next))
      } else if (released) {
        handoff(start)
      } else if (progress <= 0.25) {
        // Wheel ticks can each fire scrollend. Only the return waits for a pause.
        returnTimer = window.setTimeout(() => {
          if (armed && !reduced.matches) handoff(offset(panel))
        }, 150)
      }
    }

    const onScroll = () => update()
    // Zen targets the root for native scrollbar input and fires scrollend
    // between thumb movements, even while the button is still held.
    function onPointerDown(event: PointerEvent) {
      disarm()
      if (event.button === 0 && event.target === document.documentElement) {
        thumbPointer = event.pointerId
      }
    }
    function onPointerUp(event: PointerEvent) {
      if (event.pointerId !== thumbPointer) return
      thumbPointer = null
      update(true)
    }

    const controller = new AbortController()
    const options = { signal: controller.signal, passive: true }
    footer.addEventListener(
      "focusout",
      (event) => updatePill(event.relatedTarget),
      options
    )
    window.addEventListener("wheel", arm, options)
    window.addEventListener("touchmove", arm, options)
    window.addEventListener("keydown", disarm, options)
    window.addEventListener("click", disarm, options)
    window.addEventListener("scroll", onScroll, options)
    window.addEventListener("resize", disarm, options)
    window.addEventListener("resize", onScroll, options)
    window.addEventListener("pointerdown", onPointerDown, options)
    window.addEventListener("pointerup", onPointerUp, options)
    window.addEventListener("pointercancel", disarm, options)
    // Keep phone content in normal flow, including browsers without view timelines.
    const visibility = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        entry.target.toggleAttribute("data-in-view", entry.isIntersecting)
      }
    })
    for (const panel of panels.slice(1)) visibility.observe(panel)
    visibility.observe(footer)
    onScroll()
    return () => {
      visibility.disconnect()
      disarm()
      controller.abort()
      footer.inert = false
      delete footer.dataset.pill
      footer.toggleAttribute("data-exiting", false)
    }
  }, [])
  return null
}
