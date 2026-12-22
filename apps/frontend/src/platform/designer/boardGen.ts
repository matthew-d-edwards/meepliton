// Client-side preview of the board generators (docs/specs/engine-core-format.md section 12.1).
// Ids, props and link kinds follow the generator table so designers see what the game will see.
import type { BoardDef, BoardGenerator, PropValue, SpaceOutline } from '../../engine/types'

export const MAX_SPACES = 400
export const MAX_LINKS = 800

export interface PreviewSpace { id: string; label: string; x: number; y: number; w: number; h: number; outline: SpaceOutline; props: Record<string, PropValue> }
export interface PreviewLink { id: string; from: string; to: string; kind: string; oneWay: boolean }
export interface Preview {
  spaces: PreviewSpace[]
  links: PreviewLink[]
  aspect: number
  /** Real counts, even when the preview itself was skipped for being too big. */
  spaceCount: number
  linkCount: number
  skipped: boolean
  /** Section 27: the corners of the cells (outline `point`), when the generator makes them. Not part of `spaces`. */
  corners: PreviewSpace[]
  /** Section 27: the sides between two corners (ids are corner ids), when the generator makes them. */
  sides: PreviewLink[]
  /** Which cells each corner belongs to, for dropping corners and sides that no remaining cell has (section 27.4). */
  cellsAt: Map<string, string[]>
}

export const EMPTY_PREVIEW: Preview = { spaces: [], links: [], aspect: 1, spaceCount: 0, linkCount: 0, skipped: false, corners: [], sides: [], cellsAt: new Map() }

const clampDim = (n: number): number => Math.max(0, Math.min(10000, Math.trunc(Number.isFinite(n) ? n : 0)))

function gridCounts(rows: number, cols: number, diagonals: boolean): { spaces: number; links: number } {
  if (rows < 1 || cols < 1) return { spaces: 0, links: 0 }
  const straight = 2 * (rows * (cols - 1) + (rows - 1) * cols)
  const diag = diagonals ? 4 * (rows - 1) * (cols - 1) : 0
  return { spaces: rows * cols, links: straight + diag }
}

const GRID_DIRS: { kind: string; dr: number; dc: number; diag: boolean }[] = [
  { kind: 'n', dr: -1, dc: 0, diag: false }, { kind: 'e', dr: 0, dc: 1, diag: false },
  { kind: 's', dr: 1, dc: 0, diag: false }, { kind: 'w', dr: 0, dc: -1, diag: false },
  { kind: 'ne', dr: -1, dc: 1, diag: true }, { kind: 'se', dr: 1, dc: 1, diag: true },
  { kind: 'sw', dr: 1, dc: -1, diag: true }, { kind: 'nw', dr: -1, dc: -1, diag: true },
]

function pct(n: number): number { return Math.round(n * 100) / 100 }

/** A corner's place on the lattice (section 27.2): whole numbers, so one id whichever cell it is reached from. */
interface Lattice { a: number; b: number }
const cornerId = (c: Lattice): string => `v${c.a},${c.b}`

/** Corners and sides of the cells, as section 27 writes them out. `own` gives a cell's corners clockwise; `at` their centre in percent. */
export function previewCorners(
  cells: { id: string; r: number; c: number }[], own: (r: number, c: number) => Lattice[], at: (k: Lattice) => { x: number; y: number }, w: number, h: number, sides: boolean,
): Pick<Preview, 'corners' | 'sides' | 'cellsAt'> & { cornerLinks: number } {
  const found = new Map<string, Lattice>()
  const cellsAt = new Map<string, string[]>()
  const sideSet = new Map<string, [Lattice, Lattice]>()
  let cornerLinks = 0
  for (const cell of cells) {
    const ks = own(cell.r, cell.c)
    ks.forEach((k, i) => {
      const id = cornerId(k)
      found.set(id, k)
      cellsAt.set(id, [...(cellsAt.get(id) ?? []), cell.id])
      cornerLinks++
      const nx = ks[(i + 1) % ks.length]
      const [f, t] = k.a < nx.a || (k.a === nx.a && k.b < nx.b) ? [k, nx] : [nx, k]
      sideSet.set(`${cornerId(f)}-${cornerId(t)}`, [f, t])
    })
  }
  const order = (x: Lattice, y: Lattice): number => x.a - y.a || x.b - y.b
  const corners: PreviewSpace[] = [...found.values()].sort(order).map(k => {
    const p = at(k)
    return { id: cornerId(k), label: `corner ${k.a + 1}, ${k.b + 1}`, x: pct(p.x), y: pct(p.y), w: pct(w), h: pct(h), outline: 'point' as const, props: { corner: true } }
  })
  const list: PreviewLink[] = sides
    ? [...sideSet.values()].sort((p, q) => order(p[0], q[0]) || order(p[1], q[1])).map(([f, t]) => ({ id: `${cornerId(f)}-${cornerId(t)}`, from: cornerId(f), to: cornerId(t), kind: 'side', oneWay: false }))
    : []
  return { corners, sides: list, cellsAt, cornerLinks }
}

