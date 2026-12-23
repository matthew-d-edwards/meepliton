// Try it: the real table, played by the designer from every seat. This file holds the table itself, its state messages,
// the toolbar controls and the "What happened / Why can't I...?" panel. TrySection.tsx lays them out.
import { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import CustomGame from '../../../games/custom/components/CustomGame'
import type { CustomView, Diagnostic, GameDefinition } from '../../../engine/types'
import { EditHost, EditHostContext } from '../../../games/custom/EditHostContext'
import { explain as explainProblem, problemsOf } from './problemWords'
import { useWorkshop } from './ctx'
import { FirstProblem, runFix } from './FirstProblem'
import { seatPlayerId, type ExplainEntry, type TraceEntry } from './previewApi'
import type { TryState } from './useTry'
import type { JumpToSource } from './TryInsight'
import { traceWords } from './try/traceWords'
import { TableZoom, useStageScale } from './useStageScale'
import { useMediaQuery } from '../ui'
import { placeAttrs } from './grid/GridCanvas'
import { Glyph } from './drawer/Glyph'
import { AddMove } from './rules/addMove'
import { type Ask, OfferPrompt } from './OfferPrompt'
import { Thing, pieceTypeOfCard } from './model'
import { whyNot } from './try/whyNot'

// A board's space takes a dragged piece too, so a move onto a track can be asked by doing it.
const TRY_HOST: EditHost = { attrs: (kind, id) => (kind === 'space' ? { 'data-dz-space': id } : placeAttrs('')(kind, id)), playing: true }
/** With Edit on, "+ action" sits with the action buttons: the same list every other "add a move" opens. */
const TRY_HOST_EDIT: EditHost = { ...TRY_HOST, afterActions: <AddMove label="+ Move" className="dz-quiet try-add-action" /> }

/** The view the person is looking at: the chosen seat's own view. */
export function seatView(t: TryState): CustomView | null {
  return t.response?.views[String(t.seat)] ?? t.response?.views['0'] ?? null
}

/** Seconds until the nearest clock (a running clock or the stage's time limit) is due, or null when nothing is ticking. */
export function secondsToNextClock(view: CustomView | null, now: string | undefined): number | null {
  if (!view) return null
  const due = [...(view.timers ?? []).map(t => t.dueAt), ...(view.phaseDueAt ? [view.phaseDueAt] : [])].map(d => Date.parse(d)).filter(n => !Number.isNaN(n))
  const base = now ? Date.parse(now) : Date.now()
  if (due.length === 0 || Number.isNaN(base)) return null
  return Math.max(0, Math.ceil((Math.min(...due) - base) / 1000) + 1)
}

/** True when the game uses clocks, so "Let time pass" is worth showing. */
export function gameHasClocks(def: GameDefinition, view: CustomView | null): boolean {
  return (!!view && ((view.timers?.length ?? 0) > 0 || !!view.phaseDueAt)) || (def.phases ?? []).some(p => p.timeLimit !== undefined) || JSON.stringify(def).includes('"startTimer"')
}

/** The player's name for a seat, as the table shows it. */
export function seatName(view: CustomView | null, seat: number): string {
  return view?.players.find(p => p.seat === seat)?.name ?? view?.players[seat]?.name ?? `Player ${seat + 1}`
}

// ── A small disclosure: a button and a panel under it. `inline` lays the panel out in the page (used inside the phone sheet). ──
interface PopProps { label: string; children: ReactNode | ((close: () => void) => ReactNode); inline?: boolean; badge?: ReactNode; disabled?: boolean; wide?: boolean }
export function Pop({ label, children, inline = false, badge, disabled = false, wide = false }: PopProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open || inline) return undefined
    const down = (e: MouseEvent): void => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus() } }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true) }
  }, [open, inline])
  // Keep the panel on screen.
  useLayoutEffect(() => {
    const el = panel.current
    if (!open || inline || !el) return
    el.style.transform = ''
    const r = el.getBoundingClientRect()
    const shift = r.right > window.innerWidth - 8 ? window.innerWidth - 8 - r.right : r.left < 8 ? 8 - r.left : 0
    if (shift !== 0) el.style.transform = `translateX(${shift}px)`
  }, [open, inline])
  const close = (): void => { setOpen(false); btn.current?.focus() }
  return (
    <div className={`try-pop${inline ? ' try-pop-inline' : ''}`} ref={root}>
      <button ref={btn} type="button" className="dz-quiet try-btn" aria-expanded={open} aria-controls={id} disabled={disabled} onClick={() => setOpen(o => !o)}>
        {label}{badge !== undefined && <span className="try-badge">{badge}</span>}<span aria-hidden="true" className="try-caret">{open ? '\u25B4' : '\u25BE'}</span>
      </button>
      {open && <div ref={panel} id={id} className={`try-pop-panel${wide ? ' try-wide' : ''}`} role="group" aria-label={label}>{typeof children === 'function' ? children(close) : children}</div>}
    </div>
  )
}

