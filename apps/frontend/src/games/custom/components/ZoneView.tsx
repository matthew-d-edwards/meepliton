import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { CardView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { CardBack, CardFace, describeCard } from './Cards'
import { CountChip } from './CountChip'
import { PieceTree } from './PieceTree'
import { onKey, walk } from '../targets'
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
}

/** Some piece here is drawn as a picture (full art or framed): the zone gives it more room. */
const hasArt = (cards: readonly CardView[]): boolean => cards.some(c => (c.face === 'art' || c.face === 'framed') && toImageRef(c.image) !== null)

/** A spread zone shows two rows of cards, the rest behind a "show all" button. */
function Spread({ cards, label, className, art, render }: { cards: CardView[]; label: string; className: string; art: string | undefined; render: (c: CardView) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState<{ limit: number; n: number } | null>(null) // null: draw everything and measure
  const limit = measured !== null && measured.n === cards.length ? measured.limit : null
  const setLimit = (v: null) => { void v; setMeasured(null) }
  const [all, setAll] = useState(false)
  const width = useRef(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || limit !== null) return
    const kids = Array.from(el.children) as HTMLElement[]
    if (kids.length === 0) return
    const top = kids[0].offsetTop
    const perRow = Math.max(kids.filter(k => k.offsetTop === top).length, 1)
    setMeasured({ limit: perRow * 2, n: cards.length })
  }, [limit, cards.length])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    width.current = el.clientWidth
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== width.current) { width.current = el.clientWidth; setLimit(null) }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const capped = !all && limit !== null && cards.length > limit
  const shown = capped && limit !== null ? cards.slice(0, limit) : cards
  const wasCapped = limit !== null && cards.length > limit
  return (
    <>
      <div ref={ref} className={className} data-art={art} role="group" tabIndex={0} aria-label={`${spoken(label)}, ${cards.length} ${cards.length === 1 ? 'piece' : 'pieces'}, scrollable`}>
        {shown.map(render)}
      </div>
      {(capped || (all && wasCapped)) && (
        <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn} ${styles.showAll}`} aria-expanded={all} onClick={() => setAll(a => !a)}>
          {all ? 'Show fewer' : `Show all ${cards.length}`}
        </button>
      )}
    </>
  )
}

/** The least visible strip a fanned card may leave: a comfortable touch target. */
const MIN_STRIP = 44

/**
 * A fan of art cards: the cards overlap only as much as it takes to fit the row, never leaving less than a 44 px strip of
 * each one. When even that does not fit the hand scrolls sideways, and says so in words (not only a scrollbar).
 */
function Fan({ cards, label, className, render }: { cards: CardView[]; label: string; className: string; render: (c: CardView) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ overlap: number; more: boolean }>({ overlap: 0, more: false })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const kids = Array.from(el.children) as HTMLElement[]
      const n = kids.length
      if (n < 2) { setFit(f => (f.overlap === 0 && !f.more ? f : { overlap: 0, more: false })); return }
      const cs = getComputedStyle(el)
      const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      const cardW = kids[0].offsetWidth
      if (cardW <= 0 || room <= 0) return
      const gap = 6
      const wanted = (room - cardW) / (n - 1)
      const strip = Math.max(MIN_STRIP, Math.min(wanted, cardW + gap))
      const overlap = Math.max(0, Math.round((cardW - strip) * 10) / 10)
      const more = cardW + (n - 1) * strip > room + 1
      setFit(f => (f.overlap === overlap && f.more === more ? f : { overlap, more }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [cards.length])
  const name = `${spoken(label)}, ${cards.length} ${cards.length === 1 ? 'piece' : 'pieces'}`
  return (
    <>
      <div ref={ref} className={className} data-art="true" data-fit="true" data-more={fit.more || undefined} role="group" tabIndex={0}
        aria-label={`${name}${fit.more ? ', scrollable' : ''}`} style={{ ['--fan-overlap' as string]: `${fit.overlap}px` }}>
        {cards.map(render)}
      </div>
      {fit.more && <p className={styles.fanHint}><span aria-hidden="true">{'\u2194'} </span>Slide sideways to see all {cards.length} pieces.</p>}
    </>
  )
}

export function ZoneView({ zone, selectable, selectedIds, dimUnselectable, onPick }: Props) {
  const headingId = useId()
  const { cards, count, label, layout, visibility } = zone
  const { zones: zoneArt } = useArtContext()
  const mat = toImageRef(zoneArt[zone.id]?.image)
  const matRatio = useImageRatio(mat)
  const table = useTable()
  const dropOk = zone.owner === null && table.dragging !== null && table.dropTargets.has(zone.id)
  const dropAttrs = zone.owner === null ? { 'data-drop': zone.id, 'data-drop-ok': dropOk ? 'true' : undefined } : {}
  const stateText = stateWords(zone, table.players)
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
    body = count === 0 ? null : hidden !== undefined && (selectable.has(hidden) || selectedIds.has(hidden))
      ? <button type="button" className={styles.backPick} aria-pressed={selectedIds.has(hidden)} aria-label={`${spoken(label)}: a face-down piece, ${table.actionNames.get(hidden)?.join(' or ') ?? 'choose'}`} onClick={() => onPick(hidden)}>{backs}</button>
      : backs
  } else if (cards.length === 0) {
    body = null
  } else if (visibility === 'top' || stacked) {
    const top = cards[cards.length - 1]
    body = (
      <div
        className={`${styles.pile} ${(shown ?? 0) > 1 ? styles.stacked : ''}`}
        data-art={hasArt([top]) ? 'true' : undefined}
        role="group"
        aria-label={`${spoken(label)}: top piece ${describeCard(top)},${shown} ${noun}`}
      >
        {renderCard(top)}
        {(shown ?? 0) > 1 && <span className={styles.badge} aria-hidden="true">{shown}</span>}
      </div>
    )
  } else {
    const interactive = cards.some(c => {
      let any = false
      walk([c], n => { if (selectable.has(n.id) || selectedIds.has(n.id) || selectable.has(onKey(n.id)) || selectedIds.has(onKey(n.id))) any = true })
      return any
    })
    const cls = `${styles.cards} ${layout === 'fan' ? styles.fan : styles.row}`
    // Pieces here that this viewer is not shown (a card turned face down in a place others can see): a back each, not a bare number.
    const hiddenN = count !== null && count > cards.length ? count - cards.length : 0
    const backs = Array.from({ length: Math.min(hiddenN, 6) }, (_, i) => <CardBack key={`back${i}`} count={null} label={label} back={zone.back} text={zone.backLabel} />)
    const artAttr = hasArt(cards) ? 'true' : undefined
    body = layout === 'fan' && artAttr
      ? <Fan cards={cards} label={label} className={cls} render={renderCard} />
      : layout === 'row' && !interactive && cards.length > 8
      ? <Spread cards={cards} label={label} className={cls} art={artAttr} render={renderCard} />
      : (
        <div className={cls} data-art={artAttr} role="group" tabIndex={0} aria-label={`${spoken(label)}, ${cards.length} ${cards.length === 1 ? 'piece' : 'pieces'}, scrollable`}>
          {cards.map(renderCard)}
          {backs}
        </div>
      )
  }

  if (count === 0 && (cards === null || cards.length === 0)) {
    return <p className={styles.zoneEmptyLine} {...dropAttrs}>{label}: empty{stateText ? ` (${stateText})` : ''}{dropOk && <strong className={styles.dropWord}> {'\u2193'} Drop here</strong>}</p>
  }
  const compact = (!cards?.length || visibility === 'top' || stacked) && !mat
  const fit = zoneArt[zone.id]?.fit === 'cover' ? 'cover' : 'contain'
  return (
    <section className={`${styles.zone} ${compact ? styles.zoneCompact : ''}`} data-frame={zoneArt[zone.id]?.frame || undefined} aria-labelledby={headingId} {...dropAttrs}>
      <h3 id={headingId} className={zoneArt[zone.id]?.title === false && !dropOk ? 'sr-only' : styles.zoneHeading}><RichText text={label} />{shown !== null && <> ({shown})</>}{dropOk && <strong className={styles.dropWord}> {'\u2193'} Drop here</strong>}</h3>
      {stateText && <p className={styles.zoneState}>{stateText}</p>}
      {mat
        ? (
          <div className={styles.mat} data-fit={fit} style={fit === 'contain' && matRatio ? { aspectRatio: String(matRatio) } : undefined}>
            <GameImage className={styles.matArt} image={mat} alt="" decorative fit={fit} />
            <div className={styles.matBody}>{body}</div>
          </div>
        )
        : body}
    </section>
  )
}
