import type { PlayerView } from '../../../engine/types'
import styles from '../styles.module.css'
import css from './widgets.module.css'
import { spoken } from '../richText'
import { ZoneView } from '../components/ZoneView'
import { GroupBlock } from '../components/GroupBlock'
import { Fit, Scroll, WidgetFrame } from './WidgetFrame'
import { useBlocks, useModel } from './context'
import type { WidgetProps } from './context'
import type { TableModel } from '../useTableModel'

/** A board, drawn to fit its box. */
export function BoardWidget(p: WidgetProps) {
  const block = useBlocks().boards.get(p.def.of ?? '')
  if (!block) return null
  return (
    <WidgetFrame {...p} name={typeof p.def.label === 'string' ? p.def.label : block.label} region={false} actionable={block.actionable}>
      <Fit className={css.boardFit}>{block.node}</Fit>
    </WidgetFrame>
  )
}

/** How a player is doing at the table: the tags an opponent's panel shows. */
export function playerStatus(m: TableModel, p: PlayerView) {
  const { view, gameOver, waitingIds, simultaneous, nActive, myTeam } = m
  return {
    isCurrent: !gameOver && (waitingIds.has(p.id) || (view.activePlayerIds.includes(p.id) && !(simultaneous && view.submittedPlayerIds.includes(p.id)))),
    turnTag: waitingIds.has(p.id) ? 'Deciding' : simultaneous ? 'Choosing' : nActive > 1 ? 'Can act' : 'Taking turn',
    isTeammate: myTeam !== null && p.team === myTeam,
  }
}

/** A zone: a shared one, or a per-player one for me, the others or everyone (`seat`). */
export function ZoneWidget(p: WidgetProps) {
  const m = useModel()
  const blocks = useBlocks()
  const { def } = p
  const of = def.of ?? ''
  const perPlayer = m.view.zones.some(z => z.id === of && z.owner !== null)
  if (!perPlayer) {
    const block = blocks.zones.get(of)
    if (!block) return null
    return (
      <WidgetFrame {...p} name={typeof def.label === 'string' ? def.label : block.label} region={false} actionable={block.actionable}>
        <Scroll label={block.label} cards={m.view.zones.find(z => z.id === of)?.layout === 'pile' ? 'solo' : 'rows'}>{block.node}</Scroll>
      </WidgetFrame>
    )
  }
  const seat = def.seat ?? 'me'
  const mine = m.me ? m.zonesOf(m.me.id).find(z => z.id === of) : undefined
  const players = [
    ...(seat !== 'others' && m.me && mine ? [{ pl: m.me, zone: mine, own: true }] : []),
    ...(seat !== 'me' ? m.opponents.flatMap(pl => { const zone = m.zonesOf(pl.id).find(z => z.id === of); return zone ? [{ pl, zone, own: false }] : [] }) : []),
  ]
  if (players.length === 0) return null
  const solo = seat === 'me'
  const actionable = players.some(x => x.zone.cards !== null && x.zone.cards.some(c => (x.own ? m.myZoneProps : m.zoneProps).selectable.has(c.id)))
  const label = typeof def.label === 'string' ? def.label : players[0].zone.label
  return (
    <WidgetFrame {...p} name={label} region={!solo} mine={seat !== 'others'} actionable={actionable} heading={!solo && typeof def.label === 'string' ? def.label : undefined}>
      <Scroll label={label} cards={solo ? 'solo' : 'rows'}>
        <div className={solo ? undefined : css.seats}>
          {players.map(({ pl, zone, own }) => {
            const st = playerStatus(m, pl)
            const body = <ZoneView zone={zone} {...(own ? m.myZoneProps : m.zoneProps)} />
            if (solo) return <div key={pl.id}>{body}</div>
            return (
              <section key={pl.id} className={`${styles.panel} ${st.isCurrent ? styles.panelActive : ''}`} aria-label={own ? `You, ${pl.name}` : pl.name} aria-current={st.isCurrent ? 'true' : undefined}>
                <div className={styles.panelHead}>
                  <h4 className={styles.playerName}>{own ? `You (${pl.name})` : pl.name}</h4>
                  {st.isCurrent && <span className={styles.turnTag}>{own ? 'Your turn' : st.turnTag}</span>}
                </div>
                {body}
              </section>
            )
          })}
        </div>
      </Scroll>
    </WidgetFrame>
  )
}

/** Several boards and zones in one box, as tabs (or stacked when `tabs` is off in an old layout). */
export function TabsWidget(p: WidgetProps) {
  const blocks = useBlocks()
  const members = (p.def.show ?? []).flatMap(id => {
    const b = blocks.boards.get(id) ?? blocks.zones.get(id)
    return b ? [{ name: id, block: b }] : []
  })
  if (members.length === 0) return null
  const label = typeof p.def.label === 'string' ? p.def.label : members.map(x => spoken(x.block.label)).join(', ')
  const actionable = members.some(x => x.block.actionable)
  return (
    <WidgetFrame {...p} name={label} actionable={actionable}>
      <Scroll label={label} cards="rows"><GroupBlock label={label} members={members} tabs othersActionable={false} /></Scroll>
    </WidgetFrame>
  )
}
