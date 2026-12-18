// Art tools, the pure part: names of pictures and sheet cells, where a picture is used, and the expressions the Workshop
// writes so the designer never has to type `"deck#" + ...`. Everything here takes a definition and returns the next one.
import type { AssetRef, BoardDef, ComponentSet, GameDefinition, ImageCell, SheetDef } from '../../../../engine/types'
import { valueIds } from '../../../../engine/values'
import type { Cmd, CmdResult } from '../commands'
import type { Thing } from '../model'
import { thingForPath } from '../model'

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const NAME_OK = /^[a-z0-9_-]{1,40}$/

export function kb(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
}

/** A safe asset name from a file name that is not taken. */
export function uniqueName(file: string, taken: readonly string[]): string {
  const base = file.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'image'
  if (!taken.includes(base)) return base
  let n = 2
  while (taken.includes(`${base}-${n}`)) n++
  return `${base}-${n}`
}

// ── Picture text: `name` or `name#cell` ──────────────────────────────────────

export function parseImageText(t: string | undefined): { name: string; cell?: string } | null {
  if (!t) return null
  const at = t.indexOf('#')
  return at < 0 ? { name: t } : { name: t.slice(0, at), cell: t.slice(at + 1) }
}

export const cellCount = (s: SheetDef): number => s.cols * s.rows

/** The word to write after `#` for a cell: its name when it has a usable one, else its number. */
export function cellToken(s: SheetDef | undefined, i: number): string {
  const n = s?.names?.[i]
  return n && /^[a-z0-9_-]+$/.test(n) && !/^\d+$/.test(n) ? n : String(i)
}
export const cellName = (s: SheetDef, i: number): string => s.names?.[i] || `Picture ${i + 1}`

/** Number of a cell from a token (a name or a number); -1 when there is none. */
export function cellIndex(s: SheetDef, token: string): number {
  if (/^\d+$/.test(token)) { const n = Number(token); return n < cellCount(s) ? n : -1 }
  return s.names?.indexOf(token) ?? -1
}

/** What the renderer needs to draw one cell of a sheet. */
export function imageCell(a: AssetRef, i: number): ImageCell | null {
  const s = a.sheet
  if (!s || i < 0 || i >= cellCount(s)) return null
  const c: ImageCell = { col: i % s.cols, row: Math.floor(i / s.cols), cols: s.cols, rows: s.rows, gap: s.gap ?? 0, margin: s.margin ?? 0 }
  if ((c.gap > 0 || c.margin > 0) && a.width && a.height) { c.width = a.width; c.height = a.height }
  return c
}

/** A picture to hand to the renderer from the text a slot holds (`name` or `name#cell`). */
export function resolveImage(def: GameDefinition, text: string | undefined): { id: string; cell?: ImageCell } | null {
  const p = parseImageText(text)
  if (!p) return null
  const a = (def.assets ?? []).find(x => x.name === p.name)
  if (!a) return null
  if (p.cell === undefined) return { id: a.id }
  if (!a.sheet) return null
  const i = cellIndex(a.sheet, p.cell)
  const cell = i < 0 ? null : imageCell(a, i)
  return cell ? { id: a.id, cell } : null
}

export const assetByName = (def: GameDefinition, name: string): AssetRef | undefined => (def.assets ?? []).find(a => a.name === name)

// ── Where a picture is used ──────────────────────────────────────────────────

export interface AssetUse { path: string; thing: Thing; where: string }

const PURE_IMAGE_PATH = /^(style\.(backgroundImage|cardBackImage)|style\.boards\.[^.]+\.image|style\.icons\.[^.]+|style\.zones\.[^.]+\.image|vars\[\d+\]\.icon)$/
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function whereText(path: string, def: GameDefinition): string {
  if (path === 'style.backgroundImage') return 'the table background'
  if (path === 'style.cardBackImage') return 'the card back for every piece'
  let m = /^style\.boards\.([^.]+)\./.exec(path); if (m) return `the picture of board ${m[1]}`
  m = /^style\.icons\.([^.]+)/.exec(path); if (m) return `the icon :${m[1]}:`
  m = /^style\.zones\.([^.]+)\./.exec(path); if (m) return `the mat of ${m[1]}`
  m = /^vars\[(\d+)\]\.icon/.exec(path); if (m) return `the icon of ${def.vars[Number(m[1])]?.id ?? 'a value'}`
  if (path.startsWith('view.card.image')) return 'the face of your pieces'
  if (path.startsWith('view.card.back')) return 'the back of your pieces'
  if (path.startsWith('view.card')) return 'how your pieces look'
  return 'a rule'
}

