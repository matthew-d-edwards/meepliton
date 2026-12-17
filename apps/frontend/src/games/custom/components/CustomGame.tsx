import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { GameContext } from '@meepliton/contracts'
import type { CustomView, PlayerView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { useActionPicker } from '../useActionPicker'
import { describeCard } from './Cards'
import { RoundStatus, describeAction } from './RoundStatus'
import { BoardView } from './BoardView'
import { ActionBar } from './ActionBar'
import { GameHeader } from './GameHeader'
import { GameOverPanel } from './GameOverPanel'
import { LogPanel } from './LogPanel'
import { MyArea, OpponentPanel } from './PlayerPanels'
import { ZoneView } from './ZoneView'
import { CountChip } from './CountChip'
import { TableLayout } from './TableLayout'
import type { Block } from './GroupBlock'
import layout from '../layout.module.css'
import { boardActionable, boardCount, effectiveMode, shownZone, zoneActionable } from '../display'
import { InputForm } from './InputForm'
import { Clocks, clockItems, useClocks } from './Clocks'
import { TableContext } from '../TableContext'
import type { TableState } from '../TableContext'
import { collectTargets } from '../targets'
import { StyleContext } from '../StyleContext'
import type { ArtContext } from '../StyleContext'
import { toImageRef, usePreload } from '../images'
import { spoken } from '../richText'
import { GameImage } from './GameImage'
import { useEditHost } from '../EditHostContext'
import { stageTheme } from '../theme'
import { joinSentences } from '../text'
import { AboutProvider, AboutStrip, distinctDetails, useAboutState } from './Detail'

const NO_ZONES: ZoneModel[] = []
const NO_TARGETS: ReadonlyMap<string, string> = new Map()
const NO_NAMES: ReadonlyMap<string, string[]> = new Map()

/** The server turned an action down. `id` changes for every rejection, so the same text twice still counts. */
export interface Rejection { id: number | string; reason: string }

/** What the platform hands over, plus the optional rejection feed (the renderer works without it). */
export type CustomGameProps = GameContext<CustomView> & { rejection?: Rejection | null }

export default function CustomGame({ state, myPlayerId, dispatch, rejection }: CustomGameProps) {
  if (!state) return <p className={styles.notice} role="status">Loading game...</p>
  if (state.engine !== 1) return <p className={styles.notice} role="alert">This game uses a newer engine version.</p>
  return <Board view={state} myPlayerId={myPlayerId} dispatch={dispatch} rejection={rejection ?? null} />
}

interface BoardProps {
  view: CustomView
  myPlayerId: string
  dispatch: (action: unknown) => void
  rejection: Rejection | null
}

const NOTICE_MS = 6000

function Board({ view, myPlayerId, dispatch, rejection }: BoardProps) {
  const editHost = useEditHost()
  const theme = useMemo(() => stageTheme(view.style), [view.style])
  const artCtx = useMemo((): ArtContext => ({
    cardBackImage: toImageRef(view.style.cardBackImage),
    icons: view.style.icons ?? {},
    zones: view.style.zones ?? {},
  }), [view.style.cardBackImage, view.style.icons, view.style.zones])
  usePreload(view)
  const me = view.players.find(p => p.id === myPlayerId)
  const nameOf = (id: string | null) => view.players.find(p => p.id === id)?.name ?? 'Unknown player'
  const isActive = view.activePlayerIds.includes(myPlayerId)
  const gameOver = view.result !== null
  const canAct = isActive && !gameOver

  // Targets: every visible piece id (nested ones too), place key (`on@<id>` included) and part value.
  const { labels: targetLabels, index: targetIx } = useMemo(() => collectTargets(view, describeCard), [view])

  const hasRoutes = view.boards.some(b => b.links.some(l => l.key !== null))
  const baseNoun = view.boards.length === 0 ? 'card' : hasRoutes ? 'card, piece, space or route' : 'card, piece or space'
  const targetNoun = targetIx.parts.size > 0 ? `${baseNoun} or part` : baseNoun
  const simultaneous = view.mode === 'simultaneous'

  // Every action goes out through here so a rejection can be matched to what was sent.
  const lastSent = useRef<unknown>(null)
  // Focus: after the player's own move, form or cancel removes what had focus, put it back somewhere stable (never for others' moves).
  const actionsRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const focusWanted = useRef(0)
  const sendRaw = useCallback((a: unknown) => {
    lastSent.current = a
    if ((a as { type?: string } | null)?.type !== '$tick') focusWanted.current = Date.now()
    dispatch(a)
  }, [dispatch])
  useEffect(() => {
    if (focusWanted.current === 0) return
    if (Date.now() - focusWanted.current > 4000) { focusWanted.current = 0; return }
    const active = document.activeElement
    if (active && active !== document.body) return
    focusWanted.current = 0
    ;(actionsRef.current ?? stageRef.current)?.focus({ preventScroll: true })
  })
  const cancelPick = () => { focusWanted.current = Date.now(); picker.cancel() }
  const about = useAboutState()
  // The docked "About this piece" strip: reserve its height at the bottom of the page and when scrolling to focus,
  // so it never covers the action bar or the player's own pieces.
  const [aboutDock, setAboutDock] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    const stage = stageRef.current
    const root = document.documentElement
    if (!aboutDock || !stage) return
    const apply = () => {
      const h = aboutDock.offsetHeight
      stage.style.setProperty('--about-h', `${h}px`)
      root.style.scrollPaddingBottom = h > 0 && getComputedStyle(aboutDock).position === 'sticky' ? `${h + 8}px` : ''
    }
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(apply)
    ro.observe(aboutDock)
    return () => { ro.disconnect(); stage.style.removeProperty('--about-h'); root.style.scrollPaddingBottom = '' }
  }, [aboutDock, about.shown])
  const aboutAll = useMemo(() => distinctDetails([
    ...view.zones.map(z => z.cards),
    ...view.boards.flatMap(b => [...b.spaces.map(s => s.cards), ...b.links.map(l => l.cards)]),
  ], describeCard), [view])
  const picker = useActionPicker(view.legalActions, targetIx, sendRaw)

  const selectedLabel = picker.selected.map(s => targetLabels.get(s.key) ?? String(s.value)).join(', ')
  // A new view means the last action was accepted: nothing left to bring back on a rejection.
  useEffect(() => { picker.settle() }, [view]) // eslint-disable-line react-hooks/exhaustive-deps

  // Rejections. In a race (several players may act) being too late is normal: a quiet notice, not an error state.
  const [notice, setNotice] = useState<{ id: number | string; text: string } | null>(null)
  const handled = useRef<number | string | null>(rejection?.id ?? null)
  useEffect(() => {
    if (!rejection || handled.current === rejection.id) return
    handled.current = rejection.id
    const sent = lastSent.current as { type?: string } | null
    if (sent?.type === '$tick') return // another client's tick got there first: harmless
    if (picker.reopen(rejection.reason || 'That move was not accepted. Choose again.')) return
    const race = view.activePlayerIds.length > 1
    setNotice({ id: rejection.id, text: rejection.reason || (race ? 'Too late. Someone else moved first. Choose again.' : 'That move was not accepted. Choose again.') })
  }, [rejection]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), NOTICE_MS)
    return () => window.clearTimeout(t)
  }, [notice])

  // Clocks: show them; any connected player sends `$tick` when one runs out.
  const clocks = useMemo(() => clockItems(view), [view])
  const clockState = useClocks(clocks, me && !gameOver ? sendRaw : null)

  const whose = useCallback((owner: string | null) => (owner === null ? 'the card' : owner === myPlayerId ? 'your card' : `${nameOf(owner)}'s card`), [myPlayerId, view.players]) // eslint-disable-line react-hooks/exhaustive-deps
  const table: TableState = {
    selectable: canAct ? picker.selectable : NO_TARGETS,
    selectedIds: picker.selectedIds,
    actionNames: canAct ? picker.actionNames : NO_NAMES,
    badges: picker.badges,
    dimUnselectable: false,
    keepOpen: picker.form !== null,
    onPick: picker.pick,
    whose,
  }

  // What is drawn (section 18.1): hidden things come back while they can be chosen.
  const pickSel = canAct ? picker.selectable : NO_TARGETS
  const shownZones = (list: ZoneModel[]) => list.flatMap(z => { const v = shownZone(z, pickSel, picker.selectedIds); return v ? [v] : [] })
  const shared = shownZones(view.zones.filter(z => z.owner === null))
  const zonesOf = (id: string) => shownZones(view.zones.filter(z => z.owner === id))
  const actionableZones = (id: string | null) => view.zones.some(z => z.owner === id && zoneActionable(z, pickSel, picker.selectedIds))
  const withShownVars = (p: PlayerView): PlayerView => (p.vars.some(v => v.display === 'none') ? { ...p, vars: p.vars.filter(v => v.display !== 'none') } : p)
  const headerView = view.globals.some(g => g.display === 'none') ? { ...view, globals: view.globals.filter(g => g.display !== 'none') } : view
  const opponents = view.players.filter(p => p.id !== myPlayerId).map(withShownVars)
  const playerOrder = view.table?.playerPanel ?? null

  const zoneProps = {
    selectable: canAct ? picker.selectable : NO_TARGETS,
    selectedIds: picker.selectedIds,
    dimUnselectable: false,
    onPick: picker.pick,
  }
  // Only my own cards are dimmed when not playable; public cards on the table stay at full strength.
  const myZoneProps = { ...zoneProps, dimUnselectable: canAct && view.legalActions.length > 0 }

  // Turn text
  const nActive = view.activePlayerIds.length
  const everyoneActive = nActive > 1 && nActive >= view.players.length
  const whoCanAct = everyoneActive ? 'Anyone can act' : `Can act: ${view.activePlayerIds.map(nameOf).join(', ')}`
  let turnText: string
  if (gameOver) turnText = 'Game over'
  else if (simultaneous) {
    if (isActive) turnText = view.mySubmission ? 'You are locked in' : 'Choose your move'
    else turnText = 'Waiting for players'
  } else if (nActive > 1) turnText = isActive ? `You can act. ${whoCanAct}` : whoCanAct
  else if (isActive) turnText = 'Your turn'
  else if (view.currentPlayerId) turnText = `${nameOf(view.currentPlayerId)}'s turn`
  else turnText = 'Waiting'

  // Event announcements: newest log lines since last render, plus selection feedback.
  const prevLog = useRef<{ len: number; last: string | undefined }>({ len: view.log.length, last: view.log[view.log.length - 1] })
  const prevRound = useRef({ submitted: view.submittedPlayerIds.length, phase: view.phase, mode: view.mode })
  const [announcement, setAnnouncement] = useState('')
  useEffect(() => {
    const prev = prevLog.current
    const last = view.log[view.log.length - 1]
    let fresh: string[] = []
    if (view.log.length > prev.len) fresh = view.log.slice(prev.len)
    else if (last !== prev.last && last !== undefined) fresh = [last]
    prevLog.current = { len: view.log.length, last }
    const round = prevRound.current
    prevRound.current = { submitted: view.submittedPlayerIds.length, phase: view.phase, mode: view.mode }
    const resolved = view.mode === 'simultaneous' && round.mode === 'simultaneous' && round.phase === view.phase
      && round.submitted > 0 && view.submittedPlayerIds.length === 0
    if (resolved) fresh = ['Everyone has chosen. The round resolves.', ...fresh]
    else if (view.mode === 'simultaneous' && view.submittedPlayerIds.length > round.submitted && round.phase === view.phase) {
      const left = view.activePlayerIds.length - view.submittedPlayerIds.length
      fresh = [...fresh, left > 0 ? `A player locked in. ${left} still choosing.` : 'Everyone is in.']
    }
    if (fresh.length > 0) setAnnouncement(joinSentences(fresh))
  }, [view.log, view.submittedPlayerIds, view.phase, view.mode, view.activePlayerIds])
  // The designer's preview is redrawn on every edit: it stays silent so the editor's own announcements are heard.
  const eventText = editHost !== null && !editHost.playing ? '' : spoken(picker.form ? `${picker.form.action.label}: fill in the details, then confirm` : picker.selected.length > 0 ? `Selected ${selectedLabel}, choose an option` : announcement)

  // Teams
  const withTeam = view.players.filter(p => p.team !== null).length
  const teamsInPlay = withTeam >= 2
  const myTeam = me?.team ?? null
  const panel = (p: PlayerView) => (
    <OpponentPanel
      key={p.id}
      player={p}
      order={playerOrder}
      zones={zonesOf(p.id).length ? zonesOf(p.id) : NO_ZONES}
      isCurrent={!gameOver && view.activePlayerIds.includes(p.id) && !(simultaneous && view.submittedPlayerIds.includes(p.id))}
      turnTag={simultaneous ? 'Choosing' : nActive > 1 ? 'Can act' : undefined}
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
  if (view.result) footer = <GameOverPanel winners={view.result.winners} scores={view.result.scores} nameOf={nameOf} />
  else if (canAct && view.legalActions.length > 0) {
    const waitingFor = view.activePlayerIds.filter(id => id !== myPlayerId && !view.submittedPlayerIds.includes(id)).length
    footer = (
      <>
      {simultaneous && view.mySubmission && (
        <p className={styles.chosen} role="status">
          You chose {describeAction(view.mySubmission)} {'\u2014'} waiting for {waitingFor} {waitingFor === 1 ? 'other' : 'others'}.
          {' '}Pick a different move to replace it.
        </p>
      )}
      {picker.form
        ? <InputForm form={picker.form} ix={targetIx} onChange={picker.setValue} onActive={picker.setActive} onConfirm={picker.confirm} onCancel={cancelPick} />
        : (
          <ActionBar
            bar={picker.bar}
            targetNoun={targetNoun}
            selected={picker.selected}
            selectedLabel={selectedLabel}
            onSend={picker.send}
            onCancel={cancelPick}
          />
        )}
      </>
    )
  } else if (canAct && !simultaneous && nActive === 1) {
    // It is this player's turn alone and nothing can be done: waiting would never end.
    footer = <p className={styles.waiting} role="status">This game looks stuck: nobody can move. Tell whoever made the game so they can fix it.</p>
  } else if (canAct) {
    footer = <p className={styles.waiting}>No moves available. The game will continue when others act.</p>
  } else if (me) {
    const who = simultaneous || nActive > 1 ? 'other players' : view.currentPlayerId ? nameOf(view.currentPlayerId) : 'other players'
    footer = <p className={styles.waiting}>Waiting for {who}...</p>
  }

  // Boards and shared zones as named blocks, in definition order (boards first, as before).
  const items = new Map<string, Block & { key: string }>()
  const addItem = (id: string, block: Block) => { let name = id; while (items.has(name)) name += '#'; items.set(name, { ...block, key: name }) }
  for (const b of view.boards) {
    const actionable = boardActionable(b, pickSel, picker.selectedIds)
    const mode = effectiveMode(b.display, actionable)
    if (mode === 'none') continue
    addItem(b.id, {
      label: b.label,
      actionable,
      small: mode === 'count',
      promoted: mode !== (b.display ?? 'pieces'),
      node: mode === 'count'
        ? <CountChip label={b.label} count={boardCount(b)} />
        : <BoardView board={b} art={view.style.boards[b.id]} selectable={pickSel} selectedIds={picker.selectedIds} actionNames={canAct ? picker.actionNames : NO_NAMES} onPick={picker.pick} />,
    })
  }
  for (const z of shared) {
    addItem(z.id, { label: z.label, actionable: zoneActionable(z, pickSel, picker.selectedIds), small: z.display === 'count', promoted: (view.zones.find(o => o.id === z.id && o.owner === null)?.display ?? 'pieces') !== (z.display ?? 'pieces'), node: <ZoneView zone={z} {...zoneProps} /> })
  }
  const aboutEl = aboutAll.length > 0 ? <AboutStrip shown={about.shown} all={aboutAll} /> : null
  const notice$ = notice && (
    <p className={styles.softNotice} role="status">
      <span>{notice.text}</span>
      <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} onClick={() => setNotice(null)}>OK</button>
    </p>
  )
  const headerInner = (<><GameHeader view={headerView} isSpectator={!me} isMyTurn={canAct} turnText={turnText} /><Clocks items={clocks} now={clockState.now} spoken={clockState.spoken} /></>)
  const roundInner = simultaneous && !gameOver ? <RoundStatus view={view} myPlayerId={myPlayerId} nameOf={nameOf} /> : null

  if (view.table) {
    const actions = footer || notice$ || aboutEl ? <div className={`${styles.footer} ${styles.footerRegion}`} ref={actionsRef} tabIndex={-1} role="group" aria-label="Actions">{aboutEl && <div className={styles.aboutInline}>{aboutEl}</div>}{notice$}{footer}</div> : null
    return (
      <StyleContext.Provider value={artCtx}>
      <TableContext.Provider value={table}>
      <AboutProvider value={about.api}>
      <div className={styles.stage} ref={stageRef} tabIndex={-1} data-has={theme.has || undefined} style={theme.vars}>
      {theme.bgCell && <GameImage className={styles.bgLayer} image={theme.bgCell} alt="" decorative eager />}
      <div className={layout.root}>
        <p className="sr-only" role="status" aria-live="polite">{eventText}</p>
        <TableLayout
          table={view.table}
          items={items}
          status={<div className={layout.stack}>{headerInner}{roundInner}</div>}
          me={me ? { node: <MyArea me={withShownVars(me)} zones={zonesOf(me.id)} order={playerOrder} {...myZoneProps} />, actionable: actionableZones(me.id) } : null}
          players={opponents.length > 0 ? { node: <div className={layout.players}>{opponentList}</div>, actionable: opponents.some(p => actionableZones(p.id)) } : null}
          log={<LogPanel log={view.log} />}
          actions={actions}
          actionsFlow={picker.form !== null || gameOver}
        />
        {aboutEl && <div className={styles.aboutDock} ref={setAboutDock} data-active={about.shown ? 'true' : undefined}>{aboutEl}</div>}
      </div>
      </div>
      </AboutProvider>
      </TableContext.Provider>
      </StyleContext.Provider>
    )
  }

  return (
    <StyleContext.Provider value={artCtx}>
    <TableContext.Provider value={table}>
    <AboutProvider value={about.api}>
    <div className={styles.stage} ref={stageRef} tabIndex={-1} data-has={theme.has || undefined} style={theme.vars}>
      {theme.bgCell && <GameImage className={styles.bgLayer} image={theme.bgCell} alt="" decorative eager />}
    <div className={styles.root}>
      <p className="sr-only" role="status" aria-live="polite">{eventText}</p>
      <div className={styles.main}>
        <div className={styles.headerArea}>
          {headerInner}
        </div>
        {roundInner && <div className={styles.roundArea}>{roundInner}</div>}
        <div className={styles.tableArea}>
          {[...items.values()].map(b => <Fragment key={b.key}>{b.node}</Fragment>)}
        </div>
        <div className={styles.myArea}>
          <MyArea me={me ? withShownVars(me) : me} zones={me ? zonesOf(me.id) : NO_ZONES} order={playerOrder} {...myZoneProps} />
        </div>
        {(footer || notice || aboutEl) && (
          <div className={`${styles.footer} ${styles.footerRegion}`} ref={actionsRef} tabIndex={-1} role="group" aria-label="Actions">
            {aboutEl}
            {notice$}
            {footer}
          </div>
        )}
      </div>
      <div className={styles.side}>
        <div className={styles.opponents}>{opponentList}</div>
        <div className={styles.logArea}><LogPanel log={view.log} /></div>
      </div>
    </div>
    </div>
    </AboutProvider>
    </TableContext.Provider>
    </StyleContext.Provider>
  )
}
