import assert from "node:assert/strict"
import { test } from "node:test"

test("chapter gestures, focus and visibility follow the viewport", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const viewport = Object.assign(new EventTarget(), {
    innerHeight: 800,
    scrollY: 0,
    scrollTo({ top }: { top: number }) {
      move(top)
    },
    matchMedia: (query: string) => ({ matches: query.includes("min-width") }),
    setTimeout,
    clearTimeout,
  })
  function move(top: number) {
    viewport.scrollY = top
    viewport.dispatchEvent(new Event("scroll"))
  }
  const observed = new Set<EventTarget>()
  let intersect: (
    entries: { target: EventTarget; isIntersecting: boolean }[]
  ) => void
  class Observer {
    constructor(callback: typeof intersect) {
      intersect = callback
    }
    observe(target: EventTarget) {
      observed.add(target)
    }
    disconnect() {
      observed.clear()
    }
  }
  class Element extends EventTarget {
    attributes = new Set<string>()
    toggleAttribute(key: string, value: boolean) {
      if (value) this.attributes.add(key)
      else this.attributes.delete(key)
    }
  }
  const link = new Element()
  const footer = Object.assign(new Element(), {
    dataset: {} as { pill?: string },
    inert: false,
    contains: (node: Element) => node === link,
  })
  const panels = [0, 800, 1600].map((top) =>
    Object.assign(new Element(), {
      offsetHeight: 800,
      getBoundingClientRect: () => ({ top: top - viewport.scrollY }),
      querySelector: () => footer,
    })
  )
  const doc = {
    documentElement: viewport,
    activeElement: null as Element | null,
    querySelectorAll: () => panels,
    getElementById: () => panels[2],
  }
  let frame: FrameRequestCallback | undefined
  function finishAt(top: number) {
    assert.ok(frame)
    const step = frame
    frame = undefined
    step(performance.now() + 500)
    assert.equal(viewport.scrollY, top)
  }
  const globals = {
    document: doc,
    window: viewport,
    Node: Element,
    IntersectionObserver: Observer,
    requestAnimationFrame: (step: FrameRequestCallback) => {
      frame = step
      return 1
    },
    cancelAnimationFrame: () => {
      frame = undefined
    },
  }
  Object.assign(globalThis, globals)
  t.after(() => {
    for (const name of Object.keys(globals))
      Reflect.deleteProperty(globalThis, name)
  })
  let cleanup: () => void
  t.mock.module("react", {
    exports: {
      useEffect: (effect: () => () => void) => {
        cleanup = effect()
      },
    },
  })
  const { ChapterScroll } = await import("./ChapterScroll")
  ChapterScroll()
  const send = (type: string, props = {}) =>
    viewport.dispatchEvent(Object.assign(new Event(type), props))
  assert.equal(footer.dataset.pill, "closed")
  assert.ok(footer.inert)
  assert.deepEqual([...observed], [...panels.slice(1), footer])
  for (const target of observed) {
    for (const isIntersecting of [true, false]) {
      intersect!([{ target, isIntersecting }])
      assert.equal(
        (target as Element).attributes.has("data-in-view"),
        isIntersecting
      )
    }
  }

  send("wheel", { deltaY: 100 })
  move(100)
  t.mock.timers.tick(150)
  finishAt(0)
  send("wheel", { deltaY: 300 })
  move(300)
  assert.ok(frame)
  send("wheel", { deltaY: -150 })
  assert.equal(frame, undefined)
  move(150)
  t.mock.timers.tick(150)
  finishAt(0)
  send("touchmove")
  move(210)
  finishAt(800)

  for (const [position, target] of [
    [801, 800],
    [1100, 1600],
  ] as const) {
    send("pointerdown", { button: 0, pointerId: 1 })
    move(position)
    t.mock.timers.tick(500)
    assert.equal(frame, undefined)
    send("pointerup", { pointerId: 1 })
    finishAt(target)
  }
  assert.equal(footer.dataset.pill, "open")
  assert.equal(footer.inert, false)
  doc.activeElement = link
  move(1590)
  assert.equal(footer.dataset.pill, "open")
  assert.equal(footer.inert, false)
  doc.activeElement = null
  footer.dispatchEvent(
    Object.assign(new Event("focusout"), { relatedTarget: null })
  )
  assert.equal(footer.dataset.pill, "closed")
  assert.ok(footer.inert)
  cleanup!()
  assert.equal(footer.inert, false)
  assert.equal(footer.dataset.pill, undefined)
  assert.equal(observed.size, 0)
})
