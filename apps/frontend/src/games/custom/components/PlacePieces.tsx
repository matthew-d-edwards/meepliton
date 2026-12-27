import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { CardView } from '../../../engine/types'
import styles from '../styles.module.css'
import { Piece, ownerSeat } from './Cards'
import { useTable } from '../TableContext'
import { MIN_CELL, placeLayout } from '../placeLayout'
import { walk } from '../targets'

/** A piece that can be chosen on its own, where it is drawn. */
export interface Tap { target: string; selected: boolean; cue: boolean; label: string }

interface Props {
  /** Bottom to top. */
  cards: CardView[]
  /** How many pieces are here when the viewer is shown more than `cards`; null = just `cards`. */
  count?: number | null
  /** What is written on the backs of the pieces the viewer is not shown. */
  backLabel?: string
  /** Drawn as round tokens inside the space, not as cards. */
  token?: boolean
  /** The top piece's symbols can be chosen. */
  live?: boolean
  /** Which pieces can be chosen on their own (null for those that cannot). */
  taps?: (card: CardView) => Tap | null
  onTap?: (target: string) => void
  /** Stacked pieces get a count that opens them out. Absent: the count is only drawn. */
  onSee?: (el: HTMLElement) => void
  seeLabel?: (n: number) => string
  /** The pieces on a piece: drawn small, along its lower edge. */
  nested?: boolean
  /** Marks drawn over the pieces (a target marker, a tick). */
  children?: ReactNode
}

function useBox() {
  const ref = useRef<HTMLSpanElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setBox(p => (p.w === el.clientWidth && p.h === el.clientHeight ? p : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, box] as const
}

type Shared = Pick<Props, 'taps' | 'onTap'>

/** A card as a token: round, with its name, or its first letter when the name is long. */
// "Ada's Pawn" is a "P": whose it is is marked by the seat number, never by the colour alone.
const asToken = (card: CardView, players: readonly { name: string }[]): CardView => {
  const own = ownerSeat(card.label, players) >= 0 ? card.label.slice(card.label.indexOf("'s ") + 3) : card.label
  return { ...card, outline: 'round', aspect: 100, detail: undefined, label: card.label.length > 4 ? own.slice(0, 1) : card.label }
}

function Slot({ card, live, taps, onTap, token }: Shared & { card: CardView; live: boolean; token?: boolean }) {
  const tap = taps?.(card) ?? null
  const { players } = useTable()
  const kids = card.on ?? []
  return (
    <span className={styles.slot}>
      <Piece card={token && !card.parts?.length ? asToken(card, players) : card} owner={card.label} size="fit" interactiveParts={live} />
      {tap && onTap && <button type="button" className={styles.slotHit} title={tap.label} data-cue={tap.cue ? 'true' : undefined} aria-pressed={tap.selected} aria-label={tap.label} onClick={() => onTap(tap.target)} />}
      {kids.length > 0 && <PlacePieces cards={kids} nested taps={taps} onTap={onTap} />}
    </span>
  )
}

/**
 * Every piece on a place, whatever the place is (a board space, a link, another piece): alone, side by side while each
 * stays at least MIN_CELL wide, otherwise the top piece with a count. Pieces carried by a piece are drawn by this again.
 */
export function PlacePieces({ cards, count = null, backLabel, token = false, live = false, taps, onTap, onSee, seeLabel, nested = false, children }: Props) {
  const [ref, box] = useBox()
  const total = Math.max(cards.length, count ?? 0)
  const faceDown = cards.length === 0 && total > 0
  const lay = placeLayout(cards.length, total, box.w, box.h)
  const top = cards[cards.length - 1]
  const drawn = lay.kind === 'grid' ? cards : top ? [top] : []
  // Cargo too small to see is left out; the piece carrying it still says what it carries.
  const tiny = nested && (box.w < MIN_CELL || box.h < MIN_CELL)
  const counted = lay.kind === 'stack' && total > 1 && !faceDown && !tiny
  // Any piece at any depth, so the whole layer sits above the space's own button.
  const tappable = !tiny && taps !== undefined && cards.some(c => { let any = false; walk([c], n => { if (taps(n)) any = true }); return any })
  const buttons = tappable || (counted && onSee !== undefined)
  const slots = tiny ? null : drawn.map(c => <Slot key={c.id} card={c} token={token} live={live && c === top} taps={taps} onTap={onTap} />)
  return (
    <span ref={ref} className={`${styles.pieces} ${nested ? styles.carried : ''}`} data-up={live || buttons ? 'true' : undefined} aria-hidden={live || buttons ? undefined : 'true'}>
      {faceDown && <span className={styles.faceDown}>{!backLabel ? total : total > 1 ? `${backLabel} ${total}` : backLabel}</span>}
      {lay.kind === 'grid' ? <span className={styles.grid} style={{ '--cols': lay.cols, '--cell': `${lay.cell}px` } as CSSProperties}>{slots}</span> : slots}
      {counted && (onSee
        ? <button type="button" className={`${styles.badge} ${styles.seeBtn}`} aria-label={seeLabel ? seeLabel(total) : `See the ${total} pieces`} onClick={e => onSee(e.currentTarget)}>{total}</button>
        : <span className={styles.badge} aria-hidden="true">{total}</span>)}
      {children}
    </span>
  )
}
