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

export function OpponentPanel({ player, zones, isCurrent, turnTag = 'Taking turn', isTeammate, ...zoneProps }: OpponentProps) {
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
      </div>
      <Vars vars={player.vars} />
      <div className={styles.zoneList}>
        {zones.map(z => <ZoneView key={z.key} zone={z} {...zoneProps} />)}
      </div>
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
