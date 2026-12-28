import { useId } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { CardView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { Marks } from './Marks'
import { CardBack, CardFace, describeCard } from './Cards'
import { CountChip } from './CountChip'
import { PieceTree } from './PieceTree'
import { onKey } from '../targets'
import { useArtContext } from '../StyleContext'
import { toImageRef, useImageRatio } from '../images'
import { RichText, spoken } from '../richText'
import { useTable } from '../TableContext'
import { stateWords } from './BoardView'
import { GameImage } from './GameImage'

interface Props {
  zone: ZoneModel
  selectable: ReadonlyMap<string, string>
  selectedIds: ReadonlySet<string>
  dimUnselectable: boolean
  onPick: (id: string) => void
  onPlace?: (zone: string) => (() => void) | undefined
}

/** Some piece here is drawn as a picture (full art or framed): the zone gives it more room. */
const hasArt = (cards: readonly CardView[]): boolean => cards.some(c => (c.face === 'art' || c.face === 'framed') && toImageRef(c.image) !== null)

export function ZoneView({ zone, selectable, selectedIds, dimUnselectable, onPick, onPlace }: Props) {
  const headingId = useId()
  const { cards, count, label, layout, visibility } = zone
  const { zones: zoneArt } = useArtContext()
  const mat = toImageRef(zoneArt[zone.id]?.image)
  const matRatio = useImageRatio(mat)
  const table = useTable()
  const dropOk = zone.owner === null && table.dragging !== null && table.dropTargets.has(zone.id)
  const dropAttrs = zone.owner === null ? { 'data-drop': zone.id, 'data-drop-ok': dropOk ? 'true' : undefined } : {}
  const stateText = stateWords(zone, table.players)
  // For the pointer only: the move's own button is the keyboard's way.
  const go = onPlace?.(zone.key)
  // A piece here that is not itself a choice counts as the place: it covers most of it.
  const press = go && { 'data-go': '', onClickCapture: (e: { target: EventTarget; stopPropagation: () => void }) => {
    if ((e.target as Element).closest('button, a')) return
    e.stopPropagation()
    go()
  } }
  if (zone.display === 'count') return <CountChip label={label} count={count} />
  // A count the viewer is not shown: the cards they do see are what there is to count.
  const shown: number | null = count ?? (cards === null ? null : cards.length)
  const noun = shown === 1 ? 'piece' : 'pieces'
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

  // A look never limits what can be chosen: a stack with a buried piece on offer is laid out so it can be reached.
  const stacked = layout === 'pile' && !cards?.slice(0, -1).some(c => selectable.has(c.id) || selectedIds.has(c.id))
  let body: ReactNode
  if (cards === null || (cards.length === 0 && !!count)) {
    // Also a place others can see whose pieces are all face down.
    const hidden = table.backs?.get(zone.key)
    const backs = <CardBack count={count} label={label} back={zone.back} text={zone.backLabel} spread={layout !== 'pile'} />
    body = count === 0 ? null : (
      <div className={styles.pile} data-pieces="pile">
        {hidden !== undefined && (selectable.has(hidden) || selectedIds.has(hidden))
          ? <button type="button" className={styles.backPick} aria-pressed={selectedIds.has(hidden)} aria-label={`${spoken(label)}: a face-down piece, ${table.actionNames.get(hidden)?.join(' or ') ?? 'choose'}`} onClick={() => onPick(hidden)}>{backs}</button>
          : backs}
      </div>
    )
  } else if (cards.length === 0) {
    body = null
  } else if (visibility === 'top' || stacked) {
    const top = cards[cards.length - 1]
    body = (
      <div
        className={`${styles.pile} ${(shown ?? 0) > 1 ? styles.stacked : ''}`}
        data-art={hasArt([top]) ? 'true' : undefined}
        data-pieces="pile"
        role="group"
        aria-label={`${spoken(label)}: top piece ${describeCard(top)},${shown} ${noun}`}
      >
        {renderCard(top)}
        {(shown ?? 0) > 1 && <span className={styles.badge} aria-hidden="true">{shown}</span>}
      </div>
    )
  } else {
    const cls = `${styles.cards} ${layout === 'fan' ? styles.fan : styles.row}`
    // Pieces here that this viewer is not shown (a card turned face down in a place others can see): a back each, not a bare number.
    const hiddenN = count !== null && count > cards.length ? count - cards.length : 0
    const backs = Array.from({ length: Math.min(hiddenN, 6) }, (_, i) => <CardBack key={`back${i}`} count={null} label={label} back={zone.back} text={zone.backLabel} />)
    body = (
      <div className={cls} data-art={hasArt(cards) ? 'true' : undefined} data-pieces={layout} role="group" aria-label={`${spoken(label)}, ${cards.length} ${cards.length === 1 ? 'piece' : 'pieces'}`}>
        {cards.map(renderCard)}
        {backs}
      </div>
    )
  }

  const empty = count === 0 && (cards === null || cards.length === 0)
  // A row or hand in view keeps the room of a piece while it has none, so nothing on the table moves when one arrives.
  const room = empty && cards !== null && layout !== 'pile'
  if (empty && !room) {
    return <p className={styles.zoneEmptyLine} data-shape={layout === 'pile' ? 'piece' : undefined} {...dropAttrs} {...press}><Marks at={zone.key} />{label}: empty{stateText ? ` (${stateText})` : ''}{dropOk && <strong className={styles.dropWord}> {'\u2193'} Drop here</strong>}</p>
  }
  if (room) body = <div className={styles.cards} data-pieces={layout}><span className={styles.pieceWrap} aria-hidden="true"><span className={styles.piece} data-size="hand" style={{ '--ea': 5 / 7 } as CSSProperties} /></span></div>
  const compact = (!room && (!cards?.length || visibility === 'top' || stacked)) && !mat
  const fit = zoneArt[zone.id]?.fit === 'cover' ? 'cover' : 'contain'
  return (
    <section className={`${styles.zone} ${compact ? styles.zoneCompact : ''}`} data-frame={zoneArt[zone.id]?.frame || undefined} aria-labelledby={headingId} {...dropAttrs} {...press}>
      <h3 id={headingId} className={zoneArt[zone.id]?.title === false && !dropOk ? 'sr-only' : styles.zoneHeading}><RichText text={label} />{room ? ': empty' : shown !== null && <> ({shown})</>}{dropOk && <strong className={styles.dropWord}> {'\u2193'} Drop here</strong>}</h3>
      <Marks at={zone.key} />
      {stateText && <p className={styles.zoneState}>{stateText}</p>}
      {mat
        ? (
          <div className={styles.mat} data-fit={fit} style={fit === 'contain' && matRatio ? { aspectRatio: String(matRatio) } : undefined}>
            <GameImage className={styles.matArt} image={mat} alt="" decorative fit={fit} />
            <div className={styles.matBody} data-room="">{body}</div>
          </div>
        )
        : body}
    </section>
  )
}
