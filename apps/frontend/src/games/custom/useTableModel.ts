import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CustomAction, CustomView, PlayerView, RefusedAction, ZoneView as ZoneModel } from '../../engine/types'
import { narrowActions, useActionPicker } from './useActionPicker'
import { describeCard, ownerSeat } from './components/Cards'
import { a } from './text'
import { describeAction } from './components/RoundStatus'
import { shownZone, zoneActionable } from './display'
import { clockItems, useClocks } from './components/Clocks'
import type { ClockItem } from './components/Clocks'
import { ANSWER, END_TURN, answerAction, endTurnLine, endTurnAction, ordinaryActions, promptActions, undoAction, useAskBeforeMove, useKeyboardShortcuts, waitingText } from './prompts'
import type { TableState } from './TableContext'
import { collectTargets, oneBack } from './targets'
import { keyOf } from './targets'
import { dragSources, dropAction, dropTargets, gestureAction, gestureKinds } from './inputs'
import { NOT_DROPPED, useDragInput } from './useDragInput'
import { useKeyShortcuts } from './useKeyShortcuts'
import type { ArtContext } from './StyleContext'
import { toImageRef, usePreload } from './images'
import { spoken } from './richText'
import { stageTheme } from './theme'
import { joinSentences } from './text'
import { saysTheChange, viewChanges } from './viewChanges'
import { distinctDetails, useAboutState } from './components/Detail'

const NO_TARGETS: ReadonlyMap<string, string> = new Map()
const NO_NAMES: ReadonlyMap<string, string[]> = new Map()
const NOTICE_MS = 6000

/** The server turned an action down. `id` changes for every rejection, so the same text twice still counts. */
export interface Rejection { id: number | string; reason: string }

export interface TableModelInput {
  view: CustomView
  myPlayerId: string
  dispatch: (action: unknown) => void
  rejection: Rejection | null
  /** A frame that says these itself: no settings gear, no game-over panel and no empty log. */
  bare?: boolean
  /** Why a space no move of these can pick was ruled out. */
  ruledOut?: (actions?: string[]) => string | undefined
}

/**
 * Everything the played table computes and every handler it needs: the view, seat, whose turn, the picker,
 * questions, undo and end turn, drag and key wiring, rejections, announcements and focus return.
 * It draws nothing; the renderers read from it.
 */
