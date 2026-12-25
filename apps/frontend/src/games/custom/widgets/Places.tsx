import type { ReactNode } from 'react'
import type { PlayerView } from '../../../engine/types'
import styles from '../styles.module.css'
import css from './widgets.module.css'
import { spoken } from '../richText'
import { ZoneView } from '../components/ZoneView'
import { GroupBlock } from '../components/GroupBlock'
import { Fit, Scroll, WidgetFrame } from './WidgetFrame'
import { useBlocks, useModel } from './context'
import { SeatMark } from '../components/PlayerPanels'
import type { WidgetProps } from './context'
import type { TableModel } from '../useTableModel'

/** A board, drawn to fit its box: a shared one, or a per-player one for me, the others or everyone (`seat`). */
export function BoardWidget(p: WidgetProps) {
  const m = useModel()
  const { def } = p
  const copies = useBlocks().copies.filter(c => c.id === (def.of ?? ''))
  if (copies.length === 0) return null
  const name = (label: string) => (typeof def.label === 'string' ? def.label : label)
  if (copies[0].owner === null) {
    const block = copies[0]
    return (
      <WidgetFrame {...p} name={name(block.label)} region={false} actionable={block.actionable}>
        <Fit className={css.boardFit}>{block.node}</Fit>
      </WidgetFrame>
    )
  }
  const seat = def.seat ?? 'me'
  const seats = [
    ...(seat !== 'others' && m.me ? copies.filter(c => c.owner === m.me?.id).map(c => ({ pl: m.me as PlayerView, own: true, node: c.node, actionable: c.actionable })) : []),
    ...(seat !== 'me' ? m.opponents.flatMap(pl => copies.filter(c => c.owner === pl.id).map(c => ({ pl, own: false, node: c.node, actionable: c.actionable }))) : []),
  ]
  if (seats.length === 0) return null
  const solo = seat === 'me'
  const label = name(copies[0].label)
  if (solo) {
    return (
      <WidgetFrame {...p} name={label} region={false} mine actionable={seats[0].actionable}>
        <Fit className={css.boardFit}>{seats[0].node}</Fit>
      </WidgetFrame>
    )
  }
  return (
    <WidgetFrame {...p} name={label} region mine={seat !== 'others'} actionable={seats.some(x => x.actionable)} heading={typeof def.label === 'string' ? def.label : undefined}>
      <Seats m={m} label={label} solo={false} fit seats={seats.map(x => ({ pl: x.pl, own: x.own, body: <Fit className={css.boardFit}>{x.node}</Fit> }))} cards="rows" />
    </WidgetFrame>
  )
}

/** One panel for each seat, or the one body bare when it is only mine. Shared by per-player zones and per-player boards. */
function Seats({ m, label, solo, seats, cards, fit = false }: { m: TableModel; label: string; solo: boolean; /** Each body fits its own share of the box (boards) instead of scrolling. */ fit?: boolean; seats: { pl: PlayerView; own: boolean; body: ReactNode }[]; cards: 'solo' | 'rows' }) {
  const inner = (
      <div className={solo ? undefined : fit ? css.boardSeats : css.seats}>
        {seats.map(({ pl, own, body }) => {
          const st = playerStatus(m, pl)
          if (solo) return <div key={pl.id}>{body}</div>
          return (
            <section key={pl.id} className={`${styles.panel} ${st.isCurrent ? styles.panelActive : ''}`} aria-label={own ? `You, ${pl.name}` : pl.name} aria-current={st.isCurrent ? 'true' : undefined}>
              <div className={styles.panelHead}>
                <h4 className={styles.playerName}><SeatMark id={pl.id} />{own ? `You (${pl.name})` : pl.name}</h4>
                {st.isCurrent && <span className={styles.turnTag}>{own ? 'Your turn' : st.turnTag}</span>}
              </div>
              {body}
            </section>
          )
        })}
      </div>
  )
  return fit ? inner : <Scroll label={label} cards={cards}>{inner}</Scroll>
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
      <Seats m={m} label={label} solo={solo} cards={solo ? 'solo' : 'rows'} seats={players.map(({ pl, zone, own }) => ({ pl, own, body: <ZoneView zone={zone} {...(own ? m.myZoneProps : m.zoneProps)} /> }))} />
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
