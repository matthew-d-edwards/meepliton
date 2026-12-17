// The "can this game get stuck?" result, in plain words, with a way to look at one stuck game.
import type { CheckEntry, StuckCheck } from './stuckCheck'
import { CHECK_GAMES } from './stuckCheck'

interface Props {
  check: StuckCheck
  entries: CheckEntry[]
  finding: boolean
  findMessage: string | null
  onShowOne: (players: number) => void
  onStop: () => void
}

export function CheckList({ check, entries, finding, findMessage, onShowOne, onStop }: Props) {
  const busy = check.state === 'waiting' || check.state === 'running'
  return (
    <div className="dz-checkpanel">
      {entries.length > 0 && (
        <ul className="dz-problems" aria-label="Test games">
          {entries.map(e => (
            <li key={e.id} className="dz-check-entry">
              <span className={`dz-problem dz-problem-${e.kind === 'limit' ? 'warning' : 'error'} dz-check-text`}>
                <span aria-hidden="true">{e.kind === 'limit' ? '\u25B2 ' : '\u2716 '}</span>
                <span className="dz-problem-where">{e.kind === 'limit' ? 'Warning' : 'Problem'}:</span> {e.text}
              </span>
              {e.kind === 'stuck' && (
                finding
                  ? <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onStop}>Stop looking</button>
                  : <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onShowOne(e.players)}>Show me one</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {finding && <p className="dz-hint" role="status">Playing test games to find a stuck one{'\u2026'}</p>}
      {findMessage && !finding && <p className="dz-hint">{findMessage}</p>}
      {check.state === 'done' && check.runs.map(r => {
        const reasons = Object.entries(r.report.endReasons ?? {}).sort((a, b) => b[1] - a[1])
        const log = r.report.firstGameLog ?? []
        const several = check.runs.length > 1
        return (
          <div key={r.players} className="dz-check-detail">
            {reasons.length > 0 && <p className="dz-hint">Games ended by{several ? ` (${r.players} players)` : ''}: {reasons.map(([why, n]) => `${why} (${n})`).join(', ')}.</p>}
            {log.length > 0 && (
              <details className="dz-advanced">
                <summary>Read one test game{several ? ` (${r.players} players)` : ''}</summary>
                <ol className="dz-advanced-body dz-check-log">{log.map((l, i) => <li key={i}>{l}</li>)}</ol>
              </details>
            )}
          </div>
        )
      })}
      {entries.length === 0 && (
        <p className="dz-hint">
          {busy ? `Checking whether the game can get stuck${'\u2026'}`
            : check.state === 'done' ? `Can it get stuck? No. ${CHECK_GAMES} test games were played${check.runs.length > 1 ? ` at ${check.runs.map(r => r.players).join(' and ')} players` : ''} and each one finished.`
            : check.state === 'skipped' ? 'The stuck check waits until the problems above are fixed.'
            : check.state === 'unavailable' ? 'The stuck check could not run just now.'
            : ''}
        </p>
      )}
    </div>
  )
}
