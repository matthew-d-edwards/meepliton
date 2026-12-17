// Section 18.2: turn the designer's `table` block into cells on a 12-column grid and a phone order.
// Pure on purpose. A bad layout never hides anything: the offending part is ignored or placed automatically.
import type { TableView } from '../../engine/types'

export const COLUMNS = 12
const MAX_ROW = 60
const MAX_H = 24

export const BUILT_IN = ['status', 'me', 'players', 'log', 'actions'] as const

export interface Cell { name: string; col: number; row: number; w: number; h: number }

export interface LayoutInput {
  table: TableView
  /** Things that can be drawn: shared zones and boards, in definition order (items not drawn are left out). */
  items: readonly string[]
  /** Items that are small enough to sit several to a row when placed automatically (counts). */
  small: ReadonlySet<string>
  /** Built-in areas that exist right now. `status` and `log` always do; `me` only for a seated viewer. */
  builtIns: ReadonlySet<string>
  /** Items drawn only because they can be chosen right now (hidden or counted ones). Unplaced, they go right after `me`. */
  promoted?: ReadonlySet<string>
}

export interface Resolved {
  cells: Cell[]
  /** Group id -> the members it draws (each thing is drawn once). */
  groups: ReadonlyMap<string, string[]>
  /** Group id -> label and tab mode. */
  groupInfo: ReadonlyMap<string, { label: string; tabs: boolean }>
  /** Top to bottom on a phone, without `actions` unless the designer listed it there. */
  phone: string[]
}

const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : NaN)

