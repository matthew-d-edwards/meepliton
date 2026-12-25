// Plan 4.6: derived layouts hug their content. A table nobody drew (no `table.widgets`), and the automatic phone layout
// of any table, is not a grid of fixed boxes: it is a few lanes of widgets that are each exactly as tall as what they
// show. Which lane a widget joins, and how it shares a line, is decided here from its type and the inventory. Pure.
import type { WidgetDef } from '../../../engine/types'
import type { Inventory } from './inventory'
import { isPileLike } from './inventory'

/** Wide: `head` (title, turn, values: top of the side column), `main` (board, shared places, you, actions), `side` (the rest; the log too when there is a board). */
export type FlowLane = 'head' | 'main' | 'side'

/**
 * How a widget shares its line. `row`: the whole lane width. `pile`: a heap, which gives its box the room left on the line
 * and sits centred in it. `chip`: as wide as its content. `caption`: the game's name, one small line over the turn.
 */
export type FlowSize = 'row' | 'pile' | 'chip' | 'caption'

export interface Flowed<T> { item: T; size: FlowSize }
export type FlowPlan<T> = Record<FlowLane, Flowed<T>[]>

interface Slot { lane: FlowLane; size: FlowSize; rank: number }

/** Plan 4.6: where one widget goes on a derived wide table. Lower rank reads (and shows) first within its lane. */
export function slotOf(w: WidgetDef, inv: Pick<Inventory, 'boards' | 'zones'>, hasBoard: boolean): Slot {
  const board = inv.boards.find(b => b.id === w.of)
  const zone = inv.zones.find(z => z.id === w.of)
  switch (w.type) {
    case 'title': return { lane: 'head', size: 'caption', rank: 0 }
    case 'clock': return { lane: 'head', size: 'chip', rank: 1 }
    case 'turn': return { lane: 'head', size: 'row', rank: 2 }
    case 'values': case 'value': return w.seat === undefined ? { lane: 'head', size: 'row', rank: 3 } : { lane: 'main', size: 'chip', rank: 1 }
    case 'board':
      if (w.seat === 'others') return { lane: 'side', size: 'row', rank: 2 }
      return board?.display === 'count' ? { lane: 'side', size: 'chip', rank: 1 } : { lane: 'main', size: 'row', rank: 0 }
    case 'zone':
      if (w.seat === 'me') return { lane: 'main', size: 'row', rank: 2 }
      if (w.seat === 'others') return { lane: 'side', size: 'row', rank: 2 }
      if (zone?.display === 'count') return { lane: 'side', size: 'chip', rank: 1 }
      if (zone && isPileLike(zone)) return hasBoard ? { lane: 'side', size: 'pile', rank: 0 } : { lane: 'main', size: 'pile', rank: 0 }
      return { lane: 'main', size: 'row', rank: 0 }
    case 'tabs': case 'text': case 'picture': return { lane: 'main', size: 'row', rank: 0 }
    case 'me': return { lane: 'main', size: 'row', rank: 2 }
    case 'actions': return { lane: 'main', size: 'row', rank: 3 }
    case 'button': return { lane: 'main', size: 'chip', rank: 3 }
    case 'players': return { lane: 'side', size: 'row', rank: 2 }
    // With no board the main area is short (a few heaps, your hand): the log closes it and the side column stays turn and players.
    case 'log': return hasBoard ? { lane: 'side', size: 'row', rank: 3 } : { lane: 'main', size: 'row', rank: 4 }
    default: return { lane: 'main', size: 'row', rank: 0 }
  }
}

/** Plan 4.6: the lanes of a derived wide table. Order inside a lane: by rank, then as the list has them. */
export function planFlow<T extends { widget: WidgetDef }>(items: readonly T[], inv: Pick<Inventory, 'boards' | 'zones'>): FlowPlan<T> {
  const hasBoard = items.some(i => i.widget.type === 'board' && inv.boards.find(b => b.id === i.widget.of)?.display !== 'count')
  const out: FlowPlan<T> = { head: [], main: [], side: [] }
  const ranked = items.map((item, at) => ({ item, at, slot: slotOf(item.widget, inv, hasBoard) }))
  ranked.sort((a, b) => a.slot.rank - b.slot.rank || a.at - b.at)
  for (const r of ranked) out[r.slot.lane].push({ item: r.item, size: r.slot.size })
  return out
}

/**
 * Plan 4.6: the phone is 8 columns of auto-height rows. Two small things (4 wide in the derived phone layout) that follow
 * each other share a row; one on its own takes the row, so a lone pile sits centred in a full-width box, not at the left.
 */
export function phoneSpans(widths: readonly number[]): number[] {
  const out: number[] = []
  for (let i = 0; i < widths.length; i++) {
    if (widths[i] <= 4 && i + 1 < widths.length && widths[i + 1] <= 4) { out.push(4, 4); i++ } else out.push(8)
  }
  return out
}
