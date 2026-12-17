import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { CardView } from '../../../engine/types'
import styles from '../styles.module.css'
import { useAsset, useArtContext } from '../StyleContext'
import { readableOn, validHex } from '../theme'

const PALETTE = new Set(['red', 'blue', 'green', 'gold', 'dark', 'plain', 'gray'])
/** A non-colour cue for palette colours, used when a piece has no image and no room for its label. */
const GLYPHS: Record<string, string> = {
  red: '\u25B2', blue: '\u25A0', green: '\u25C6', gold: '\u2605', dark: '\u25CF', plain: '\u25CB', gray: '\u25AC',
}
/** Below this many pixels a label is unreadable, so it is hidden (the accessible name stays). */
const MIN_FONT = 9
const MAX_FONT = 28

/** Plain-language name for a component, used in accessible names. */
export function describeCard(card: CardView): string {
  const label = card.label.trim()
  if (label === '') return `${card.color.startsWith('#') ? '' : `${card.color} `}piece`
  // A very short label ("K", "7") says nothing on its own: add the palette colour.
  if (label.length <= 3 && PALETTE.has(card.color) && !label.toLowerCase().includes(card.color)) return `${card.color} ${label}`
  return label
}

/** Quarter turns folded into 0-3. */
function turns(rotation: number): number {
  return ((Math.round(rotation) % 4) + 4) % 4
}

/** Width / height of the box a piece occupies once rotated. */
export function layoutAspect(card: CardView): number {
  const a = Number.isFinite(card.aspect) && card.aspect > 0 ? Math.min(Math.max(card.aspect, 10), 1000) / 100 : 0.7
  return turns(card.rotation) % 2 === 1 ? 1 / a : a
}

/** Font size (px) that fits the label into the face, or null when it cannot be read at all. */
function fitFont(w: number, h: number, chars: number): number | null {
  if (w <= 0 || h <= 0) return null
  const size = Math.min(h * 0.55, (w * 1.7) / Math.max(chars, 1), MAX_FONT)
  return size >= MIN_FONT ? Math.floor(size) : null
}

interface PieceProps {
  card: CardView
  /** `fit` fills the container it is in (board spaces); `hand` has its own base size. */
  size: 'fit' | 'hand'
}

/**
 * One piece, drawn only from its look data: outline, aspect, rotation, colour, image and label.
 * Decorative: whichever element wraps it supplies the accessible name.
 */
export function Piece({ card, size }: PieceProps) {
  const art = useAsset(card.image)
  const faceRef = useRef<HTMLSpanElement>(null)
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = faceRef.current
    if (!el) return
    const measure = () => setBox(prev => (prev.w === el.clientWidth && prev.h === el.clientHeight ? prev : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const hex = validHex(card.color)
  const palette = hex ? undefined : PALETTE.has(card.color) ? card.color : 'plain'
  const rot = turns(card.rotation)
  const font = fitFont(box.w, box.h, card.label.length)
  const showLabel = card.label !== '' && font !== null
  const showGlyph = !art.src && !showLabel && palette !== undefined
  const outerVars: Record<string, string | number> = { '--ea': layoutAspect(card) }
  const faceVars: Record<string, string | number> = {}
  if (hex) { faceVars['--pf'] = hex; faceVars['--pt'] = readableOn(hex) }
  if (font !== null) faceVars['--fs'] = `${font}px`
  faceVars['--gs'] = `${Math.max(Math.floor(Math.min(box.w, box.h) * 0.5), 0)}px`

  return (
    <span className={styles.piece} data-size={size} style={outerVars as CSSProperties} aria-hidden="true">
      <span
        ref={faceRef}
        className={`${styles.face} ${art.src ? styles.faceArt : ''}`}
        data-outline={card.outline === 'round' ? 'round' : 'rect'}
        data-rot={rot}
        data-odd={rot % 2 === 1 ? 'true' : undefined}
        data-color={palette}
        style={faceVars as CSSProperties}
      >
        {art.src
          ? <img className={styles.art} src={art.src} alt={card.label} onError={art.onError} draggable={false} />
          : showLabel
            ? <span className={styles.pieceLabel}>{card.label}</span>
            : showGlyph && box.w > 0 ? <span className={styles.glyph}>{GLYPHS[palette] ?? GLYPHS.plain}</span> : null}
      </span>
    </span>
  )
}

interface CardFaceProps {
  card: CardView
  zoneLabel: string
  selectable: boolean
  selected: boolean
  dimmed: boolean
  onPick: (id: string) => void
}

/** A piece in a zone (hand, row, pile): a button when it can be picked, otherwise a labelled image. */
export function CardFace({ card, zoneLabel, selectable, selected, dimmed, onPick }: CardFaceProps) {
  const cls = [
    styles.pieceWrap,
    selectable ? styles.selectable : '',
    selected ? styles.selected : '',
    dimmed && !selectable && !selected ? styles.dimmed : '',
  ].join(' ')
  const name = describeCard(card)
  if (selectable || selected) {
    return (
      <button type="button" className={cls} aria-pressed={selected} aria-label={`${name}, ${zoneLabel}`} onClick={() => onPick(card.id)}>
        <Piece card={card} size="hand" />
      </button>
    )
  }
  return (
    <div className={cls} role="img" aria-label={name}>
      <Piece card={card} size="hand" />
    </div>
  )
}

export function CardBack({ count, label }: { count: number; label: string }) {
  const { cardBackImage } = useArtContext()
  const art = useAsset(cardBackImage)
  if (count === 0) return <div className={styles.empty}>Empty</div>
  return (
    <div
      className={`${styles.card} ${styles.back} ${art.src ? styles.withArt : ''} ${count > 1 ? styles.stacked : ''}`}
      role="group"
      aria-label={`${label}: ${count} ${count === 1 ? 'card' : 'cards'}, face down`}
    >
      {art.src && <img className={styles.art} src={art.src} alt="" onError={art.onError} draggable={false} />}
      <span className={art.src ? styles.artCount : styles.backCount} aria-hidden="true">{count}</span>
    </div>
  )
}
