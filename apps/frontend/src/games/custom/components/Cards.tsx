import type { CardView } from '../../../engine/types'
import styles from '../styles.module.css'

interface CardFaceProps {
  card: CardView
  zoneLabel: string
  selectable: boolean
  selected: boolean
  dimmed: boolean
  onPick: (id: string) => void
}

export function CardFace({ card, zoneLabel, selectable, selected, dimmed, onPick }: CardFaceProps) {
  const cls = [
    styles.card,
    selectable ? styles.selectable : '',
    selected ? styles.selected : '',
    dimmed && !selectable && !selected ? styles.dimmed : '',
  ].join(' ')
  if (selectable || selected) {
    return (
      <button
        type="button"
        className={cls}
        data-color={card.color}
        aria-pressed={selected}
        aria-label={`${card.label}, ${zoneLabel}`}
        onClick={() => onPick(card.id)}
      >
        <span className={styles.cardLabel}>{card.label}</span>
      </button>
    )
  }
  return (
    <div className={cls} data-color={card.color}>
      <span className={styles.cardLabel}>{card.label}</span>
    </div>
  )
}

export function CardBack({ count, label }: { count: number; label: string }) {
  if (count === 0) return <div className={styles.empty}>Empty</div>
  return (
    <div
      className={`${styles.card} ${styles.back} ${count > 1 ? styles.stacked : ''}`}
      role="group"
      aria-label={`${label}: ${count} ${count === 1 ? 'card' : 'cards'}, face down`}
    >
      <span className={styles.backCount} aria-hidden="true">{count}</span>
    </div>
  )
}
