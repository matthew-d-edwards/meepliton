// The piece sheet's model: a piece type (a component set) read as a table of rows and columns, edited as a table, and
// written back in the existing definition format only. When the rows are exactly every combination of their columns
// the set is written as `product`; otherwise as `items`. Nothing here touches React.
import type { ComponentSet, ItemDef, PropValue } from '../../../../engine/types'

export type Cell = PropValue | PropValue[] | undefined

export interface SheetModel {
  /** How the set was stored when read (the writer picks the form again from the rows). */
  origin: 'product' | 'items'
  /** The value columns, in order. The name and count columns are separate. */
  columns: string[]
  /** One item per row. An empty `id` means "unnamed": it is made up when the set is written as items. */
  rows: ItemDef[]
  /** What a row's count is when it has none of its own. */
  count: number
}

export type ColRef = { k: 'name' } | { k: 'count' } | { k: 'prop'; name: string }

export const MAX_ROWS = 1000
const SUITS = ['hearts', 'diamonds', 'clubs', 'spades']
export { SUITS }

const KEYS: (keyof ItemDef)[] = ['abilities', 'rules', 'modifiers', 'when']

/** Does this row carry anything the sheet cannot show (abilities, piece rules, modifiers, a condition)? */
export function hasExtras(it: ItemDef): boolean {
  return KEYS.some(k => it[k] !== undefined)
}

/** Read a piece type as a table. Null when it cannot be shown as one (variations together with items, or far too many pieces). */
export function readSheet(set: ComponentSet, shownCols?: (columns: string[]) => string[]): SheetModel | null {
  const keys = Object.keys(set.product ?? {})
  const items = set.items ?? []
  // A count written as an expression, or a value that is not plain text, a number or yes/no, stays in Advanced.
  if (set.count !== undefined && (typeof set.count !== 'number' || !Number.isFinite(set.count))) return null
  const count = set.count ?? 1
  const plain = (v: unknown): boolean => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
  for (const k of keys) if (!Array.isArray(set.product?.[k]) || !(set.product?.[k] ?? []).every(plain)) return null
  for (const it of items) {
    if (typeof it.id !== 'string') return null
    if (it.count !== undefined && (typeof it.count !== 'number' || !Number.isFinite(it.count))) return null
    for (const v of Object.values(it.props ?? {})) if (!(plain(v) || (Array.isArray(v) && v.every(plain)))) return null
  }
  if (keys.length > 0 && items.length > 0) return null
  if (items.length > 0) {
    const columns: string[] = []
    for (const it of items) for (const k of Object.keys(it.props ?? {})) if (!columns.includes(k)) columns.push(k)
    if (items.length > MAX_ROWS) return null
    // A name made up from the columns (what writing a table without names does) stays "unnamed": it follows the columns when a cell changes.
    const shown = (shownCols ?? (c => c))(columns.filter(c => items.some(it => it.props?.[c] !== undefined)))
    return { origin: 'items', columns, rows: items.map(it => (it.id !== '' && it.id === slugFor(it, shown, '') ? { ...it, id: '' } : it)), count }
  }
  const product = set.product ?? {}
  const total = keys.reduce((n, k) => n * product[k].length, 1)
  if (total > MAX_ROWS) return null
  let out: Record<string, PropValue>[] = [{}]
  for (const k of keys) {
    const next: Record<string, PropValue>[] = []
    for (const o of out) for (const v of product[k]) next.push({ ...o, [k]: v })
    out = next
  }
  return { origin: 'product', columns: keys, rows: out.map(props => (keys.length > 0 ? { id: '', props } : { id: '' })), count }
}

// ── Cells ────────────────────────────────────────────────────────────────────

function rawCell(m: SheetModel, r: number, ref: ColRef): Cell | number {
  const row = m.rows[r]
  if (!row) return undefined
  if (ref.k === 'name') return row.id === '' ? undefined : row.id
  if (ref.k === 'count') return row.count ?? m.count
  return row.props?.[ref.name]
}

export function textOf(v: Cell | number): string {
  if (v === undefined) return ''
  return Array.isArray(v) ? v.join(', ') : String(v)
}

export function cellText(m: SheetModel, r: number, ref: ColRef): string {
  return textOf(rawCell(m, r, ref))
}

