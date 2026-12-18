// The sentence view of a rule and of an action: what the Inspector shows first. The full text/blocks form stays one click away.
import { ReactNode } from 'react'
import type { GameDefinition } from '../../../engine/types'
import { FunctionFields, ProcedureFields, StageFields } from '../tabs/RulesTab'
import { VarFields } from '../tabs/PiecesTab'
import { StageComfort } from './ComfortCard'
import { MoveCard } from './rules/MoveCard'
import { RuleUnit } from './rules/RuleUnit'
import { FineScope, FineTune } from './sentence/FineTune'
import { baseEnv } from './sentence/env'
import { ListCard, NumberCard, ResultCard, ScriptCard } from './sentence/Cards'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function Advanced({ title = 'Advanced', open, children }: { title?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="dz-advanced" open={open}>
      <summary>{title}</summary>
      <div className="dz-advanced-body">{children}</div>
    </details>
  )
}

/** A rule: When, If, Do (see rules/RuleUnit). */
export function RuleSentenceView(props: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  return <RuleUnit {...props} />
}

/** An action: Picks, Allowed if, Does, Feel (see rules/MoveCard). */
export function ActionSentenceView(props: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  return <MoveCard {...props} />
}

/** A stage: the sentences for what happens when it starts, ends and resumes. The rest of the stage stays in the form below. */
export function StageSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const ph = def.phases[i]
  const p = `phases[${i}]`
  const env = baseEnv(def)
  const upd = (n: typeof ph): void => update(d => ({ ...d, phases: d.phases.map((x, j) => (j === i ? n : x)) }))
  return (
    <FineScope>
      <ScriptCard path={`${p}.onEnter`} label="When the stage starts" optional env={env} ro={readOnly} value={ph.onEnter} onChange={v => upd({ ...ph, onEnter: v })} />
      <ScriptCard path={`${p}.onExit`} label="When the stage ends" optional env={env} ro={readOnly} value={ph.onExit} onChange={v => upd({ ...ph, onExit: v })} />
      <ScriptCard path={`${p}.onResume`} label="When the stage resumes" optional hint="Runs when a stage started on top of this one has finished and play comes back here." env={env} ro={readOnly} value={ph.onResume} onChange={v => upd({ ...ph, onResume: v })} />
      {ph.timeLimit !== undefined && <ScriptCard path={`${p}.onTimeout`} label="When time runs out" optional hint="Runs when the clock reaches zero, for example passing the turn." env={env} ro={readOnly} value={ph.onTimeout} onChange={v => upd({ ...ph, onTimeout: v })} />}
      {ph.mode === 'simultaneous' && <ScriptCard path={`${p}.afterAll`} label="After everyone has chosen" optional hint="Runs once all the secret choices have been revealed and carried out." env={env} ro={readOnly} value={ph.afterAll} onChange={v => upd({ ...ph, afterAll: v })} />}
      {ph.mode === 'simultaneous' && <ListCard path={`${p}.resolveOrder`} label="Order to reveal in" emptyHint="No order chosen: the choices are carried out in turn order." env={env} ro={readOnly} value={ph.resolveOrder} onChange={v => upd({ ...ph, resolveOrder: v })} />}
      <StageComfort def={def} index={i} update={update} readOnly={readOnly} />
      <FineTune><StageFields def={def} index={i} update={update} /></FineTune>
    </FineScope>
  )
}

/** A routine: its steps as a sentence card. */
export function RoutineSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const pr = (def.procedures ?? [])[i]
  const p = `procedures[${i}]`
  const env = baseEnv(def, { numberVars: pr.params, inputVars: pr.params })
  return (
    <FineScope>
      <ScriptCard path={`${p}.body`} label="Steps" env={env} ro={readOnly} value={pr.body}
        hint={pr.params.length > 0 ? `Inputs: ${pr.params.join(', ')}.` : undefined}
        onChange={v => update(d => ({ ...d, procedures: (d.procedures ?? []).map((x, j) => (j === i ? { ...x, body: v ?? [] } : x)) }))} />
      <FineTune focusPath={`${p}.body`}><ProcedureFields def={def} index={i} update={update} /></FineTune>
    </FineScope>
  )
}

/** A calculation: its result as a sentence card. */
export function CalcSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const f = (def.functions ?? [])[i]
  const p = `functions[${i}]`
  const env = baseEnv(def, { numberVars: f.params, inputVars: f.params })
  return (
    <FineScope>
      <ResultCard path={`${p}.body`} label="The result is" env={env} ro={readOnly} value={f.body}
        hint={f.params.length > 0 ? `Inputs: ${f.params.join(', ')}.` : undefined}
        onChange={v => update(d => ({ ...d, functions: (d.functions ?? []).map((x, j) => (j === i ? { ...x, body: v ?? '' } : x)) }))} />
      <FineTune focusPath={`${p}.body`}><FunctionFields def={def} index={i} update={update} /></FineTune>
    </FineScope>
  )
}

/** A value: when it is worked out from other things, its formula is a sentence card (a count, a value, or a calculation with its inputs). */
export function ValueSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const v = def.vars[i]
  const env = baseEnv(def, { playerVars: v.scope === 'player' ? ['player'] : [] })
  const formula = v.compute !== undefined
    ? <NumberCard path={`vars[${i}].compute`} label="Formula" env={env} ro={readOnly} value={v.compute}
      hint="A number, a value, a count, or one of your calculations with its inputs filled in."
      onChange={x => update(d => ({ ...d, vars: d.vars.map((y, j) => (j === i ? { ...y, compute: x ?? '' } : y)) }))} />
    : null
  return (
    <FineScope>
      {formula}
      {formula ? <FineTune focusPath={`vars[${i}].compute`}><VarFields def={def} index={i} update={update} /></FineTune> : <VarFields def={def} index={i} update={update} />}
    </FineScope>
  )
}
