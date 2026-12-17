import { useState } from 'react'
import type { Diagnostic, GameDefinition, OptionDef, SimulationReport } from '../../../engine/types'
import { designerApi } from '../api'
import { OptionControls } from '../OptionControls'
import { defaultValues } from '../options'
import type { OptionValues } from '../options'
import { ProblemsList } from '../ProblemsPanel'

interface Props {
  def: GameDefinition
  /** Declared options, including a base game's (section 16.2). */
  options: OptionDef[]
  dirty: boolean
  readOnly: boolean
  validateNow: () => Promise<Diagnostic[]>
  onPlay: () => void
  playing: boolean
  playError: string | null
  onJump: (path: string) => void
  announce: (msg: string) => void
}

export function TestTab({ def, options, dirty, readOnly, validateNow, onPlay, playing, playError, onJump, announce }: Props) {
  const [validated, setValidated] = useState<Diagnostic[] | null>(null)
  const [validating, setValidating] = useState(false)
  const [players, setPlayers] = useState(() => Math.max(def.meta.minPlayers, Math.min(def.meta.maxPlayers, 2)))
  const [games, setGames] = useState(20)
  const [optionValues, setOptionValues] = useState<OptionValues>(() => defaultValues(options))
  const [running, setRunning] = useState(false)
  const [report, setReport] = useState<SimulationReport | null>(null)
  const [simError, setSimError] = useState<string | null>(null)

  async function validate(): Promise<void> {
    setValidating(true)
    try {
      const d = await validateNow()
      setValidated(d)
      const errors = d.filter(x => x.severity === 'error').length
      announce(errors === 0 ? 'No problems found' : `Validation found ${d.length} problems`)
    } catch (e) {
      setValidated([{ severity: 'error', path: '', message: e instanceof Error ? e.message : 'Could not check the game.' }])
    } finally { setValidating(false) }
  }

  async function simulate(): Promise<void> {
    setRunning(true)
    setSimError(null)
    setReport(null)
    try {
      const r = await designerApi.simulate(def, players, games, options.some(o => o.id) ? { ...defaultValues(options), ...optionValues } : undefined)
      setReport(r)
      announce(`${r.games} games: ${r.completed} completed, ${r.deadEnds + r.limitHits + r.ruleErrors.length} problems`)
    } catch (e) {
      setSimError(e instanceof Error ? e.message : 'The test could not run.')
    } finally { setRunning(false) }
  }

  const problemsInReport = report ? report.deadEnds + report.limitHits + report.ruleErrors.length : 0

  return (
    <div className="dz-form">
      <section className="dz-section" aria-labelledby="dz-test-validate">
        <h2 className="dz-section-title" id="dz-test-validate">Check the game</h2>
        <p className="dz-hint">Looks for mistakes in your rules without playing.</p>
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => void validate()} disabled={validating} aria-busy={validating}>
          {validating ? 'Checking\u2026' : 'Check for problems'}
        </button>
        {validated && (validated.length === 0
          ? <p className="dz-ok" role="status"><span aria-hidden="true">{'\u2714'} </span>No problems</p>
          : <ProblemsList items={validated} onJump={onJump} />)}
      </section>

      <section className="dz-section" aria-labelledby="dz-test-sim">
        <h2 className="dz-section-title" id="dz-test-sim">Run test games</h2>
        <p className="dz-hint">The computer plays random games to find rules that get stuck. It stops after about 10 seconds.</p>
        <div className="dz-grid-2">
          <div className="dz-field">
            <label className="dz-label" htmlFor="dz-sim-players">Players</label>
            <input id="dz-sim-players" type="number" min={def.meta.minPlayers} max={def.meta.maxPlayers} value={players} onChange={e => setPlayers(Math.trunc(Number(e.target.value)) || def.meta.minPlayers)} />
          </div>
          <div className="dz-field">
            <label className="dz-label" htmlFor="dz-sim-games">Games</label>
            <input id="dz-sim-games" type="number" min={1} max={200} value={games} onChange={e => setGames(Math.min(200, Math.max(1, Math.trunc(Number(e.target.value)) || 1)))} />
          </div>
        </div>
        {options.some(o => o.id) && (
          <section aria-label="Options for the test games">
            <h3 className="dz-subhead">Options for the test games</h3>
            <p className="dz-hint">The test games use these settings. Run the test again with other settings to try each variant.</p>
            <OptionControls options={options} values={{ ...defaultValues(options), ...optionValues }} onChange={(id, v) => setOptionValues(x => ({ ...x, [id]: v }))} />
          </section>
        )}
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => void simulate()} disabled={running} aria-busy={running}>
          {running ? 'Running\u2026' : 'Run test games'}
        </button>
        {simError && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {simError}</p>}
        {report && <SimulationResult report={report} problems={problemsInReport} />}
      </section>

      <section className="dz-section" aria-labelledby="dz-test-play">
        <h2 className="dz-section-title" id="dz-test-play">Play this game</h2>
        <p className="dz-hint">Start a real room with this game. You can invite friends or test with other accounts.{options.some(o => o.id) ? ' You will be asked to set up the table first.' : ''}</p>
        <button type="button" className="btn btn-primary dz-tap" onClick={onPlay} disabled={playing} aria-busy={playing}>
          {playing ? 'Starting\u2026' : dirty && !readOnly ? 'Save and play now' : 'Play now'}
        </button>
        {playError && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {playError}</p>}
      </section>
    </div>
  )
}

function SimulationResult({ report, problems }: { report: SimulationReport; problems: number }) {
  return (
    <div className="dz-report" role="region" aria-label="Test results">
      <p className={problems === 0 ? 'dz-ok' : 'dz-diag dz-diag-warning'}>
        <span aria-hidden="true">{problems === 0 ? '\u2714' : '\u25B2'} </span>
        {problems === 0 ? `All ${report.games} games finished.` : `Warning: ${problems} problem${problems === 1 ? '' : 's'} found.`}
      </p>
      <dl className="dz-dl">
        <dt>Games played</dt><dd>{report.games}</dd>
        <dt>Finished</dt><dd>{report.completed}</dd>
        <dt>Got stuck (no moves)</dt><dd>{report.deadEnds > 0 && <span aria-hidden="true">{'\u25B2 '}</span>}{report.deadEnds}</dd>
        <dt>Never ended</dt><dd>{report.limitHits > 0 && <span aria-hidden="true">{'\u25B2 '}</span>}{report.limitHits}</dd>
        <dt>Average moves per game</dt><dd>{report.averageActions.toFixed(1)}</dd>
        <dt>Draws</dt><dd>{report.draws}</dd>
      </dl>
      {report.ruleErrors.length > 0 && (
        <div>
          <h3 className="dz-subhead">Rule errors</h3>
          <ul className="dz-diags">
            {report.ruleErrors.map(m => <li key={m} className="dz-diag dz-diag-warning"><span aria-hidden="true">{'\u25B2 '}</span>Warning: {m}</li>)}
          </ul>
        </div>
      )}
      <h3 className="dz-subhead">Wins by seat</h3>
      <ul className="dz-wins">
        {report.winsBySeat.map((n, i) => (
          <li key={i}>
            <span>Seat {i + 1}: {n}</span>
            <meter min={0} max={Math.max(1, report.games)} value={n} aria-label={`Seat ${i + 1} wins`}>{n}</meter>
          </li>
        ))}
      </ul>
      {report.sampleLog.length > 0 && (
        <details className="dz-details">
          <summary>Sample game log</summary>
          <ol className="dz-log">{report.sampleLog.map((l, i) => <li key={i}>{l}</li>)}</ol>
        </details>
      )}
    </div>
  )
}