/** The name shown for a row: its own, or what its values say. */
export function rowName(m: SheetModel, r: number, shownCols: (columns: string[]) => string[] = c => c): string {
  const row = m.rows[r]
  if (!row) return ''
  if (row.id !== '') return row.id
  const vals = shownCols(m.columns).map(c => textOf(row.props?.[c])).filter(Boolean)
  return vals.join(' ')
}

const NUM = /^-?\d+(\.\d+)?$/

/** Turn typed text into a value, the way the other values of its column are written. */
export function coerceLike(text: string, samples: Cell[]): PropValue | PropValue[] | undefined {
  const t = text.trim()
  if (t === '') return undefined
  const flat = samples.flatMap(s => (Array.isArray(s) ? s : s === undefined ? [] : [s]))
  const isList = samples.some(s => Array.isArray(s))
  const one = (x: string): PropValue => {
    if (flat.some(s => typeof s === 'string' && !NUM.test(s))) return x
    if (flat.length > 0 && flat.every(s => typeof s === 'string')) return x
    if (flat.some(s => typeof s === 'boolean') && (x === 'true' || x === 'false')) return x === 'true'
    if (NUM.test(x) && (flat.length === 0 || flat.every(s => typeof s === 'number'))) return Number(x)
    if (flat.length === 0 && (x === 'true' || x === 'false')) return x === 'true'
    return x
  }
  if (isList) return t.split(',').map(s => s.trim()).filter(s => s !== '').map(one)
  return one(t)
}

/** A column of pasted text becomes numbers when every filled cell is a number, yes/no when all are, else words. */
function inferColumn(texts: string[]): (PropValue | undefined)[] {
  const filled = texts.map(t => t.trim()).filter(t => t !== '')
  const nums = filled.length > 0 && filled.every(t => NUM.test(t))
  const bools = filled.length > 0 && filled.every(t => t === 'true' || t === 'false')
  return texts.map(t => {
    const x = t.trim()
    if (x === '') return undefined
    return nums ? Number(x) : bools ? x === 'true' : x
  })
}

/** A name a piece can be called (letters and digits, starting with a lower-case letter). */
export function sanitizeName(text: string): string {
  const words = text.split(/[^A-Za-z0-9]+/).filter(Boolean)
  if (words.length === 0) return ''
  let s = words.map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1))).join('')
  if (!/^[a-z]/.test(s)) s = `n${s}`
  return s
}

/** A property name a rule can read as `card.name`. */
export function sanitizeProp(text: string): string {
  const s = text.trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '')
  if (s === '') return ''
  return /^[A-Za-z_]/.test(s) ? s : `p${s}`
}

function uniq(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base
  let n = 2
  while (taken.includes(`${base}${n}`)) n++
  return `${base}${n}`
}

export function uniqueColumn(m: SheetModel, base = 'column', avoid: string[] = []): string { return uniq(base, [...m.columns, ...avoid]) }

// ── Editing (every function returns a new model) ─────────────────────────────

function withRow(m: SheetModel, r: number, fn: (row: ItemDef) => ItemDef): SheetModel {
  return { ...m, rows: m.rows.map((row, i) => (i === r ? fn(row) : row)) }
}

function setProp(row: ItemDef, name: string, v: Cell): ItemDef {
  const props = { ...(row.props ?? {}) }
  if (v === undefined) delete props[name]; else props[name] = v
  const n: ItemDef = { ...row }
  if (Object.keys(props).length === 0) delete n.props; else n.props = props
  return n
}

/** Put a raw value into a cell. */
function setRaw(m: SheetModel, r: number, ref: ColRef, v: Cell | number): SheetModel {
  if (ref.k === 'name') return withRow(m, r, row => ({ ...row, id: typeof v === 'string' ? v : '' }))
  if (ref.k === 'count') {
    if (typeof v !== 'number' || !Number.isFinite(v)) return m
    return withRow(m, r, row => ({ ...row, count: Math.max(1, Math.round(v)) }))
  }
  return withRow(m, r, row => setProp(row, ref.name, v as Cell))
}

/** Put typed text into a cell. */
export function setText(m: SheetModel, r: number, ref: ColRef, text: string): SheetModel {
  if (ref.k === 'name') return setRaw(m, r, ref, sanitizeName(text))
  if (ref.k === 'count') { const n = Number(text.trim()); return NUM.test(text.trim()) && n >= 1 ? setRaw(m, r, ref, n) : m }
  const samples = m.rows.map(row => row.props?.[ref.name])
  return setRaw(m, r, ref, coerceLike(text, samples))
}

