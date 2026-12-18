import { partsGrid } from './components/Cards'

/** A piece drawn smaller than this (px) is a dot, not a piece: past it the place shows a stack with a count instead. */
export const MIN_CELL = 10
/** More pieces than this are counted, not drawn side by side. */
const MAX_SIDE_BY_SIDE = 16

export type PlaceLayout =
  | { kind: 'one' }
  | { kind: 'grid'; cols: number; cell: number }
  /** The top piece with a count of what is under it. */
  | { kind: 'stack' }

/**
 * How a place (a board space, a link, or the cargo on a piece) lays its pieces out in a `w` x `h` box: one piece alone,
 * all of them side by side when each can still be MIN_CELL wide, otherwise the top piece with a count.
 * `shown` is how many pieces can be drawn, `total` how many there are (more when some are hidden from the viewer).
 */
export function placeLayout(shown: number, total: number, w: number, h: number): PlaceLayout {
  if (total <= 1) return { kind: 'one' }
  if (shown === total && total <= MAX_SIDE_BY_SIDE && w > 0 && h > 0) {
    const g = partsGrid(total, w, h)
    if (g.cell >= MIN_CELL) return { kind: 'grid', cols: g.cols, cell: Math.floor(g.cell) }
  }
  return { kind: 'stack' }
}
