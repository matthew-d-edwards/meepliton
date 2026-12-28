// What a face shows (format reference, 40.1): a piece's own values laid out on bands, corners and the middle.
import type { CSSProperties } from 'react'
import type { ShownView } from '../../../engine/types'
import styles from '../look.module.css'
import { RichText } from '../richText'
import { readableOn, validHex } from '../theme'
import { GameImage } from './GameImage'

const PALETTE = new Set(['red', 'blue', 'green', 'gold', 'dark', 'plain', 'gray'])
const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
const BANDS = ['top', 'center', 'bottom'] as const

/** Which cells of a 3 x 3 grid hold n marks, laid out as on a die or a domino. */
const PIPS: Record<number, number[]> = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8], 7: [0, 2, 3, 4, 5, 6, 8], 8: [0, 1, 2, 3, 5, 6, 7, 8], 9: [0, 1, 2, 3, 4, 5, 6, 7, 8],
}

/** The colour the whole face is painted, when something shown says so: a hex colour or a palette name. */
export function faceColor(shows: readonly ShownView[]): string | undefined {
  return shows.filter(s => s.at === 'face' && s.as === 'color' && s.color).at(-1)?.color
}

/** The picture that covers the whole face, when something shown is one. */
export const faceImage = (shows: readonly ShownView[]) => shows.find(s => s.at === 'face' && s.as === 'image' && s.image)?.image ?? null

/** A colour as the two custom properties a swatch or a band reads; a palette name is left to the stylesheet. */
function paint(color: string | undefined): { style?: CSSProperties; name?: string } {
  if (!color) return {}
  const hex = validHex(color)
  if (hex) return { style: { '--sc': hex, '--st': readableOn(hex) } as CSSProperties }
  return PALETTE.has(color) ? { name: color } : {}
}

/** The one thing a face too small for its layout still shows. */
function chief(shows: readonly ShownView[]): ShownView | undefined {
  const drawn = shows.filter(s => s.at !== 'face' && s.as !== 'color')
  return drawn.find(s => s.at === 'center' && s.as === 'image') ?? drawn.find(s => s.as === 'symbols' && s.at === 'center')
    ?? drawn.find(s => s.as === 'badge') ?? drawn.find(s => s.as === 'symbols') ?? drawn.find(s => s.at === 'center') ?? drawn[0]
}

function Marks({ s, alone }: { s: ShownView; alone: boolean }) {
  const n = s.count ?? 0
  const mark = (i: number) => (s.image
    ? <GameImage key={i} className={styles.markImg} image={s.image} alt="" decorative fit="contain" />
    : <span key={i} className={styles.pip} />)
  // The whole number is written when there are more marks than are drawn.
  const more = s.text && Number(s.text) > n ? <span className={styles.more}>{s.text}</span> : null
  if (alone && PIPS[n] && !more) {
    return <span className={styles.pips} data-n={n}>{Array.from({ length: 9 }, (_, i) => (PIPS[n]!.includes(i) ? mark(i) : <span key={i} />))}</span>
  }
  return <span className={styles.marks} data-n={n}>{Array.from({ length: n }, (_, i) => mark(i))}{more}</span>
}

function One({ s, alone = false }: { s: ShownView; alone?: boolean }) {
  if (s.as === 'image') return s.image ? <GameImage className={styles.shownImg} image={s.image} alt="" decorative fit="contain" /> : null
  if (s.as === 'symbols') return <Marks s={s} alone={alone} />
  if (s.as === 'color') { const p = paint(s.color); return <span className={styles.swatch} data-color={p.name} style={p.style} /> }
  if (s.as === 'badge') return <span className={styles.badge}><RichText text={s.text ?? ''} /></span>
  // A long word on a narrow face is written smaller before any of it is cut.
  const longest = Math.max(1, ...(s.text ?? '').split(/\s+/).map(w => w.length))
  return <span className={styles.words} style={{ fontSize: `max(7px, min(1em, ${Math.floor(155 / longest)}cqw))` }}><RichText text={s.text ?? ''} /></span>
}

/**
 * The bands (top, middle, bottom) and the four corners of a face. Decorative: the piece's label and detail carry the same
 * values as words. `compact` (a face too small to lay out) draws the one thing that matters most, in the middle (and a number's word).
 */
export function Shows({ shows, compact, covered = false }: { shows: readonly ShownView[]; compact: boolean; covered?: boolean }) {
  if (compact) {
    const s = chief(shows)
    // Over a picture a number keeps to a corner, so the picture is still what the piece is.
    const where = covered && s?.as === 'badge' ? 'corner' : ''
    // A number with a word in the middle (a rank and its suit) keeps both.
    const word = s?.as === 'badge' ? shows.find(x => x.at === 'center' && x.as === 'text') : undefined
    return s ? <span className={styles.shows} data-compact={where}><span className={styles.band} data-at="center"><One s={s} alone />{word && <One s={word} />}</span></span> : null
  }
  return (
    <span className={styles.shows}>
      {BANDS.map(at => {
        const all = shows.filter(s => s.at === at)
        if (all.length === 0) return at === 'center' ? <span key={at} className={styles.band} data-at={at} /> : null
        // A colour on a band paints the band; the rest is written on it.
        const fill = paint(all.find(s => s.as === 'color' && at !== 'center')?.color)
        const drawn = all.filter(s => !(s.as === 'color' && at !== 'center'))
        return (
          <span key={at} className={styles.band} data-at={at} data-color={fill.name} data-fill={fill.name || fill.style ? '' : undefined} style={fill.style}>
            {drawn.map((s, i) => <One key={i} s={s} alone={drawn.length === 1} />)}
          </span>
        )
      })}
      {CORNERS.map(at => {
        const all = shows.filter(s => s.at === at)
        return all.length === 0 ? null : <span key={at} className={styles.corner} data-at={at}>{all.map((s, i) => <One key={i} s={s} />)}</span>
      })}
    </span>
  )
}
