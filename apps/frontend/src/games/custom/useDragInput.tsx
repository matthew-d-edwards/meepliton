// Dragging and gestures on pieces (section 21.3), with pointer events so a finger works as well as a mouse.
// All live tracking is kept in refs: pointer events arrive faster than React re-renders. A tap is never touched:
// the browser's own click still picks the piece, and a drag only starts after the pointer has moved 6 px.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { HTMLAttributes, PointerEvent as ReactPointerEvent } from 'react'
import styles from './styles.module.css'
import type { GestureKind } from './inputs'

/** Movement before a press becomes a drag (px). */
export const DRAG_START_PX = 6
/** A finger must rest this long before a drag can begin, so an ordinary swipe still scrolls the page or the hand (ms). */
export const TOUCH_HOLD_MS = 280
/** Movement during that wait that means "this is a scroll" (px). */
const SCROLL_PX = 10
export const LONG_PRESS_MS = 500
export const NOT_DROPPED = 'Not dropped. Drop it on a highlighted place, or choose it and then the place.'

export type DragBind = Pick<HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onDoubleClick' | 'onDragStart'> & { 'data-drag': 'true' }

export interface DragInputDeps {
  /** Keys that can be picked up now (empty when drags are off, for instance while a question is open). */
  sources: ReadonlySet<string>
  dropsFor: (source: string) => ReadonlySet<string>
  gestures: ReadonlyMap<string, ReadonlySet<GestureKind>>
  onDrop: (source: string, target: string) => void
  /** Returns whether something answered the gesture. */
  onGesture: (key: string, kind: GestureKind) => boolean
  label: (key: string) => string
  announce: (text: string) => void
}

export interface DragState { source: string; targets: ReadonlySet<string> }

interface Track {
  key: string
  pointerId: number
  x0: number
  y0: number
  x: number
  y: number
  touch: boolean
  /** Touch only: held still long enough that moving now drags instead of scrolling. */
  ready: boolean
  active: boolean
  longPressed: boolean
  hold: number | null
  press: number | null
}

const NO_TARGETS: ReadonlySet<string> = new Set()