function eachString(v: unknown, path: string, fn: (path: string, s: string) => void): void {
  if (typeof v === 'string') fn(path, v)
  else if (Array.isArray(v)) v.forEach((x, i) => eachString(x, `${path}[${i}]`, fn))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) eachString(x, path ? `${path}.${k}` : k, fn)
}

/** Everything that uses a picture, by name. Looks only at the pieces' look, the style and the rules: never at the game's description. */
export function assetUses(def: GameDefinition, name: string): AssetUse[] {
  const out: AssetUse[] = []
  const lit = new RegExp(`"${esc(name)}(#[^"]*)?"|"${esc(name)}#`)
  for (const [k, v] of Object.entries(def)) {
    if (k === 'meta' || k === 'assets' || k === 'schemaVersion') continue
    eachString(v, k, (path, s) => {
      const hit = PURE_IMAGE_PATH.test(path) ? parseImageText(s)?.name === name : s.length < 20000 && lit.test(s)
      if (hit) out.push({ path, thing: thingForPath(def, path), where: whereText(path, def) })
    })
  }
  return out
}

function mapStrings<T>(v: T, path: string, fn: (path: string, s: string) => string): T {
  if (typeof v === 'string') return fn(path, v) as unknown as T
  if (Array.isArray(v)) return v.map((x, i) => mapStrings(x, `${path}[${i}]`, fn)) as unknown as T
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) o[k] = mapStrings(x, path ? `${path}.${k}` : k, fn)
    return o as T
  }
  return v
}

function rewrite(def: GameDefinition, fn: (path: string, s: string) => string): GameDefinition {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(def)) out[k] = (k === 'meta' || k === 'assets' || k === 'schemaVersion') ? v : mapStrings(v, k, fn)
  return out as unknown as GameDefinition
}

/** Rename a picture and everything that points at it. */
export function renameAsset(def: GameDefinition, oldName: string, newName: string): GameDefinition {
  const lit = new RegExp(`"${esc(oldName)}(?=#|")`, 'g')
  const next = rewrite(def, (path, s) => {
    if (PURE_IMAGE_PATH.test(path)) {
      const p = parseImageText(s)
      return p && p.name === oldName ? (p.cell === undefined ? newName : `${newName}#${p.cell}`) : s
    }
    return s.includes(`"${oldName}`) ? s.replace(lit, `"${newName}`) : s
  })
  return { ...next, assets: (def.assets ?? []).map(a => (a.name === oldName ? { ...a, name: newName } : a)) }
}

/** Take a picture out of the game: the manifest entry and every setting that named it (rules that name it just show no picture). */
export function removeAsset(def: GameDefinition, name: string): GameDefinition {
  const st = def.style
  let style = st
  if (st) {
    const keep = (t: string | undefined): string | undefined => (parseImageText(t)?.name === name ? undefined : t)
    const boards = st.boards ? Object.fromEntries(Object.entries(st.boards).map(([k, v]) => [k, parseImageText(v.image)?.name === name ? { ...v, image: undefined } : v])) : undefined
    const icons = st.icons ? Object.fromEntries(Object.entries(st.icons).filter(([, v]) => parseImageText(v)?.name !== name)) : undefined
    const zones = st.zones ? Object.fromEntries(Object.entries(st.zones).map(([k, v]) => [k, parseImageText(v.image)?.name === name ? { ...v, image: undefined } : v])) : undefined
    style = { ...st, backgroundImage: keep(st.backgroundImage), cardBackImage: keep(st.cardBackImage), ...(boards ? { boards } : {}), ...(icons ? { icons } : {}), ...(zones ? { zones } : {}) }
  }
  return {
    ...def,
    assets: (def.assets ?? []).filter(a => a.name !== name),
    style,
    vars: def.vars.map(v => (parseImageText(v.icon)?.name === name ? { ...v, icon: undefined } : v)),
  }
}

