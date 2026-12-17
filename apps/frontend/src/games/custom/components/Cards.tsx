import type { CardView } from '../../../engine/types'
import styles from '../styles.module.css'
import { useAsset, useArtContext, useCardArt } from '../StyleContext'
import type { Art } from '../StyleContext'

const GLYPHS: Record<string, string> = {
  red: '\u25B2', blue: '\u25A0', green: '\u25C6', gold: '\u2605', dark: '\u25CF', plain: '\u25CB',
}
const SHORT_LABEL = 2

/** Plain-language name for a component, used in accessible names. */
export function describeCard(card: CardView): string {
  if (card.shape === 'disc') {
    return card.label.toLowerCase().includes(card.color) ? card.label : `${card.color} disc ${card.label}`.trim()
  }
  if (card.shape === 'tile') {
    const [a, b] = card.label.split('|')
    return b === undefined ? `tile ${card.label}` : `tile ${a.trim()} and ${b.trim()}`
  }
  return card.label
}

/** A component drawn on a board space; owns the image-error state for that piece. */
export function Piece({ card }: { card: CardView }) {
  return <Face card={card} cell art={useCardArt(card)} />
}

/** The drawn face of a component: a card, a round disc or a rectangular tile. */
export function Face({ card, cell = false, art }: { card: CardView; cell?: boolean; art: Art }) {
  if (art.src) {
    const img = <img className={styles.art} src={art.src} alt={card.label} onError={art.onError} draggable={false} />
    if (card.shape === 'disc') return <span className={`${styles.disc} ${styles.artShape} ${cell ? styles.inCell : ''}`} aria-hidden="true">{img}</span>
    if (card.shape === 'tile') return <span className={`${styles.tile} ${styles.artShape} ${cell ? styles.inCell : ''}`} aria-hidden="true">{img}</span>
    return img
  }
  if (card.shape === 'disc') {
    const short = card.label.length <= SHORT_LABEL
    return (
      <span className={`${styles.disc} ${cell ? styles.inCell : ''}`} data-color={card.color} aria-hidden="true">
        <span className={styles.discGlyph}>{GLYPHS[card.color] ?? GLYPHS.plain}</span>
        {short && card.label && <span className={styles.discLabel}>{card.label}</span>}
      </span>
    )
  }
  if (card.shape === 'tile') {
    const halves = card.label.split('|')
    return (
      <span className={`${styles.tile} ${cell ? styles.inCell : ''}`} data-color={card.color} aria-hidden="true">
        {halves.length === 2
          ? <>
              <span className={styles.tileHalf}>{halves[0].trim()}</span>
              <span className={styles.tileDivider} />
              <span className={styles.tileHalf}>{halves[1].trim()}</span>
            </>
          : <span className={styles.tileHalf}>{card.label}</span>}
      </span>
    )
  }
  return <span className={styles.cardLabel}>{card.label}</span>
}

interface CardFaceProps {
  card: CardView
  zoneLabel: string
  selectable: boolean
  selected: boolean
  dimmed: boolean
  onPick: (id: string) => void
}

export function CardFace({ card, zoneLabel, selectable, selected, dimmed, onPick }: CardFaceProps) {
  const art = useCardArt(card)
  const shapeCls = card.shape === 'disc' ? styles.discWrap : card.shape === 'tile' ? styles.tileWrap : styles.card
  const cls = [
    shapeCls,
    selectable ? styles.selectable : '',
    selected ? styles.selected : '',
    dimmed && !selectable && !selected ? styles.dimmed : '',
    art.src && card.shape === 'card' ? styles.withArt : '',
  ].join(' ')
  const name = describeCard(card)
  if (selectable || selected) {
    return (
      <button
        type="button"
        className={cls}
        data-color={card.color}
        aria-pressed={selected}
        aria-label={`${name}, ${zoneLabel}`}
        onClick={() => onPick(card.id)}
      >
        <Face card={card} art={art} />
      </button>
    )
  }
  return (
    <div className={cls} data-color={card.color} role={card.shape === 'card' ? undefined : 'img'} aria-label={card.shape === 'card' ? undefined : name}>
      <Face card={card} art={art} />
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
