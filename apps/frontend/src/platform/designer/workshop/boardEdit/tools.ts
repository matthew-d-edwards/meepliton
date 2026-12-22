// The board editor's model: board shapes, brushes and the edits they make (plan: workshop-make-by-doing, 2.1).
// Every function is pure: it takes a definition (or board) and returns the next one, or the same object when nothing changed.
// Painting writes override entries into `boards[i].spaces`; an entry whose id matches a generated space merges into it (format 17),
// so an entry that states no x/y only changes what it states.
import type { BoardDef, BoardGenerator, GameDefinition, PropValue, SpaceOutline } from '../../../../engine/types'
import { uniqueId, uniqueLabel } from '../../fields'
import { MAX_SPACES, Preview, PreviewSpace, previewGenerator } from '../../boardGen'
import type { CmdResult } from '../commands'
import { takeOff } from './placing'

type Space = NonNullable<BoardDef['spaces']>[number]
/** An override entry: a space entry that may leave out its position. */
type Entry = Omit<Space, 'x' | 'y'> & { x?: number; y?: number; /** Section 26: this generated space is not made. */ off?: boolean }

/** The one place an entry without a position is stored (the engine accepts it; the editor's type for a hand-written space is stricter). */
const asSpaces = (list: Entry[]): Space[] => list as unknown as Space[]
const entriesOf = (b: BoardDef): Entry[] => (b.spaces ?? []) as unknown as Entry[]

// ── Shapes ───────────────────────────────────────────────────────────────────

export type ShapeKind = 'grid' | 'hex' | 'track' | 'ring'
export const SHAPES: { id: ShapeKind; label: string }[] = [
  { id: 'grid', label: 'Grid' }, { id: 'hex', label: 'Hex' }, { id: 'track', label: 'Track' }, { id: 'ring', label: 'Ring' },
]

export function shapeOf(g: BoardGenerator | undefined): ShapeKind | null {
  if (!g) return null
  if (g.kind === 'track') return g.loop === true ? 'ring' : 'track'
  return g.kind
}

export function defaultGenerator(shape: ShapeKind): BoardGenerator {
  switch (shape) {
    case 'grid': return { kind: 'grid', rows: 8, cols: 8 }
    case 'hex': return { kind: 'hex', rows: 6, cols: 6 }
    case 'track': return { kind: 'track', count: 10 }
    case 'ring': return { kind: 'track', count: 12, loop: true }
  }
}

/** The same board in another shape: a grid and a hex board keep their size; a track keeps its length when it can. */
export function reshape(g: BoardGenerator | undefined, shape: ShapeKind): BoardGenerator {
  const fresh = defaultGenerator(shape)
  if (!g) return fresh
  if ((shape === 'grid' || shape === 'hex') && (g.kind === 'grid' || g.kind === 'hex')) {
    const own = { ...(g.corners ? { corners: true } : {}), ...(g.corners && g.sides ? { sides: true } : {}) }
    return shape === 'grid' ? { kind: 'grid', rows: g.rows, cols: g.cols, ...(g.kind === 'grid' && g.diagonals ? { diagonals: true } : {}), ...own } : { kind: 'hex', rows: g.rows, cols: g.cols, ...own }
  }
  if ((shape === 'track' || shape === 'ring') && g.kind === 'track') return { kind: 'track', count: g.count, ...(g.perRow !== undefined ? { perRow: g.perRow } : {}), ...(shape === 'ring' ? { loop: true } : {}) }
  return fresh
}

const MIN_DIM = 1
export const spaceTotal = (g: BoardGenerator): number => (g.kind === 'track' ? g.count : g.rows * g.cols)

/** Spaces the board has once its corners are counted too: what the 400-space limit measures. */
export const spacesWithCorners = (g: BoardGenerator): number => (g.kind !== 'track' && g.corners === true ? previewGenerator(g).spaceCount : spaceTotal(g))

/** Does this generator fit a board (cells and corners together)? */
export const fits = (g: BoardGenerator): boolean => spacesWithCorners(g) <= MAX_SPACES

