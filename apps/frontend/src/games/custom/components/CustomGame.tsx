import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { GameContext } from '@meepliton/contracts'
import type { CustomAction, CustomView, PlayerView, ZoneView as ZoneModel } from '../../../engine/types'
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
import type { ClockItem } from './Clocks'
import { PromptPanel, TableSettings, TurnControls } from './PromptPanel'
import { ANSWER, END_TURN, answerAction, endTurnLine, endTurnAction, ordinaryActions, promptActions, undoAction, useAskBeforeMove, useKeyboardShortcuts, waitingText } from '../prompts'
import { TableContext } from '../TableContext'
import type { TableState } from '../TableContext'
import { collectTargets } from '../targets'
import { dragSources, dropAction, dropTargets, gestureAction, gestureKinds } from '../inputs'
import { useDragInput } from '../useDragInput'
import { useKeyShortcuts } from '../useKeyShortcuts'
import { KeysPanel } from './KeysPanel'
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
export type CustomGameProps = GameContext<CustomView> & {
  rejection?: Rejection | null
  /** Drawn inside a scaled or scrolling frame (the Workshop): the sticky action and about bars flow with the table instead. */
  embedded?: boolean
}

export default function CustomGame({ state, myPlayerId, dispatch, rejection, embedded }: CustomGameProps) {
  if (!state) return <p className={styles.notice} role="status">Loading game...</p>
  if (state.engine !== 1) return <p className={styles.notice} role="alert">This game uses a newer engine version.</p>
  return <Board view={state} myPlayerId={myPlayerId} dispatch={dispatch} rejection={rejection ?? null} embedded={embedded === true} />
}

interface BoardProps {
  view: CustomView
  myPlayerId: string
  dispatch: (action: unknown) => void
  rejection: Rejection | null
  embedded: boolean
}

const NOTICE_MS = 6000

