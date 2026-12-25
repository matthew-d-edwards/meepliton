// Helpers shared by the widget tests (not shipped: only the tests import this).
import type { WidgetDef, WidgetRect, WidgetType } from '../../../engine/types'
import { inGrid, isNormalLayer, overlaps } from './grid'
import type { LayoutName } from './grid'
import type { Inventory } from './inventory'
import type { Placed } from './order'

export const inv = (o: Partial<Inventory> = {}): Inventory => ({
  boards: [], zones: [], playerZones: [], playerPlaces: [], seatLines: 1, playerVars: [], globals: [], timers: false, prompts: false, undo: false,
  endTurn: false, maxPlayers: 2, table: null, ...o,
})

export const wd = (id: string, type: WidgetType, wide: WidgetRect | 'hide' | undefined, extra: Partial<WidgetDef> = {}): WidgetDef =>
  ({ id, type, ...(wide !== undefined ? { wide } : {}), ...extra })

export const r = (x: number, y: number, w: number, h: number): WidgetRect => ({ x, y, w, h })

/** Every invariant of a resolved layout; returns the problems found (empty = fine). */
export function problems(placed: readonly Placed[], layout: LayoutName): string[] {
  const out: string[] = []
  for (const p of placed) if (!inGrid(p.rect, layout)) out.push(`${p.widget.id} outside the ${layout} grid: ${JSON.stringify(p.rect)}`)
  const normal = placed.filter(p => isNormalLayer(p.widget))
  for (let i = 0; i < normal.length; i++) for (let j = i + 1; j < normal.length; j++) {
    if (overlaps(normal[i].rect, normal[j].rect)) out.push(`${normal[i].widget.id} overlaps ${normal[j].widget.id} in ${layout}`)
  }
  const ids = placed.map(p => p.widget.id)
  if (new Set(ids).size !== ids.length) out.push('duplicate ids')
  for (const id of ids) if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) out.push(`bad id ${id}`)
  return out
}
