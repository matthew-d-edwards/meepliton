// The first problem as one plain line with its fix beside it: shown in the top bar and on the table when it is out of date, so the reason is never behind a count.
import { useMemo } from 'react'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import type { Cmd } from './commands'
import { Problem, applyFix, problemsOf } from './problemWords'
import { stay } from './rules/addMove'

/** The first problem to fix (errors and warnings before to-dos), or null. */
export const firstProblem = (def: GameDefinition | null, diags: Diagnostic[]): Problem | null => (def ? problemsOf(def, diags)[0] ?? null : null)

export function FirstProblem({ def, diags, commit, readOnly, onOpen, className }: { def: GameDefinition; diags: Diagnostic[]; commit: (label: string, cmd: Cmd) => boolean; readOnly: boolean; onOpen: () => void; className?: string }) {
  const p = useMemo(() => firstProblem(def, diags), [def, diags])
  if (!p) return null
  return (
    <span className={className}>
      <button type="button" className="dz-link-btn dz-first-text" onClick={onOpen} title={`${p.thing} \u00B7 ${p.text}`}>{p.thing} {'\u00B7'} {p.text}</button>
      {p.fix && !readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => commit(applyFix(def, p)?.message ?? p.fix?.label ?? 'Fix', stay(d => applyFix(d, p)))}>{p.fix.label}</button>}
    </span>
  )
}