/** Corners on or off; sides need corners, so turning corners off turns sides off. Keys stay in the order the format writes them (after `cols`, after `diagonals`). */
export function withCorners(g: BoardGenerator, on: boolean): BoardGenerator {
  if (g.kind === 'track') return g
  const { corners: _c, sides: _s, ...rest } = g as BoardGenerator & { corners?: boolean; sides?: boolean }
  void _c; void _s
  return (on ? { ...rest, corners: true } : rest) as BoardGenerator
}
export function withSides(g: BoardGenerator, on: boolean): BoardGenerator {
  if (g.kind === 'track' || g.corners !== true) return g
  const { sides: _s, ...rest } = g as BoardGenerator & { sides?: boolean }
  void _s
  return (on ? { ...rest, sides: true } : rest) as BoardGenerator
}

/** Resize one way (rows, cols or count). Never beyond what the table can draw, never below one. */
export function resized(g: BoardGenerator, patch: { rows?: number; cols?: number; count?: number; perRow?: number }): BoardGenerator {
  if (g.kind === 'track') {
    const count = Math.max(MIN_DIM, Math.min(MAX_SPACES, Math.round(patch.count ?? g.count)))
    // A track drawn in one line stays one line; a longer one keeps the rows it was given.
    const perRow = patch.perRow !== undefined ? Math.max(1, Math.min(count, patch.perRow)) : g.perRow !== undefined && g.perRow >= g.count ? count : g.perRow
    return { ...g, count, ...(perRow !== undefined ? { perRow } : {}) }
  }
  let rows = Math.max(MIN_DIM, Math.round(patch.rows ?? g.rows))
  let cols = Math.max(MIN_DIM, Math.round(patch.cols ?? g.cols))
  // Over the limit: the side that was not just changed gives way, so the change asked for still happens.
  if (rows * cols > MAX_SPACES) {
    if (patch.rows !== undefined && patch.cols === undefined) rows = Math.floor(MAX_SPACES / cols)
    else if (patch.cols !== undefined && patch.rows === undefined) cols = Math.floor(MAX_SPACES / rows)
    else { rows = Math.min(rows, MAX_SPACES); cols = Math.max(1, Math.floor(MAX_SPACES / rows)) }
  }
  // Corners count too (section 27.6): give way on the side that was not just changed, a step at a time.
  if (g.corners === true) {
    const keep = patch.rows !== undefined && patch.cols === undefined ? 'rows' : 'cols'
    while (!fits({ ...g, rows, cols }) && (keep === 'rows' ? cols : rows) > MIN_DIM) { if (keep === 'rows') cols--; else rows-- }
    while (!fits({ ...g, rows, cols }) && (keep === 'rows' ? rows : cols) > MIN_DIM) { if (keep === 'rows') rows--; else cols-- }
  }
  return { ...g, rows, cols }
}

export const sameGenerator = (a: BoardGenerator, b: BoardGenerator): boolean => JSON.stringify(a) === JSON.stringify(b)

// ── Spaces as drawn here ─────────────────────────────────────────────────────

export interface EditSpace {
  id: string
  label: string
  /** True when the label is the generated or default one (nothing was written). */
  plainLabel: boolean
  x: number; y: number; w: number; h: number
  outline: SpaceOutline
  color: string | null
  kind: string | null
  /** Where it sits on a grid or hex board; the position in the list otherwise. */
  row: number
  col: number
  index: number
  /** Switched off (section 26): drawn as a hole that can be painted back, not part of the game. */
  off: boolean
  /** A cell is what paint reaches; corners and sides (section 27) are only drawn, and are where pieces can be set up. */
  type: 'cell' | 'corner' | 'side'
  /** A side's two corner ids. */
  ends?: [string, string]
}

/** `spaces` are the cells (holes included); `extras` the corners and sides that remain. */
export interface Resolved { preview: Preview; spaces: EditSpace[]; extras: EditSpace[]; aspect: number }

const str = (v: PropValue | undefined): string | null => (typeof v === 'string' ? v : null)

