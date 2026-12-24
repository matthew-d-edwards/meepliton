// Fits a piece's label into its face: balanced wrapping over a few lines, a readable minimum size, and an
// ellipsis as the last resort. A word is never broken. Pure: the caller supplies the text measurer.

export type Measure = (text: string, size: number) => number

export interface LabelFit {
  lines: string[]
  font: number
  truncated: boolean
}

export interface LabelOptions {
  maxFont: number
  minFont: number
  maxLines: number
}

/** Line height as a multiple of the font size (matches `.pieceLabel`). */
export const LINE_HEIGHT = 1.12

/** Greedy wrap; a word wider than the line makes it fail (null). */
function wrap(words: string[], width: number, size: number, measure: Measure): string[] | null {
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const tryLine = line === '' ? word : `${line} ${word}`
    if (measure(tryLine, size) <= width) { line = tryLine; continue }
    if (measure(word, size) > width) return null
    if (line !== '') lines.push(line)
    line = word
  }
  if (line !== '') lines.push(line)
  return lines
}

/** Narrowest width that still wraps into the same number of lines, so the lines come out even. */
function balance(words: string[], width: number, size: number, measure: Measure, count: number): string[] {
  let lo = 0
  let hi = width
  let best = wrap(words, width, size, measure) ?? []
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2
    const out = wrap(words, mid, size, measure)
    if (out !== null && out.length === count) { best = out; hi = mid } else lo = mid
  }
  return best
}

/** Cut text so it plus an ellipsis fits the width. */
function ellipsize(text: string, width: number, size: number, measure: Measure): string {
  let t = text
  while (t.length > 1 && measure(`${t}\u2026`, size) > width) t = t.slice(0, -1)
  return `${t.trimEnd()}\u2026`
}

/**
 * Chooses font size and lines for `label` in a `w` x `h` area (px). Always returns something readable
 * (or a clipped, ellipsized last resort) when the area can hold at least one line of the minimum size.
 */
export function fitLabel(label: string, w: number, h: number, measure: Measure, opts: LabelOptions): LabelFit | null {
  const text = label.replace(/\s+/g, ' ').trim()
  if (text === '' || w <= 0 || h <= 0) return null
  const words = text.split(' ')
  const top = Math.floor(Math.min(opts.maxFont, h * 0.55))
  for (let size = Math.max(top, opts.minFont); size >= opts.minFont; size--) {
    const rows = Math.min(opts.maxLines, Math.floor(h / (size * LINE_HEIGHT)))
    if (rows < 1) continue
    const greedy = wrap(words, w, size, measure)
    if (greedy === null || greedy.length > rows) continue
    return { lines: greedy.length > 1 ? balance(words, w, size, measure, greedy.length) : greedy, font: size, truncated: false }
  }
  // Last resort: the minimum size, long words and the last line ellipsized.
  const size = opts.minFont
  const rows = Math.max(1, Math.min(opts.maxLines, Math.floor(h / (size * LINE_HEIGHT))))
  // On one line the text is cut once, at its end.
  const cut = (rows === 1 ? [text] : words).map(x => (measure(x, size) > w ? ellipsize(x, w, size, measure) : x))
  const all = wrap(cut, w, size, measure) ?? cut
  if (all.length <= rows) return { lines: all, font: size, truncated: cut.join(' ') !== text }
  const kept = all.slice(0, rows)
  kept[rows - 1] = ellipsize(all.slice(rows - 1).join(' '), w, size, measure)
  return { lines: kept, font: size, truncated: true }
}
