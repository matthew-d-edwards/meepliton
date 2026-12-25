import { Fragment, useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import type { PlayerView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { teamMark } from './teams'
import { PlayerBody } from './PlayerBody'
import { RichText } from '../richText'
import { VarValue } from './VarValue'
import { useTable } from '../TableContext'

export interface ZoneProps {
  selectable: ReadonlyMap<string, string>
  selectedIds: ReadonlySet<string>
  dimUnselectable: boolean
  onPick: (id: string) => void
}

interface OpponentProps extends ZoneProps {
  player: PlayerView
  zones: ZoneModel[]
  isCurrent: boolean
  /** Replaces "Taking turn" (e.g. "Choosing" or "Can act" when several players are active). */
  turnTag?: string
  isTeammate: boolean
  /** `table.playerPanel` (section 18.2). */
  order?: string[] | null
}

/** The number on this player's pieces, when their pieces carry one. */
export function SeatMark({ id }: { id: string }) {
  const { marked, players } = useTable()
  const seat = players.findIndex(p => p.id === id)
  return (
    <>
      <span className={styles.seatDot} data-seat={seat % 6} aria-hidden="true" />
      {marked?.has(id) && <span className={styles.seatMark} aria-hidden="true">{seat + 1}</span>}
    </>
  )
}

/** True on a phone-width screen. */
function usePhone(): boolean {
  const q = '(max-width: 699px)'
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(q).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const m = window.matchMedia(q)
    const on = () => setPhone(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return phone
}

/** One line per opponent when collapsed: what they hold, in numbers. */
function summary(player: PlayerView, zones: ZoneModel[]): ReactNode {
  const bits = [
    ...player.vars.map(v => <Fragment key={`v|${v.id}`}><RichText text={v.label} /> <VarValue v={v} /></Fragment>),
    ...zones.map(z => <Fragment key={`z|${z.key}`}><RichText text={z.label} /> {z.count}</Fragment>),
  ]
  return bits.flatMap((b, i) => (i === 0 ? [b] : [' \u00b7 ', b]))
}

export function OpponentPanel({ player, zones, isCurrent, turnTag = 'Taking turn', isTeammate, order, ...zoneProps }: OpponentProps) {
  const phone = usePhone()
  const bodyId = useId()
  const [open, setOpen] = useState(false)
  // Something here can be chosen right now: never hide it.
  const pickable = zones.some(z => (z.cards ?? []).some(c => zoneProps.selectable.has(c.id) || zoneProps.selectedIds.has(c.id)))
  const collapsed = phone && !open && !pickable
  const mark = teamMark(player.team)
  const heading = `${player.name}${mark ? `, ${mark.name}` : ''}${isTeammate ? ', your teammate' : ''}`
  const team = player.team === 0 ? styles.teamA : player.team === 1 ? styles.teamB : ''
  return (
    <section
      className={`${styles.panel} ${isCurrent ? styles.panelActive : ''} ${isTeammate ? `${styles.teammate} ${team}` : ''}`}
      aria-label={heading}
    >
      <div className={styles.panelHead}>
        <h3 className={styles.playerName}><SeatMark id={player.id} />{player.name}</h3>
        {mark && <span className={`${styles.teamTag} ${team}`}><span aria-hidden="true">{mark.glyph} </span>{mark.name}</span>}
        {isCurrent && <span className={styles.turnTag}>{turnTag}</span>}
        {phone && !pickable && (
          <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn} ${styles.panelToggle}`} aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(o => !o)}>
            {open ? 'Hide' : 'Show'}<span className="sr-only"> {player.name}'s area</span>
          </button>
        )}
      </div>
      {collapsed
        ? <p className={styles.panelSummary}>{summary(player, zones)}</p>
        : (
          <div id={bodyId} className={styles.panelBody}>
            <PlayerBody vars={player.vars} zones={zones} order={order} {...zoneProps} />
          </div>
        )}
    </section>
  )
}

interface MyProps extends ZoneProps {
  me: PlayerView | undefined
  zones: ZoneModel[]
  order?: string[] | null
}

export function MyArea({ me, zones, order, ...zoneProps }: MyProps) {
  if (!me) return null
  const mark = teamMark(me.team)
  const team = me.team === 0 ? styles.teamA : me.team === 1 ? styles.teamB : ''
  return (
    <section className={`${styles.panel} ${styles.mine}`} aria-label={`You, ${me.name}`}>
      <div className={styles.panelHead}>
        <h3 className={styles.playerName}><SeatMark id={me.id} />You ({me.name})</h3>
        {mark && <span className={`${styles.teamTag} ${team}`}><span aria-hidden="true">{mark.glyph} </span>{mark.name}</span>}
      </div>
      <PlayerBody vars={me.vars} zones={zones} order={order} {...zoneProps} />
    </section>
  )
}
