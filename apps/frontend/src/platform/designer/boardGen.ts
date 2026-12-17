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
}

export const EMPTY_PREVIEW: Preview = { spaces: [], links: [], aspect: 1, spaceCount: 0, linkCount: 0, skipped: false }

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

function pct(n: number): number { return Math.round(n * 10) / 10 }

function previewGrid(g: Extract<BoardGenerator, { kind: 'grid' }>): Preview {
  const rows = clampDim(g.rows)
  const cols = clampDim(g.cols)
  const counts = gridCounts(rows, cols, g.diagonals === true)
  const aspect = rows > 0 ? cols / rows : 1
  if (counts.spaces > MAX_SPACES || counts.spaces === 0) {
    return { spaces: [], links: [], aspect, spaceCount: counts.spaces, linkCount: counts.links, skipped: counts.spaces > 0 }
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
  return { spaces, links, aspect, spaceCount: counts.spaces, linkCount: counts.links, skipped: false }
}

function previewHex(g: Extract<BoardGenerator, { kind: 'hex' }>): Preview {
  const rows = clampDim(g.rows)
  const cols = clampDim(g.cols)
  const n = rows * cols
  const wUnits = cols + 0.5
  const hUnits = rows * 0.866 + 0.134
  const aspect = rows > 0 ? wUnits / hUnits : 1
  if (n > MAX_SPACES || n === 0) {
    // Interior hexes have six links; edges fewer. An estimate is good enough for a limit warning.
    return { spaces: [], links: [], aspect, spaceCount: n, linkCount: n * 6, skipped: n > 0 }
  }
  const spaces: PreviewSpace[] = []
  const links: PreviewLink[] = []
  const inside = (r: number, c: number): boolean => r >= 0 && c >= 0 && r < rows && c < cols
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ((c + 0.5 + (r % 2 === 1 ? 0.5 : 0)) / wUnits) * 100
      const y = ((r * 0.866 + 0.5) / hUnits) * 100
      spaces.push({ id: `${r},${c}`, label: `row ${r + 1}, column ${c + 1}`, x: pct(x), y: pct(y), w: pct(100 / wUnits), h: pct(100 / hUnits * 0.9), outline: 'hex', props: { row: r, col: c } })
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
  return { spaces, links, aspect, spaceCount: n, linkCount: links.length, skipped: false }
}

function previewTrack(g: Extract<BoardGenerator, { kind: 'track' }>): Preview {
  const count = clampDim(g.count)
  const loop = g.loop === true
  const linkCount = count < 2 ? 0 : (loop ? count * 2 : (count - 1) * 2)
  const perRow = Math.min(10, Math.max(1, count))
  const rowsN = Math.max(1, Math.ceil(count / perRow))
  const aspect = perRow / rowsN
  if (count > MAX_SPACES || count === 0) {
    return { spaces: [], links: [], aspect, spaceCount: count, linkCount, skipped: count > 0 }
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
  return { spaces, links, aspect, spaceCount: count, linkCount: links.length, skipped: false }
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