function Board({ view, myPlayerId, dispatch, rejection, embedded }: BoardProps) {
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
  // Questions (section 20.5): the newest one is the thing to do. Ordinary actions are not offered while one is open.
  const prompts = view.prompts ?? []
  const prompt = gameOver ? undefined : prompts[0]
  const canAct = (isActive || prompt !== undefined) && !gameOver
  const ordinary = useMemo(() => ordinaryActions(view.legalActions), [view.legalActions])
  const pickerLegal = useMemo(() => (prompt ? promptActions(prompt) : ordinary), [prompt, ordinary])
  const [askFirst, setAskFirst] = useAskBeforeMove()
  const [shortcutsOn, setShortcutsOn] = useKeyboardShortcuts()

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
  /** When the player last sent something themselves: a question that opens soon after is theirs, not someone else's. */
  const lastOwn = useRef(0)
  const askedYes = useRef(0)
  const undoSent = useRef(0)
  const [note, setNote] = useState('')
  const [ask, setAsk] = useState<{ action: CustomAction; text: string } | null>(null)
  const sendRaw = useCallback((a: unknown) => {
    lastSent.current = a
    if ((a as { type?: string } | null)?.type !== '$tick') { focusWanted.current = Date.now(); lastOwn.current = Date.now(); setNote('') }
    dispatch(a)
  }, [dispatch])
  /** The action picker's way out: with "Ask me before every move" on, an ordinary action waits for a yes first. */
  const guarded = useCallback((a: unknown) => {
    const act = a as CustomAction
    if (askFirst && act.type !== ANSWER && !act.type.startsWith('$')) {
      const found = view.legalActions.find(l => l.type === act.type && Object.keys(act.params).every(k => JSON.stringify(l.params[k]) === JSON.stringify(act.params[k])))
        ?? view.legalActions.find(l => l.type === act.type)
      const what = found ? describeAction({ ...found, params: act.params }) : act.type
      setAsk({ action: act, text: `Do this? ${found && Object.keys(act.params).length > 0 ? `${found.label}: ` : ''}${what}` })
      return
    }
    sendRaw(a)
  }, [askFirst, view.legalActions, sendRaw])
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
  const picker = useActionPicker(pickerLegal, targetIx, guarded)

  const selectedLabel = picker.selected.map(s => targetLabels.get(s.key) ?? String(s.value)).join(', ')
  // A new view means the last action was accepted: nothing left to bring back on a rejection.
  useEffect(() => { picker.settle() }, [view]) // eslint-disable-line react-hooks/exhaustive-deps
  // A pending "Do this?" belongs to the moves on offer when it was asked.
  useEffect(() => { if (ask && !canAct) setAsk(null) }, [ask, canAct])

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
  const promptClock = useMemo((): ClockItem | null => {
    const due = prompt?.dueAt ? Date.parse(prompt.dueAt) : NaN
    return prompt && Number.isFinite(due) ? { id: `prompt|${prompt.id}`, label: 'Time to answer', dueAt: due } : null
  }, [prompt])
  const tableClocks = useMemo(() => clockItems(view), [view])
  const clocks = useMemo(() => (promptClock ? [...tableClocks, promptClock] : tableClocks), [tableClocks, promptClock])
  const clockState = useClocks(clocks, me && !gameOver ? sendRaw : null)

  const whose = useCallback((owner: string | null) => (owner === null ? 'the card' : owner === myPlayerId ? 'your card' : `${nameOf(owner)}'s card`), [myPlayerId, view.players]) // eslint-disable-line react-hooks/exhaustive-deps

  // What is drawn (section 18.1): hidden things come back while they can be chosen.
  const pickSel = canAct && !ask ? picker.selectable : NO_TARGETS
  const shownZones = (list: ZoneModel[]) => list.flatMap(z => { const v = shownZone(z, pickSel, picker.selectedIds); return v ? [v] : [] })
  const shared = shownZones(view.zones.filter(z => z.owner === null))
  const zonesOf = (id: string) => shownZones(view.zones.filter(z => z.owner === id))
  const actionableZones = (id: string | null) => view.zones.some(z => z.owner === id && zoneActionable(z, pickSel, picker.selectedIds))
  const withShownVars = (p: PlayerView): PlayerView => (p.vars.some(v => v.display === 'none') ? { ...p, vars: p.vars.filter(v => v.display !== 'none') } : p)
  const headerView = view.globals.some(g => g.display === 'none') ? { ...view, globals: view.globals.filter(g => g.display !== 'none') } : view
  const opponents = view.players.filter(p => p.id !== myPlayerId).map(withShownVars)
  const playerOrder = view.table?.playerPanel ?? null

  const zoneProps = {
    selectable: canAct && !ask ? picker.selectable : NO_TARGETS,
    selectedIds: picker.selectedIds,
    dimUnselectable: false,
    onPick: picker.pick,
  }
  // Only my own cards are dimmed when not playable; public cards on the table stay at full strength.
  const myZoneProps = { ...zoneProps, dimUnselectable: canAct && pickerLegal.length > 0 }

  // A sticky action bar must not hide what the player is asked to choose. While it sticks, scrolling keeps room for it,
  // and when a choice opens the first piece that can be chosen is scrolled into view above it.
  const pickKey = canAct && !ask ? `${prompt?.id ?? ''}|${picker.selectable.size}|${picker.selectedIds.size}` : ''
  useEffect(() => {
    if (!pickKey) return
    let bar: HTMLElement | null = actionsRef.current
    while (bar && bar !== stageRef.current && getComputedStyle(bar).position !== 'sticky') bar = bar.parentElement
    const stage = stageRef.current
    if (!bar || bar === stage || !stage) return
    const root = document.documentElement
    const room = bar.offsetHeight + 8
    root.style.scrollPaddingBottom = `${room}px`
    const target = [...stage.querySelectorAll<HTMLElement>('[data-target]')].find(e => e.dataset.target !== undefined && picker.selectable.has(e.dataset.target) && e.getClientRects().length > 0)
    if (target) {
      const r = target.getBoundingClientRect()
      const top = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0 // the sticky bars above
      if (r.bottom > window.innerHeight - room || r.top < top) {
        target.scrollIntoView({ block: 'nearest', behavior: 'auto' })
      }
    }
    return () => { root.style.scrollPaddingBottom = '' }
  }, [pickKey]) // eslint-disable-line react-hooks/exhaustive-deps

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
  const waitingLine = gameOver ? null : waitingText(view.waitingOn ?? [], nameOf)
  const waitingIds = new Set((view.waitingOn ?? []).map(w => w.player))
  if (waitingLine && !prompt) turnText = isActive ? `${turnText}. ${waitingLine}` : waitingLine
  if (prompt) turnText = prompt.promptId === '$endTurn' ? endTurnLine(prompt) : 'A question is waiting for you'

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
  const eventText = editHost !== null && !editHost.playing ? '' : spoken(note !== '' && !picker.form ? note : picker.form ? `${picker.form.action.label}: fill in the details, then confirm` : picker.selected.length > 0 ? `Selected ${selectedLabel}, choose an option` : announcement)

  // A question opens. Their own move did it: focus goes to the first answer. Someone else's did it: no focus change, one spoken notice.
  const firstChoice = useRef<HTMLButtonElement>(null)
  const seenPrompt = useRef<string | null>(prompt?.id ?? null)
  useEffect(() => {
    const id = prompt?.id ?? null
    if (id === seenPrompt.current) return
    seenPrompt.current = id
    if (!prompt) return
    const own = Date.now() - lastOwn.current < 4000
    if (prompt.promptId === '$confirm' && askedYes.current > 0 && Date.now() - askedYes.current < 4000 && (prompt.choices ?? []).some(c => c.id === 'yes')) {
      // The player already said yes to "Do this?": do not ask the same thing twice.
      askedYes.current = 0
      sendRaw(answerAction(prompt, 'yes'))
      return
    }
    if (!own) { setNote(`Question for you: ${spoken(prompt.text)}`); return }
    const inputs = prompt.inputs && prompt.inputs.length > 0
    if (inputs) { picker.send(promptActions(prompt)[0]); return }
    firstChoice.current?.focus({ preventScroll: false })
  }, [prompt?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // "Do this?" is the player's own doing: focus goes to its first answer.
  useEffect(() => { if (ask) firstChoice.current?.focus() }, [ask])
  // After taking a move back: say so once and return to the action region.
  useEffect(() => {
    if (undoSent.current === 0) return
    const fresh = Date.now() - undoSent.current < 4000
    undoSent.current = 0
    if (!fresh) return
    setNote('You took back your move.')
    ;(actionsRef.current ?? stageRef.current)?.focus({ preventScroll: true })
  }, [view])
  useEffect(() => {
    if (!note) return
    const t = window.setTimeout(() => setNote(''), 5000)
    return () => window.clearTimeout(t)
  }, [note])
  const takeBack = () => { undoSent.current = Date.now(); sendRaw(undoAction()) }
  const answer = (choice: string) => {
    if (!prompt) return
    if (choice === 'back' && prompt.promptId === '$endTurn') undoSent.current = Date.now()
    sendRaw(answerAction(prompt, choice))
  }

  // Input mappings (section 21.3). Off while a question, a form or a "Do this?" is open: only the ordinary actions are mapped.
  const inputsOn = canAct && !prompt && !ask && picker.form === null && !gameOver
  const inputLegal = useMemo(() => (inputsOn ? ordinary : []), [inputsOn, ordinary])
  const sources = useMemo(() => dragSources(inputLegal, targetIx), [inputLegal, targetIx])
  const gestures = useMemo(() => gestureKinds(inputLegal, targetIx), [inputLegal, targetIx])
  const drag = useDragInput({
    sources,
    dropsFor: key => dropTargets(inputLegal, key, targetIx),
    gestures,
    label: key => targetLabels.get(key) ?? key,
    announce: setNote,
    onDrop: (source, target) => {
      const r = dropAction(inputLegal, source, target, targetIx)
      if (r.send) picker.send(r.send)
      else if (r.select.length > 0) picker.setSelection(r.select)
    },
    onGesture: (key, kind) => {
      const r = gestureAction(inputLegal, kind, key, targetIx)
      if (r.send) { picker.send(r.send); return true }
      if (r.select.length > 0) { picker.setSelection(r.select); return true }
      return false
    },
  })
  const backOn = !gameOver && !ask && picker.form === null && me !== undefined
  const takeBackKey = !backOn ? null
    : prompt ? (prompt.promptId === '$endTurn' && (prompt.choices ?? []).some(c => c.id === 'back') ? () => answer('back') : view.undo?.available && prompt.promptId !== '$endTurn' ? takeBack : null)
    : view.undo?.available ? takeBack : null
  useKeyShortcuts({ legal: inputLegal, ix: targetIx, selected: picker.selected, send: picker.send, takeBack: takeBackKey, announce: setNote, enabled: shortcutsOn })

  const table: TableState = {
    selectable: canAct && !ask ? picker.selectable : NO_TARGETS,
    selectedIds: picker.selectedIds,
    actionNames: canAct && !ask ? picker.actionNames : NO_NAMES,
    badges: picker.badges,
    dimUnselectable: false,
    keepOpen: picker.form !== null,
    onPick: picker.pick,
    whose,
    dragging: drag.dragging,
    dropTargets: drag.targets,
    bind: drag.bind,
    draggable: sources,
  }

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
      isCurrent={!gameOver && (waitingIds.has(p.id) || (view.activePlayerIds.includes(p.id) && !(simultaneous && view.submittedPlayerIds.includes(p.id))))}
      turnTag={waitingIds.has(p.id) ? 'Deciding' : simultaneous ? 'Choosing' : nActive > 1 ? 'Can act' : undefined}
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

  const hasControls = view.undo?.available === true || view.legalActions.some(a => a.type === END_TURN)
  const turnControls = !gameOver && !ask
    ? <TurnControls undo={view.undo} endTurn={!prompt && view.legalActions.some(a => a.type === END_TURN)} onUndo={takeBack} onEndTurn={() => sendRaw(endTurnAction())} />
    : null
  let footer: JSX.Element | null = null
  if (view.result) footer = <GameOverPanel winners={view.result.winners} scores={view.result.scores} nameOf={nameOf} />
  else if (ask) {
    footer = (
      <PromptPanel
        prompt={{ id: 'ask', promptId: '$confirm', text: ask.text, param: 'choice', choices: [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }] }}
        more={0}
        undo={null}
        clock={null}
        onTable={false}
        firstRef={firstChoice}
        onAnswer={c => {
          const a = ask.action
          setAsk(null)
          if (c === 'yes') { askedYes.current = Date.now(); sendRaw(a) } else focusWanted.current = Date.now()
        }}
        onOpenForm={() => undefined}
      />
    )
  } else if (prompt) {
    footer = (
      <>
        {picker.form
          ? <InputForm form={picker.form} ix={targetIx} onChange={picker.setValue} onActive={picker.setActive} onConfirm={picker.confirm} onCancel={cancelPick} title={prompt.text} />
          : (
            <PromptPanel
              prompt={prompt}
              more={prompts.length - 1}
              undo={view.undo}
              clock={promptClock ? { item: promptClock, now: clockState.now } : null}
              onTable={(prompt.choices ?? []).some(c => table.selectable.has(c.id))}
              firstRef={firstChoice}
              onAnswer={answer}
              onOpenForm={() => { const a = promptActions(prompt)[0]; if (a) picker.send(a) }}
            />
          )}
        {prompt.promptId !== '$endTurn' && turnControls}
      </>
    )
  } else if (canAct && (ordinary.length > 0 || hasControls)) {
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
            shortcuts={shortcutsOn}
            onSend={picker.send}
            onCancel={cancelPick}
          />
        )}
      {turnControls}
      </>
    )
  } else if (canAct && !simultaneous && nActive === 1) {
    // It is this player's turn alone and nothing can be done: waiting would never end.
    footer = <p className={styles.waiting} role="status">This game looks stuck: nobody can move. Tell whoever made the game so they can fix it.</p>
  } else if (canAct) {
    footer = <p className={styles.waiting}>No moves available. The game will continue when others act.</p>
  } else if (me) {
    const who = simultaneous || nActive > 1 ? 'other players' : view.currentPlayerId ? nameOf(view.currentPlayerId) : 'other players'
    footer = <p className={styles.waiting}>{waitingLine ?? `Waiting for ${who}...`}</p>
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
        : <BoardView board={b} art={view.style.boards[b.id]} selectable={pickSel} selectedIds={picker.selectedIds} actionNames={canAct && !ask ? picker.actionNames : NO_NAMES} onPick={picker.pick} />,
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
  const headerInner = (<><GameHeader view={headerView} isSpectator={!me} isMyTurn={canAct} turnText={turnText} /><Clocks items={tableClocks} now={clockState.now} spoken={clockState.spoken} />{me && !gameOver && <TableSettings askFirst={askFirst} onChange={setAskFirst} shortcuts={shortcutsOn} onShortcuts={setShortcutsOn} />}{me && !gameOver && <KeysPanel legal={ordinary} canTakeBack={takeBackKey !== null} enabled={shortcutsOn} />}</>)
  const roundInner = simultaneous && !gameOver ? <RoundStatus view={view} myPlayerId={myPlayerId} nameOf={nameOf} /> : null

  if (view.table) {
    const actions = footer || notice$ || aboutEl ? <div className={`${styles.footer} ${styles.footerRegion}`} ref={actionsRef} tabIndex={-1} role="group" aria-label="Actions">{aboutEl && <div className={styles.aboutInline}>{aboutEl}</div>}{notice$}{footer}</div> : null
    return (
      <StyleContext.Provider value={artCtx}>
      <TableContext.Provider value={table}>
      <AboutProvider value={about.api}>
      <div className={styles.stage} ref={stageRef} tabIndex={-1} data-has={theme.has || undefined} data-embedded={embedded ? 'true' : undefined} style={theme.vars}>
      {theme.bgCell && <GameImage className={styles.bgLayer} image={theme.bgCell} alt="" decorative eager />}
      <div className={layout.root}>
        {drag.ghost}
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
    <div className={styles.stage} ref={stageRef} tabIndex={-1} data-has={theme.has || undefined} data-embedded={embedded ? 'true' : undefined} style={theme.vars}>
      {theme.bgCell && <GameImage className={styles.bgLayer} image={theme.bgCell} alt="" decorative eager />}
    <div className={styles.root}>
      {drag.ghost}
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