export function useDragInput(deps: DragInputDeps) {
  const d = useRef(deps)
  d.current = deps
  const track = useRef<Track | null>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const swallowClick = useRef(false)

  const clearTimers = (t: Track) => {
    if (t.hold !== null) window.clearTimeout(t.hold)
    if (t.press !== null) window.clearTimeout(t.press)
    t.hold = null
    t.press = null
  }

  const stop = useCallback(() => {
    const t = track.current
    if (t) clearTimers(t)
    track.current = null
    setDrag(null)
  }, [])

  const swallowNextClick = useCallback(() => {
    swallowClick.current = true
    window.setTimeout(() => { swallowClick.current = false }, 120)
  }, [])

  const place = (x: number, y: number) => {
    const g = ghost.current
    if (g) g.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 14)}px)`
  }

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const t = track.current
      if (!t || e.pointerId !== t.pointerId) return
      t.x = e.clientX
      t.y = e.clientY
      const dist = Math.hypot(t.x - t.x0, t.y - t.y0)
      if (!t.active) {
        if (t.touch && !t.ready) {
          if (dist > SCROLL_PX) stop() // the finger moved before the hold: this is a scroll, leave it alone
          return
        }
        if (t.press !== null && dist > DRAG_START_PX) { window.clearTimeout(t.press); t.press = null }
        if (dist < DRAG_START_PX || !d.current.sources.has(t.key)) return
        t.active = true
        const targets = d.current.dropsFor(t.key)
        setDrag({ source: t.key, targets })
        d.current.announce(`Dragging ${d.current.label(t.key)}. ${targets.size === 0 ? 'Nowhere to drop it.' : 'Drop it on a highlighted place.'} Press Escape to cancel.`)
      }
      place(t.x, t.y)
    }
    const up = (e: PointerEvent) => {
      const t = track.current
      if (!t || e.pointerId !== t.pointerId) return
      if (t.active) {
        swallowNextClick()
        const source = t.key
        const targets = d.current.dropsFor(source)
        // The nearest place under the pointer that this piece may go to (a card on the pile counts as the pile).
        let under: string | null = null
        let outer: string | null = null
        for (let n: Element | null = document.elementFromPoint(e.clientX, e.clientY); n && under === null; n = n.parentElement) {
          const k = n.getAttribute('data-drop')
          if (k !== null && targets.has(k)) under = k
          outer = k ?? outer
        }
        stop()
        // Somewhere it may not go is still passed on: the table says why.
        const at = under ?? outer
        if (at !== null) d.current.onDrop(source, at)
        else d.current.announce(NOT_DROPPED)
        return
      }
      if (t.longPressed) swallowNextClick()
      stop()
    }
    const cancel = (e: PointerEvent) => {
      const t = track.current
      if (!t || e.pointerId !== t.pointerId) return
      if (t.active) d.current.announce('Drag cancelled.')
      stop()
    }
    const keydown = (e: KeyboardEvent) => {
      const t = track.current
      if (e.key === 'Escape' && t && t.active) { e.stopPropagation(); swallowNextClick(); stop(); d.current.announce('Drag cancelled.') }
    }
    // While a drag is under way (or a finger is held ready to drag) the page must not scroll. Registered once and non-passive.
    const touchmove = (e: TouchEvent) => {
      const t = track.current
      if (t && t.touch && (t.active || t.ready) && e.cancelable) e.preventDefault()
    }
    const menu = (e: Event) => { if (track.current?.touch) e.preventDefault() }
    const click = (e: MouseEvent) => {
      if (!swallowClick.current) return
      swallowClick.current = false
      e.stopPropagation()
      e.preventDefault()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', keydown, true)
    window.addEventListener('touchmove', touchmove, { passive: false })
    window.addEventListener('contextmenu', menu)
    window.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', keydown, true)
      window.removeEventListener('touchmove', touchmove)
      window.removeEventListener('contextmenu', menu)
      window.removeEventListener('click', click, true)
    }
  }, [stop, swallowNextClick])

  // Drags belong to the moves on offer when they began: if those change, or the table stops offering drags, let go.
  useEffect(() => {
    if (track.current && !deps.sources.has(track.current.key) && !deps.gestures.has(track.current.key)) stop()
  }, [deps.sources, deps.gestures, stop])

  useLayoutEffect(() => {
    const t = track.current
    if (drag && t) place(t.x, t.y)
  }, [drag])

  const begin = useCallback((key: string, e: ReactPointerEvent<HTMLElement>) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
    if (track.current) stop()
    const can = d.current.gestures.get(key)
    const t: Track = {
      key, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
      touch: e.pointerType === 'touch' || e.pointerType === 'pen', ready: e.pointerType === 'mouse', active: false, longPressed: false, hold: null, press: null,
    }
    if (t.touch) t.hold = window.setTimeout(() => { t.ready = true; t.hold = null }, TOUCH_HOLD_MS)
    if (can?.has('longPress')) {
      t.press = window.setTimeout(() => {
        t.press = null
        if (track.current !== t || t.active) return
        t.longPressed = true
        d.current.onGesture(key, 'longPress')
      }, LONG_PRESS_MS)
    }
    track.current = t
  }, [stop])

  const bind = useCallback((key: string): DragBind | undefined => {
    const cur = d.current
    if (!cur.sources.has(key) && !cur.gestures.has(key)) return undefined
    return {
      'data-drag': 'true',
      onPointerDown: e => begin(key, e),
      onDragStart: e => e.preventDefault(),
      onDoubleClick: () => { if (d.current.gestures.get(key)?.has('doubleClick')) d.current.onGesture(key, 'doubleClick') },
    }
  }, [begin, deps.sources, deps.gestures]) // eslint-disable-line react-hooks/exhaustive-deps

  const ghostEl = drag
    ? <div ref={ghost} className={styles.dragGhost} aria-hidden="true">{deps.label(drag.source)}</div>
    : null
  return useMemo(() => ({ dragging: drag?.source ?? null, targets: drag?.targets ?? NO_TARGETS, bind, ghost: ghostEl }), [drag, bind, ghostEl]) // eslint-disable-line react-hooks/exhaustive-deps
}