export function resolveTable({ table, items, small, builtIns, promoted }: LayoutInput): Resolved {
  const areas = Array.isArray(table.areas) ? table.areas : []
  const itemSet = new Set(items)
  const groupInfo = new Map<string, { label: string; tabs: boolean }>()
  const groupMembers = new Map<string, string[]>()
  for (const g of Array.isArray(table.groups) ? table.groups : []) {
    if (!g || typeof g.id !== 'string' || itemSet.has(g.id) || builtIns.has(g.id) || groupInfo.has(g.id)) continue
    const members = [...new Set((Array.isArray(g.show) ? g.show : []).filter(n => itemSet.has(n)))]
    groupInfo.set(g.id, { label: typeof g.label === 'string' && g.label ? g.label : g.id, tabs: g.tabs === true })
    groupMembers.set(g.id, members)
  }
  const known = (n: string) => itemSet.has(n) || builtIns.has(n) || groupMembers.has(n)

  const claimed = new Set<string>() // things already drawn: an item once, a group once
  const taken = new Set<string>() // grid squares
  const cells: Cell[] = []
  const strays: { name: string; w: number; h: number }[] = [] // placed automatically after the last row
  let lastRow = 0
  const claim = (name: string): boolean => {
    if (claimed.has(name)) return false
    if (groupMembers.has(name)) {
      const free = (groupMembers.get(name) ?? []).filter(m => !claimed.has(m))
      groupMembers.set(name, free)
      if (free.length === 0) return false
      free.forEach(m => claimed.add(m))
    }
    claimed.add(name)
    return true
  }

  for (const a of areas) {
    if (!a || typeof a.show !== 'string' || !known(a.show) || claimed.has(a.show)) continue
    const col = whole(a.col), row = whole(a.row)
    let w = a.w === undefined || a.w === null ? COLUMNS : whole(a.w)
    let h = a.h === undefined || a.h === null ? 1 : whole(a.h)
    const sizeOk = w >= 1 && w <= COLUMNS && h >= 1 && h <= MAX_H
    if (!sizeOk) { if (!(w >= 1 && w <= COLUMNS)) w = COLUMNS; if (!(h >= 1 && h <= MAX_H)) h = 1 }
    const inRange = sizeOk && col >= 1 && row >= 1 && row <= MAX_ROW && col + w - 1 <= COLUMNS
    let free = inRange
    if (free) {
      for (let r = row; r < row + h && free; r++) for (let c = col; c < col + w; c++) if (taken.has(`${r},${c}`)) { free = false; break }
    }
    if (!claim(a.show)) continue
    if (free) {
      for (let r = row; r < row + h; r++) for (let c = col; c < col + w; c++) taken.add(`${r},${c}`)
      cells.push({ name: a.show, col, row, w, h })
      lastRow = Math.max(lastRow, row + h - 1)
    } else strays.push({ name: a.show, w, h })
  }

  // Unlisted things follow in definition order. `actions` rides with `me` unless it has its own area (or there is no `me`).
  const rest = [
    ...(builtIns.has('status') ? ['status'] : []),
    ...items,
    ...groupMembers.keys(),
    ...(builtIns.has('me') ? ['me'] : []),
    ...(builtIns.has('players') ? ['players'] : []),
    ...(builtIns.has('actions') && !builtIns.has('me') ? ['actions'] : []),
    ...(builtIns.has('log') ? ['log'] : []),
  ]
  const lifted: string[] = [] // promoted and named by no area: placed right after `me`
  for (const name of rest) {
    if (!claim(name)) continue
    if (builtIns.has('me') && promoted?.has(name) && itemSet.has(name)) lifted.push(name)
    else strays.push({ name, w: small.has(name) ? 3 : COLUMNS, h: 1 })
  }

  let row = lastRow + 1
  let col = 1
  for (const s of strays) {
    if (s.w === COLUMNS || col + s.w - 1 > COLUMNS) { if (col > 1) row += 1; col = 1 }
    cells.push({ name: s.name, col, row, w: s.w, h: s.h })
    if (s.w === COLUMNS) { row += s.h; col = 1 } else col += s.w
  }

  const meCell = cells.find(c => c.name === 'me')
  if (lifted.length > 0) {
    if (!meCell) { for (const name of lifted) { cells.push({ name, col: 1, row, w: COLUMNS, h: 1 }); row += 1 } } else {
      // Right under `me`, below anything that spans past its last row; whatever is lower moves down.
      let at = meCell.row + meCell.h
      for (let moved = true; moved;) {
        moved = false
        for (const c of cells) if (c.row < at && c.row + c.h > at) { at = c.row + c.h; moved = true }
      }
      for (const c of cells) if (c.row >= at) c.row += lifted.length
      lifted.forEach((name, i) => cells.push({ name, col: 1, row: at + i, w: COLUMNS, h: 1 }))
    }
  }

  const byPosition = [...cells].sort((p, q) => p.row - q.row || p.col - q.col).map(c => c.name).filter(n => n !== 'actions')
  let phone = phoneOrder(table.phone, byPosition, groupMembers, itemSet, builtIns)
  if (lifted.length > 0) {
    // Unless the designer placed them on the phone, they follow `me` there too.
    const listed = new Set(Array.isArray(table.phone) ? table.phone : [])
    const moving = lifted.filter(n => !listed.has(n))
    const kept = phone.filter(n => !moving.includes(n))
    const at = kept.indexOf('me')
    if (at >= 0) phone = [...kept.slice(0, at + 1), ...moving, ...kept.slice(at + 1)]
  }
  return { cells, groups: groupMembers, groupInfo, phone }
}

function phoneOrder(
  listed: string[] | null | undefined,
  byPosition: string[],
  groups: ReadonlyMap<string, string[]>,
  items: ReadonlySet<string>,
  builtIns: ReadonlySet<string>,
): string[] {
  // Default: by row then column, with `me` right after the first board or shared zone.
  const derived = [...byPosition]
  const isTable = (n: string) => items.has(n) || (groups.get(n)?.length ?? 0) > 0
  const first = derived.findIndex(isTable)
  const meAt = derived.indexOf('me')
  if (first >= 0 && meAt >= 0 && meAt !== first + 1) {
    derived.splice(meAt, 1)
    derived.splice(derived.findIndex(isTable) + 1, 0, 'me')
  }
  const drawn = new Set(byPosition)
  const out: string[] = []
  for (const n of Array.isArray(listed) ? listed : []) {
    if (typeof n !== 'string' || out.includes(n)) continue
    if (n === 'actions' ? builtIns.has('actions') : drawn.has(n)) out.push(n)
  }
  for (const n of derived) if (!out.includes(n)) out.push(n)
  return out
}

