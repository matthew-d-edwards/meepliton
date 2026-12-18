// Section 18.1: what is drawn. `display` never hides something the viewer can choose right now.
import type { BoardView, CardView, DisplayMode, ZoneView } from '../../engine/types'
import { onKey, partKey, walk } from './targets'

type Keys = ReadonlyMap<string, string>
type Picked = ReadonlySet<string>

/** Something in this list is a target (or already chosen): a piece, the spot on it, or one of its parts. */
export function cardsActionable(cards: readonly CardView[] | null | undefined, selectable: Keys, selectedIds: Picked): boolean {
  if (!cards) return false
  const has = (k: string) => selectable.has(k) || selectedIds.has(k)
  let any = false
  walk(cards, c => {
    if (has(c.id) || has(onKey(c.id))) any = true
    for (const p of c.parts ?? []) if (has(partKey(p.value))) any = true
  })
  return any
}

export const zoneActionable = (z: ZoneView, s: Keys, p: Picked): boolean => cardsActionable(z.cards, s, p)

export function boardActionable(b: BoardView, selectable: Keys, selectedIds: Picked): boolean {
  const has = (k: string) => selectable.has(k) || selectedIds.has(k)
  for (const sp of b.spaces) if (has(sp.key) || cardsActionable(sp.cards, selectable, selectedIds)) return true
  for (const l of b.links) if ((l.key !== null && has(l.key)) || cardsActionable(l.cards, selectable, selectedIds)) return true
  return false
}

/** The mode to draw with: a hidden or counted thing that can be chosen is drawn in full while it can be. */
export function effectiveMode(display: DisplayMode | undefined, actionable: boolean): DisplayMode {
  const mode = display ?? 'pieces'
  return mode !== 'pieces' && actionable ? 'pieces' : mode
}

/** The zone as it should be drawn, or null when it is not drawn. */
export function shownZone(z: ZoneView, selectable: Keys, selectedIds: Picked): ZoneView | null {
  const mode = effectiveMode(z.display, zoneActionable(z, selectable, selectedIds))
  if (mode === 'none') return null
  return mode === (z.display ?? 'pieces') ? z : { ...z, display: mode }
}

/** How many pieces a board holds, in numbers. */
export function boardCount(b: BoardView): number {
  let n = 0
  for (const sp of b.spaces) { let k = 0; walk(sp.cards ?? [], () => { k++ }); n += Math.max(k, sp.count ?? 0) }
  for (const l of b.links) walk(l.cards ?? [], () => { n++ })
  return n
}
