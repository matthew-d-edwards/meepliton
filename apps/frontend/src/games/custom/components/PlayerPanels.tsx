import { useEffect, useId, useState } from 'react'
import type { PlayerView, VarView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { teamMark } from './teams'
import { ZoneView } from './ZoneView'

export interface ZoneProps {
  selectable: ReadonlyMap<string, string>
  selectedIds: ReadonlySet<string>
  dimUnselectable: boolean
  onPick: (id: string) => void
}

function Vars({ vars }: { vars: VarView[] }) {
  if (vars.length === 0) return null
  return (
    <ul className={styles.chips} aria-label="Values">
      {vars.map(v => <li key={v.id} className={styles.chip}>{v.label}: {String(v.value)}</li>)}
    </ul>
  )
}

interface OpponentProps extends ZoneProps {
  player: PlayerView
  zones: ZoneModel[]
  isCurrent: boolean
  /** Replaces "Taking turn" (e.g. "Choosing" or "Can act" when several players are active). */
  turnTag?: string
  isTeammate: boolean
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
function summary(player: PlayerView, zones: ZoneModel[]): string {
  const bits = [...player.vars.map(v => `${v.label} ${String(v.value)}`), ...zones.map(z => `${z.label} ${z.count}`)]
  return bits.join(' \u00b7 ')
}

export function OpponentPanel({ player, zones, isCurrent, turnTag = 'Taking turn', isTeammate, ...zoneProps }: OpponentProps) {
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
        <h3 className={styles.playerName}>{player.name}</h3>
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
            <Vars vars={player.vars} />
            <div className={styles.zoneList}>
              {zones.map(z => <ZoneView key={z.key} zone={z} {...zoneProps} />)}
            </div>
          </div>
        )}
    </section>
  )
}

interface MyProps extends ZoneProps {
  me: PlayerView | undefined
  zones: ZoneModel[]
}

export function MyArea({ me, zones, ...zoneProps }: MyProps) {
  if (!me) return null
  const mark = teamMark(me.team)
  const team = me.team === 0 ? styles.teamA : me.team === 1 ? styles.teamB : ''
  return (
    <section className={`${styles.panel} ${styles.mine}`} aria-label={`You, ${me.name}`}>
      <div className={styles.panelHead}>
        <h3 className={styles.playerName}>You ({me.name})</h3>
        {mark && <span className={`${styles.teamTag} ${team}`}><span aria-hidden="true">{mark.glyph} </span>{mark.name}</span>}
      </div>
      <Vars vars={me.vars} />
      <div className={styles.zoneList}>
        {zones.map(z => <ZoneView key={z.key} zone={z} {...zoneProps} />)}
      </div>
    </section>
  )
}
