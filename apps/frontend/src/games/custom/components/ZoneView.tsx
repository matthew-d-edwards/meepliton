import { useId } from 'react'
import type { ReactNode } from 'react'
import type { CardView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { CardBack, CardFace } from './Cards'
import { PieceTree } from './PieceTree'
import { onKey } from '../targets'
import { useEditHost } from '../EditHostContext'

interface Props {
  zone: ZoneModel
  selectable: ReadonlyMap<string, string>
  selectedIds: ReadonlySet<string>
  dimUnselectable: boolean
  onPick: (id: string) => void
}

export function ZoneView({ zone, selectable, selectedIds, dimUnselectable, onPick }: Props) {
  const headingId = useId()
  const editHost = useEditHost()
  const { cards, count, label, layout, visibility } = zone
  const noun = count === 1 ? 'card' : 'cards'
  const renderCard = (c: CardView) => {
    const carries = (c.on?.length ?? 0) > 0 || selectable.has(onKey(c.id)) || selectedIds.has(onKey(c.id))
    if (carries) return <PieceTree key={c.id} card={c} zoneLabel={label} owner={zone.owner} dimmed={dimUnselectable} />
    return (
      <CardFace
        key={c.id}
        card={c}
        zoneLabel={label}
        selectable={selectable.has(c.id)}
        selected={selectedIds.has(c.id)}
        dimmed={dimUnselectable}
        onPick={onPick}
        owner={zone.owner}
      />
    )
  }

  let body: ReactNode
  if (cards === null) {
    body = <CardBack count={count} label={label} />
  } else if (cards.length === 0) {
    body = <div className={styles.empty}>Empty</div>
  } else if (visibility === 'top' || layout === 'pile') {
    const top = cards[cards.length - 1]
    body = (
      <div
        className={`${styles.pile} ${count > 1 ? styles.stacked : ''}`}
        role="group"
        aria-label={`${label}: top card ${top.label}, ${count} ${noun}`}
      >
        {renderCard(top)}
        {count > 1 && <span className={styles.badge} aria-hidden="true">{count}</span>}
      </div>
    )
  } else {
    body = (
      <div
        className={`${styles.cards} ${layout === 'fan' ? styles.fan : styles.row}`}
        role="group"
        tabIndex={0}
        aria-label={`${label}, ${cards.length} ${cards.length === 1 ? 'card' : 'cards'}, scrollable`}
      >
        {cards.map(renderCard)}
      </div>
    )
  }

  const compact = cards === null || visibility === 'top' || layout === 'pile'
  return (
    <section className={`${styles.zone} ${compact ? styles.zoneCompact : ''}`} aria-labelledby={headingId} {...editHost?.attrs('place', zone.id)}>
      <h3 id={headingId} className={styles.zoneHeading}>{label} ({count})</h3>
      {body}
    </section>
  )
}
