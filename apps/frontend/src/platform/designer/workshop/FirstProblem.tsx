// The first problem as one plain line with its fix beside it: shown in the top bar and on the table when it is out of date, so the reason is never behind a count.
import { useMemo } from 'react'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import type { Cmd } from './commands'
import { Problem, applyFix, problemsOf } from './problemWords'
import { openAfterAll } from './ask'
import { kindOf } from './blocks/registry'
import { neverStops } from './goesOn'
import { openOffer } from './ask'
import { MOVE } from './blocks/mech/move'
import { openAddEnd } from './rules/addEnd'
import { AddMove, openAddMove, stay } from './rules/addMove'

/** A fix button's click. Starting a move or an end opens its one list; every other fix is one command, applied only on this click, and its message says what changed. */
export function runFix(commit: (label: string, cmd: Cmd) => boolean, def: GameDefinition, p: Problem, button: HTMLElement): void {
  if (p.fix?.kind === 'addMove') openAddMove(p.fix.arg, button)
  else if (p.fix?.kind === 'addEnd') openAddEnd(button)
  else if (p.fix?.kind === 'afterAll' && p.fix.arg?.startsWith('fill:')) openAfterAll('fill', p.fix.arg.slice(5))
  else if (p.fix?.kind === 'afterAll') openAfterAll(p.fix.arg === 'wins' || p.fix.arg === 'hands' ? p.fix.arg : 'todo')
  else if (p.fix?.kind === 'runsOut') openAfterAll('runsOut', p.fix.arg)
  else if (p.fix?.kind === 'addDraw') { const start = kindOf(MOVE)?.start(def); if (start && !('reason' in start)) openOffer({ from: String(start.set.from), ...(p.fix.arg ? { stage: p.fix.arg } : {}) }) }
  else if (p.fix?.kind === 'goesOn') { const s = neverStops(def).find(x => x.moveId === p.fix?.arg); if (s) openOffer(s) }
  else commit(applyFix(def, p)?.message ?? p.fix?.label ?? 'Fix', stay(d => applyFix(d, p)))
}

/** The first problem to fix (errors and warnings before to-dos), or null. */
export const firstProblem = (def: GameDefinition | null, diags: Diagnostic[]): Problem | null => (def ? problemsOf(def, diags)[0] ?? null : null)

export function FirstProblem({ def, diags, commit, readOnly, onOpen, className }: { def: GameDefinition; diags: Diagnostic[]; commit: (label: string, cmd: Cmd) => boolean; readOnly: boolean; onOpen: () => void; className?: string }) {
  const p = useMemo(() => firstProblem(def, diags), [def, diags])
  // "Add a move" stays in the bar once there is one: unless the problem's own fix is that already.
  const add = !readOnly && p?.fix?.kind !== 'addMove'
  return (
    <span className={className}>
      {p && <button type="button" className="dz-link-btn dz-first-text" onClick={onOpen} title={`${p.text} \u00B7 ${p.thing}`}>{p.text} {'\u00B7'} {p.thing}</button>}
      {p?.fix && !readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={e => runFix(commit, def, p, e.currentTarget)}>{p.fix.label}</button>}
      {add && <AddMove label="Add a move" className="btn btn-secondary btn-sm dz-tap" />}
    </span>
  )
}
