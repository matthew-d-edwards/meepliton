// The sentence view of a rule and of an action: what the Inspector shows first. The full text/blocks form stays one click away.
import { ReactNode, useContext } from 'react'
import { WorkshopContext } from './ctx'
import type { GameDefinition, PhaseRuleDef } from '../../../engine/types'
import { FunctionFields, InputsField, NameField, ProcedureFields, StageFields } from '../tabs/RulesTab'
import { renameInBody, renameRefs } from './rename'
import { ValueList } from '../tabs/ValueList'
import { StageComfort } from './ComfortCard'
import { MoveCard } from './rules/MoveCard'
import { RuleUnit } from './rules/RuleUnit'
import { FineScope, FineTune } from './sentence/FineTune'
import { baseEnv, envForCalc, inputKindsOf, moveInputKinds, setInputKind } from './sentence/env'
import { syncLineRule } from './blocks/endRules'
import { ListCard, ResultCard, ScriptCard } from './sentence/Cards'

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
export function RuleSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const rule = (def.rules ?? [])[i]
  const ws = useContext(WorkshopContext)
  // A new event can give the rule a new title (its id): keep it selected.
  return <RuleUnit def={def} path={`rules[${i}]`} rule={rule} readOnly={readOnly} onChange={n => { update(d => ({ ...d, rules: (d.rules ?? []).map((x, j) => (j === i ? syncLineRule(n, d) : x)) })); if (n.id !== rule.id) ws?.select({ kind: 'rule', id: n.id }) }} />
}

/** An action: Picks, Allowed if, Does, Feel (see rules/MoveCard). */
export function ActionSentenceView(props: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  return <MoveCard {...props} />
}

/** A stage: its rules (the same cards as any rule, with the events of a stage), and the rest of the stage. */
export function StageSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const ph = def.phases[i]
  const p = `phases[${i}]`
  const env = baseEnv(def)
  const upd = (n: typeof ph): void => update(d => ({ ...d, phases: d.phases.map((x, j) => (j === i ? n : x)) }))
  const rules = ph.rules ?? []
  const setRules = (next: PhaseRuleDef[]): void => upd(next.length > 0 ? { ...ph, rules: next } : (({ rules: _gone, ...rest }) => rest)(ph))
  return (
    <FineScope>
      {rules.map((r, j) => (
        <div key={j} className="dz-stage-rule">
          <RuleUnit def={def} path={`${p}.rules[${j}]`} rule={r} phase={ph} readOnly={readOnly} onChange={n => setRules(rules.map((x, k) => (k === j ? (n as PhaseRuleDef) : x)))} />
          {!readOnly && <button type="button" className="dz-quiet" onClick={() => setRules(rules.filter((_, k) => k !== j))}>Remove this rule</button>}
        </div>
      ))}
      {!readOnly && <button type="button" className="dz-quiet" onClick={() => setRules([...rules, { on: 'entered', do: [] }])}>Add rule</button>}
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
      {!readOnly && <NameField path={p} id={pr.id} taken={[...(def.procedures ?? []).map(x => x.id), ...(def.functions ?? []).map(x => x.id)]} onId={v => update(d => { const r = renameRefs(d, 'routine', pr.id, v).def; return { ...r, procedures: (r.procedures ?? []).map((x, j) => (j === i ? { ...x, id: v } : x)) } })} />}
      {!readOnly && <InputsField path={p} values={pr.params} onChange={(v, r) => update(d => ({ ...d, procedures: (d.procedures ?? []).map((x, j) => (j === i ? { ...x, params: v, body: r ? renameInBody(x.body, r.from, r.to) : x.body } : x)) }))} />}
      <ScriptCard path={`${p}.body`} label="Steps" env={env} ro={readOnly} value={pr.body}
        onChange={v => update(d => ({ ...d, procedures: (d.procedures ?? []).map((x, j) => (j === i ? { ...x, body: v ?? [] } : x)) }))} />
      <FineTune focusPath={`${p}.body`}><ProcedureFields def={def} index={i} update={update} head={false} /></FineTune>
    </FineScope>
  )
}

/** A calculation: its result as a sentence card. */
export function CalcSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const f = (def.functions ?? [])[i]
  const p = `functions[${i}]`
  const env = envForCalc(def, f)
  return (
    <FineScope>
      {!readOnly && <NameField path={p} id={f.id} taken={[...(def.procedures ?? []).map(x => x.id), ...(def.functions ?? []).map(x => x.id)]} onId={v => update(d => { const r = moveInputKinds(renameRefs(d, 'calc', f.id, v).def, f.id, v); return { ...r, functions: (r.functions ?? []).map((x, j) => (j === i ? { ...x, id: v } : x)) } })} />}
      {!readOnly && <InputsField path={p} values={f.params} kinds={inputKindsOf(def, f.id)} onKind={(nm, k) => update(d => setInputKind(d, f.id, nm, k))}
        onChange={(v, r) => update(d => ({ ...setInputKind(d, f.id, r?.from ?? '', undefined, r?.to), functions: (d.functions ?? []).map((x, j) => (j === i ? { ...x, params: v, body: r ? renameInBody(x.body, r.from, r.to) : x.body } : x)) }))} />}
      <ResultCard path={`${p}.body`} label="The result is" env={env} ro={readOnly} value={f.body}
        onChange={v => update(d => ({ ...d, functions: (d.functions ?? []).map((x, j) => (j === i ? { ...x, body: v ?? '' } : x)) }))} />
      <FineTune focusPath={`${p}.body`}><FunctionFields def={def} index={i} update={update} head={false} /></FineTune>
    </FineScope>
  )
}

/** A value: its list of values, open. One list serves the game's values, each player's, and a piece's, a place's or a board's. */
export function ValueSentenceView({ def, index: i, update }: { def: GameDefinition; index: number; update: Update; readOnly?: boolean }) {
  const v = def.vars[i]
  return <ValueList path="vars" def={def} owner={{ kind: 'game', id: v.scope }} update={update} startOpen title={v.scope === 'player' ? 'Each player' : 'Game'} />
}