/** What the table will see: the generated spaces with their override entries merged in, then the hand-written ones. */
export function resolveSpaces(board: BoardDef): Resolved {
  const preview = previewGenerator(board.generate)
  const entries = entriesOf(board)
  const by = new Map(entries.map(e => [e.id, e]))
  const out: EditSpace[] = []
  const seen = new Set<string>()
  preview.spaces.forEach((ps: PreviewSpace, i) => {
    const o = by.get(ps.id)
    seen.add(ps.id)
    const props = { ...ps.props, ...(o?.props ?? {}) }
    const off = o?.off === true
    out.push({
      id: ps.id, label: o?.label ?? ps.label, plainLabel: o?.label === undefined, x: o?.x ?? ps.x, y: o?.y ?? ps.y, w: o?.w ?? ps.w, h: o?.h ?? ps.h,
      outline: off ? 'none' : o?.outline ?? ps.outline, color: o?.color ?? null, kind: str(o?.props?.shade),
      row: typeof props.row === 'number' ? props.row : 0, col: typeof props.col === 'number' ? props.col : i, index: i, off, type: 'cell',
    })
  })
  // Corners and sides that no remaining cell has go with the cells switched off (section 27.4).
  const gone = new Set(out.filter(s => s.off).map(s => s.id))
  const alive = (corner: string): boolean => (preview.cellsAt.get(corner) ?? []).some(id => !gone.has(id))
  const extras: EditSpace[] = []
  for (const c of preview.corners) {
    seen.add(c.id)
    if (!alive(c.id)) continue
    const o = by.get(c.id)
    extras.push({
      id: c.id, label: o?.label ?? c.label, plainLabel: o?.label === undefined, x: c.x, y: c.y, w: c.w, h: c.h, outline: 'point', color: o?.color ?? null, kind: null,
      row: 0, col: 0, index: out.length + extras.length, off: false, type: 'corner',
    })
  }
  const pos = new Map(preview.corners.map(c => [c.id, c] as const))
  for (const sd of preview.sides) {
    seen.add(sd.id)
    const a = pos.get(sd.from)
    const b = pos.get(sd.to)
    if (!a || !b) continue
    const share = (preview.cellsAt.get(sd.from) ?? []).some(id => !gone.has(id) && (preview.cellsAt.get(sd.to) ?? []).includes(id))
    if (!share) continue
    extras.push({
      id: sd.id, label: `side between ${a.label} and ${b.label}`, plainLabel: true, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: 0, h: 0, outline: 'point', color: null, kind: null,
      row: 0, col: 0, index: out.length + extras.length, off: false, type: 'side', ends: [sd.from, sd.to],
    })
  }
  for (const e of entries) {
    if (seen.has(e.id) || e.off === true) continue
    const i = out.length
    out.push({ id: e.id, label: e.label ?? e.id, plainLabel: e.label === undefined, x: e.x ?? 50, y: e.y ?? 50, w: e.w ?? 6, h: e.h ?? 6, outline: e.outline ?? 'rect', color: e.color ?? null, kind: str(e.props?.shade), row: 0, col: i, index: i, off: false, type: 'cell' })
  }
  const aspect = board.aspect && board.aspect > 0 ? board.aspect : board.generate ? preview.aspect : 1
  return { preview, spaces: out, extras, aspect }
}

// ── Brushes ──────────────────────────────────────────────────────────────────

/** What a paint stroke does: a kind (a value kept in the space's `shade` property (`kind` is a built-in name)) with an optional colour, or switch spaces off (a hole, section 26), or take paint away. */
export interface Brush { id: string; label: string; kind?: string; color?: string; off?: boolean; erase?: boolean }

export const PALETTE = ['dark', 'plain', 'gray', 'red', 'gold', 'green', 'blue'] as const
export const OFF_BRUSH: Brush = { id: 'off', label: 'Off', off: true }
export const ERASE_BRUSH: Brush = { id: 'erase', label: 'Clear', erase: true }
export const DEFAULT_BRUSHES: Brush[] = [
  { id: 'kind:dark|dark', label: 'dark', kind: 'dark', color: 'dark' },
  { id: 'kind:light|plain', label: 'light', kind: 'light', color: 'plain' },
]
export const brushId = (kind: string | undefined, color: string | undefined): string => `kind:${kind ?? ''}|${color ?? ''}`
export const makeBrush = (kind: string, color: string | undefined): Brush => ({ id: brushId(kind, color), label: kind || (color ?? ''), kind: kind || undefined, color })

