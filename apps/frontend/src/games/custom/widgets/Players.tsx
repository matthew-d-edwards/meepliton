import type { PlayerView } from '../../../engine/types'
import styles from '../styles.module.css'
import css from './widgets.module.css'
import { MyArea, OpponentPanel } from '../components/PlayerPanels'
import { actionableIn } from './blocks'
import { Scroll, WidgetFrame } from './WidgetFrame'
import { useModel } from './context'
import type { WidgetProps } from './context'
import { playerStatus } from './Places'

const NO_ZONES: never[] = []

/** The viewer's own panel: name, values and the zones they hold. */
export function MeWidget(p: WidgetProps) {
  const m = useModel()
  if (!m.me) return null
  const mine = m.zonesOf(m.me.id)
  return (
    <WidgetFrame {...p} name={`You, ${m.me.name}`} region={false} hug mine actionable={actionableIn(m, mine)} className={css.meWidget}>
      <Scroll label="Your area">
        <MyArea me={m.withShownVars(m.me)} zones={mine} order={p.def.show ?? null} {...m.myZoneProps} />
      </Scroll>
    </WidgetFrame>
  )
}

/** Every other player: one panel each, teammates first. */
export function PlayersWidget(p: WidgetProps) {
  const m = useModel()
  const { opponents, teamsInPlay, myTeam, zonesOf } = m
  if (opponents.length === 0) return null
  const panel = (pl: PlayerView) => {
    const st = playerStatus(m, pl)
    const zones = zonesOf(pl.id)
    return (
      <OpponentPanel key={pl.id} player={pl} order={p.def.show ?? null} zones={zones.length ? zones : NO_ZONES} isCurrent={st.isCurrent} turnTag={st.turnTag === 'Taking turn' ? undefined : st.turnTag} isTeammate={st.isTeammate} {...m.zoneProps} />
    )
  }
  let list: JSX.Element
  if (teamsInPlay && myTeam !== null) {
    const mates = opponents.filter(o => o.team === myTeam)
    const others = opponents.filter(o => o.team !== myTeam)
    list = (
      <>
        {mates.length > 0 && <div className={styles.teamGroup}><h4 className={styles.groupHeading}>Your team</h4>{mates.map(panel)}</div>}
        {others.length > 0 && <div className={styles.teamGroup}><h4 className={styles.groupHeading}>Opposing team</h4>{others.map(panel)}</div>}
      </>
    )
  } else list = <>{opponents.map(panel)}</>
  const actionable = opponents.some(o => actionableIn(m, zonesOf(o.id)))
  return (
    <WidgetFrame {...p} name={typeof p.def.label === 'string' ? p.def.label : 'Players'} actionable={actionable} hug className={css.playersWidget}>
      <Scroll label="Players"><div className={css.playerList}>{list}</div></Scroll>
    </WidgetFrame>
  )
}