export function clearCell(m: SheetModel, r: number, ref: ColRef): SheetModel {
  if (ref.k === 'name') return setRaw(m, r, ref, '')
  if (ref.k === 'count') return withRow(m, r, row => { const n = { ...row }; delete n.count; return n })
  return setRaw(m, r, ref, undefined)
}

export function addRow(m: SheetModel, at?: number, from?: ItemDef): SheetModel {
  if (m.rows.length >= MAX_ROWS) return m
  const row: ItemDef = from ? { ...JSON.parse(JSON.stringify(from)) as ItemDef, id: '' } : { id: '' }
  const i = at === undefined ? m.rows.length : at
  const rows = [...m.rows.slice(0, i), row, ...m.rows.slice(i)]
  return { ...m, rows }
}

export function removeRows(m: SheetModel, from: number, to: number): SheetModel {
  const rows = m.rows.filter((_, i) => i < from || i > to)
  return { ...m, rows: rows.length > 0 ? rows : [{ id: '' }] }
}

export function addColumn(m: SheetModel, name: string, avoid: string[] = []): SheetModel {
  const n = uniqueColumn(m, sanitizeProp(name) || 'column', avoid)
  return { ...m, columns: [...m.columns, n] }
}

export function removeColumn(m: SheetModel, name: string): SheetModel {
  return { ...m, columns: m.columns.filter(c => c !== name), rows: m.rows.map(row => (row.props && name in row.props ? setProp(row, name, undefined) : row)) }
}

/** Rename a column. Returns null when the new name is empty or already used. */
export function renameColumn(m: SheetModel, from: string, to: string): SheetModel | null {
  const n = sanitizeProp(to)
  if (n === '' || (n !== from && m.columns.includes(n))) return null
  if (n === from) return m
  return {
    ...m,
    columns: m.columns.map(c => (c === from ? n : c)),
    rows: m.rows.map(row => {
      if (!row.props || !(from in row.props)) return row
      const props: Record<string, PropValue | PropValue[]> = {}
      for (const [k, v] of Object.entries(row.props)) props[k === from ? n : k] = v
      return { ...row, props }
    }),
  }
}

/** Copy the value of row `from` of each column down to the rows below it, up to row `to`. Names stay as they are. */
export function fillDown(m: SheetModel, refs: ColRef[], from: number, to: number): { model: SheetModel; cells: number } {
  let out = m
  let cells = 0
  for (const ref of refs) {
    if (ref.k === 'name') continue
    const v = rawCell(m, from, ref)
    for (let r = from + 1; r <= to; r++) {
      out = v === undefined ? clearCell(out, r, ref) : setRaw(out, r, ref, Array.isArray(v) ? [...v] : v)
      cells++
    }
  }
  return { model: out, cells }
}

/** The columns the grid shows, in order. */
export function columnRefs(m: SheetModel, showCount: boolean): ColRef[] {
  return [{ k: 'name' }, ...m.columns.map((name): ColRef => ({ k: 'prop', name })), ...(showCount ? [{ k: 'count' } as ColRef] : [])]
}

export function colLabel(ref: ColRef): string { return ref.k === 'name' ? 'name' : ref.k === 'count' ? 'count' : ref.name }

// ── Pasting ──────────────────────────────────────────────────────────────────

/** Paste a block of text into the grid with its top-left corner at (r, c). Rows are added as needed; extra columns become new columns. */
export function pasteAt(m: SheetModel, refs: ColRef[], r0: number, c0: number, matrix: string[][]): { model: SheetModel; rows: number; cols: number } {
  let out = m
  let list = refs
  const width = Math.max(0, ...matrix.map(x => x.length))
  while (c0 + width > list.length) {
    out = addColumn(out, 'column')
    const added = out.columns[out.columns.length - 1]
    // A new column goes before the count column, so the count stays last.
    const hasCount = list.some(x => x.k === 'count')
    list = hasCount ? [...list.slice(0, -1), { k: 'prop', name: added }, list[list.length - 1]] : [...list, { k: 'prop', name: added }]
  }
  const need = r0 + matrix.length - out.rows.length
  for (let i = 0; i < need && out.rows.length < MAX_ROWS; i++) out = addRow(out)
  let rows = 0
  matrix.forEach((line, i) => {
    if (r0 + i >= out.rows.length) return
    rows++
    line.forEach((t, j) => { out = t.trim() === '' ? clearCell(out, r0 + i, list[c0 + j]) : setText(out, r0 + i, list[c0 + j], t) })
  })
  return { model: out, rows, cols: width }
}