// ── Sheets ───────────────────────────────────────────────────────────────────

export function setSheet(name: string, sheet: SheetDef | undefined, message: string): Cmd {
  return def => {
    const a = assetByName(def, name)
    if (!a) return null
    const next: AssetRef = { ...a }
    if (sheet) next.sheet = sheet; else delete next.sheet
    return { def: { ...def, assets: (def.assets ?? []).map(x => (x.name === name ? next : x)) }, message }
  }
}

/** Clean a sheet for saving: no empty names, no zero gap or margin, names only if any is set. */
export function tidySheet(s: SheetDef): SheetDef {
  const out: SheetDef = { cols: s.cols, rows: s.rows }
  if (s.gap && s.gap > 0) out.gap = s.gap
  if (s.margin && s.margin > 0) out.margin = s.margin
  const total = s.cols * s.rows
  const names = (s.names ?? []).slice(0, total)
  if (names.some(n => n)) out.names = Array.from({ length: names.length }, (_, i) => names[i] ?? '')
  return out
}

/** Why a cell name cannot be used, in plain words; null when it is fine. */
export function cellNameProblem(n: string, others: readonly string[]): string | null {
  if (n === '') return null
  if (!NAME_OK.test(n)) return 'Use 1 to 40 characters: a to z, 0 to 9, - and _.'
  if (/^\d+$/.test(n)) return 'A name cannot be only digits: a number already means that cell.'
  if (others.includes(n)) return 'Another cell already has that name.'
  return null
}

// ── Piece types and how they are told apart ──────────────────────────────────

/**
 * Pieces carry no "type" a rule can read, so when a game has several piece types a per-type look is written as
 * `card.kind == "deck" ? (...) : ...`. This picks the property that tells the types apart.
 */
export function discriminator(def: GameDefinition): { prop: string; valueOf: (setId: string) => string } | null {
  const sets = def.components
  if (sets.length <= 1) return null
  for (const prop of ['kind', 'piece', 'type', 'pieceType']) {
    const clash = sets.some(s => Object.keys(s.product ?? {}).includes(prop) || valueIds(s.vars).includes(prop) || (s.items ?? []).some(i => i.props && prop in i.props))
    if (clash) continue
    const values = sets.map(s => (s.props && prop in s.props ? String(s.props[prop]) : s.id))
    if (new Set(values).size !== values.length) continue
    return { prop, valueOf: id => { const s = sets.find(x => x.id === id); return s?.props && prop in s.props ? String(s.props[prop]) : id } }
  }
  return null
}

function withDiscriminator(def: GameDefinition, prop: string): GameDefinition {
  return { ...def, components: def.components.map(s => (s.props && prop in s.props ? s : { ...s, props: { ...(s.props ?? {}), [prop]: s.id } })) }
}

const q = (s: string): string => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
const lit = (v: string | number | boolean): string => (typeof v === 'string' ? q(v) : String(v))

interface Chain { clauses: [string, string][]; rest: string }

function readGroup(text: string, from: number): { body: string; end: number } | null {
  if (text[from] !== '(') return null
  let depth = 0, inStr = false
  for (let i = from; i < text.length; i++) {
    const c = text[i]
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue }
    if (c === '"') inStr = true
    else if (c === '(') depth++
    else if (c === ')') { depth--; if (depth === 0) return { body: text.slice(from + 1, i), end: i + 1 } }
  }
  return null
}

