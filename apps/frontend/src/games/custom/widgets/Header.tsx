import type { PlayerView, VarView } from '../../../engine/types'
import styles from '../styles.module.css'
import css from './widgets.module.css'
import { RichText, spoken } from '../richText'
import { repeatsLabel, tidy } from '../text'
import { VarValue } from '../components/VarValue'
import { useEditHost } from '../EditHostContext'
import { Clocks } from '../components/Clocks'
import { RoundStatus } from '../components/RoundStatus'
import { Fit, Scroll, WidgetFrame } from './WidgetFrame'
import { useModel } from './context'
import type { WidgetProps } from './context'

/** The game's name. */
export function TitleWidget(p: WidgetProps) {
  const { view } = useModel()
  return (
    <WidgetFrame {...p} name={p.def.label || 'Title'}>
      <Fit className={css.center}><h2 className={styles.title}>{view.name}</h2></Fit>
    </WidgetFrame>
  )
}

/** The phase, the status line, whose turn it is, the phase's prompt hint and (simultaneous play) who has locked in. */
export function TurnWidget(p: WidgetProps) {
  const m = useModel()
  const { view, me, yourTurn, turnText, simultaneous, gameOver, myPlayerId, nameOf } = m
  return (
    <WidgetFrame {...p} name={typeof p.def.label === 'string' ? p.def.label : 'Turn'}>
      <Scroll label="Turn">
        <div className={css.turn}>
          {view.phaseLabel && <span className={styles.phasePill}><RichText text={view.phaseLabel} /></span>}
          <div className={`${styles.turnBlock} ${css.turnBlock}`} aria-live="polite" aria-atomic="true">
            {view.phaseLabel && <span className="sr-only">{spoken(view.phaseLabel)}. </span>}
            <p className={`${styles.turnLine} ${yourTurn ? styles.myTurn : ''}`}>
              {yourTurn && <span aria-hidden="true" className={styles.diamond}>{'\u25C6'} </span>}
              <RichText text={!me && !view.result ? `Watching. ${turnText}` : turnText} />
            </p>
            {yourTurn && view.prompt && !repeatsLabel(view.prompt, view.phaseLabel) && <p className={styles.prompt}><RichText text={view.prompt} /></p>}
          </div>
          {p.def.status !== false && view.status && !view.result && <p className={`${styles.status} ${css.turnStatus}`}><RichText text={tidy(view.status)} /></p>}
          {simultaneous && !gameOver && <div className={css.turnRound}><RoundStatus view={view} myPlayerId={myPlayerId} nameOf={nameOf} compact /></div>}
        </div>
      </Scroll>
    </WidgetFrame>
  )
}

function Stat({ v, prefix }: { v: Pick<VarView, 'id' | 'label' | 'value' | 'icon' | 'valueLabel'>; prefix?: string }) {
  const host = useEditHost()
  return (
    <li className={styles.stat} {...host?.attrs('value', v.id)}>
      <span className={styles.statLabel}>{prefix}<RichText text={v.label} />: </span>
      <span className={styles.statValue}><VarValue v={v} /></span>
    </li>
  )
}

const shown = (v: VarView): boolean => v.display !== 'none'

/** The shared values (running totals, a last roll), all of them or the ones named in `show`. */
export function ValuesWidget(p: WidgetProps) {
  const { view } = useModel()
  const list = view.globals.filter(shown).filter(g => !p.def.show || p.def.show.includes(g.id))
  if (list.length === 0) return null
  return (
    <WidgetFrame {...p} name={typeof p.def.label === 'string' ? p.def.label : 'Game values'} hug>
      <Scroll label="Game values">
        <ul className={`${styles.stats} ${css.stats}`} aria-label="Game values">{list.map(g => <Stat key={g.id} v={g} />)}</ul>
      </Scroll>
    </WidgetFrame>
  )
}

/** One value: a shared one, or a per-player one (`seat`). */
export function ValueWidget(p: WidgetProps) {
  const m = useModel()
  const { def } = p
  const global = m.view.globals.find(g => g.id === def.of && shown(g))
  if (global) {
    return (
      <WidgetFrame {...p} name={typeof def.label === 'string' ? def.label : global.label} hug>
        <Scroll label={global.label}><ul className={`${styles.stats} ${css.stats}`}><Stat v={global} /></ul></Scroll>
      </WidgetFrame>
    )
  }
  const seat = def.seat ?? 'me'
  const players: PlayerView[] = seat === 'me' ? (m.me ? [m.me] : []) : seat === 'others' ? m.opponents : [...(m.me ? [m.withShownVars(m.me)] : []), ...m.opponents]
  const rows = players.flatMap(pl => { const v = pl.vars.find(x => x.id === def.of && shown(x)); return v ? [{ pl, v }] : [] })
  if (rows.length === 0) return null
  const label = typeof def.label === 'string' ? def.label : rows[0].v.label
  return (
    <WidgetFrame {...p} name={label} mine={seat !== 'others'}>
      <Scroll label={label}>
        <ul className={`${styles.stats} ${css.stats}`}>
          {rows.map(({ pl, v }) => <Stat key={pl.id} v={v} prefix={rows.length > 1 || pl.id !== m.myPlayerId ? `${pl.id === m.myPlayerId ? 'You' : pl.name} \u00b7 ` : undefined} />)}
        </ul>
      </Scroll>
    </WidgetFrame>
  )
}

/** The countdowns that are running. */
export function ClockWidget(p: WidgetProps) {
  const { tableClocks, clockState } = useModel()
  if (tableClocks.length === 0) return null
  return (
    <WidgetFrame {...p} name="Clocks">
      <Scroll label="Clocks"><Clocks items={tableClocks} now={clockState.now} spoken="" /></Scroll>
    </WidgetFrame>
  )
}