export function useTableModel({ view, myPlayerId, dispatch, rejection, bare = false, ruledOut }: TableModelInput) {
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
  const ordinary = useMemo(() => ordinaryActions(view.legalActions), [view.legalActions])
  // Whose turn it is and whether anything can be done are different questions (section 31): a seat out of turn may hold side moves.
  const yourTurn = (isActive || prompt !== undefined) && !gameOver
  const sideOnly = !yourTurn && !gameOver && ordinary.some(a => a.also === true)
  const canAct = yourTurn || sideOnly
  const pickerLegal = useMemo(() => (prompt ? promptActions(prompt) : oneBack(ordinary)), [prompt, ordinary])
  const [askFirst, setAskFirst] = useAskBeforeMove()
  const [shortcutsOn, setShortcutsOn] = useKeyboardShortcuts()

  // Targets: every visible piece id (nested ones too), place key (`on@<id>` included) and part value.
  const { labels: targetLabels, index: targetIx } = useMemo(() => collectTargets(view, describeCard), [view])

  const hasRoutes = view.boards.some(b => b.links.some(l => l.key !== null))
  const baseNoun = view.boards.length === 0 ? 'piece' : hasRoutes ? 'piece, space or route' : 'piece or space'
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
      const what = found ? describeAction({ ...found, params: act.params }, targetLabels) : act.type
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
  const picker = useActionPicker(pickerLegal, targetIx, guarded, prompt ? undefined : view.refusedActions)

  // A pressed button waits for its choice (a thing on the table, or a form): focus goes to the first offered one (a form
  // takes it itself), and back to the button if the player gives it up.
  const pressed = useRef('')
  const notePressed = (e: { target: EventTarget }) => { pressed.current = (e.target as Element).closest('button')?.textContent ?? '' }
  const arming = useRef<{ view: CustomView; own: number; opener: string } | null>(null)
  useEffect(() => {
    const stage = stageRef.current
    const waiting = picker.armed !== undefined || picker.form !== null
    if (waiting && !arming.current) {
      arming.current = { view, own: lastOwn.current, opener: pressed.current }
      if (picker.armed === undefined) return
      const offered = [...picker.selectable.keys()]
      const first = [...(stage?.querySelectorAll<HTMLElement>('[data-target]') ?? [])].find(e => picker.selectable.has(e.dataset.target!))
      ;(first ?? actionsRef.current)?.focus()
      const label = pickerLegal.find(a => a.type === picker.armed)?.label ?? picker.armed
      setNote(`${label}: choose ${a(offered.every(k => k.includes('@~')) ? 'link' : offered.every(k => k.includes('@')) ? 'space' : targetNoun)}, ${offered.length} offered. Escape cancels`)
    } else if (!waiting && arming.current) {
      const was = arming.current
      arming.current = null
      // Sent, or overtaken by a new view: not a cancel.
      if (was.own !== lastOwn.current || was.view !== view) return
      setNote('')
      const opener = [...(stage?.querySelectorAll('button') ?? [])].find(b => was.opener !== '' && b.textContent === was.opener)
      ;(opener ?? actionsRef.current)?.focus()
    }
  }, [picker.armed, picker.form !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  // "Choose a worker", when everything that can be chosen is one kind of piece with a word for a name.
  const names = new Set([...picker.selectable.keys()].map(k => targetLabels.get(k) ?? ''))
  const [only = ''] = names
  const noun = names.size === 1 && /^[A-Za-z][a-z ]{2,}$/.test(only) ? only.toLowerCase() : targetNoun
  const selectedLabel = picker.selected.map(s => targetLabels.get(s.key) ?? String(s.value)).join(', ')
  // A new view means the last action was accepted: nothing left to bring back on a rejection.
  useEffect(() => { picker.settle() }, [view]) // eslint-disable-line react-hooks/exhaustive-deps
  // A pending "Do this?" belongs to the moves on offer when it was asked.
  useEffect(() => { if (ask && !canAct) setAsk(null) }, [ask, canAct])

  // Rejections. In a race (several players may act) being too late is normal: a quiet notice, not an error state.
  const [notice, setNotice] = useState<{ id: number | string; text: string; /** Said on the thing that was pressed, not in the tray. */ here?: boolean } | null>(null)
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
  // A refusal is said by the table's one live region, not by the box that shows it.
  useEffect(() => { if (notice) setNote(was => (was === notice.text ? `${notice.text}\u00a0` : notice.text)) }, [notice])
  useEffect(() => {
    if (!notice) return
    const clear = (): void => setNotice(null)
    const t = window.setTimeout(clear, NOTICE_MS)
    window.addEventListener('pointerdown', clear, true)
    return () => { window.clearTimeout(t); window.removeEventListener('pointerdown', clear, true) }
  }, [notice])

  // Clocks: show them; any connected player sends `$tick` when one runs out.
  const promptClock = useMemo((): ClockItem | null => {
    const due = prompt?.dueAt ? Date.parse(prompt.dueAt) : NaN
    return prompt && Number.isFinite(due) ? { id: `prompt|${prompt.id}`, label: 'Time to answer', dueAt: due } : null
  }, [prompt])
  const tableClocks = useMemo(() => clockItems(view), [view])
  const clocks = useMemo(() => (promptClock ? [...tableClocks, promptClock] : tableClocks), [tableClocks, promptClock])
  const clockState = useClocks(clocks, me && !gameOver ? sendRaw : null)

  const whose = useCallback((owner: string | null) => (owner === null ? 'the piece' : owner === myPlayerId ? 'your piece' : `${nameOf(owner)}'s piece`), [myPlayerId, view.players]) // eslint-disable-line react-hooks/exhaustive-deps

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
    onPlace: canAct && !ask ? picker.place : undefined,
  }
  // Only my own cards are dimmed, and only while some piece can be chosen (the rest cannot be played now); public cards stay at full strength.
  // A move that starts from no piece (a draw, a pass) leaves every piece looking normal.
  const myZoneProps = { ...zoneProps, dimUnselectable: canAct && !ask && picker.selectable.size > 0 }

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
  else if (isActive) turnText = bare ? `${nameOf(myPlayerId!)}'s turn` : 'Your turn' // Try it plays every seat
  else if (view.currentPlayerId) turnText = `${nameOf(view.currentPlayerId)}'s turn`
  else turnText = 'Waiting'
  const waitingLine = gameOver ? null : waitingText(view.waitingOn ?? [], nameOf)
  const waitingIds = new Set((view.waitingOn ?? []).map(w => w.player))
  if (waitingLine && !prompt) turnText = isActive ? `${turnText}. ${waitingLine}` : waitingLine
  if (prompt) turnText = prompt.promptId === '$endTurn' ? endTurnLine(prompt) : 'A question is waiting for you'

  // Event announcements: newest log lines since last render, plus selection feedback.
  const prevLog = useRef(view.logTotal ?? view.log.length)
  const prevRound = useRef({ submitted: view.submittedPlayerIds.length, phase: view.phase, mode: view.mode })
  const [announcement, setAnnouncement] = useState('')
  const prevTurn = useRef(turnText)
  const prevView = useRef(view)
  useEffect(() => {
    let happened = viewChanges(prevView.current, view)
    prevView.current = view
    // By the running count, not the kept lines: a full log stays one length, and a line may repeat.
    const total = view.logTotal ?? view.log.length
    let fresh: string[] = total > prevLog.current ? view.log.slice(-(total - prevLog.current)) : []
    prevLog.current = total
    if (saysTheChange(fresh, view.players.filter(p => p.id !== me?.id).map(p => p.name))) happened = []
    const round = prevRound.current
    prevRound.current = { submitted: view.submittedPlayerIds.length, phase: view.phase, mode: view.mode }
    const resolved = view.mode === 'simultaneous' && round.mode === 'simultaneous' && round.phase === view.phase
      && round.submitted > 0 && view.submittedPlayerIds.length === 0
    if (resolved) fresh = ['Everyone has chosen. The round resolves.', ...fresh]
    else if (view.mode === 'simultaneous' && view.submittedPlayerIds.length > round.submitted && round.phase === view.phase) {
      const left = view.activePlayerIds.length - view.submittedPlayerIds.length
      fresh = [...fresh, left > 0 ? `A player locked in. ${left} still choosing.` : 'Everyone is in.']
    }
    fresh = [...fresh, ...happened]
    if (turnText !== prevTurn.current) {
      prevTurn.current = turnText
      const winners = view.result?.winners.map(nameOf)
      fresh = [...fresh, winners?.length ? `${turnText}. Winner${winners.length > 1 ? 's' : ''}: ${winners.join(', ')}` : turnText]
    }
    if (fresh.length > 0) setAnnouncement(joinSentences(fresh))
  }, [view, turnText]) // eslint-disable-line react-hooks/exhaustive-deps
  // The designer's preview is redrawn on every edit: it stays silent so the editor's own announcements are heard.
  const eventText = spoken(note !== '' && !picker.form ? note : picker.form ? `${picker.form.action.label}: fill in the details, then confirm` : picker.selected.length > 0 ? `Selected ${selectedLabel}, choose an option` : announcement)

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
    // The older line is dropped with it, so it is not read a second time.
    const t = window.setTimeout(() => { setNote(''); setAnnouncement('') }, 5000)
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
  /** A piece let go on a place: the move, the picks it starts, or (a place that will not take it) the question to the game that says why. */
  const dropOn = (source: string, target: string): void => {
    const r = dropAction(inputLegal, source, target, targetIx)
    if (r.send) return picker.send(r.send)
    if (r.select.length > 0) return picker.setSelection(r.select)
    // Ask for the move anyway, so the game says why ("Forest is full.").
    const a = inputLegal.find(x => x.input?.drag?.to !== undefined && keyOf(x.params[x.input.drag.piece], targetIx) === source)
    const to = a?.input?.drag?.to
    if (a && to && a.params[to] !== target && view.zones.some(z => z.id === target && z.owner === null)) picker.send({ ...a, params: { ...a.params, [to]: target } })
    else setNote(NOT_DROPPED)
  }
  /** With a piece chosen, a press on a shared place puts it there, as letting go of it there would. */
  const clickPlace = (e: { target: EventTarget; stopPropagation: () => void }): void => {
    const el = e.target as Element
    const zone = el.closest('[data-drop]')?.getAttribute('data-drop')
    const held = picker.selected.length === 1 ? picker.selected[0].key : null
    if (held && sources.has(held) && !el.closest('button') && view.zones.some(z => z.id === zone && z.owner === null)) {
      e.stopPropagation() // the press was the move: nothing around the table reads it as anything else
      dropOn(held, zone as string)
    }
  }
  const drag = useDragInput({
    sources,
    dropsFor: key => dropTargets(inputLegal, key, targetIx),
    gestures,
    label: key => targetLabels.get(key) ?? key,
    announce: setNote,
    onDrop: dropOn,
    onGesture: (key, kind) => {
      const r = gestureAction(inputLegal, kind, key, targetIx)
      if (r.send) { picker.send(r.send); return true }
      if (r.select.length > 0) { picker.setSelection(r.select); return true }
      return false
    },
  })
  const backOn = !gameOver && !sideOnly && !ask && picker.form === null && me !== undefined
  const takeBackKey = !backOn ? null
    : prompt ? (prompt.promptId === '$endTurn' && (prompt.choices ?? []).some(c => c.id === 'back') ? () => answer('back') : view.undo?.available && prompt.promptId !== '$endTurn' ? takeBack : null)
    : view.undo?.available ? takeBack : null
  useKeyShortcuts({ legal: inputLegal, ix: targetIx, selected: picker.selected, send: picker.send, takeBack: takeBackKey, announce: setNote, enabled: shortcutsOn })

  const explain = (key: string): (() => void) | undefined => {
    if (!canAct || prompt) return undefined
    const here = (a: RefusedAction) => Object.values(a.params).some(v => keyOf(v, targetIx) === key)
    // With something chosen, the reasons are those for taking it there. A space is only asked about that way.
    const chosen = picker.selected.length ? narrowActions(picker.refused, picker.selected).filter(here) : []
    const asked = chosen.length || (key.includes('@') && !picker.armed) ? chosen : picker.refused.filter(here)
    // The first reason of each thing the piece can do.
    const why = [...new Map(asked.map(a => [a.label, `${a.label}: ${a.reason}`])).values()]
    if (!why.length && key.includes('@') && picker.selected.length && ruledOut) {
      // No move is refused there: the space is just not one the move may pick.
      const held = picker.selected[0]!.key
      const rule = ruledOut(view.legalActions.filter(a => Object.values(a.params).some(v => keyOf(v, targetIx) === held)).map(a => a.type))
      if (rule) why.push(rule)
    }
    // Trying a game out, a press never does nothing without a word.
    if (!why.length && ruledOut && !picker.selectable.has(key)) why.push(`Not a choice for ${[...new Set(view.legalActions.map(a => a.label))].join(' or ')}`)
    return why.length > 0 ? () => setNotice({ id: key, text: spoken(why.join('. ')), here: true }) : undefined
  }
  // Players whose name is on a piece: their seat number marks their panel, as it marks their shortened pieces.
  const marked = useMemo(() => {
    const labels = [...view.zones.flatMap(z => z.cards), ...view.boards.flatMap(b => [...b.spaces.flatMap(s => s.cards), ...b.links.flatMap(l => l.cards)])].map(c => c?.label ?? '')
    return new Set(view.players.filter((_, i) => labels.some(l => ownerSeat(l, view.players) === i)).map(p => p.id))
  }, [view])
  // A shown value that holds a player, a piece or a place marks it on the table with the value's name (section 41.5).
  const marks = useMemo(() => {
    const out = new Map<string, string[]>()
    for (const v of [...view.globals, ...view.players.flatMap(p => p.vars)])
      if (typeof v.value === 'string' && v.valueLabel !== undefined && v.display !== 'none' && typeof v.display !== 'object') out.set(v.value, [...(out.get(v.value) ?? []), v.label])
    return out
  }, [view])
  const table: TableState = {
    marked,
    marks,
    explain,
    fit: bare,
    backs: new Map(pickerLegal.flatMap(a => Object.entries(a.backs ?? {}).map(([name, place]) => [place, String(a.params[name])] as const))),
    said: notice,
    selectable: canAct && !ask ? picker.selectable : NO_TARGETS,
    selectedIds: picker.selectedIds,
    actionNames: canAct && !ask ? picker.actionNames : NO_NAMES,
    badges: picker.badges,
    dimUnselectable: false,
    keepOpen: picker.form !== null,
    onPick: picker.pick,
    players: view.players,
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

  const hasControls = !sideOnly && (view.undo?.available === true || view.legalActions.some(a => a.type === END_TURN))
  const hasEndTurn = !sideOnly && view.legalActions.some(a => a.type === END_TURN)
  const endTurn = () => sendRaw(endTurnAction())
  /** The question's "open the form" button: sends the question's own input action. */
  const openPromptForm = () => { const a = prompt ? promptActions(prompt)[0] : undefined; if (a) picker.send(a) }
  /** The player's answer to the "Do this?" asked before a move. */
  const answerAsk = (c: string) => {
    if (!ask) return
    const a = ask.action
    setAsk(null)
    if (c === 'yes') { askedYes.current = Date.now(); sendRaw(a) } else focusWanted.current = Date.now()
  }
  const waitingFor = view.activePlayerIds.filter(id => id !== myPlayerId && !view.submittedPlayerIds.includes(id)).length

  return {
    // the view and the seat
    view, bare, ruledOut, me, myPlayerId, nameOf, whose, isActive, gameOver, canAct, yourTurn, sideOnly, simultaneous, nActive,
    theme, artCtx,
    // turn
    turnText, waitingLine, waitingIds, waitingFor, hasControls, hasEndTurn,
    // legal actions, targets and the picker
    ordinary, pickerLegal, picker, selectedLabel, targetLabels, targetIx, targetNoun: noun, pickSel, pickKey,
    // questions, "Do this?" and forms
    prompts, prompt, ask, firstChoice, promptClock, answer, answerAsk, openPromptForm,
    // undo and end turn
    takeBack, takeBackKey, endTurn,
    // clocks
    tableClocks, clockState,
    // rejections and announcements
    note, announce: setNote, notice, setNotice, eventText,
    // table settings
    askFirst, setAskFirst, shortcutsOn, setShortcutsOn,
    // input wiring
    drag, sources, table, zoneProps, myZoneProps,
    // what is shown
    shared, zonesOf, actionableZones, withShownVars, headerView, opponents, playerOrder, teamsInPlay, myTeam,
    // about strip
    about, aboutAll, setAboutDock,
    // focus
    actionsRef, stageRef, cancelPick, clickPlace, notePressed,
  }
}

export type TableModel = ReturnType<typeof useTableModel>
