// Plan 6.1: a game with no `table.widgets` becomes a widget list. Case A: no `table` at all. Case B: a section 18
// `table` (areas, groups, phone, playerPanel), run through today's `resolveTable`. Pure and deterministic: the same
// inventory always gives the same list. Phone rects are never written here (the phone layout stays derived, 6.2).
import type { WidgetDef, WidgetRect, WidgetType } from '../../../engine/types'
import { resolveTable } from '../tableLayout'
import type { Cell } from '../tableLayout'
import { WIDE_COLUMNS, MAX_ROW } from './grid'
import { heightFor } from './inventory'
import type { Inventory } from './inventory'
import type { Placed } from './order'
import { derivePhone } from './phone'
import { resolveLayout } from './layout'
import type { WidgetPlacement } from '../../../engine/types'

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

type Sized = { type: WidgetType; of?: string }

/** Plan 6.1 case A. */
function caseA(inv: Inventory): WidgetDef[] {
  const out: WidgetDef[] = []
  const rect = (x: number, y: number, w: number, h: number): WidgetRect => ({ x, y, w, h })
  const add = (id: string, s: Sized, wide: WidgetRect) => { out.push({ id, type: s.type, ...(s.of !== undefined ? { of: s.of } : {}), wide }) }
  const idOf = makeIds()

  add('title', { type: 'title' }, rect(1, 1, 8, 2))
  add('turn', { type: 'turn' }, rect(9, 1, inv.timers ? 12 : 16, 2))
  if (inv.timers) add('clock', { type: 'clock' }, rect(21, 1, 4, 2))
  let top = 3
  if (inv.globals.length > 0) { add('values', { type: 'values' }, rect(1, 3, WIDE_COLUMNS, 2)); top = 5 }

  let left = top
  let right = top
  const counted: { type: WidgetType; id: string }[] = []
  for (const b of inv.boards) {
    if (b.display === 'count') { counted.push({ type: 'board', id: b.id }); continue }
    const h = heightFor('board', 16, { aspect: b.aspect })
    add(idOf(b.id), { type: 'board', of: b.id }, rect(1, left, 16, h))
    left += h
  }
  for (const z of inv.zones) {
    if (z.display === 'count') { counted.push({ type: 'zone', id: z.id }); continue }
    add(idOf(z.id), { type: 'zone', of: z.id }, rect(1, left, 16, 5))
    left += 5
  }
  add('me', { type: 'me' }, rect(1, left, 16, 7))
  left += 7
  add('actions', { type: 'actions' }, rect(1, left, 16, 4))

  counted.forEach((c, i) => {
    if (i % 2 === 0 && i > 0) right += 2
    add(idOf(c.id), { type: c.type, of: c.id }, rect(i % 2 === 0 ? 17 : 21, right, 4, 2))
  })
  if (counted.length > 0) right += 2
  if (inv.maxPlayers > 1) { add('players', { type: 'players' }, rect(17, right, 8, 10)); right += 10 }
  add('log', { type: 'log' }, rect(17, right, 8, 8))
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
      list.push(make('title', 'title', 2), make('turn', 'turn', 2))
      if (inv.globals.length > 0) list.push(make('values', 'values', 2))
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

/** Plan 6.2: the derived phone layout of a derived table, as `phone` placements by widget id. */
export function derivePhoneFor(inv: Inventory): Record<string, WidgetPlacement> {
  const { widgets, phonePreferred } = deriveTable(inv)
  const wide: Placed[] = resolveLayout(widgets, 'wide').placed
  return derivePhone(wide, widgets, phonePreferred)
}