function previewGrid(g: Extract<BoardGenerator, { kind: 'grid' }>): Preview {
  const rows = clampDim(g.rows)
  const cols = clampDim(g.cols)
  const counts = gridCounts(rows, cols, g.diagonals === true)
  const aspect = rows > 0 ? cols / rows : 1
  const wantCorners = g.corners === true
  const cornerTotal = wantCorners ? (rows + 1) * (cols + 1) : 0
  if (counts.spaces + cornerTotal > MAX_SPACES || counts.spaces === 0) {
    return { ...EMPTY_PREVIEW, aspect, spaceCount: counts.spaces + cornerTotal, linkCount: counts.links, skipped: counts.spaces > 0 }
  }
  const spaces: PreviewSpace[] = []
  const links: PreviewLink[] = []
  const w = 100 / cols
  const h = 100 / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      spaces.push({ id: `${r},${c}`, label: `row ${r + 1}, column ${c + 1}`, x: pct((c + 0.5) * w), y: pct((r + 0.5) * h), w: pct(w), h: pct(h), outline: 'rect', props: { row: r, col: c } })
      for (const d of GRID_DIRS) {
        if (d.diag && !g.diagonals) continue
        const rr = r + d.dr
        const cc = c + d.dc
        if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue
        links.push({ id: `${r},${c}-${rr},${cc}`, from: `${r},${c}`, to: `${rr},${cc}`, kind: d.kind, oneWay: true })
      }
    }
  }
  const extra = wantCorners
    ? previewCorners(
      spaces.map(sp => ({ id: sp.id, r: Number(sp.props.row), c: Number(sp.props.col) })),
      (r, c) => [{ a: r, b: c }, { a: r, b: c + 1 }, { a: r + 1, b: c + 1 }, { a: r + 1, b: c }],
      k => ({ x: (k.b / cols) * 100, y: (k.a / rows) * 100 }), 0.3 * w, 0.3 * h, g.sides === true)
    : null
  return {
    spaces, links, aspect, spaceCount: counts.spaces + (extra?.corners.length ?? 0), linkCount: counts.links + (extra ? extra.cornerLinks + extra.sides.length : 0), skipped: false,
    corners: extra?.corners ?? [], sides: extra?.sides ?? [], cellsAt: extra?.cellsAt ?? new Map(),
  }
}

const HEX_HEIGHT = 1.1547005383792515
const HEX_STEP = 0.75 * HEX_HEIGHT

