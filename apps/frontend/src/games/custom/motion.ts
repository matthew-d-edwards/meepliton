// Pieces travel: when a view changes, a piece that is somewhere else slides there from where it was, and a piece that is new
// to this viewer comes from the nearest face-down pile, turning over as it comes (a deal, a draw, a reveal). Brief, drawn with
// the browser's own animations, and not at all for someone who asks for reduced motion.
import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'

interface Box { x: number; y: number; w: number; h: number }
const TRAVEL = 320
const DEAL = 380
/** A piece that moved less than this (px) has not moved: layouts shift by a pixel or two. */
const MOVED = 6
/** A new piece further than this (px) from every face-down pile simply appears. */
const REACH = 900

const boxOf = (el: Element, origin: DOMRect): Box => { const r = el.getBoundingClientRect(); return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height } }

/** The moves to draw between two layouts: `from` is where each piece starts, relative to where it now is. */
export function travels(was: ReadonlyMap<string, Box>, backs: readonly Box[], now: ReadonlyMap<string, Box>): Map<string, { dx: number; dy: number; scale: number; turned: boolean }> {
  const out = new Map<string, { dx: number; dy: number; scale: number; turned: boolean }>()
  for (const [id, to] of now) {
    const old = was.get(id)
    if (old) {
      if (Math.hypot(old.x - to.x, old.y - to.y) > MOVED) out.set(id, { dx: old.x - to.x, dy: old.y - to.y, scale: to.w > 0 ? old.w / to.w : 1, turned: false })
      continue
    }
    let best: Box | null = null
    let near = REACH
    for (const b of backs) {
      const d = Math.hypot(b.x + b.w / 2 - to.x - to.w / 2, b.y + b.h / 2 - to.y - to.h / 2)
      if (d < near) { near = d; best = b }
    }
    if (best) out.set(id, { dx: best.x + best.w / 2 - to.x - to.w / 2, dy: best.y + best.h / 2 - to.y - to.h / 2, scale: 1, turned: true })
  }
  return out
}

export function useMotion(stage: RefObject<HTMLElement | null>, view: unknown): void {
  const was = useRef<Map<string, Box>>(new Map())
  const backs = useRef<Box[]>([])
  const first = useRef(true)
  useLayoutEffect(() => {
    const root = stage.current
    if (!root) return
    const origin = root.getBoundingClientRect()
    const now = new Map<string, Box>()
    const els = new Map<string, HTMLElement>()
    for (const el of root.querySelectorAll<HTMLElement>('[data-piece]')) {
      const id = el.dataset['piece']!
      if (now.has(id)) continue
      const box = boxOf(el, origin)
      if (box.w === 0) continue
      now.set(id, box)
      els.set(id, el)
    }
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!first.current && !still) {
      for (const [id, t] of travels(was.current, backs.current, now)) {
        const el = els.get(id)!
        if (typeof el.animate !== 'function') break
        el.animate(t.turned
          ? [{ transform: `translate(${t.dx}px, ${t.dy}px) rotateY(180deg) scale(.8)`, opacity: 0.5 }, { transform: `translate(${t.dx * 0.3}px, ${t.dy * 0.3}px) rotateY(90deg)`, opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }]
          : [{ transform: `translate(${t.dx}px, ${t.dy}px) scale(${t.scale})` }, { transform: 'none' }],
        { duration: t.turned ? DEAL : TRAVEL, easing: 'cubic-bezier(.2, .8, .2, 1)' })
        // A travelling piece passes over whatever lies between.
        const wrap = el.closest<HTMLElement>('[data-drop]') ?? el
        wrap.style.zIndex = '30'
        window.setTimeout(() => { wrap.style.zIndex = '' }, t.turned ? DEAL : TRAVEL)
      }
    }
    first.current = false
    was.current = now
    backs.current = [...root.querySelectorAll('[data-facedown]')].map(el => boxOf(el, origin)).filter(b => b.w > 0)
  }, [stage, view])
}
