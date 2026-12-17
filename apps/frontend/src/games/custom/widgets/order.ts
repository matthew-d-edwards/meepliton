// Plan 4.5: DOM, reading and focus order of the active layout. Pure.
import type { WidgetDef, WidgetRect } from '../../../engine/types'
import { byReading, isNormalLayer, overlaps } from './grid'

/** A widget with the rect it has in the active layout (hidden ones are not placed). */
export interface Placed { widget: WidgetDef; rect: WidgetRect }

export interface Ordered extends Placed {
  /** A `back` picture with an empty `alt` is decoration: `aria-hidden`. */
  ariaHidden: boolean
}

const key = (p: Placed) => ({ rect: p.rect, id: p.widget.id })

/**
 * Sorted by top edge, then left edge, then id. A `front` widget is read right after the normal widget under its
 * top-left cell (several on one widget keep the same sort among themselves); with nothing under it, it sorts normally.
 * Tab order follows this order, so focus never jumps against what is seen.
 */
export function readingOrder(placed: readonly Placed[]): Ordered[] {
  const sorted = [...placed].sort((a, b) => byReading(key(a), key(b)))
  const normal = sorted.filter(p => isNormalLayer(p.widget))
  const under = (f: Placed): Placed | undefined => {
    const cell = { x: f.rect.x, y: f.rect.y, w: 1, h: 1 }
    return normal.find(n => overlaps(n.rect, cell))
  }
  const follows = new Map<string, Placed[]>()
  const loose: Placed[] = []
  for (const p of sorted) {
    if (p.widget.layer !== 'front') { loose.push(p); continue }
    const host = under(p)
    if (!host) { loose.push(p); continue }
    follows.set(host.widget.id, [...(follows.get(host.widget.id) ?? []), p])
  }
  const out: Ordered[] = []
  const add = (p: Placed) => {
    out.push({ ...p, ariaHidden: p.widget.layer === 'back' && p.widget.type === 'picture' && (p.widget.alt ?? '') === '' })
    for (const f of follows.get(p.widget.id) ?? []) add(f)
  }
  for (const p of loose) add(p)
  return out
}
