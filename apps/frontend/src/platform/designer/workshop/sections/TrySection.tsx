import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useWorkshop } from '../ctx'
import type { Offer } from '../ask'
import { type OfferAnswer, askFor, makeOffered } from '../blocks/moveAsk'
import { freeType } from '../try/freeMove'
import { TestTab } from '../../tabs/TestTab'
import { useMediaQuery } from '../../ui'
import { TryInsightPanel, TryControls, TryTable, Pop, seatName, gameHasClocks, insightCount, secondsToNextClock, seatView } from '../TryTable'
import type { JumpToSource } from '../TryInsight'
import { TableZoom } from '../useStageScale'
import { ZoomControls } from './BoardTools'
import { VariantBar, hasVariants } from '../VariantBar'
import { InfoButton } from '../../ui'
import { useEdit } from '../drawer/useEdit'
import { SeenSeg } from '../drawer/WhoSees'
import { setSeen } from '../drawer/placeModel'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './try.css'

/** The bottom sheet used on phones (all the tools and the panel) and on tablets (the panel). */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
    // A dialog or list opened from the sheet is the top layer: Escape is theirs first.
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !document.querySelector('.dz-dialog, .dz-pk')) { e.stopPropagation(); onClose() } }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="try-sheet" role="dialog" aria-label={title}>
      <div className="try-sheet-head">
        <h3 className="try-sheet-title">{title}</h3>
        <button ref={close} type="button" className="dz-quiet" onClick={onClose}>Close</button>
      </div>
      <div className="try-sheet-body">{children}</div>
    </div>
  )
}

/**
 * Try it: the test table at full size. The try session lives in the shell and survives a trip to another section; it restarts on first open, on "Start over", or when the game changed.
 * Tools are one slim row; "What happened" and "Why can't I...?" sit in a panel that starts closed.
 */