function previewHex(g: Extract<BoardGenerator, { kind: 'hex' }>): Preview {
  const rows = clampDim(g.rows)
  const cols = clampDim(g.cols)
  const n = rows * cols
  // The engine's own measures (section 12.1): pointy-top hexes in odd-r layout, so the corners land exactly on the cells.
  const totalW = cols + 0.5
  const totalH = HEX_STEP * (rows - 1) + HEX_HEIGHT
  const aspect = rows > 0 ? Math.round((totalW / totalH) * 100) / 100 : 1
  const wantCorners = g.corners === true
  // Corners of an r x c hex board: two lines of 2c+1 or 2c+2 per row pair, counted by drawing them.
  const cornerTotal = wantCorners && n > 0 ? previewCorners(Array.from({ length: n }, (_, i) => ({ id: '', r: Math.floor(i / cols), c: i % cols })), hexCorners, () => ({ x: 0, y: 0 }), 0, 0, false).corners.length : 0
  if (n + cornerTotal > MAX_SPACES || n === 0) {
    // Interior hexes have six links; edges fewer. An estimate is good enough for a limit warning.
    return { ...EMPTY_PREVIEW, aspect, spaceCount: n + cornerTotal, linkCount: n * 6, skipped: n > 0 }
  }
  const spaces: PreviewSpace[] = []
  const links: PreviewLink[] = []
  const inside = (r: number, c: number): boolean => r >= 0 && c >= 0 && r < rows && c < cols
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ((c + 0.5 + (r % 2 === 1 ? 0.5 : 0)) / totalW) * 100
      const y = ((HEX_HEIGHT / 2 + r * HEX_STEP) / totalH) * 100
      spaces.push({ id: `${r},${c}`, label: `row ${r + 1}, column ${c + 1}`, x: pct(x), y: pct(y), w: pct(100 / totalW), h: pct((HEX_HEIGHT / totalH) * 100), outline: 'hex', props: { row: r, col: c } })
      const odd = r % 2 === 1
      const dirs: [string, number, number][] = [
        ['e', 0, 1], ['w', 0, -1],
        ['ne', -1, odd ? 1 : 0], ['nw', -1, odd ? 0 : -1],
        ['se', 1, odd ? 1 : 0], ['sw', 1, odd ? 0 : -1],
      ]
      for (const [kind, dr, dc] of dirs) {
        const rr = r + dr
        const cc = c + dc
        if (inside(rr, cc)) links.push({ id: `${r},${c}-${rr},${cc}`, from: `${r},${c}`, to: `${rr},${cc}`, kind, oneWay: true })
      }
    }
  }
  const extra = wantCorners
    ? previewCorners(
      spaces.map(sp => ({ id: sp.id, r: Number(sp.props.row), c: Number(sp.props.col) })), hexCorners,
      k => ({ x: (k.b / 2 / totalW) * 100, y: (((Math.floor(k.a / 2) * 3 + (k.a % 2)) * (HEX_HEIGHT / 4)) / totalH) * 100 }),
      (0.3 * 100) / totalW, (0.3 * 100) / totalH, g.sides === true)
    : null
  return {
    spaces, links, aspect, spaceCount: n + (extra?.corners.length ?? 0), linkCount: links.length + (extra ? extra.cornerLinks + extra.sides.length : 0), skipped: false,
    corners: extra?.corners ?? [], sides: extra?.sides ?? [], cellsAt: extra?.cellsAt ?? new Map(),
  }
}

/** The six corners of a hex cell, clockwise from the top (section 27.2). */
function hexCorners(r: number, c: number): Lattice[] {
  const x = 2 * c + 1 + (r % 2)
  return [{ a: 2 * r, b: x }, { a: 2 * r + 1, b: x + 1 }, { a: 2 * r + 2, b: x + 1 }, { a: 2 * r + 3, b: x }, { a: 2 * r + 2, b: x - 1 }, { a: 2 * r + 1, b: x - 1 }]
}

function previewTrack(g: Extract<BoardGenerator, { kind: 'track' }>): Preview {
  const count = clampDim(g.count)
  const loop = g.loop === true
  const linkCount = count < 2 ? 0 : (loop ? count * 2 : (count - 1) * 2)
  const perRow = g.perRow ?? Math.min(10, Math.max(1, count))
  const rowsN = Math.max(1, Math.ceil(count / perRow))
  const aspect = perRow / rowsN
  if (count > MAX_SPACES || count === 0) {
    return { ...EMPTY_PREVIEW, aspect, spaceCount: count, linkCount, skipped: count > 0 }
  }
  const spaces: PreviewSpace[] = []
  const links: PreviewLink[] = []
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / perRow)
    const cInRow = i % perRow
    // Snake along the rows so neighbouring numbers stay next to each other.
    const c = r % 2 === 0 ? cInRow : perRow - 1 - cInRow
    spaces.push({ id: String(i), label: `step ${i + 1}`, x: pct((c + 0.5) / perRow * 100), y: pct((r + 0.5) / rowsN * 100), w: pct(100 / perRow * 0.8), h: pct(100 / rowsN * 0.8), outline: 'round', props: { index: i } })
  }
  for (let i = 0; i < count; i++) {
    const nx = i + 1 < count ? i + 1 : loop && count > 1 ? 0 : -1
    if (nx >= 0 && nx !== i) {
      links.push({ id: `${i}-${nx}`, from: String(i), to: String(nx), kind: 'next', oneWay: true })
      links.push({ id: `${nx}-${i}`, from: String(nx), to: String(i), kind: 'prev', oneWay: true })
    }
  }
  return { ...EMPTY_PREVIEW, spaces, links, aspect, spaceCount: count, linkCount: links.length }
}

export function previewGenerator(g: BoardGenerator | undefined): Preview {
  if (!g) return EMPTY_PREVIEW
  switch (g.kind) {
    case 'grid': return previewGrid(g)
    case 'hex': return previewHex(g)
    case 'track': return previewTrack(g)
  }
}

export function effectiveAspect(b: BoardDef, preview: Preview): number {
  return b.aspect && b.aspect > 0 ? b.aspect : b.generate ? preview.aspect : 1
}
