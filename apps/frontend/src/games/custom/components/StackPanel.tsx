import { useEffect, useRef } from 'react'
import type { CardView } from '../../../engine/types'
import styles from '../styles.module.css'
import { TableContext, useTable } from '../TableContext'
import { countPieces } from '../targets'
import { PieceNode } from './PieceTree'

interface Props {
  title: string
  /** The place's own key, when the place itself can be chosen. */
  placeKey: string | null
  cards: CardView[]
  onClose: () => void
}

/** A stack opened out: every piece in it (top first), with what each carries, each pickable on its own. */
export function StackPanel({ title, placeKey, cards, onClose }: Props) {
  const t = useTable()
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'nearest' })
  }, [])
  const total = countPieces(cards)
  const placeSelectable = placeKey !== null && t.selectable.has(placeKey)
  const placeSelected = placeKey !== null && t.selectedIds.has(placeKey)
  const handle = (key: string) => {
    t.onPick(key)
    if (!t.keepOpen) onClose()
  }
  const here = { ...t, onPick: handle }
  const top = [...cards].reverse()
  return (
    <TableContext.Provider value={here}>
      <section
        ref={ref}
        className={styles.stackPanel}
        tabIndex={-1}
        aria-label={`${title}, ${total} ${total === 1 ? 'piece' : 'pieces'}`}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}
      >
        <div className={styles.stackHead}>
          <h4 className={styles.stackTitle}>{title}: {total} {total === 1 ? 'piece' : 'pieces'}</h4>
          <button type="button" className={`btn btn-secondary btn-sm ${styles.actionBtn}`} onClick={onClose}>Close</button>
        </div>
        {(placeSelectable || placeSelected) && placeKey !== null && (
          <button
            type="button"
            className={`btn btn-secondary ${styles.actionBtn} ${placeSelected ? styles.dropSelected : ''}`}
            aria-pressed={placeSelected}
            onClick={() => handle(placeKey)}
          >
            {placeSelected ? '\u2713 ' : ''}Choose {title} itself{t.actionNames.get(placeKey) ? ` \u2014 ${t.actionNames.get(placeKey)?.join(' or ')}` : ''}
          </button>
        )}
        <ul className={styles.stackList}>
          {top.map((c, i) => (
            <li key={c.id} className={styles.stackItem}>
              <span className={styles.stackPos}>{i === 0 ? 'Top' : i === top.length - 1 ? 'Bottom' : `${i + 1}`}</span>
              <ul className={styles.treeRoot}>
                <PieceNode card={c} depth={0} zoneLabel={title} owner={null} open={false} named />
              </ul>
            </li>
          ))}
        </ul>
      </section>
    </TableContext.Provider>
  )
}