export function TrySection({
  section, def, base, settings, trying, check, dirty, readOnly, validateNow, play, jumpToProblem, announce, showProblems, select,
}: SectionProps) {
  const t = trying.state
  const wide = useMediaQuery('(min-width: 1101px)')
  const phone = useMediaQuery('(max-width: 699px)')
  // Short on width (a laptop): the secondary tools fold into one "More tools" menu so the bar stays on one row.
  const compact = !useMediaQuery('(min-width: 1500px)')
  const [zoom, setZoom] = useState<TableZoom>('fit')
  const view = seatView(t)
  const seats = t.response?.players ?? trying.players
  const hasClocks = useMemo(() => gameHasClocks(def, view), [def, view])
  const nextClock = secondsToNextClock(view, t.response?.now)
  const ws = useWorkshop()
  const [edit, setEdit] = useState(false)
  useEffect(() => {
    if (!edit) return
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !(e.target instanceof HTMLElement && e.target.closest('[role=dialog],[role=listbox],[aria-expanded=true]'))) setEdit(false) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [edit])
  // A face-down count pressed with Edit on asks who should see those cards: the same control as the place's panel.
  const [facedown, setFacedown] = useState<string | null>(null)
  const editDef = useEdit()
  const zone = def.zones.find(z => z.id === facedown)
  useEffect(() => { if (!edit) setFacedown(null) }, [edit])
  // "who sees?" takes the focus to its question, and gives it back when the question closes.
  const whoOpener = useRef<HTMLElement | null>(null)
  const whoBox = useRef<HTMLDivElement>(null)
  const askWho = useCallback((id: string): void => { whoOpener.current = document.activeElement as HTMLElement | null; setFacedown(id) }, [])
  const closeWho = (): void => { setFacedown(null); whoOpener.current?.focus() }
  useEffect(() => { if (facedown) whoBox.current?.querySelector<HTMLElement>('[role=radio][aria-checked=true], button')?.focus() }, [facedown])
  const [offer, setOffer] = useState<Offer | null>(null)
  const question = useMemo(() => (offer ? askFor(def, offer) : null), [def, offer])
  useEffect(() => setOffer(null), [t.seed])
  // A pressed pile that asks nothing still leads to its "At start\u2026" (the deal), without turning Edit on.
  const [pileAt, setPileAt] = useState<string | null>(null)
  useEffect(() => setPileAt(null), [t.seed, t.moves.length])
  const pile = def.zones.find(z => z.id === pileAt)
  // The question appears above the table without taking the focus, so it is said.
  useEffect(() => { if (offer && question) ws.announce(question) }, [offer]) // eslint-disable-line react-hooks/exhaustive-deps
  // A piece dragged where no move allows it is done anyway (the designer's own move), and the question follows.
  // A board's space stands for its board.
  function free(from: string, to: string): void { t.play({ type: freeType(from, to) }); setOffer({ from, to: to.split('@')[0] }) }
  /** A message's button goes with its message: the focus moves to the table under it. */
  function toTable(): void { document.getElementById('dz-table-h')?.focus({ preventScroll: true }) }
  function yes(o: Offer, a: OfferAnswer): void {
    toTable()
    const made = makeOffered(ws, o, a)
    if (made?.plain) { if (o.to) t.swapLast(made.id); else t.play({ type: made.id }) }
    // A move that needs a choice or a roll is for the player to make: the drag that asked for it is taken back.
    else if (made && o.to) t.stepBack()
    setOffer(null)
  }
  const [panelOpen, setPanelOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const panelBtn = useRef<HTMLButtonElement>(null)
  const toolsBtn = useRef<HTMLButtonElement>(null)

  // Follow whose turn it is: the hook moves the seat after every move; with this off the chosen seat is kept.
  const [follow, setFollow] = useState(true)
  const wanted = useRef(t.seat)
  useEffect(() => {
    if (follow) wanted.current = t.seat
    else if (t.seat !== wanted.current && wanted.current < seats) t.setSeat(wanted.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, t.seat, t.response, seats])
  // The seat moves to whoever's turn it is after a move: say so, and say how to stop it.
  const [moved, setMoved] = useState<string | null>(null)
  const lastSeat = useRef(t.seat)
  useEffect(() => {
    if (t.seat !== lastSeat.current && follow && !picked.current) {
      setMoved(seatName(view, t.seat))
      ws.announce(`Now showing ${seatName(view, t.seat)}, whose turn it is.`)
    }
    picked.current = false
    lastSeat.current = t.seat
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.seat])
  useEffect(() => setMoved(null), [t.seed, follow])
  const picked = useRef(false)
  function pickSeat(n: number): void { picked.current = true; setMoved(null); wanted.current = n; t.setSeat(n) }
  function setFollowing(on: boolean): void { wanted.current = t.seat; setFollow(on) }

  const jump: JumpToSource = (path, ruleId) => trying.jumpToSource(path, ruleId)

  const startOver = (): void => { t.startAgain(); announce('Same cards again') }
  const count = insightCount(def, t)
  const stuckEntries = check.entries.filter(e => e.kind === 'stuck' || e.kind === 'limit')

  const settingsPop = (inline: boolean): ReactNode => (
    <Pop label="Test settings" inline={inline} wide>
      {close => (
        <div className="try-settings">
          {hasVariants({ options: settings.options, expansions: settings.addOns, note: def.extends ? 'x' : undefined })
            ? <VariantBar options={settings.options} values={settings.values} onChange={settings.setValue}
                expansions={settings.addOns} ticked={settings.ticked} onToggleExpansion={settings.toggleAddOn}
                note={def.extends ? `Always on, with ${base?.meta.name ?? 'its base game'}` : undefined} />
            : <p className="try-note">No options</p>}
          <p><button type="button" className="dz-quiet" onClick={() => { t.startAgain(); close() }}>Same shuffle again</button> <InfoButton label="About test settings" text="Changing a setting starts the test over." /></p>
        </div>
      )}
    </Pop>
  )

  const stuckPop = (inline: boolean): ReactNode => {
    const c = check.check
    const running = c.state === 'waiting' || c.state === 'running'
    const badge = running ? '\u2026' : stuckEntries.length > 0 ? '\u25B2 Stuck' : c.state === 'done' ? '\u2713 OK' : undefined
    const games = c.runs[0]?.report.games
    return (
      <Pop label="Stuck check" inline={inline} wide badge={badge}>
        <div className="try-stuck">
          {running && <p role="status">Playing test games{'\u2026'}</p>}
          {c.state === 'done' && stuckEntries.length === 0 && <p>{'\u2713'} Not stuck{games ? ` (${games} games)` : ''}</p>}
          {stuckEntries.map(e => <p key={e.id} className="try-stuck-bad"><span aria-hidden="true">{'\u25B2'} </span>{e.text}</p>)}
          {c.state === 'skipped' && <p>Fix problems first. <button type="button" className="dz-link-btn" onClick={showProblems}>See problems</button></p>}
          {c.state === 'unavailable' && <p>Check unavailable</p>}
          {c.state === 'idle' && <p>{readOnly ? 'Not checked yet' : 'Runs when there are no problems'}</p>}
          {check.message && <p role="status">{check.message}</p>}
          <p>
            <button type="button" className="dz-quiet" disabled={check.finding} title={check.finding ? 'Looking now' : undefined} onClick={() => check.showMeOne(stuckEntries[0]?.players ?? trying.players)}>
              {check.finding ? 'Looking\u2026' : stuckEntries.length > 0 ? 'Show one' : 'Look for one'}
            </button>{' '}
            {check.finding && <button type="button" className="dz-quiet" onClick={check.stop}>Stop</button>}
          </p>
          <details className="try-more">
            <summary>Full check</summary>
            <TestTab def={def} options={settings.options} dirty={dirty} readOnly={readOnly} validateNow={validateNow}
              onPlay={play.request} playing={play.playing} playError={play.error} onJump={jumpToProblem} announce={announce} />
          </details>
        </div>
      </Pop>
    )
  }

  const insight = <TryInsightPanel def={def} trace={t.response?.trace ?? []} explain={t.response?.explain ?? []} seat={t.seat} moveCount={t.moves.length} onJump={jump} />
  const panelBtnEl = (
    <button ref={panelBtn} type="button" className="dz-quiet try-btn" aria-expanded={panelOpen} aria-controls="try-panel" onClick={() => setPanelOpen(o => !o)}>
      What happened<span className="try-badge">{count}</span>
    </button>
  )
  const controls = (inline: boolean): ReactNode => (
    <TryControls t={t} seats={seats} view={view} follow={follow} onFollow={setFollowing} onSeat={pickSeat}
      players={trying.players} playerRange={trying.playerRange} onPlayers={trying.setPlayers}
      hasClocks={hasClocks} nextClock={nextClock} edit={edit} onEditMode={setEdit} onStartOver={startOver} onPlayOut={trying.playingOut ? trying.stopPlayOut : trying.playOut} playingOut={trying.playingOut} stacked={inline} inline={inline}
      compact={!inline && compact}
      tail={inline ? undefined : <>{<ZoomControls zoom={zoom} setZoom={setZoom} />}{panelBtnEl}</>}>
      {settingsPop(inline || compact)}
      {stuckPop(inline || compact)}
    </TryControls>
  )

  function closePanel(): void { setPanelOpen(false); panelBtn.current?.focus() }
  function closeTools(): void { setToolsOpen(false); toolsBtn.current?.focus() }

  return (
    <>
      <SectionHeader section={section}>
        {phone
          ? <button ref={toolsBtn} type="button" className="dz-quiet try-btn" aria-expanded={toolsOpen} aria-controls="try-sheet" onClick={() => setToolsOpen(o => !o)}>Test tools</button>
          : controls(false)}
      </SectionHeader>
      <div className="try-stage" onClick={e => { if (edit && e.target === e.currentTarget) setEdit(false) }}>
        <TryTable def={def} t={t} view={view} fault={trying.fault} onJump={jump} onStartOver={startOver} onShowProblems={showProblems} zoom={zoom} edit={edit} onEditOff={() => { toTable(); setEdit(false) }} onEdit={(th, down) => { select(th); setFacedown(down && th.kind === 'place' ? th.id : null) }}
          top={pile && !edit ? (
            <div className="try-msg"><p><button type="button" className="dz-quiet" onClick={() => { select({ kind: 'place', id: pile.id }); setPileAt(null) }}>{pile.label || pile.id}: At start{'\u2026'}</button></p></div>
          ) : moved && !zone ? (
            <div className="try-msg"><p>Now showing {moved}, whose turn it is. <button type="button" className="dz-link-btn" onClick={() => { toTable(); setMoved(null); setFollowing(false) }}>Stay on one seat</button></p></div>
          ) : zone && (
            <div ref={whoBox} className="try-msg" role="group" aria-label="Who sees these cards?" onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeWho() } }}>
              <p>Who sees these cards?</p>
              <SeenSeg name={zone.label || zone.id} whose={zone.scope} seen={zone.visibility} disabled={ws.readOnly} onSeen={v => editDef.set('Change who sees it', d => setSeen(d, zone.id, v))} />
              <p><button type="button" className="dz-quiet" onClick={closeWho}>Close</button></p>
            </div>
          )} onFree={free} onWhoSees={askWho} onPlace={from => { if (edit || offer) return; if (askFor(def, { from })) setOffer({ from }); else if (def.zones.find(z => z.id === from)?.layout === 'pile') setPileAt(from) }}
          ask={offer && question ? { offer, text: question, yes, no: () => { toTable(); setOffer(null) } } : null} />
        {panelOpen && wide && !phone && (
          <aside id="try-panel" className="try-panel" aria-label="What happened">
            <div className="try-panel-head">
              <button type="button" className="dz-quiet" onClick={closePanel}>Close</button>
            </div>
            {insight}
          </aside>
        )}
      </div>
      {panelOpen && !wide && !phone && <div id="try-panel"><Sheet title="What happened" onClose={closePanel}>{insight}</Sheet></div>}
      {phone && toolsOpen && <div id="try-sheet"><Sheet title="Test tools" onClose={closeTools}>{controls(true)}{insight}</Sheet></div>}
    </>
  )
}
