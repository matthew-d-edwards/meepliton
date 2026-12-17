import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameContext } from '@meepliton/contracts'
import type { CustomView, PlayerView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { useActionPicker } from '../useActionPicker'
import { describeCard } from './Cards'
import { BoardView } from './BoardView'
import { ActionBar } from './ActionBar'
import { GameHeader } from './GameHeader'
import { GameOverPanel } from './GameOverPanel'
import { LogPanel } from './LogPanel'
import { MyArea, OpponentPanel } from './PlayerPanels'
import { ZoneView } from './ZoneView'
import { StyleContext } from '../StyleContext'
import { stageTheme } from '../theme'

const NO_ZONES: ZoneModel[] = []
const NO_TARGETS: ReadonlyMap<string, string> = new Map()
const NO_NAMES: ReadonlyMap<string, string[]> = new Map()

export default function CustomGame({ state, myPlayerId, dispatch }: GameContext<CustomView>) {
  if (!state) return <p className={styles.notice} role="status">Loading game...</p>
  if (state.engine !== 1) return <p className={styles.notice} role="alert">This game uses a newer engine version.</p>
  return <Board view={state} myPlayerId={myPlayerId} dispatch={dispatch} />
}

interface BoardProps {
  view: CustomView
  myPlayerId: string
  dispatch: (action: unknown) => void
}

function Board({ view, myPlayerId, dispatch }: BoardProps) {
  const theme = useMemo(() => stageTheme(view.style), [view.style])
  const artCtx = useMemo(() => ({ cardBackImage: view.style.cardBackImage }), [view.style.cardBackImage])
  const me = view.players.find(p => p.id === myPlayerId)
  const nameOf = (id: string | null) => view.players.find(p => p.id === id)?.name ?? 'Unknown player'
  const isActive = view.activePlayerIds.includes(myPlayerId)
  const gameOver = view.result !== null
  const canAct = isActive && !gameOver

  // Targets: every visible card/component id (in zones or on board spaces) and every board space key.
  const targetLabels = useMemo(() => {
    const m = new Map<string, string>()
    for (const z of view.zones) for (const c of z.cards ?? []) m.set(c.id, describeCard(c))
    for (const b of view.boards) {
      for (const sp of b.spaces) {
        m.set(sp.key, `row ${sp.row + 1}, column ${sp.col + 1}`)
        for (const c of sp.cards) m.set(c.id, describeCard(c))
      }
    }
    return m
  }, [view.zones, view.boards])
  const targetIds = useMemo(() => new Set(targetLabels.keys()), [targetLabels])

  const hasTiles = view.zones.some(z => z.cards?.some(c => c.shape === 'tile'))
  const targetNoun = view.boards.length > 0 ? 'card, piece or space' : hasTiles ? 'tile' : 'card'

  const picker = useActionPicker(view.legalActions, targetIds, dispatch)

  const selectedLabel = picker.selected.map(s => targetLabels.get(String(s.value)) ?? String(s.value)).join(', ')
  const shared = view.zones.filter(z => z.owner === null)
  const zonesOf = (id: string) => view.zones.filter(z => z.owner === id)
  const opponents = view.players.filter(p => p.id !== myPlayerId)

  const zoneProps = {
    selectable: canAct ? picker.selectable : NO_TARGETS,
    selectedIds: picker.selectedIds,
    dimUnselectable: false,
    onPick: picker.pick,
  }
  // Only my own cards are dimmed when not playable; public cards on the table stay at full strength.
  const myZoneProps = { ...zoneProps, dimUnselectable: canAct && view.legalActions.length > 0 }

  // Turn text
  let turnText: string
  if (gameOver) turnText = 'Game over'
  else if (isActive) turnText = 'Your turn'
  else if (view.activePlayerIds.length > 1) {
    const n = view.activePlayerIds.length
    turnText = `Waiting for ${n} ${n === 1 ? 'player' : 'players'}`
  } else if (view.currentPlayerId) turnText = `${nameOf(view.currentPlayerId)}'s turn`
  else turnText = 'Waiting'

  // Event announcements: newest log lines since last render, plus selection feedback.
  const prevLog = useRef<{ len: number; last: string | undefined }>({ len: view.log.length, last: view.log[view.log.length - 1] })
  const [announcement, setAnnouncement] = useState('')
  useEffect(() => {
    const prev = prevLog.current
    const last = view.log[view.log.length - 1]
    let fresh: string[] = []
    if (view.log.length > prev.len) fresh = view.log.slice(prev.len)
    else if (last !== prev.last && last !== undefined) fresh = [last]
    prevLog.current = { len: view.log.length, last }
    if (fresh.length > 0) setAnnouncement(fresh.join('. '))
  }, [view.log])
  const eventText = picker.selected.length > 0 ? `Selected ${selectedLabel}, choose an option` : announcement

  // Teams
  const withTeam = view.players.filter(p => p.team !== null).length
  const teamsInPlay = withTeam >= 2
  const myTeam = me?.team ?? null
  const panel = (p: PlayerView) => (
    <OpponentPanel
      key={p.id}
      player={p}
      zones={zonesOf(p.id).length ? zonesOf(p.id) : NO_ZONES}
      isCurrent={!gameOver && view.activePlayerIds.includes(p.id)}
      isTeammate={myTeam !== null && p.team === myTeam}
      {...zoneProps}
    />
  )
  let opponentList: JSX.Element
  if (teamsInPlay && myTeam !== null) {
    const mates = opponents.filter(p => p.team === myTeam)
    const others = opponents.filter(p => p.team !== myTeam)
    opponentList = (
      <>
        {mates.length > 0 && <div className={styles.teamGroup}><h3 className={styles.groupHeading}>Your team</h3>{mates.map(panel)}</div>}
        {others.length > 0 && <div className={styles.teamGroup}><h3 className={styles.groupHeading}>Opposing team</h3>{others.map(panel)}</div>}
      </>
    )
  } else {
    opponentList = <>{opponents.map(panel)}</>
  }

  let footer: JSX.Element | null = null
  if (view.result) footer = <GameOverPanel winners={view.result.winners} nameOf={nameOf} />
  else if (canAct && view.legalActions.length > 0) {
    footer = (
      <ActionBar
        bar={picker.bar}
        targetNoun={targetNoun}
        selected={picker.selected}
        selectedLabel={selectedLabel}
        onSend={picker.send}
        onCancel={picker.cancel}
      />
    )
  } else if (canAct) {
    footer = <p className={styles.waiting}>No moves available. The game will continue when others act.</p>
  } else if (me) {
    const who = view.currentPlayerId ? nameOf(view.currentPlayerId) : 'other players'
    footer = <p className={styles.waiting}>Waiting for {who}...</p>
  }

  return (
    <StyleContext.Provider value={artCtx}>
    <div className={styles.stage} data-has={theme.has || undefined} style={theme.vars}>
    <div className={styles.root}>
      <p className="sr-only" role="status" aria-live="polite">{eventText}</p>
      <div className={styles.main}>
        <div className={styles.headerArea}>
          <GameHeader view={view} isSpectator={!me} isMyTurn={canAct} turnText={turnText} />
        </div>
        <div className={styles.tableArea}>
          {view.boards.map(b => (
            <BoardView
              key={b.id}
              board={b}
              art={view.style.boards[b.id]}
              selectable={canAct ? picker.selectable : NO_TARGETS}
              selectedIds={picker.selectedIds}
              actionNames={canAct ? picker.actionNames : NO_NAMES}
              onPick={picker.pick}
            />
          ))}
          {shared.map(z => <ZoneView key={z.key} zone={z} {...zoneProps} />)}
        </div>
        <div className={styles.myArea}>
          <MyArea me={me} zones={me ? zonesOf(me.id) : NO_ZONES} {...myZoneProps} />
        </div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
      <div className={styles.side}>
        <div className={styles.opponents}>{opponentList}</div>
        <div className={styles.logArea}><LogPanel log={view.log} /></div>
      </div>
    </div>
    </div>
    </StyleContext.Provider>
  )
}