/** The brushes already used on this board, so a painted board always offers its own paint back. */
export function brushesOf(board: BoardDef): Brush[] {
  const found: Brush[] = []
  for (const e of entriesOf(board)) {
    const kind = str(e.props?.shade) ?? undefined
    if (kind === undefined && e.color === undefined) continue
    const id = brushId(kind, e.color)
    if (!found.some(b => b.id === id)) found.push(makeBrush(kind ?? '', e.color))
  }
  return found
}

/** A hand-written space (it has its own position) cannot be switched off, only hidden; a generated one is taken out for real (section 26). */
const handWritten = (e: Entry): boolean => e.x !== undefined || e.y !== undefined

function paintEntry(e: Entry, brush: Brush): Entry | null {
  // A space that is off has nothing else written on it: painting it, or clearing it, brings it back first.
  if (e.off === true) {
    if (brush.off) return e
    if (brush.erase) return null
    e = { id: e.id }
  }
  if (brush.off && !handWritten(e)) return { id: e.id, off: true }
  const next: Entry = { ...e }
  const props: Record<string, PropValue> = { ...(e.props ?? {}) }
  if (brush.erase) {
    delete next.color
    delete props.shade
    if (next.outline === 'none') delete next.outline
  } else if (brush.off) {
    next.outline = 'none'
  } else {
    if (brush.color !== undefined) next.color = brush.color; else delete next.color
    if (brush.kind !== undefined) props.shade = brush.kind; else delete props.shade
    if (next.outline === 'none') delete next.outline
  }
  if (Object.keys(props).length > 0) next.props = props; else delete next.props
  // An entry that says nothing but its id has nothing to merge.
  return Object.keys(next).every(k => k === 'id') ? null : next
}

/** Paint these spaces. The same board comes back when nothing would change. */
export function paintBoard(board: BoardDef, ids: string[], brush: Brush): BoardDef {
  if (ids.length === 0) return board
  const list = entriesOf(board).map(e => ({ ...e }))
  for (const id of ids) {
    const at = list.findIndex(e => e.id === id)
    const base: Entry = at >= 0 ? list[at] : { id }
    const next = paintEntry(base, brush)
    if (at >= 0) { if (next) list[at] = next; else list.splice(at, 1) } else if (next) list.push(next)
  }
  return withEntries(board, list)
}

export function renameSpace(board: BoardDef, id: string, label: string): BoardDef {
  const text = label.trim()
  const list = entriesOf(board).map(e => ({ ...e }))
  const at = list.findIndex(e => e.id === id)
  const base: Entry = at >= 0 ? { ...list[at] } : { id }
  if (text) base.label = text; else delete base.label
  const next = Object.keys(base).every(k => k === 'id') ? null : base
  if (at >= 0) { if (next) list[at] = next; else list.splice(at, 1) } else if (next) list.push(next)
  return withEntries(board, list)
}

function withEntries(board: BoardDef, list: Entry[]): BoardDef {
  if (JSON.stringify(list) === JSON.stringify(board.spaces ?? [])) return board
  const next: BoardDef = { ...board }
  if (list.length > 0) next.spaces = asSpaces(list); else delete next.spaces
  return next
}

/** Resize a generated board. Override entries for spaces that are gone are dropped (an entry with its own position is hand-written and stays). */
export function withGenerator(board: BoardDef, g: BoardGenerator): BoardDef {
  const ids = new Set(previewGenerator(g).spaces.map(s => s.id))
  const keep = entriesOf(board).filter(e => e.x !== undefined || e.y !== undefined || ids.has(e.id))
  const next: BoardDef = { ...board, generate: g }
  if (keep.length > 0) next.spaces = asSpaces(keep); else delete next.spaces
  return next
}

/** Every other square: those whose row and column add up to an odd number (the second square of the first row is the first one painted). */
export function checkerIds(spaces: EditSpace[], within?: Set<string>): string[] {
  return spaces.filter(s => (!within || within.has(s.id)) && (s.row + s.col) % 2 === 1).map(s => s.id)
}

