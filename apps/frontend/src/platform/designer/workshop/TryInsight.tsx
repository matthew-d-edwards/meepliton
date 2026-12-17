// Under the Try-it table: what the last move did, and why an action is or is not possible. Everything here comes from the
// preview answer, in the server's own words; each line can take you to the rule it came from.
import { useMemo } from 'react'
import type { ExplainEntry, TraceEntry, TraceStep } from './previewApi'

const STEP_TITLE: Record<TraceStep, string> = {
  check: 'Checking the move',
  do: 'What it did',
  react: 'Rules that reacted',
  settle: 'Tidying up',
  advance: 'Moving on',
  finish: 'Ending the game',
}
const STEP_ORDER: TraceStep[] = ['check', 'do', 'react', 'settle', 'advance', 'finish']

export type JumpToSource = (path: string | null, ruleId: string | null) => void

function Source({ path, ruleId, text, onJump }: { path: string | null; ruleId: string | null; text: string; onJump: JumpToSource }) {
  if (!path && !ruleId) return <span>{text}</span>
  return (
    <button type="button" className="dz-link-btn dz-insight-link" onClick={() => onJump(path, ruleId)} title="Show where this comes from">
      {text}<span className="sr-only"> (go to the rule)</span>
    </button>
  )
}

export function WhatHappened({ trace, moveCount, onJump }: { trace: TraceEntry[]; moveCount: number; onJump: JumpToSource }) {
  const last = useMemo(() => {
    if (trace.length === 0) return []
    const top = Math.max(...trace.map(t => t.index))
    return trace.filter(t => t.index === top)
  }, [trace])
  if (moveCount === 0 || last.length === 0) return null
  const groups = STEP_ORDER.map(step => ({ step, items: last.filter(t => t.step === step) })).filter(g => g.items.length > 0)
  return (
    <details className="dz-advanced dz-insight" open>
      <summary>What just happened</summary>
      <div className="dz-advanced-body">
        {groups.map(g => (
          <section key={g.step} className="dz-insight-group" aria-label={STEP_TITLE[g.step]}>
            <h4 className="dz-insight-title">{STEP_TITLE[g.step]}</h4>
            <ul className="dz-insight-list">
              {g.items.map((t, i) => <li key={i}><Source path={t.path} ruleId={t.ruleId} text={t.text} onJump={onJump} /></li>)}
            </ul>
          </section>
        ))}
      </div>
    </details>
  )
}

export function WhyNot({ explain, seat, onJump }: { explain: ExplainEntry[]; seat: number; onJump: JumpToSource }) {
  const mine = explain.filter(e => e.seat === seat)
  if (mine.length === 0) return null
  const no = mine.filter(e => !e.available).length
  return (
    <details className="dz-advanced dz-insight">
      <summary>Why can{'\u2019'}t I{'\u2026'}? Seat {seat + 1} ({mine.length - no} possible, {no} not)</summary>
      <ul className="dz-advanced-body dz-insight-list">
        {mine.map((e, i) => (
          <li key={i} className={e.available ? 'dz-why-yes' : 'dz-why-no'}>
            <span aria-hidden="true">{e.available ? '\u2713' : '\u2715'} </span>
            <strong>{e.label}</strong>{': '}
            {e.available
              ? <span>possible now.</span>
              : <Source path={e.path} ruleId={e.ruleId} text={`not possible. ${e.reason ?? e.text}`} onJump={onJump} />}
          </li>
        ))}
      </ul>
    </details>
  )
}
