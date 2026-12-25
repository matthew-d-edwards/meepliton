// Plan 6.2 and 6.3: the phone layout derived from the wide one. Pure.
import type { WidgetDef, WidgetPlacement, WidgetRect } from '../../../engine/types'
import { bottomOf, clamp, MAX_HEIGHT, MAX_ROW } from './grid'
import { fitOf } from './inventory'
import { readingOrder } from './order'
import type { Placed } from './order'

/** Plan 6.2 steps 2 and 3: the phone size of a widget that is `wide` cells in the wide layout. */
export function phoneSize(widget: WidgetDef, wide: Pick<WidgetRect, 'w' | 'h'>): { w: number; h: number } {
  // Small things pair up on a phone row. A board 5 or more wide is never one of them (a strip board keeps its width);
  // a pile-like zone (4 wide or less, any height) is: two decks sit side by side.
  const narrow = (wide.w <= 8 && wide.h <= 3 && !(widget.type === 'board' && wide.w > 4)) || (widget.type === 'zone' && wide.w <= 4)
  const w = narrow ? 4 : 8
  // The turn line is always the full width: it holds a pill, the turn text and the phase's hint, and needs the room.
  if (widget.type === 'turn') return { w: 8, h: 4 }
  // The strip of moves and the seats are read across, never squeezed into half a row. Seats that lay side by side stack.
  if (widget.type === 'actions') return { w: 8, h: 2 }
  if (widget.type === 'me') return { w: 8, h: clamp(wide.h, 2, 6) }
  if (widget.type === 'players') return { w: 8, h: clamp(wide.w >= 16 ? wide.h * 2 : wide.h, 2, 8) }
  if (narrow) return { w, h: clamp(wide.h, 1, MAX_HEIGHT) }
  const fit = fitOf(widget)
  // A board keeps a row for its zoom buttons; a box that scrolls is a little shorter than on the wide table.
  const h = fit === 'fit' ? clamp(Math.round((w * wide.h) / wide.w) + (widget.type === 'board' ? 1 : 0), 2, 40) : clamp(Math.round(wide.h * 0.75), 3, widget.type === 'zone' ? 4 : 8)
  return { w, h }
}

/** What leads the phone: the compact header things, in this order (a clock pairs with the title). */
const COMPACT_ORDER = ['title', 'clock', 'turn', 'values', 'value']
const sharedThing = (w: WidgetDef) => (w.type === 'board' || w.type === 'zone' || w.type === 'tabs') && (w.seat === undefined || (w.type === 'board' && w.seat === 'me'))
const compactThing = (w: WidgetDef) => COMPACT_ORDER.includes(w.type) && w.seat === undefined && w.layer === undefined

/** The group a widget reads in on the phone (lower first); within a group the wide reading order stands. */
function phoneRank(w: WidgetDef): number {
  // Whose turn it is and what can be done lead; then who else is playing; then the table, what is mine, and the log.
  if (w.type === 'actions') return -1
  if (compactThing(w)) return COMPACT_ORDER.indexOf(w.type)
  const base = COMPACT_ORDER.length
  if (w.type === 'zone' && w.seat === 'others') return base
  if (w.type === 'players') return base + 1
  if (sharedThing(w)) return base + 2
  if (w.type === 'zone' && w.seat === 'me') return base + 3
  // My own copy of a per-player board is played on like a shared one; the others' copies follow my things.
  if (w.type === 'board' && w.seat === 'others') return base + 4.5
  if (w.type === 'me') return base + 4
  if (w.type === 'log') return base + 5
  return base + 6
}

/**
 * Plan 6.2 step 1. Groups, each in wide reading order: `actions` (the strip that says whose turn it is), the compact
 * header (title, clock, turn, values), zones of the others, `players`, every shared board, zone and tabs widget, the
 * viewer's own zones (`seat: "me"`), `me`, `log`, then anything else (buttons, text, pictures, per-seat values). `preferred` (an old `table.phone` list, already
 * turned into widget ids) goes first, in its own order; the rest follows the rule.
 */
export function phoneOrder(visible: readonly Placed[], preferred: readonly string[] = []): WidgetDef[] {
  const byId = new Map(visible.map(p => [p.widget.id, p.widget]))
  const reading = readingOrder(visible).map(o => o.widget)
  const order = reading.map((w, i) => ({ w, i })).sort((a, b) => phoneRank(a.w) - phoneRank(b.w) || a.i - b.i).map(o => o.w)
  const lead: WidgetDef[] = []
  for (const id of preferred) {
    const w = byId.get(id)
    if (w && !lead.includes(w)) lead.push(w)
  }
  return [...lead, ...order.filter(w => !lead.includes(w))]
}

/**
 * Plan 6.2: every widget with a wide rect gets a phone rect (or `hide`: hidden on wide, or a `back` layer widget, which has
 * nothing to sit behind in a single column). `wide` is the resolved wide layout (hidden widgets left out).
 */
export function derivePhone(wide: readonly Placed[], all: readonly WidgetDef[], preferred: readonly string[] = []): Record<string, WidgetPlacement> {
  const out: Record<string, WidgetPlacement> = {}
  for (const w of all) out[w.id] = 'hide'
  const flow = wide.filter(p => p.widget.layer !== 'back')
  const rectOf = new Map(flow.map(p => [p.widget.id, p.rect]))
  let bottom = 0
  let prev: { rect: WidgetRect; narrow: boolean } | null = null
  for (const w of phoneOrder(flow, preferred)) {
    const wr = rectOf.get(w.id)
    if (!wr) continue
    const size = phoneSize(w, wr)
    const narrow = size.w === 4
    let rect: WidgetRect
    if (narrow && prev && prev.narrow && prev.rect.x === 1) rect = { x: 5, y: prev.rect.y, w: size.w, h: size.h }
    else rect = { x: 1, y: Math.min(bottom + 1, MAX_ROW.phone), w: size.w, h: size.h }
    out[w.id] = rect
    bottom = Math.max(bottom, bottomOf(rect))
    prev = { rect, narrow }
  }
  return out
}

/** Plan 6.3: a widget added on Desktop while Phone is Custom: its derived size, x1, under everything. */
export function placeNewOnPhone(widget: WidgetDef, wide: Pick<WidgetRect, 'w' | 'h'>, existing: readonly WidgetRect[]): WidgetRect {
  const size = phoneSize(widget, wide)
  const bottom = existing.reduce((m, r) => Math.max(m, bottomOf(r)), 0)
  return { x: 1, y: Math.min(bottom + 1, MAX_ROW.phone), w: size.w, h: size.h }
}