/** Reads back what `chainText` wrote. Anything else is kept whole as the default. */
function parseChain(text: string, prop: string): Chain {
  const clauses: [string, string][] = []
  let rest = text.trim()
  const head = new RegExp(`^card\\.${prop} == "((?:[^"\\\\]|\\\\.)*)" \\? `)
  for (;;) {
    const m = head.exec(rest)
    if (!m) break
    const g = readGroup(rest, m[0].length)
    if (!g || !rest.slice(g.end).startsWith(' : ')) break
    clauses.push([m[1].replace(/\\(.)/g, '$1'), g.body])
    rest = rest.slice(g.end + 3).trim()
  }
  if (rest.startsWith('(') && readGroup(rest, 0)?.end === rest.length) rest = rest.slice(1, -1)
  return { clauses, rest }
}

function chainText(prop: string, c: Chain): string {
  return c.clauses.map(([id, e]) => `card.${prop} == ${q(id)} ? (${e}) : `).join('') + (c.clauses.length > 0 ? `(${c.rest || 'null'})` : c.rest)
}

export type Slot = 'image' | 'face' | 'back' | 'size' | 'label' | 'color'
const SLOT_DEFAULT: Record<Slot, string> = { image: 'null', face: '"plain"', back: 'null', size: '"m"', label: 'null', color: 'null' }

/** The expression one piece type has for a slot of `view.card`, or undefined when it has none of its own. */
export function getSlot(def: GameDefinition, slot: Slot, setId: string): string | undefined {
  const cur = def.view?.card?.[slot]
  if (typeof cur !== 'string' || cur.trim() === '') return undefined
  const d = discriminator(def)
  if (!d) return cur
  const chain = parseChain(cur, d.prop)
  const own = chain.clauses.find(([id]) => id === d.valueOf(setId))
  return own ? own[1] : chain.rest || undefined
}

/** Write (or with undefined, clear) the expression of one piece type. Several piece types are told apart by `card.<prop>`. */
export function writeSlot(def: GameDefinition, slot: Slot, setId: string, expr: string | undefined): GameDefinition {
  const card = { ...(def.view?.card ?? {}) } as Record<string, unknown>
  const d = discriminator(def)
  let base = def
  if (!d) {
    if (expr === undefined) delete card[slot]; else card[slot] = expr
  } else {
    base = withDiscriminator(def, d.prop)
    const value = d.valueOf(setId)
    const cur = typeof card[slot] === 'string' ? parseChain(card[slot] as string, d.prop) : { clauses: [], rest: '' }
    const clauses = cur.clauses.filter(([id]) => id !== value)
    if (expr !== undefined) clauses.push([value, expr])
    const rest = cur.rest || SLOT_DEFAULT[slot]
    if (clauses.length === 0 && cur.rest === '') delete card[slot]
    else card[slot] = chainText(d.prop, { clauses, rest })
  }
  const view = { ...(base.view ?? {}), card }
  return { ...base, view }
}

/** A literal like `"art"`, read back as the word; null for anything else (an expression). */
export function literalOf(expr: string | undefined): string | null {
  const m = /^"((?:[^"\\]|\\.)*)"$/.exec((expr ?? '').trim())
  return m ? m[1] : null
}

