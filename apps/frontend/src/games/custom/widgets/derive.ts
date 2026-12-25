// Plan 6.1: a game with no `table.widgets` becomes a widget list. Case A: no `table` at all. Case B: a section 18
// `table` (areas, groups, phone, playerPanel), run through today's `resolveTable`. Pure and deterministic: the same
// inventory always gives the same list. Phone rects are never written here (the phone layout stays derived, 6.2).
import type { WidgetDef, WidgetType } from '../../../engine/types'
import { resolveTable } from '../tableLayout'
import type { Cell } from '../tableLayout'
import { WIDE_COLUMNS, MAX_ROW } from './grid'
import { heightFor, isPileLike } from './inventory'
import type { Inventory } from './inventory'

export interface DerivedTable {
  /** Wide rects only; no `phone` key anywhere. */
  widgets: WidgetDef[]
  /** Old `table.phone` as widget ids (case B), else empty: the phone order's lead. */
  phonePreferred: string[]
}

const RESERVED = ['title', 'turn', 'values', 'clock', 'me', 'players', 'actions', 'log']

/** Widget ids are 1-40 characters of [A-Za-z0-9_-], unique. */
function makeIds() {
  const used = new Set(RESERVED)
  return (thing: string): string => {
    const base = (thing.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 36) || 'w')
    let id = base
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`
    used.add(id)
    return id
  }
}

/** Shared values wrap: about four of them fit across the whole table, one per line in a narrow column. */
const valuesHeight = (n: number, w: number): number => Math.max(2, Math.ceil(n / Math.max(1, Math.floor(w / 6))))

/** A screenful of the wide grid: the arrangement fills this many rows, and only goes past them when it must. */
export const SCREEN_ROWS = 14

/** How many rows a seat needs in a column six cells wide: a name line, its lines of values, and the places the others can see. */
const seatRows = (lines: number, places: boolean): number => Math.ceil((36 + 28 * lines + (places ? 64 : 0)) / 56)

/** Splits `w` columns from `x` among things by weight, left to right, none narrower than three while there is room for that. */
function split<T>(x: number, w: number, things: readonly T[], weight: (t: T) => number): { thing: T; x: number; w: number }[] {
  const total = things.reduce((n, t) => n + weight(t), 0)
  const least = Math.max(1, Math.min(3, Math.floor(w / things.length)))
  const widths = things.map(t => Math.max(least, Math.floor((w * weight(t)) / total)))
  // What rounding left over goes to the widest; what the minimum took too much comes off it.
  const widest = () => widths.indexOf(Math.max(...widths))
  for (let spare = w - widths.reduce((n, v) => n + v, 0); spare !== 0; spare -= Math.sign(spare)) widths[widest()] += Math.sign(spare)
  let at = x
  return things.map((thing, i) => { const cell = { thing, x: at, w: widths[i] }; at += widths[i]; return cell })
}

/**
 * The automatic arrangement (case A). One strip across the top says whose turn it is and holds the moves. With a board:
 * the board takes the left three quarters and all the height it can, the seats, heaps and log stand in a column beside
 * it, shared rows and the viewer's own places lie under it. Without one: the other players sit across the top, the
 * shared places lie centred in the middle, and the viewer's own places run along the bottom edge between their seat and the log.
 */
function caseA(inv: Inventory): WidgetDef[] {
  const out: WidgetDef[] = []
  const idOf = makeIds()
  const put = (id: string, type: WidgetType, x: number, y: number, w: number, h: number, extra: Partial<WidgetDef> = {}) => { out.push({ id, type, ...extra, wide: { x, y, w, h } }) }
  const others = Math.max(0, inv.maxPlayers - 1)
  const boards = inv.boards.filter(b => b.display !== 'count')
  const counted = [...inv.boards.filter(b => b.display === 'count').map(b => ({ type: 'board' as const, id: b.id })), ...inv.zones.filter(z => z.display === 'count').map(z => ({ type: 'zone' as const, id: z.id }))]
  const piles = inv.zones.filter(isPileLike)
  const rows = inv.zones.filter(z => z.display !== 'count' && !isPileLike(z))
  const mine = inv.playerPlaces
  const open = mine.some(p => p.open)
  const valueRows = Math.min(2, Math.ceil(inv.globals.length / 2))
  const countRows = Math.ceil(counted.length / 2)
  const own = (x: number, y: number, w: number, h: number) => {
    for (const c of split(x, w, mine, p => (p.layout === 'pile' ? 1 : 3))) put(idOf(c.thing.id), 'zone', c.x, y, c.w, h, { of: c.thing.id, seat: 'me' })
  }
  /** Values, counted things and the log in a column from `y` down to `end`. */
  const aside = (x: number, w: number, y: number, end: number) => {
    if (valueRows) { put('values', 'values', x, y, w, valueRows); y += valueRows }
    const half = Math.floor(w / 2)
    counted.forEach((c, i) => put(idOf(c.id), c.type, x + half * (i % 2), y + Math.floor(i / 2), half, 1, { of: c.id }))
    y += countRows
    put('log', 'log', x, y, w, Math.max(2, end - y + 1))
  }

  put('actions', 'actions', 1, 1, inv.timers ? 20 : 24, 1)
  if (inv.timers) put('clock', 'clock', 21, 1, 4, 1)

  if (boards.length > 0) {
    // The other players' copies of a per-player board stand beside mine at a size that can be read, not in the column.
    const copies = boards.flatMap(b => (b.others ? [b] : []))
    // How tall everything beside and under the board is decides how tall the board can be; how wide the board then
    // is (from its shape) decides where the column beside it starts, so no dead band is left next to a square board.
    const meRows = seatRows(inv.seatLines, false)
    const seats = others * seatRows(inv.seatLines, open)
    const heaps = 3 * Math.ceil(piles.length / 2)
    const hand = mine.length ? 3 : 0
    // A lone row under the board is as tall as a hand, so its pieces are not shrunk to slivers; several share less.
    const rowRows = rows.length === 1 ? 3 : 2
    const under = rows.length * rowRows
    const end = Math.max(SCREEN_ROWS, 1 + 8 + under + hand, 1 + meRows + seats + heaps + valueRows + countRows + 2)
    const tall = end - 1 - under - hand
    // One other copy, or two over each other, take about half the width of mine; more stand two abreast.
    const beside = copies.map(b => ({ id: `${b.id}-others`, of: b.id, aspect: b.aspect * (b.others === 1 ? 0.6 : b.others === 2 ? 0.5 : 0.8), others: true }))
    const across = [...boards.map(b => ({ id: b.id, of: b.id, aspect: b.aspect, others: false })), ...beside]
    const shape = across.reduce((n, b) => n + b.aspect, 0)
    const main = Math.min(18, Math.max(12, Math.ceil(tall * shape) + 1))
    const w = Math.min(8, 24 - main)
    const left = 1 + Math.floor((24 - main - w) / 2)
    const x = left + main
    let side = 2
    put('me', 'me', x, side, w, meRows)
    side += meRows
    if (others) { put('players', 'players', x, side, w, seats); side += seats }
    const heapW = Math.floor(w / 2)
    piles.forEach((z, i) => put(idOf(z.id), 'zone', x + heapW * (i % 2), side + 3 * Math.floor(i / 2), heapW, 3, { of: z.id }))
    side += heaps
    for (const c of split(left, main, across, b => b.aspect)) put(idOf(c.thing.id), 'board', c.x, 2, c.w, tall, { of: c.thing.of, ...(c.thing.others ? { seat: 'others' as const } : {}) })
    rows.forEach((z, i) => put(idOf(z.id), 'zone', left, 2 + tall + rowRows * i, main, rowRows, { of: z.id }))
    if (hand) own(left, end - hand + 1, main, hand)
    aside(x, w, side, end)
    return out
  }

  // Three or more plates side by side are narrow: what they hold wraps onto another line.
  const seats = others === 0 ? 0 : others === 1 ? 2 : seatRows(inv.seatLines, open) + (others >= 3 ? (open ? 2 : 1) : 0)
  if (others) put('players', 'players', 1, 2, 24, seats)
  const shared = inv.zones.filter(z => z.display !== 'count')
  const bottom = Math.max(mine.length ? 4 : 2, valueRows + countRows + 2)
  const middle = shared.length ? Math.max(4, SCREEN_ROWS - 1 - seats - bottom) : 0
  const low = shared.length ? bottom : SCREEN_ROWS - 1 - seats
  // Shared places in the order the game lists them, centred as a group: a heap is four wide, rows share what is left.
  const rowW = rows.length ? Math.min(14, Math.max(4, Math.floor((24 - 4 * piles.length) / rows.length))) : 0
  const widths = shared.map(z => (isPileLike(z) ? 4 : rowW))
  let x = 1 + Math.max(0, Math.floor((24 - widths.reduce((n, w) => n + w, 0)) / 2))
  let y = 2 + seats
  shared.forEach((z, i) => {
    if (x + widths[i] - 1 > 24) { x = 1; y += middle }
    put(idOf(z.id), 'zone', x, y, widths[i], middle, { of: z.id })
    x += widths[i]
  })
  y += middle
  put('me', 'me', 1, y, mine.length ? 6 : 18, low)
  if (mine.length) own(7, y, 12, low)
  aside(19, 6, y, y + low - 1)
  return out
}

/** Plan 6.1 case B. */
function caseB(inv: Inventory): { widgets: WidgetDef[]; preferred: string[] } {
  const table = inv.table
  if (!table) return { widgets: [], preferred: [] }
  const idOf = makeIds()
  const boards = new Map(inv.boards.map(b => [b.id, b]))
  const zones = new Map(inv.zones.map(z => [z.id, z]))
  const items = [...inv.boards.map(b => b.id), ...inv.zones.map(z => z.id)]
  const small = new Set([...inv.boards.filter(b => b.display === 'count').map(b => b.id), ...inv.zones.filter(z => z.display === 'count').map(z => z.id)])
  const builtIns = new Set<string>(['status', 'log', 'me'])
  if (inv.maxPlayers > 1) builtIns.add('players')
  if (table.areas.some(a => a.show === 'actions')) builtIns.add('actions')
  const resolved = resolveTable({ table, items, small, builtIns })

  const names = new Map<string, string[]>() // old area name -> widget ids it became (for the phone list)
  const pieces: { cell: Cell; make: { id: string; w: WidgetDef; h: number }[] }[] = []
  const panel = table.playerPanel ?? undefined
  const sorted = [...resolved.cells].sort((p, q) => p.row - q.row || p.col - q.col)
  const make = (id: string, type: WidgetType, h: number, extra: Partial<WidgetDef> = {}) => ({ id, h, w: { id, type, ...extra } as WidgetDef })

  for (const cell of sorted) {
    const list: { id: string; w: WidgetDef; h: number }[] = []
    const w = cell.w * 2
    if (cell.name === 'status') {
      list.push(make('title', 'title', 2), make('turn', 'turn', w >= 16 ? 2 : 3))
      if (inv.globals.length > 0) list.push(make('values', 'values', valuesHeight(inv.globals.length, w)))
      if (inv.timers) list.push(make('clock', 'clock', 2))
    } else if (cell.name === 'me') list.push(make('me', 'me', heightFor('me', w), panel ? { show: [...panel] } : {}))
    else if (cell.name === 'players') list.push(make('players', 'players', heightFor('players', w), panel ? { show: [...panel] } : {}))
    else if (cell.name === 'log') list.push(make('log', 'log', heightFor('log', w)))
    else if (cell.name === 'actions') list.push(make('actions', 'actions', heightFor('actions', w)))
    else if (resolved.groupInfo.has(cell.name)) {
      const info = resolved.groupInfo.get(cell.name)!
      list.push(make(idOf(cell.name), 'tabs', heightFor('tabs', w), { show: [...(resolved.groups.get(cell.name) ?? [])], label: info.label }))
    } else if (boards.has(cell.name)) {
      const b = boards.get(cell.name)!
      list.push(make(idOf(cell.name), 'board', b.display === 'count' ? 2 : heightFor('board', w, { aspect: b.aspect }), { of: cell.name }))
    } else if (zones.has(cell.name)) {
      list.push(make(idOf(cell.name), 'zone', heightFor('zone', w, { display: zones.get(cell.name)!.display }), { of: cell.name }))
    } else continue
    names.set(cell.name, list.map(l => l.id))
    pieces.push({ cell, make: list })
  }

  // Step 4: no `actions` area: it goes right under `me`, same columns, and pushes the rest of those columns down.
  if (!names.has('actions')) {
    const at = pieces.findIndex(p => p.cell.name === 'me')
    if (at >= 0) {
      const me = pieces[at].cell
      pieces.splice(at + 1, 0, { cell: { ...me, name: 'actions' }, make: [make('actions', 'actions', 4)] })
      names.set('actions', ['actions'])
    }
  }

  // Step 3: skyline packing, in (row, col) order.
  const top = new Array<number>(WIDE_COLUMNS + 2).fill(0)
  const widgets: WidgetDef[] = []
  for (const { cell, make: list } of pieces) {
    const x = 2 * (cell.col - 1) + 1
    const w = cell.w * 2
    for (const m of list) {
      let y = 0
      for (let c = x; c < x + w; c++) y = Math.max(y, top[c])
      y += 1
      for (let c = x; c < x + w; c++) top[c] = y + m.h - 1
      widgets.push({ ...m.w, wide: { x, y: Math.min(y, MAX_ROW.wide), w, h: m.h } })
    }
  }

  const preferred: string[] = []
  for (const n of resolved.phone) for (const id of names.get(n) ?? []) if (!preferred.includes(id)) preferred.push(id)
  // Only what the designer listed leads; the rest follows the general rule.
  const listed = new Set(Array.isArray(table.phone) ? table.phone : [])
  const lead = Array.isArray(table.phone) ? preferred.filter(id => [...listed].some(n => names.get(n)?.includes(id))) : []
  // An `actions` widget the derivation added (not an old area) rides with `me` on the phone, as it does in today's layout.
  const at = lead.indexOf('me')
  if (at >= 0 && !lead.includes('actions') && !table.areas.some(a => a.show === 'actions')) lead.splice(at + 1, 0, 'actions')
  return { widgets, preferred: lead }
}

/** Plan 6.1: the wide widget list for a game with no `table.widgets`. */
export function deriveTable(inv: Inventory): DerivedTable {
  if (inv.table) { const b = caseB(inv); return { widgets: b.widgets, phonePreferred: b.preferred } }
  return { widgets: caseA(inv), phonePreferred: [] }
}

export const deriveWidgets = (inv: Inventory): WidgetDef[] => deriveTable(inv).widgets