// ── The toolbar controls ──
interface ControlsProps {
  t: TryState
  seats: number
  view: CustomView | null
  follow: boolean
  onFollow: (on: boolean) => void
  onSeat: (seat: number) => void
  players: number
  playerRange: [number, number]
  onPlayers: (n: number) => void
  /** The Edit switch: a press on the table opens the thing instead of playing it. */
  edit: boolean
  onEditMode: (on: boolean) => void
  hasClocks: boolean
  nextClock: number | null
  onStartOver: () => void
  /** Play random legal moves to the end; while it runs the button stops it. */
  onPlayOut: () => void
  playingOut: boolean
  /** The settings and the stuck check: placed by the section (laid out in the page when `inline`). */
  children?: ReactNode
  /** Always visible, after the rest: the zoom and the "What happened" button. */
  tail?: ReactNode
  /** Stack the controls in a column (the phone sheet). */
  stacked?: boolean
  inline?: boolean
  /** Short on space: the secondary controls move into one "More tools" menu. */
  compact?: boolean
}

export function TryControls({ t, seats, view, follow, onFollow, onSeat, players, playerRange, onPlayers, edit, onEditMode, hasClocks, nextClock, onStartOver, onPlayOut, playingOut, children, tail, stacked = false, inline = false, compact = false }: ControlsProps) {
  const seatField = (
    <label className="try-field">
      <span>Seat</span>
      <select value={Math.min(t.seat, seats - 1)} onChange={e => onSeat(Number(e.target.value))}>
        {Array.from({ length: seats }, (_, i) => <option key={i} value={i}>{seatName(view, i)}</option>)}
      </select>
    </label>
  )
  const followBox = (
    <label className="try-check">
      <input type="checkbox" checked={follow} onChange={e => onFollow(e.target.checked)} />
      <span>Follow turn</span>
    </label>
  )
  const playersField = playerRange[1] > playerRange[0] && (
    <label className="try-field">
      <span>Players</span>
      <select value={players} onChange={e => onPlayers(Number(e.target.value))}>
        {Array.from({ length: playerRange[1] - playerRange[0] + 1 }, (_, i) => playerRange[0] + i).map(n => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  )
  const editBtn = <button type="button" className="dz-quiet try-btn" aria-pressed={edit} onClick={() => onEditMode(!edit)}><Glyph name="pencil" /> {edit ? 'Editing \u2014 click a thing to change it' : 'Edit'}</button>
  const startOver = <><button type="button" className="dz-quiet try-btn" onClick={onStartOver}>Same cards again</button><button type="button" className="dz-quiet try-btn" onClick={t.newShuffle}>New shuffle</button></>
  const playOut = <button type="button" className="dz-quiet try-btn" onClick={onPlayOut} disabled={!!view?.result}>{playingOut ? 'Stop' : 'Play it out'}</button>
  const stepBack = <button type="button" className="dz-quiet try-btn" disabled={t.moves.length === 0} title={t.moves.length === 0 ? 'No moves yet' : undefined} onClick={t.stepBack}>Step back</button>
  const timePass = (inl: boolean): ReactNode => hasClocks && (
    <Pop label="Time" inline={inl}>
      {close => (
        <div className="try-menu">
          <button type="button" className="dz-quiet" onClick={() => { t.letTimePass(10); close() }}>10 s</button>
          <button type="button" className="dz-quiet" onClick={() => { t.letTimePass(60); close() }}>1 min</button>
          <button type="button" className="dz-quiet" disabled={nextClock === null} onClick={() => { if (nextClock !== null) t.letTimePass(nextClock); close() }}
            title={nextClock === null ? 'No clock running' : undefined}>Next clock</button>
          {nextClock === null && <p className="try-note">No clock running</p>}
        </div>
      )}
    </Pop>
  )
  const loading = t.loading && <span className="dz-loading-chip" role="status">Working{'\u2026'}</span>
  if (compact && !stacked) {
    return (
      <div className="try-controls" role="group" aria-label="Test tools">
        {seatField}
        {playersField}
        {editBtn}
        {startOver}
        {stepBack}
        {playOut}
        {tail}
        <Pop label="More tools" wide>
          <div className="try-controls try-stacked">{followBox}{timePass(true)}{children}</div>
        </Pop>
        {loading}
      </div>
    )
  }
  return (
    <div className={`try-controls${stacked ? ' try-stacked' : ''}`} role="group" aria-label="Test tools">
      {seatField}
      {followBox}
      {playersField}
      {editBtn}
      {startOver}
      {stepBack}
      {playOut}
      {timePass(inline)}
      {children}
      {tail}
      {loading}
    </div>
  )
}

// ── What happened / Why can't I...? ──

/** The lines of the last move. */
export function lastMoveTrace(trace: TraceEntry[]): TraceEntry[] {
  if (trace.length === 0) return []
  const top = Math.max(...trace.map(x => x.index))
  return trace.filter(x => x.index === top)
}

/** The small pencil beside a line of the test: it opens the move or rule behind it, beside the table. */
function EditBtn({ what, path, ruleId, onJump }: { what: string; path: string | null; ruleId: string | null; onJump: JumpToSource }) {
  if (!path && !ruleId) return null
  return <button type="button" className="dz-icon-btn dz-tap try-edit" aria-label={`Edit: ${what}`} title="Edit" onClick={() => onJump(path, ruleId)}><Glyph name="pencil" /></button>
}

function Line({ text, path, ruleId, onJump, className }: { text: string; path: string | null; ruleId: string | null; onJump: JumpToSource; className?: string }) {
  return (
    <li className={`try-line${className ? ` ${className}` : ''}`}>
      <span className="try-line-text">{text}</span>
      <EditBtn what={text} path={path} ruleId={ruleId} onJump={onJump} />
    </li>
  )
}

interface PanelProps { def: GameDefinition; trace: TraceEntry[]; explain: ExplainEntry[]; seat: number; moveCount: number; onJump: JumpToSource }
export function TryInsightPanel({ def, trace, explain, seat, moveCount, onJump }: PanelProps) {
  const lines = useMemo(() => traceWords(def, lastMoveTrace(trace)), [def, trace])
  const mine = explain.filter(e => e.seat === seat)
  const no = mine.filter(e => !e.available)
  const yes = mine.filter(e => e.available)
  return (
    <div className="try-insight">
      <section aria-labelledby="try-wh-h" className="try-insight-sec">
        <h3 id="try-wh-h" className="try-insight-h">What happened</h3>
        {moveCount === 0 || lines.length === 0
          ? <p className="try-note">No moves yet</p>
          : (
            <ul className="try-lines try-words">
              {lines.map((x, i) => (
                <li key={i} className={`try-line try-w-${x.kind}`}>
                  <span className="try-line-text">{x.text}</span>
                  <EditBtn what={x.text} path={x.path} ruleId={x.ruleId} onJump={onJump} />
                </li>
              ))}
            </ul>
          )}
      </section>
      <section aria-labelledby="try-why-h" className="try-insight-sec">
        <h3 id="try-why-h" className="try-insight-h">Why can{'\u2019'}t I{'\u2026'}?</h3>
        {mine.length === 0
          ? <p className="try-note">Nothing yet</p>
          : (
            <>
              <p className="try-note">Player {seat + 1}: {yes.length} possible, {no.length} not.</p>
              <ul className="try-lines">
                {no.map((e, i) => <Line key={`n${i}`} className="try-why-no" text={`${e.label}: not possible. ${e.reason ?? e.text}`} path={e.path} ruleId={e.ruleId} onJump={onJump} />)}
                {yes.map((e, i) => <li key={`y${i}`} className="try-line try-why-yes"><span aria-hidden="true">{'\u2713'} </span>{e.label}: possible now.</li>)}
              </ul>
            </>
          )}
      </section>
    </div>
  )
}

/** The number to show on the "What happened" button. */
export function insightCount(def: GameDefinition, t: TryState): number { return traceWords(def, lastMoveTrace(t.response?.trace ?? [])).length }

// ── The table and its state messages ──
interface TableProps {
  def: GameDefinition
  t: TryState
  view: CustomView | null
  fault: Diagnostic | null
  onJump: JumpToSource
  onStartOver: () => void
  onShowProblems: () => void
  zoom: TableZoom
  /** Edit is on: a press on a place, piece or button opens it instead of playing. */
  edit: boolean
  onEditOff: () => void
  /** `facedown`: the press landed on a count of cards this seat does not see. */
  onEdit: (t: Thing, facedown: boolean) => void
  /** A piece was dragged from one place to another (Edit is on), or a press landed on a place when not editing. */
  onFree: (from: string, to: string) => void
  onPlace: (id: string) => void
  /** Another seat's face-down cards were asked about (a small "who sees?" beside them, only here). */
  onWhoSees?: (id: string) => void
  /** The question under the table ("Top card of Draw pile → Hand. Players can do this on their turn?") and its answers. */
  ask: Ask | null
  /** A question about what was pressed with Edit on ("Who sees these cards?"), under the table's messages. */
  top?: ReactNode
}

/** Whole table visible by default, down to this scale; below it the frame scrolls. */
const TRY_MIN_FIT = 0.4

export function TryTable({ def, t, view, fault, onJump, onStartOver, onShowProblems, zoom, edit, onEditOff, onEdit, onFree, onPlace, onWhoSees, ask, top }: TableProps) {
  const phone = useMediaQuery('(max-width: 699px)')
  const ws = useWorkshop()
  const host = useMemo<EditHost>(() => ({ ...(edit ? TRY_HOST_EDIT : TRY_HOST), whoSees: onWhoSees ? id => <button type="button" className="dz-quiet try-whosees" aria-label={`who sees? ${def.zones.find(z => z.id === id)?.label || id}`} onClick={e => { e.stopPropagation(); onWhoSees(id) }}>who sees?</button> : undefined }), [edit, onWhoSees, def])
  const { boxRef, stageRef, fitting, layoutW, scale, stageH } = useStageScale({ zoom, minFit: TRY_MIN_FIT, mode: 'whole', content: view })
  // The engine's "nobody is left to act" is said in the designer's words (below), with the fix the to-do list has, never as the raw rule error.
  const stuck = !!t.refusal && /nobody is left to act/i.test(t.refusal.reason)
  const rejection = useMemo(() => (t.refusal && !stuck ? { id: t.refusal.id, reason: t.refusal.reason } : null), [t.refusal, stuck])
  const winners = view?.result?.winners.map(id => view.players.find(p => p.id === id)?.name ?? id) ?? []
  const explain = t.response?.explain ?? []
  const firstError = t.diagnostics.find(d => d.severity === 'error')
  const refusal = t.refusal
  // A refused move that the explanations can trace to a rule gets a "Show the rule" button.
  const source = refusal ? explain.find(e => !e.available && (e.path || e.ruleId) && (e.reason === refusal.reason || e.text === refusal.reason)) : undefined
  // What can be done now, and why a card that cannot be played cannot: asked by clicking it.
  const mine = explain.filter(e => e.seat === t.seat)
  const canDo = [...new Set(mine.filter(e => e.available).map(e => e.label))]
  const [why, setWhy] = useState<{ text: string; path: string | null; ruleId: string | null } | null>(null)
  useEffect(() => setWhy(null), [t.moves.length, t.seat, t.seed])
  function askWhy(e: ReactMouseEvent): void {
    const at = placeOf(e.target as Element)
    if (at && !(e.target as HTMLElement).closest('[data-unplayable]')) onPlace(at)
    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-unplayable]')?.dataset.drop
    if (!card || !view) return
    const no = mine.find(x => !x.available && x.kind !== 'notActive')
    // The move's own condition says why; a dimmed card always gets words, even when no rule gives any.
    void whyNot(def, view, card).then(said => {
      const text = said ?? no?.reason ?? 'That card cannot be played now.'
      setWhy({ text, path: no?.path ?? null, ruleId: no?.ruleId ?? null })
      ws.announce(text)
    })
  }
  /** What a press landed on: a button, a piece (its kind) or a place. */
  function thingAt(el: Element | null): Thing | null {
    const a = el?.closest<HTMLElement>('[data-dz-action],[data-dz-piece],[data-dz-place],[data-dz-value]')
    if (!a) return null
    if (a.dataset.dzAction) return def.actions.some(x => x.id === a.dataset.dzAction) ? { kind: 'action', id: a.dataset.dzAction } : null
    if (a.dataset.dzValue) return def.vars.some(x => x.id === a.dataset.dzValue) ? { kind: 'value', id: a.dataset.dzValue } : null
    const piece = a.dataset.dzPiece ? pieceTypeOfCard(def, a.dataset.dzPiece, t.response?.players ?? 2) : null
    if (piece) return { kind: 'piece', id: piece }
    const place = a.closest<HTMLElement>('[data-dz-place]')?.dataset.dzPlace
    return place ? { kind: 'place', id: place } : null
  }
  /** Where a press went down with Edit on, so a drag that ends over another place is a free move. */
  const down = useRef<{ from: string; x: number; y: number } | null>(null)
  const dragged = useRef(false)
  const placeOf = (el: Element | null): string | undefined => el?.closest<HTMLElement>('[data-dz-place]')?.dataset.dzPlace
  const dropOf = (el: Element | null): string | undefined => el?.closest<HTMLElement>('[data-dz-space]')?.dataset.dzSpace ?? placeOf(el)
  /** An empty place is a thin line: a drop a little off it still counts (the smallest place within a few pixels). */
  function nearPlace(x: number, y: number): string | undefined {
    const hits = Array.from(document.querySelectorAll<HTMLElement>('.try-box [data-dz-place]'), el => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => x >= r.left - 10 && x <= r.right + 10 && y >= r.top - 10 && y <= r.bottom + 10)
      .sort((a, b) => a.r.width * a.r.height - b.r.width * b.r.height)
    return hits[0]?.el.dataset.dzPlace
  }
  function editDown(e: ReactPointerEvent): void {
    dragged.current = false
    const from = edit && e.button === 0 ? placeOf(e.target as Element) : undefined
    if (!from) return
    e.stopPropagation()
    e.preventDefault() // else a card starts the browser's own drag (or selects text) and the drop never arrives
    down.current = { from, x: e.clientX, y: e.clientY }
    const up = (ev: PointerEvent): void => {
      window.removeEventListener('pointerup', up)
      const d = down.current
      down.current = null
      if (!d || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 8) return
      dragged.current = true
      const to = dropOf(document.elementFromPoint(ev.clientX, ev.clientY)) ?? nearPlace(ev.clientX, ev.clientY)
      if (to && to !== d.from) onFree(d.from, to)
    }
    window.addEventListener('pointerup', up)
  }
  function editClick(e: ReactMouseEvent): void {
    if (dragged.current) { dragged.current = false; e.preventDefault(); e.stopPropagation(); return }
    // "who sees?" answers for itself, with Edit on too.
    if ((e.target as Element).closest('.try-whosees')) return
    const th = edit ? thingAt(e.target as Element) : null
    if (th) { e.preventDefault(); e.stopPropagation(); onEdit(th, !!(e.target as Element).closest('[data-facedown]')) }
  }
  const todo = stuck ? problemsOf(def, []).find(p => p.code === 'everyone-done') : undefined
  const nothingDue = !!refusal && /nothing is due yet/i.test(refusal.reason)
  const ruleFault = !stuck && !!refusal && /(could not|cannot be|went wrong|error|failed|unknown|invalid)/i.test(refusal.reason) && !nothingDue
  return (
    <div className="try-table">
      {/* The table below also says it (in its own live notice), so these are not live regions: they would be read twice. */}
      {t.error && (
        <div className="try-msg try-msg-bad" role="alert">
          <p><span aria-hidden="true">{'\u25B2'} </span><strong>Cannot start.</strong> {fault ? `${explainProblem(def, fault).thing} \u00B7 ${explainProblem(def, fault).text}` : firstError ? explainProblem(def, firstError).text : t.error}</p>
          <p>{fault ? <button type="button" className="dz-link-btn" onClick={() => onJump(fault.path, null)}>Show</button> : <button type="button" className="dz-link-btn" onClick={onShowProblems}>See problems</button>}</p>
        </div>
      )}
      {t.dropped && <div className="try-msg" role="status"><p>The game changed, so the hand starts again. Replayed {t.dropped.kept} of {t.dropped.total} moves{t.dropped.why ? `; refused: ${t.dropped.why}` : ''}.</p></div>}
      {refusal && nothingDue && <div className="try-msg"><p><span aria-hidden="true">{'\u25B2'} </span><strong>Nothing due yet.</strong> Try a longer wait.</p></div>}
      {!stuck && !refusal && !t.error && !view?.result && !ask && <FirstProblem def={def} diags={[]} commit={ws.commit} readOnly={ws.readOnly} onOpen={onShowProblems} className="try-msg" />}
      {stuck && (
        <div className="try-msg try-msg-bad" role="alert">
          <p>
            <span aria-hidden="true">{'\u25B2'} </span><strong>Nobody is left to act.</strong> {todo ? 'Nothing happens when everyone is done.' : 'Nothing is waiting.'}{' '}
            {todo?.fix && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={e => runFix(ws.commit, def, todo, e.currentTarget)}>{todo.fix.label}</button>}
          </p>
        </div>
      )}
      {refusal && !nothingDue && !stuck && (
        <div className={`try-msg${ruleFault ? ' try-msg-bad' : ''}`}>
          <p>
            <span aria-hidden="true">{'\u25B2'} </span>
            <strong>{ruleFault ? 'A rule could not run.' : 'That move was not allowed.'}</strong> {refusal.reason}{' '}
            {source && <EditBtn what={refusal.reason} path={source.path} ruleId={source.ruleId} onJump={onJump} />}
          </p>
        </div>
      )}
      {edit && <div className="try-msg try-editing" role="status"><span>Editing the table</span> <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onEditOff}>Done</button></div>}
      {view?.result && (
        <div className="try-msg try-msg-over">
          <p><strong>Game over.</strong> {winners.length > 0 ? `Winner${winners.length > 1 ? 's' : ''}: ${winners.join(', ')}` : 'Draw'}</p>
          <p>
            <button type="button" className="dz-quiet" onClick={onStartOver}>Same cards again</button>{' '}
            <button type="button" className="dz-quiet" onClick={t.newShuffle}>New shuffle</button>{' '}
            <button type="button" className="dz-quiet" disabled={t.moves.length === 0} title={t.moves.length === 0 ? 'No moves yet' : undefined} onClick={t.stepBack}>Step back</button>
          </p>
        </div>
      )}
      {!view?.result && canDo.length > 0 && <p className="try-hint">{canDo.join(' \u00B7 ')}</p>}
      {ask && (
        <OfferPrompt key={`${ask.offer.from} ${ask.offer.to ?? ''}`} {...ask} />
      )}
      {top}
      {why && <div className="try-msg"><p><span aria-hidden="true">{'\u25B2'} </span>{why.text} <EditBtn what={why.text} path={why.path} ruleId={why.ruleId} onJump={onJump} /></p></div>}
      <div className="try-box" ref={boxRef} onClick={askWhy} onClickCapture={editClick} onPointerDownCapture={editDown} data-edit={edit ? 'true' : undefined} data-fit={fitting ? 'true' : 'false'}>
        <h3 id="dz-table-h" className="sr-only" tabIndex={-1}>The test table</h3>
        <div className="dz-stage-size" style={{ width: Math.floor(layoutW * scale), height: stageH > 0 ? Math.ceil(stageH * scale) : undefined }}>
          <div ref={stageRef} className="dz-stage-scale" style={{ width: layoutW || undefined, transform: scale === 1 ? undefined : `scale(${scale})` }}>
            {view ? (
              <EditHostContext.Provider value={host}>
                <CustomGame state={view} players={[]} myPlayerId={seatPlayerId(Math.min(t.seat, Math.max(0, (t.response?.players ?? 1) - 1)))} roomId="workshop-try" dispatch={t.play} rejection={rejection} embedded={!phone} />
              </EditHostContext.Provider>
            ) : t.error ? <p className="dz-table-empty">No table yet</p>
              : <p className="dz-table-empty" role="status" aria-busy="true">Loading{'\u2026'}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
