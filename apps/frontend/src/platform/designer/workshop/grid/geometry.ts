// The canvas maths, kept apart from React so it can be tested: cells to pixels and back, which widget lies in a
// direction, what a handle drag makes of a rectangle. Pure.
import type { WidgetRect } from '../../../../engine/types'
import { MAX_ROW, columnsOf } from '../../../../games/custom/widgets/grid'
import type { LayoutName } from '../../../../games/custom/widgets/grid'

/** Where the grid sits in the (unscaled) stage, and how big a cell is. */
export interface Geo { ox: number; oy: number; cw: number; rh: number; cols: number }

/** A cell (counted from 1) under a point given in stage pixels. Pulled into the grid. */
export function cellFromStage(geo: Geo, layout: LayoutName, sx: number, sy: number): { x: number; y: number } {
  const cols = columnsOf(layout)
  const x = Math.floor((sx - geo.ox) / geo.cw) + 1
  const y = Math.floor((sy - geo.oy) / geo.rh) + 1
  return { x: Math.min(cols, Math.max(1, x)), y: Math.min(MAX_ROW[layout], Math.max(1, y)) }
}

/** A rect of cells as a box in screen pixels (stage pixels times the scale). */
export function rectToPx(geo: Geo, scale: number, r: WidgetRect): { left: number; top: number; width: number; height: number } {
  return {
    left: (geo.ox + (r.x - 1) * geo.cw) * scale,
    top: (geo.oy + (r.y - 1) * geo.rh) * scale,
    width: r.w * geo.cw * scale,
    height: r.h * geo.rh * scale,
  }
}

export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
export const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

/** The rectangle a handle drag asks for when the pointer is over cell `p`. At least one cell each way. */
export function resizedBy(handle: Handle, r: WidgetRect, p: { x: number; y: number }): WidgetRect {
  let { x, y, w, h } = r
  const right = r.x + r.w - 1
  const bottom = r.y + r.h - 1
  if (handle.includes('e')) w = Math.max(1, p.x - r.x + 1)
  if (handle.includes('w')) { x = Math.min(p.x, right); w = right - x + 1 }
  if (handle.includes('s')) h = Math.max(1, p.y - r.y + 1)
  if (handle.includes('n')) { y = Math.min(p.y, bottom); h = bottom - y + 1 }
  return { x, y, w, h }
}

export type Dir = 'left' | 'right' | 'up' | 'down'

/** The widget nearest to `from` in a direction (by centres), or null. Used by the arrow keys when nothing is grabbed. */
export function neighbour(items: readonly { id: string; rect: WidgetRect }[], fromId: string, dir: Dir): string | null {
  const from = items.find(i => i.id === fromId)
  if (!from) return null
  const c = (r: WidgetRect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
  const a = c(from.rect)
  let best: { id: string; score: number } | null = null
  for (const it of items) {
    if (it.id === fromId) continue
    const b = c(it.rect)
    const dx = b.x - a.x
    const dy = b.y - a.y
    const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy
    const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx)
    if (along <= 0.01) continue
    const score = along + across * 2
    if (!best || score < best.score) best = { id: it.id, score }
  }
  return best?.id ?? null
}