/** A pasted table: its first row may name the columns. Adds to the rows already there, or replaces them. */
export function pasteTable(m: SheetModel, matrix: string[][], header: boolean, replace: boolean): { model: SheetModel; rows: number; cols: number } {
  const body = header ? matrix.slice(1) : matrix
  const width = Math.max(0, ...matrix.map(x => x.length))
  let base: SheetModel = replace ? { ...m, columns: header ? [] : m.columns, rows: [] } : m
  if (!replace) base = { ...m, rows: m.rows.filter((row, i) => !(i === m.rows.length - 1 && m.rows.length === 1 && row.id === '' && !row.props && row.count === undefined)) }
  // Where does each pasted column go?
  const targets: ColRef[] = []
  const used = new Set<string>()
  const heads = header ? matrix[0] : []
  const existing = base.columns.slice()
  for (let j = 0; j < width; j++) {
    const h = (heads[j] ?? '').trim()
    const low = h.toLowerCase()
    if (header && (low === 'id' || (low === 'name' && !existing.includes(h))) && !used.has('#name')) { targets.push({ k: 'name' }); used.add('#name'); continue }
    if (header && (low === 'count' || low === 'copies' || h === '\u00d7') && !used.has('#count')) { targets.push({ k: 'count' }); used.add('#count'); continue }
    let name = header ? sanitizeProp(h) || `column${j + 1}` : existing[j] ?? `column${j + 1}`
    name = uniq(name, [...used])
    used.add(name)
    targets.push({ k: 'prop', name })
    if (!base.columns.includes(name)) base = { ...base, columns: [...base.columns, name] }
  }
  const start = base.rows.length
  const cap = Math.min(body.length, MAX_ROWS - start)
  const newRows: ItemDef[] = Array.from({ length: Math.max(0, cap) }, () => ({ id: '' }))
  let out: SheetModel = { ...base, rows: [...base.rows, ...newRows] }
  targets.forEach((ref, j) => {
    const texts = body.slice(0, cap).map(line => line[j] ?? '')
    if (ref.k === 'prop') {
      const samples = base.rows.map(row => row.props?.[ref.name])
      const hasSamples = samples.some(s => s !== undefined)
      const vals = hasSamples ? texts.map(t => coerceLike(t, samples)) : inferColumn(texts)
      vals.forEach((v, i) => { out = setRaw(out, start + i, ref, v) })
    } else texts.forEach((t, i) => { out = t.trim() === '' ? out : setText(out, start + i, ref, t) })
  })
  if (out.rows.length === 0) out = { ...out, rows: [{ id: '' }] }
  return { model: out, rows: Math.max(0, cap), cols: width }
}

// ── Writing ──────────────────────────────────────────────────────────────────

function asProduct(m: SheetModel, cols: string[]): Record<string, PropValue[]> | null {
  const rows = m.rows
  if (rows.length === 0) return null
  const lists: Record<string, PropValue[]> = {}
  for (const c of cols) {
    const seen: PropValue[] = []
    for (const row of rows) {
      const v = row.props?.[c]
      if (v === undefined || Array.isArray(v)) return null
      if (!seen.includes(v)) seen.push(v)
    }
    lists[c] = seen
  }
  const total = cols.reduce((n, c) => n * lists[c].length, 1)
  if (total !== rows.length) return null
  const keys = new Set(rows.map(row => JSON.stringify(cols.map(c => row.props?.[c]))))
  return keys.size === rows.length ? lists : null
}

function slugFor(row: ItemDef, cols: string[], fallback: string): string {
  const vals = cols.map(c => row.props?.[c]).filter(v => v !== undefined && !Array.isArray(v)).map(String)
  const s = sanitizeName(vals.join(' '))
  return s !== '' ? s : fallback
}

