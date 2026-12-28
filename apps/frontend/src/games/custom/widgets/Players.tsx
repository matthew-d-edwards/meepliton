import type { PlayerView } from '../../../engine/types'
import styles from '../styles.module.css'
import css from './widgets.module.css'
import { Seat } from '../components/PlayerPanels'
import { actionableIn } from './blocks'
import { Scroll, WidgetFrame } from './WidgetFrame'
import { useClaims, useModel } from './context'
import type { WidgetProps } from './context'
import { playerStatus } from './Places'

const NO_ZONES: never[] = []

/** The viewer's own panel: name, values and the zones they hold. */
export function MeWidget(p: WidgetProps) {
  const m = useModel()
  const claimed = useClaims().me
  if (!m.me) return null
  // A place that has its own widget is drawn there, not here again, unless this widget's list asks for it.
  const asked = new Set(p.def.show ?? [])
  const left = (id: string): boolean => !claimed.has(id) || asked.has(id)
  const mine = m.zonesOf(m.me.id).filter(z => left(z.id))
  const me = m.withShownVars(m.me)
  const own = me.vars.some(v => !left(v.id)) ? { ...me, vars: me.vars.filter(v => left(v.id)) } : me
  return (
    <WidgetFrame {...p} name={`You, ${m.me.name}`} region={false} mine actionable={actionableIn(m, mine)} className={css.meWidget}>
      <Scroll label="Your area" className={styles.seatsBox}>
        <div className={styles.seats}><Seat own player={own} zones={mine} order={p.def.show ?? null} isCurrent={playerStatus(m, m.me).isCurrent} {...m.myZoneProps} /></div>
      </Scroll>
    </WidgetFrame>
  )
}

/** Every other player: one panel each, teammates first. */
export function PlayersWidget(p: WidgetProps) {
  const m = useModel()
  const claimed = useClaims().others
  const { opponents, teamsInPlay, myTeam } = m
  if (opponents.length === 0) return null
  const asked = new Set(p.def.show ?? [])
  const left = (id: string): boolean => !claimed.has(id) || asked.has(id)
  const zonesOf = (id: string) => m.zonesOf(id).filter(z => left(z.id))
  const panel = (pl: PlayerView) => {
    const st = playerStatus(m, pl)
    const zones = zonesOf(pl.id)
    const shown = pl.vars.some(v => !left(v.id)) ? { ...pl, vars: pl.vars.filter(v => left(v.id)) } : pl
    return (
      <Seat key={pl.id} player={shown} order={p.def.show ?? null} zones={zones.length ? zones : NO_ZONES} isCurrent={st.isCurrent} turnTag={st.turnTag} isTeammate={st.isTeammate} {...m.zoneProps} />
    )
  }
  /** What a team has between them, after its heading. */
  const total = (team: number | null) => {
    const of = m.view.players.filter(x => x.team === team)
    return (of[0]?.vars ?? []).filter(v => typeof v.value === 'number' && v.display !== 'none')
      .map(v => ` \u00b7 ${v.label}: ${of.reduce((n, x) => n + Number(x.vars.find(w => w.id === v.id)?.value ?? 0), 0)}`).join('')
  }
  let list: JSX.Element
  if (teamsInPlay && myTeam !== null) {
    const mates = opponents.filter(o => o.team === myTeam)
    const others = opponents.filter(o => o.team !== myTeam)
    list = (
      <>
        {mates.length > 0 && <div className={styles.teamGroup} data-team=""><h4 className={styles.groupHeading}>Your team{total(myTeam)}</h4>{mates.map(panel)}</div>}
        {others.length > 0 && <div className={styles.teamGroup} data-team=""><h4 className={styles.groupHeading}>Opposing team{total(others[0]!.team)}</h4>{others.map(panel)}</div>}
      </>
    )
  } else list = <>{opponents.map(panel)}</>
  const actionable = opponents.some(o => actionableIn(m, zonesOf(o.id)))
  return (
    <WidgetFrame {...p} name={typeof p.def.label === 'string' ? p.def.label : 'Players'} actionable={actionable} className={css.playersWidget}>
      <Scroll label="Players" className={styles.seatsBox}><div className={styles.seats}>{list}</div></Scroll>
    </WidgetFrame>
  )
}