export interface Column {
  col: number
  row: number
  w: number
  h: number
  /** Top to bottom. A line is one or more areas side by side (absolute columns); most lines hold one area. */
  lines: { name: string; col: number; w: number }[][]
}

const lineOf = (c: Cell) => [{ name: c.name, col: c.col, w: c.w }]

/**
 * Cells that sit one above the other in the same columns are stacked in a single cell when a taller neighbour spans
 * the boundary between them. Without this, grid rows stretch to fit the neighbour and leave gaps in this column;
 * stacked, the cells pack upward and the spare room collects at the bottom of the column.
 */
export function stackColumns(cells: readonly Cell[]): Column[] {
  const cols: Column[] = cells.map(c => ({ col: c.col, row: c.row, w: c.w, h: c.h, lines: [lineOf(c)] }))
  const spansAcross = (self: Column[], boundary: number) => cols.some(d => !self.includes(d) && d.row < boundary && d.row + d.h > boundary)
  for (let merged = true; merged;) {
    merged = false
    for (const a of cols) {
      const b = cols.find(o => o !== a && o.col === a.col && o.w === a.w && o.row === a.row + a.h)
      if (!b || !spansAcross([a, b], b.row)) continue
      a.lines.push(...b.lines)
      a.h += b.h
      cols.splice(cols.indexOf(b), 1)
      merged = true
      break
    }
  }
  return cols
}

/**
 * When every band of the layout (the rows between full-width areas) splits into columns, each column is packed
 * upward on its own: later areas start right after the previous one instead of waiting for the tallest neighbour.
 * Areas side by side inside a column (small counts) stay together as one line. Rows are renumbered, one per band.
 * Null when some band is not that regular (areas of different columns overlap in rows).
 */
export function packColumns(cells: readonly Cell[]): Column[] | null {
  const sorted = [...cells].sort((p, q) => p.row - q.row || p.col - q.col)
  const out: Column[] = []
  let row = 1
  let i = 0
  while (i < sorted.length) {
    const c = sorted[i]
    if (c.w === COLUMNS) { out.push({ col: 1, row: row++, w: COLUMNS, h: 1, lines: [lineOf(c)] }); i++; continue }
    const band: Cell[] = []
    while (i < sorted.length && sorted[i].w !== COLUMNS) band.push(sorted[i++])
    // Columns are set by the areas on the band's first row. Every other area joins the column it starts in
    // (it may be up to two columns wider than that column: it is trimmed to fit). Anything else is too irregular.
    const top = Math.min(...band.map(b => b.row))
    const anchors = band.filter(b => b.row === top).sort((p, q) => p.col - q.col)
    for (let k = 1; k < anchors.length; k++) if (anchors[k].col <= anchors[k - 1].col + anchors[k - 1].w - 1) return null
    const segs = anchors.map(a => ({ from: a.col, to: a.col + a.w - 1, cells: [] as Cell[] }))
    for (const b of band) {
      const sg = segs.find(g => b.col >= g.from && b.col <= g.to)
      if (!sg || b.col + b.w - 1 > sg.to + 2) return null
      sg.cells.push({ ...b, w: Math.min(b.col + b.w - 1, sg.to) - b.col + 1 })
    }
    for (const sg of segs) {
      const rows = [...new Set(sg.cells.map(b => b.row))].sort((p, q) => p - q)
      const lines: Column['lines'] = []
      let end = 0
      for (const r of rows) {
        const inLine = sg.cells.filter(b => b.row === r).sort((p, q) => p.col - q.col)
        if (r < end) return null // overlaps the previous line in rows
        // Areas of one line must not overlap in columns (the grid guarantees it) and a taller one holds the line open.
        end = Math.max(...inLine.map(b => b.row + b.h))
        lines.push(inLine.length === 1 ? [{ name: inLine[0].name, col: sg.from, w: sg.to - sg.from + 1 }] : inLine.map(b => ({ name: b.name, col: b.col, w: b.w })))
      }
      out.push({ col: sg.from, row, w: sg.to - sg.from + 1, h: 1, lines })
    }
    row++
  }
  return out
}