/** Write the table back as a piece type: `product` when the rows are every combination, otherwise `items`. */
export function writeSheet(set: ComponentSet, m: SheetModel, shownCols: (columns: string[]) => string[] = c => c): ComponentSet {
  const n: ComponentSet = { ...set }
  const cols = m.columns.filter(c => m.rows.some(row => row.props?.[c] !== undefined))
  const counts = m.rows.map(row => row.count ?? m.count)
  const uniform = counts.every(c => c === counts[0])
  const unnamed = m.rows.every(row => row.id === '')
  const plain = !m.rows.some(hasExtras)
  const clash = cols.some(c => set.props && c in set.props)
  if (unnamed && plain && uniform && !clash && m.rows.length > 0) {
    const candidate = cols.length >= 2 || (cols.length === 1 && m.origin === 'product') || (cols.length === 0 && m.rows.length === 1)
    const product = candidate ? asProduct(m, cols) : null
    if (product) {
      delete n.items
      if (Object.keys(product).length > 0 || set.product !== undefined) n.product = product
      else delete n.product
      if (counts[0] !== 1 || set.count !== undefined) n.count = counts[0]
      else delete n.count
      return n
    }
  }
  delete n.product
  const taken: string[] = []
  const items = m.rows.map(row => {
    let id = row.id
    if (id === '') id = slugFor(row, shownCols(cols), 'item')
    id = uniq(id, taken)
    taken.push(id)
    return id === row.id ? row : { ...row, id }
  })
  n.items = items
  // Rows with no count of their own all come in the set's count (a deck of two decks keeps its two when it has a points column).
  if (!m.rows.some(r => r.count !== undefined)) { if (m.count !== 1) n.count = m.count; else delete n.count }
  return n
}

/**
 * The columns a piece is named by: the ones its face shows, else every column that is not only numbers (adding "points" to a deck must not
 * rename "clubs A" to "clubs A 1"), else all of them.
 */
export function namingColumns(m: Pick<SheetModel, 'rows'>, shown?: string[]): (columns: string[]) => string[] {
  return columns => {
    const own = shown?.filter(c => columns.includes(c)) ?? []
    if (own.length > 0) return columns.filter(c => own.includes(c))
    const words = columns.filter(c => m.rows.some(r => { const v = r.props?.[c]; return v !== undefined && typeof v !== 'number' && !(Array.isArray(v) && v.every(x => typeof x === 'number')) }))
    return words.length > 0 ? words : columns
  }
}

/** A number, or the number a piece of text says ("7"). */
const asNumber = (v: unknown): number | undefined => (typeof v === 'number' ? v : typeof v === 'string' && NUM.test(v.trim()) ? Number(v) : undefined)

/** What a column holds when it is filled from another: a number stays itself, a word becomes the number said for it. */
export function fillFrom(m: SheetModel, col: string, from: string, said: Record<string, number | number[]>): SheetModel {
  return {
    ...m,
    rows: m.rows.map(row => {
      const v = row.props?.[from]
      const n = v === undefined || Array.isArray(v) ? undefined : asNumber(v) ?? said[String(v)]
      return setProp(row, col, Array.isArray(n) && n.length === 1 ? n[0] : n)
    }),
  }
}

/** The words a column holds (in the order they first show), with the number each would be by default: the biggest number the column holds. */
export function wordsOf(m: SheetModel, from: string): { word: string; start: number }[] {
  const nums = m.rows.map(r => asNumber(r.props?.[from])).filter((v): v is number => v !== undefined)
  const start = nums.length > 0 ? Math.max(...nums) : 1
  const seen: string[] = []
  for (const r of m.rows) { const v = r.props?.[from]; if (v !== undefined && !Array.isArray(v) && asNumber(v) === undefined && !seen.includes(String(v))) seen.push(String(v)) }
  return seen.map(word => ({ word, start }))
}

/** What a person types for one piece's worth: "10", or several to choose from ("1 or 11", "1, 11"). Null when it is not numbers. */
export function parseWorth(text: string): number | number[] | null {
  const parts = text.trim().split(/\s*(?:\bor\b|,|\/)\s*/i).filter(x => x !== '')
  if (parts.length === 0 || !parts.every(x => NUM.test(x))) return null
  const nums = [...new Set(parts.map(Number))]
  return nums.length === 1 ? nums[0] : nums
}

/** A worth said back the way it is typed. */
export const worthText = (w: number | number[]): string => (Array.isArray(w) ? w.join(' or ') : String(w))
