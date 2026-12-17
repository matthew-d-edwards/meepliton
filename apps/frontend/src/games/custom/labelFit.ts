// Fits a piece's label into its face: balanced wrapping over a few lines, hyphenation for long words,
// a readable minimum size, and an ellipsis as the last resort. Pure: the caller supplies the text measurer.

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

/** Greedy wrap. With `hyphenate` false a word wider than the line makes it fail (null). */
function wrap(words: string[], width: number, size: number, measure: Measure, hyphenate: boolean): string[] | null {
  const lines: string[] = []
  let line = ''
  const push = () => { if (line !== '') { lines.push(line); line = '' } }
  for (const word of words) {
    const tryLine = line === '' ? word : `${line} ${word}`
    if (measure(tryLine, size) <= width) { line = tryLine; continue }
    push()
    if (measure(word, size) <= width) { line = word; continue }
    if (!hyphenate) return null
    // Break the word into pieces that each fit with a trailing hyphen.
    let rest = word
    while (measure(rest, size) > width) {
      let n = rest.length - 1
      while (n > 1 && measure(`${rest.slice(0, n)}-`, size) > width) n--
      if (n < 1) n = 1
      lines.push(`${rest.slice(0, n)}-`)
      rest = rest.slice(n)
    }
    line = rest
  }
  push()
  return lines
}

/** Narrowest width that still wraps into the same number of lines, so the lines come out even. */
function balance(words: string[], width: number, size: number, measure: Measure, count: number): string[] {
  let lo = 0
  let hi = width
  let best = wrap(words, width, size, measure, false) ?? []
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2
    const out = wrap(words, mid, size, measure, false)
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
  const attempt = (hyphenate: boolean): LabelFit | null => {
    for (let size = Math.max(top, opts.minFont); size >= opts.minFont; size--) {
      const rows = Math.min(opts.maxLines, Math.floor(h / (size * LINE_HEIGHT)))
      if (rows < 1) continue
      const greedy = wrap(words, w, size, measure, hyphenate)
      if (greedy === null || greedy.length > rows) continue
      // A word cut into three or more pieces reads badly: ask for a smaller size instead.
      if (hyphenate && greedy.length > words.length + 1) continue
      const lines = !hyphenate && greedy.length > 1 ? balance(words, w, size, measure, greedy.length) : greedy
      return { lines, font: size, truncated: false }
    }
    return null
  }
  const plain = attempt(false)
  const hyph = attempt(true)
  // Prefer whole words unless hyphenating buys a clearly bigger size.
  if (plain && (!hyph || plain.font >= Math.max(opts.minFont + 2, 13) || plain.font >= hyph.font * 0.8)) return plain
  if (hyph) return hyph
  // Last resort: the minimum size, as many lines as fit, the last one ellipsized.
  const size = opts.minFont
  const rows = Math.max(1, Math.min(opts.maxLines, Math.floor(h / (size * LINE_HEIGHT))))
  const all = wrap(words, w, size, measure, true) ?? [text]
  if (all.length <= rows) return { lines: all, font: size, truncated: false }
  const kept = all.slice(0, rows)
  const tail = all.slice(rows - 1).join(' ')
  kept[rows - 1] = ellipsize(tail, w, size, measure)
  return { lines: kept, font: size, truncated: true }
}