/** What a slot's expression says in words, for a short line under a control. */
export function describeImageExpr(def: GameDefinition, expr: string | undefined): string {
  if (!expr || expr.trim() === 'null') return 'No picture'
  const l = literalOf(expr)
  if (l !== null) {
    const p = parseImageText(l)
    if (p && assetByName(def, p.name)) return p.cell === undefined ? `Picture ${p.name}` : `Picture ${p.cell} from sheet ${p.name}`
  }
  const m = /^"([a-z0-9_-]+)#" \+ str\(/.exec(expr.trim())
  if (m && assetByName(def, m[1])) return `A different picture from sheet ${m[1]} for each piece`
  return 'Chosen by a rule you wrote'
}

// ── Mapping a sheet to the pieces of a type ──────────────────────────────────

export type Scalar = string | number | boolean

export interface PieceEntry { key: string; label: string; props: Record<string, Scalar> }
export interface Identity {
  kind: 'index' | 'item' | 'product'
  /** Property names that tell the pieces apart (product keys), when kind is product. */
  props: string[]
  entries: PieceEntry[]
  /** The expression that gives a piece's key; matches `entries[i].key`. */
  keyExpr: string
}

/** The pieces of a type, one entry for each different picture they may need. */
export function identityOf(set: ComponentSet): Identity {
  const product = Object.entries(set.product ?? {})
  const items = set.items ?? []
  if (product.length > 0) {
    const props = product.map(([k]) => k)
    let combos: Record<string, Scalar>[] = [{}]
    for (const [k, values] of product) combos = combos.flatMap(c => values.map(v => ({ ...c, [k]: v })))
    const entries = combos.slice(0, 400).map(c => ({ key: props.map(p => String(c[p])).join('|'), label: props.map(p => String(c[p])).join(' '), props: c }))
    return { kind: 'product', props, entries, keyExpr: props.map(p => `str(card.${p})`).join(' + "|" + ') }
  }
  if (items.length > 0) {
    return { kind: 'item', props: [], entries: items.slice(0, 400).map(i => ({ key: i.id, label: i.id, props: {} })), keyExpr: 'str(card.item)' }
  }
  const n = Math.max(1, Math.min(400, set.count ?? 1))
  return { kind: 'index', props: [], entries: Array.from({ length: n }, (_, i) => ({ key: String(i), label: `Piece ${i + 1}`, props: {} })), keyExpr: 'card.index' }
}

export type MapMode = 'order' | 'property' | 'manual'

/**
 * The expression that gives each piece its own picture. `cells[i]` is the cell of `identity.entries[i]` (null for none).
 * For pieces told apart by their properties the lookup goes by those properties, so it never depends on the order the
 * engine happens to make the pieces in: the mistake that once showed the wrong picture on every card.
 */
export function mappingExpr(sheetName: string, sheet: SheetDef, id: Identity, cells: (number | null)[], axes?: { rows: Scalar[] | null; rowProp: string | null; cols: Scalar[] | null; colProp: string | null }): string {
  const head = `"${sheetName}#" + `
  if (axes && id.kind === 'product' && (axes.rowProp || axes.colProp)) {
    const colPart = axes.colProp && axes.cols ? `indexOf([${axes.cols.map(lit).join(', ')}], card.${axes.colProp})` : null
    const rowPart = axes.rowProp && axes.rows ? `indexOf([${axes.rows.map(lit).join(', ')}], card.${axes.rowProp})` : null
    if (rowPart && colPart) return `${head}str(${rowPart} * ${sheet.cols} + ${colPart})`
    return `${head}str(${rowPart ?? colPart})`
  }
  if (id.kind === 'index') {
    const off = (cells[0] ?? 0)
    if (cells.every((c, i) => c === i + off)) return `${head}str(card.index${off > 0 ? ` + ${off}` : ''})`
    return `${head}str(at([${cells.map(c => c ?? -1).join(', ')}], card.index))`
  }
  const keys = id.entries.map(e => q(e.key)).join(', ')
  return `${head}str(at([${cells.map(c => c ?? -1).join(', ')}], indexOf([${keys}], ${id.keyExpr})))`
}

/** Sets that hold pieces which can use art: for the pickers. */
export function pieceSets(def: GameDefinition): ComponentSet[] { return def.components }

// ── Boards on a picture ──────────────────────────────────────────────────────

export const pictureAspect = (a: AssetRef | undefined): number | null => (a?.width && a?.height ? a.width / a.height : null)

export function boardById(def: GameDefinition, id: string): BoardDef | undefined { return (def.boards ?? []).find(b => b.id === id) }

export function patchBoard(def: GameDefinition, id: string, fn: (b: BoardDef) => BoardDef): GameDefinition {
  return { ...def, boards: (def.boards ?? []).map(b => (b.id === id ? fn(b) : b)) }
}

export function patchStyle(def: GameDefinition, fn: (s: NonNullable<GameDefinition['style']>) => NonNullable<GameDefinition['style']>): GameDefinition {
  return { ...def, style: fn(def.style ?? {}) }
}

export type { CmdResult }
