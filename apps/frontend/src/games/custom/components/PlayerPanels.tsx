import type { PlayerView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { Marks } from './Marks'
import { teamMark } from './teams'
import { PlayerBody } from './PlayerBody'
import { useTable } from '../TableContext'

export interface ZoneProps {
  selectable: ReadonlyMap<string, string>
  selectedIds: ReadonlySet<string>
  dimUnselectable: boolean
  onPick: (id: string) => void
  onPlace?: (zone: string) => (() => void) | undefined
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

interface SeatProps extends ZoneProps {
  player: PlayerView
  zones: ZoneModel[]
  /** The viewer's own seat. */
  own?: boolean
  isCurrent?: boolean
  /** What the player is doing now ("Taking turn", "Choosing"), shown while it is them. */
  turnTag?: string
  isTeammate?: boolean
  /** Names of values and places, in the order to draw them. Unlisted ones follow. */
  order?: string[] | null
}

/**
 * One player at the table: a disc in their seat colour with their initial and seat number, their name, what they are
 * doing, their values, and their places (drawn small; pieces the viewer is not shown are a few backs and a count).
 */
export function Seat({ player, zones, own = false, isCurrent = false, turnTag = 'Taking turn', isTeammate = false, order, ...zoneProps }: SeatProps) {
  const { players } = useTable()
  const seat = Math.max(0, players.findIndex(p => p.id === player.id))
  const mark = teamMark(player.team)
  const team = player.team === 0 ? styles.teamA : player.team === 1 ? styles.teamB : ''
  const heading = own ? `You, ${player.name}` : `${player.name}${mark ? `, ${mark.name}` : ''}${isTeammate ? ', your teammate' : ''}`
  return (
    <section className={`${styles.seat} ${isTeammate ? team : ''}`} data-seat={seat % 6} data-own={own || undefined} data-current={isCurrent || undefined}
      aria-label={heading} aria-current={isCurrent ? 'true' : undefined}>
      <div className={styles.seatHead}>
        <span className={styles.avatar} aria-hidden="true">{[...player.name.trim()][0]?.toUpperCase() ?? '?'}<span className={styles.seatNo} data-seat-no="">{seat + 1}</span></span>
        <h3 className={styles.playerName}>{own ? 'You' : player.name}<span className="sr-only">, seat {seat + 1}</span></h3>
        {mark && <span className={`${styles.teamTag} ${team}`}><span aria-hidden="true">{mark.glyph} </span>{mark.name}</span>}
        {isCurrent && <span className={styles.turnTag}>{own ? 'Your turn' : turnTag}</span>}
        <Marks at={player.id} />
      </div>
      <PlayerBody vars={player.vars} zones={zones} order={order} held {...zoneProps} />
    </section>
  )
}