/** The spaces whose centres lie in the box between two spaces. */
export function rectIds(spaces: EditSpace[], a: EditSpace, b: EditSpace): string[] {
  const x0 = Math.min(a.x, b.x) - 0.5, x1 = Math.max(a.x, b.x) + 0.5
  const y0 = Math.min(a.y, b.y) - 0.5, y1 = Math.max(a.y, b.y) + 0.5
  return spaces.filter(s => s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1).map(s => s.id)
}

/** The space nearest in a direction (arrow keys). `aspect` is width over height so distances are even on screen. */
export function neighbour(spaces: EditSpace[], from: EditSpace, dir: 'left' | 'right' | 'up' | 'down', aspect: number): EditSpace | null {
  let best: EditSpace | null = null
  let bestScore = Infinity
  for (const s of spaces) {
    if (s.id === from.id) continue
    const dx = (s.x - from.x) * aspect
    const dy = s.y - from.y
    const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy
    const across = dir === 'right' || dir === 'left' ? Math.abs(dy) : Math.abs(dx)
    if (along <= 0.01 || across > along * 1.3 + 0.01) continue
    const score = along + across * 2
    if (score < bestScore) { bestScore = score; best = s }
  }
  return best
}

// ── Adding a board in a shape ────────────────────────────────────────────────

/** Add a board in this shape. It is not selected (that would open its details); the editor is pointed at it by id. */
export function addBoardShape(def: GameDefinition, shape: ShapeKind): CmdResult & { boardId: string } {
  const boards = def.boards ?? []
  const id = uniqueId(shape === 'grid' || shape === 'hex' ? 'board' : shape, boards.map(b => b.id))
  const base = SHAPES.find(s => s.id === shape)?.label ?? 'Board'
  const label = uniqueLabel(boards.length === 0 && (shape === 'grid' || shape === 'hex') ? 'Board' : base, boards.map(b => b.label))
  const board: BoardDef = { id, label, generate: defaultGenerator(shape) }
  return { def: { ...def, boards: [...boards, board] }, message: `Added a ${base.toLowerCase()} board.`, boardId: id }
}

export function editBoard(def: GameDefinition, boardId: string, fn: (b: BoardDef) => BoardDef): GameDefinition {
  const boards = def.boards ?? []
  const at = boards.findIndex(b => b.id === boardId)
  if (at < 0) return def
  const next = fn(boards[at])
  if (next === boards[at]) return def
  return { ...def, boards: boards.map((b, i) => (i === at ? next : b)) }
}

/**
 * Corners and sides on a generated grid or hex board (section 27). Turning corners off takes the sides with it, and pieces the start
 * placed on corners or sides that are gone are taken off too, so the game never asks for a space that is not there.
 */
export function setCornersAndSides(def: GameDefinition, boardId: string, patch: { corners?: boolean; sides?: boolean }): CmdResult | null {
  const board = (def.boards ?? []).find(b => b.id === boardId)
  const g = board?.generate
  if (!board || !g || g.kind === 'track') return null
  let next: BoardGenerator = g
  if (patch.corners !== undefined) next = withCorners(next, patch.corners)
  if (patch.sides !== undefined) {
    if (patch.sides && !(next.kind !== 'track' && next.corners === true)) return null
    next = withSides(next, patch.sides)
  }
  if (sameGenerator(next, g) || !fits(next)) return null
  const before = previewGenerator(g)
  const after = previewGenerator(next)
  const still = new Set([...after.corners.map(c => c.id), ...after.sides.map(x => x.id)])
  const lost = [...before.corners.map(c => c.id), ...before.sides.map(x => x.id)].filter(id => !still.has(id))
  let cur = editBoard(def, boardId, b => withGenerator(b, next))
  let note = ''
  if (lost.length > 0) {
    const r = takeOff(cur, boardId, lost)
    if (!('error' in r) && r.def !== cur) { cur = r.def; note = ' Pieces that started there are taken off.' }
  }
  const what = patch.corners !== undefined ? (patch.corners ? 'Corners on' : 'Corners off') : patch.sides ? 'Sides on' : 'Sides off'
  return { def: cur, message: `${what}.${note}` }
}
