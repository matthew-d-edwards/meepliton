// The Problems pop-over: each problem as one plain sentence about a named thing with Show and, when there is one, a fix; and the
// stuck check result, with a way to look at one stuck game.
import { useMemo } from 'react'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import type { Cmd } from './commands'
import { Glyph } from './drawer/Glyph'
import { ask, below } from './ask'
import { runFix } from './FirstProblem'
import { Problem, endReasonWords, focusKeys, groupProblems, problemsOf } from './problemWords'
import './problems.css'
import type { CheckEntry, StuckCheck } from './stuckCheck'
import { CHECK_GAMES } from './stuckCheck'

/** After the jump has opened the right section: focus and flash the exact chip or card (the stage chip, the action's card), once it is on screen. */
export function focusProblem(p: Problem): void {
  const keys = focusKeys(p)
  if (keys.length === 0) return
  let tries = 0
  const go = (): void => {
    const el = keys.map(k => document.querySelector<HTMLElement>(`[data-dz-focus="${k}"]`)).find(Boolean)
    if (el) { el.focus(); el.scrollIntoView?.({ block: 'center' }); el.classList.add('dz-flash'); window.setTimeout(() => el.classList.remove('dz-flash'), 2200) } else if (tries++ < 14) window.setTimeout(go, 100)
  }
  window.setTimeout(go, 280)
}

interface ListProps {
  def: GameDefinition
  items: Diagnostic[]
  /** Open the place a definition path belongs to (the Workshop's own jump). */
  jump: (path: string) => void
  commit: (label: string, cmd: Cmd) => boolean
  readOnly: boolean
}

export function ProblemList({ def, items, jump, commit, readOnly }: ListProps) {
  const groups = useMemo(() => groupProblems(problemsOf(def, items)), [def, items])
  if (groups.length === 0) return null
  const show = (p: Problem): void => { jump(p.target.path); focusProblem(p) }
  return (
    <div className="dz-pb-list">
      {groups.map(g => (
        <section key={g.section} className="dz-pb-group" aria-label={g.heading}>
          <h3 className="dz-pb-heading">{g.heading}</h3>
          <ul className="dz-pb-rows">
            {g.items.map(p => (
              <li key={p.id} className="dz-pb-row" data-severity={p.severity} data-code={p.code}>
                <span className="dz-pb-said">
                  <span aria-hidden="true">{p.severity === 'error' ? '\u2716 ' : p.severity === 'todo' ? '\u25CB ' : '\u25B2 '}</span>
                  <span className="sr-only">{p.severity === 'error' ? 'Problem: ' : p.severity === 'todo' ? 'To do: ' : 'Warning: '}</span>
                  <strong className="dz-pb-thing">{p.thing}</strong> {'\u00B7'} {p.text}
                  {p.count > 1 && <span className="dz-pb-count"><span aria-hidden="true"> {'\u00D7'}{p.count}</span><span className="sr-only">{`, ${p.count} times`}</span></span>}
                </span>
                <span className="dz-pb-acts">
                  <button type="button" className="btn btn-secondary btn-sm dz-tap" aria-label={`Show ${p.thing}: ${p.text}`} onClick={() => show(p)}>Show</button>
                  {p.fix && !readOnly && (
                    <button type="button" className="btn btn-secondary btn-sm dz-tap dz-pb-fix" aria-label={`${p.fix.label}: ${p.thing}`} onClick={e => runFix(commit, def, p, e.currentTarget)}>{p.fix.label}</button>
                  )}
                </span>
                {p.source === 'server' && (
                  <details className="dz-pb-details">
                    <summary>Details</summary>
                    <p>{p.details}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

interface Props {
  check: StuckCheck
  entries: CheckEntry[]
  finding: boolean
  findMessage: string | null
  def: GameDefinition
  onShowOne: (players: number) => void
  onStop: () => void
  /** Open the rule or move a failure came from. */
  onOpen?: (id: string) => void
}

export function CheckList({ check, entries, finding, findMessage, def, onShowOne, onStop, onOpen }: Props) {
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
              {e.rule && onOpen && <button type="button" className="dz-icon-btn dz-tap" aria-label={`Edit: ${e.rule.title}`} title="Edit" onClick={() => onOpen(e.rule?.id ?? '')}><Glyph name="pencil" /></button>}
              {e.kind === 'stuck' && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={ev => ask('addEnd', below(ev.currentTarget))}>Add an end rule</button>}
              {e.kind === 'stuck' && (
                finding
                  ? <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onStop}>Stop<span className="sr-only"> looking</span></button>
                  : <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onShowOne(e.players)}>Show one<span className="sr-only"> stuck game</span></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {finding && <p className="dz-hint" role="status">Looking{'\u2026'}</p>}
      {findMessage && !finding && <p className="dz-hint">{findMessage}</p>}
      {check.state === 'done' && check.runs.map(r => {
        const reasons = Object.entries(r.report.endReasons ?? {}).sort((a, b) => b[1] - a[1])
        const log = r.report.firstGameLog ?? []
        const several = check.runs.length > 1
        return (
          <div key={r.players} className="dz-check-detail">
            {reasons.length > 0 && <p className="dz-hint">Ended by{several ? ` (${r.players} players)` : ''}: {reasons.map(([why, n]) => `${endReasonWords(def, why)}: ${n} ${n === 1 ? 'game' : 'games'}`).join('; ')}.</p>}
            {log.length > 0 && (
              <details className="dz-advanced">
                <summary>One test game{several ? ` (${r.players} players)` : ''}</summary>
                <ol className="dz-advanced-body dz-check-log">{log.map((l, i) => <li key={i}>{l}</li>)}</ol>
              </details>
            )}
          </div>
        )
      })}
      {entries.length === 0 && (
        <p className="dz-hint" role="status">
          {busy ? `Checking${'\u2026'}`
            : check.state === 'done' ? `Not stuck (${CHECK_GAMES} games${check.runs.length > 1 ? `, ${check.runs.map(r => r.players).join(' and ')} players` : ''})`
            : check.state === 'skipped' ? 'Fix problems first'
            : check.state === 'unavailable' ? 'Check unavailable'
            : ''}
        </p>
      )}
    </div>
  )
}
