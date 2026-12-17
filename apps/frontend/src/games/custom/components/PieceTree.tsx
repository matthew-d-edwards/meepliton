import { useEffect, useRef, useState } from 'react'
import type { CardView } from '../../../engine/types'
import styles from '../styles.module.css'
import { useTable } from '../TableContext'
import { countPieces, maxDepth, onKey, walk } from '../targets'
import { CardFace, describeCard } from './Cards'

/** Levels drawn before the rest sits behind an expand control. */
export const SHOW_LEVELS = 4

interface NodeProps {
  card: CardView
  depth: number
  zoneLabel: string
  owner: string | null
  /** An ancestor was expanded by the player: draw everything below it. */
  open: boolean
  /** Name shown beside the piece (always for carried pieces). */
  named: boolean
}

function actionNote(names: string[] | undefined): string {
  return names && names.length > 0 ? ` \u2014 ${names.join(' or ')}` : ''
}

/** The place "on this piece" as a target of its own, shown only when it can be chosen. */
function DropTarget({ card }: { card: CardView }) {
  const t = useTable()
  const key = onKey(card.id)
  const selected = t.selectedIds.has(key)
  if (!t.selectable.has(key) && !selected) return null
  const name = describeCard(card)
  return (
    <button
      type="button"
      className={`${styles.dropTarget} ${selected ? styles.dropSelected : ''}`}
      aria-pressed={selected}
      aria-label={`On ${name}${selected ? ', selected' : ''}${actionNote(t.actionNames.get(key))}`}
      onClick={() => t.onPick(key)}
    >
      <span aria-hidden="true">{selected ? '\u2713 ' : '+ '}</span>on {name}
    </button>
  )
}

/** A piece and, nested and visibly attached beneath it, every piece it carries. */
export function PieceNode({ card, depth, zoneLabel, owner, open, named }: NodeProps) {
  const t = useTable()
  const [expanded, setExpanded] = useState(false)
  // The Show/Hide button that was pressed is replaced by the other one: keep keyboard focus on it.
  const moreRef = useRef<HTMLButtonElement>(null)
  const wasExpanded = useRef(false)
  useEffect(() => {
    if (wasExpanded.current !== expanded) moreRef.current?.focus({ preventScroll: true })
    wasExpanded.current = expanded
  }, [expanded])
  const kids = card.on ?? []
  const showKids = kids.length > 0 && (depth < SHOW_LEVELS - 1 || open || expanded)
  const hidden = kids.length > 0 && !showKids
  const total = countPieces(kids)
  const choosable = (() => {
    let n = 0
    walk(kids, c => { if (t.selectable.has(c.id) || t.selectedIds.has(c.id) || t.selectable.has(onKey(c.id))) n++ })
    return n
  })()
  const hasParts = (card.parts ?? []).length > 0
  return (
    <li className={styles.node} data-depth={Math.min(depth, SHOW_LEVELS)}>
      <div className={styles.nodeRow}>
        <CardFace
          card={card}
          zoneLabel={zoneLabel}
          selectable={t.selectable.has(card.id)}
          selected={t.selectedIds.has(card.id)}
          dimmed={false}
          onPick={t.onPick}
          owner={owner}
          size={depth === 0 || hasParts ? 'hand' : 'small'}
          withName={named || depth > 0}
        />
        <DropTarget card={card} />
      </div>
      {hidden && (
        <button type="button" ref={moreRef} className={styles.moreBtn} aria-expanded="false" onClick={() => setExpanded(true)}>
          Show {total} more {total === 1 ? 'piece' : 'pieces'} on {describeCard(card)}
          {choosable > 0 ? ` (${choosable} can be chosen)` : ''}
        </button>
      )}
      {showKids && (
        <>
          {depth >= SHOW_LEVELS - 1 && expanded && (
            <button type="button" ref={moreRef} className={styles.moreBtn} aria-expanded="true" onClick={() => setExpanded(false)}>
              Hide the {total} {total === 1 ? 'piece' : 'pieces'} on {describeCard(card)}
            </button>
          )}
          <ul className={styles.tree} data-flat={depth >= SHOW_LEVELS - 1 ? 'true' : undefined} aria-label={`On ${describeCard(card)}`}>
            {kids.map(k => (
              <PieceNode key={k.id} card={k} depth={depth + 1} zoneLabel={zoneLabel} owner={owner} open={open || expanded} named />
            ))}
          </ul>
        </>
      )}
    </li>
  )
}

interface RootProps {
  card: CardView
  zoneLabel: string
  owner: string | null
  dimmed: boolean
}

/** A piece in a zone that carries pieces (or can be a target for them): the piece with its tree beneath. */
export function PieceTree({ card, zoneLabel, owner, dimmed }: RootProps) {
  const t = useTable()
  const deep = maxDepth(card)
  return (
    <ul className={`${styles.treeRoot} ${dimmed && !t.selectable.has(card.id) ? styles.dimmed : ''}`} data-deep={deep >= SHOW_LEVELS ? 'true' : undefined}>
      <PieceNode card={card} depth={0} zoneLabel={zoneLabel} owner={owner} open={false} named={false} />
    </ul>
  )
}
