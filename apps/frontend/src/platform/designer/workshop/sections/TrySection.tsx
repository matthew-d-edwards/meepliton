import { ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { TestTab } from '../../tabs/TestTab'
import { useMediaQuery } from '../../ui'
import { TryInsightPanel, TryControls, TryTable, Pop, gameHasClocks, insightCount, secondsToNextClock, seatView } from '../TryTable'
import type { JumpToSource } from '../TryInsight'
import type { PlayedMove } from '../useTry'
import { VariantBar, hasVariants } from '../VariantBar'
import { SectionHeader } from './SectionHeader'
import type { SectionProps } from './index'
import './try.css'

/**
 * The try session survives a trip to Rules: the shell stops trying when the section changes and starts again when it
 * comes back, so the moves are parked here when a line's "Show the rule" is pressed and put back when this section opens.
 */
let parked: { gameId: string; seed: number; moves: PlayedMove[]; seat: number; at: number } | null = null
const PARK_MS = 10 * 60 * 1000

/** The bottom sheet used on phones (all the tools and the panel) and on tablets (the panel). */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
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
 * Try it: the test table at full size. Opening the section starts a try (the shell does that), and leaving it stops.
 * Tools are one slim row; "What happened" and "Why can't I...?" sit in a panel that starts closed.
 */
export function TrySection({
  section, gameId, def, base, settings, trying, check, dirty, readOnly, validateNow, play, jumpToProblem, announce, showProblems,
}: SectionProps) {
  const t = trying.state
  const wide = useMediaQuery('(min-width: 1101px)')
  const phone = useMediaQuery('(max-width: 699px)')
  const view = seatView(t)
  const seats = t.response?.players ?? trying.players
  const hasClocks = useMemo(() => gameHasClocks(def, view), [def, view])
  const nextClock = secondsToNextClock(view, t.response?.now)
  const [panelOpen, setPanelOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const panelBtn = useRef<HTMLButtonElement>(null)
  const toolsBtn = useRef<HTMLButtonElement>(null)
  const latest = useRef(t)
  latest.current = t

  // Follow whose turn it is: the hook moves the seat after every move; with this off the chosen seat is kept.
  const [follow, setFollow] = useState(true)
  const wanted = useRef(t.seat)
  useEffect(() => {
    if (follow) wanted.current = t.seat
    else if (t.seat !== wanted.current && wanted.current < seats) t.setSeat(wanted.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, t.seat, t.response, seats])
  function pickSeat(n: number): void { wanted.current = n; t.setSeat(n) }
  function setFollowing(on: boolean): void { wanted.current = t.seat; setFollow(on) }

  // Put a parked try back (see `parked`). A timer, because the shell starts a fresh try in the same commit that opens us.
  useEffect(() => {
    if (!parked || parked.gameId !== gameId || Date.now() - parked.at > PARK_MS) return undefined
    const h = window.setTimeout(() => {
      const p = parked
      parked = null
      if (!p) return
      latest.current.load(p.seed, p.moves)
      latest.current.setSeat(p.seat)
      wanted.current = p.seat
    }, 0)
    return () => window.clearTimeout(h)
  }, [gameId])
  const jump: JumpToSource = (path, ruleId) => {
    parked = { gameId, seed: t.seed, moves: t.moves, seat: t.seat, at: Date.now() }
    // If nothing opens (no such rule), do not keep the moves for a later visit.
    window.setTimeout(() => { if (document.getElementById('dz-table-h')) parked = null }, 1500)
    trying.jumpToSource(path, ruleId)
  }

  const startOver = (): void => { t.newShuffle(); announce('Started over with a new shuffle.') }
  const count = insightCount(t)
  const stuckEntries = check.entries.filter(e => e.kind === 'stuck' || e.kind === 'limit')

  const settingsPop = (inline: boolean): ReactNode => (
    <Pop label="Settings for this test" inline={inline} wide>
      {close => (
        <div className="try-settings">
          {hasVariants({ options: settings.options, expansions: settings.addOns, note: def.extends ? 'x' : undefined })
            ? <VariantBar options={settings.options} values={settings.values} onChange={settings.setValue}
                expansions={settings.addOns} ticked={settings.ticked} onToggleExpansion={settings.toggleAddOn}
                note={def.extends ? `This add-on is always switched on. The table shows it together with ${base?.meta.name ?? 'its base game'}.` : undefined} />
            : <p className="try-note">This game has no options or add-ons to switch.</p>}
          <p className="try-note">Changing a setting starts the test over.</p>
          <button type="button" className="dz-quiet" onClick={() => { t.startAgain(); close() }}>Deal the same shuffle again</button>
        </div>
      )}
    </Pop>
  )

  const stuckPop = (inline: boolean): ReactNode => {
    const c = check.check
    const running = c.state === 'waiting' || c.state === 'running'
    const badge = running ? '\u2026' : stuckEntries.length > 0 ? '\u25B2 Yes' : c.state === 'done' ? '\u2713 No' : undefined
    const games = c.runs[0]?.report.games
    return (
      <Pop label="Can it get stuck?" inline={inline} wide badge={badge}>
        <div className="try-stuck">
          {running && <p role="status">Playing test games{'\u2026'}</p>}
          {c.state === 'done' && stuckEntries.length === 0 && <p>{'\u2713'} No test game got stuck{games ? ` (${games} played)` : ''}.</p>}
          {stuckEntries.map(e => <p key={e.id} className="try-stuck-bad"><span aria-hidden="true">{'\u25B2'} </span>{e.text}</p>)}
          {c.state === 'skipped' && <p>The game has problems to fix first. <button type="button" className="dz-link-btn" onClick={showProblems}>See the problems</button></p>}
          {c.state === 'unavailable' && <p>The check could not run just now.</p>}
          {c.state === 'idle' && <p>{readOnly ? 'Examples are not checked on their own. You can still look for a stuck game.' : 'The check starts once the game has no problems.'}</p>}
          {check.message && <p role="status">{check.message}</p>}
          <p>
            <button type="button" className="dz-quiet" disabled={check.finding} onClick={() => check.showMeOne(stuckEntries[0]?.players ?? trying.players)}>
              {check.finding ? 'Looking\u2026' : stuckEntries.length > 0 ? 'Show me one' : 'Look for a stuck game'}
            </button>{' '}
            {check.finding && <button type="button" className="dz-quiet" onClick={check.stop}>Stop looking</button>}
          </p>
          <details className="try-more">
            <summary>Check the whole game</summary>
            <TestTab def={def} options={settings.options} dirty={dirty} readOnly={readOnly} validateNow={validateNow}
              onPlay={play.request} playing={play.playing} playError={play.error} onJump={jumpToProblem} announce={announce} />
          </details>
        </div>
      </Pop>
    )
  }

  const insight = <TryInsightPanel trace={t.response?.trace ?? []} explain={t.response?.explain ?? []} seat={t.seat} moveCount={t.moves.length} onJump={jump} />
  const controls = (inline: boolean): ReactNode => (
    <TryControls t={t} seats={seats} view={view} follow={follow} onFollow={setFollowing} onSeat={pickSeat}
      players={trying.players} playerRange={trying.playerRange} onPlayers={trying.setPlayers}
      hasClocks={hasClocks} nextClock={nextClock} onStartOver={startOver} stacked={inline} inline={inline}>
      {settingsPop(inline)}
      {stuckPop(inline)}
      {!inline && (
        <button ref={panelBtn} type="button" className="dz-quiet try-btn" aria-expanded={panelOpen} aria-controls="try-panel" onClick={() => setPanelOpen(o => !o)}>
          What happened<span className="try-badge">{count}</span>
        </button>
      )}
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
      <div className="try-stage">
        <TryTable def={def} t={t} view={view} onJump={jump} onStartOver={startOver} onShowProblems={showProblems} />
        {panelOpen && wide && !phone && (
          <aside id="try-panel" className="try-panel" aria-label="What happened">
            <div className="try-panel-head">
              <button type="button" className="dz-quiet" onClick={closePanel}>Close</button>
            </div>
            {insight}
          </aside>
        )}
      </div>
      {panelOpen && !wide && !phone && <div id="try-panel"><Sheet title="Notes on the last move" onClose={closePanel}>{insight}</Sheet></div>}
      {phone && toolsOpen && <div id="try-sheet"><Sheet title="Test tools" onClose={closeTools}>{controls(true)}{insight}</Sheet></div>}
    </>
  )
}
