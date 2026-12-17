// The sentence view of a rule and of an action: what the Inspector shows first. The full text/blocks form stays one click away.
import { ReactNode } from 'react'
import type { ActionDef, GameDefinition, RuleDef, RuleEvent } from '../../../engine/types'
import { SelectField, TextField } from '../fields'
import { RuleFields } from '../slots/RuleFields'
import { ActionFields, FunctionFields, ProcedureFields, StageFields } from '../tabs/RulesTab'
import { VarFields } from '../tabs/PiecesTab'
import { MAX_PARAMS, ParamEditor, paramsOf, withParams } from '../tabs/ParamEditor'
import { uniqueId } from '../fields'
import { ActionComfort, StageComfort } from './ComfortCard'
import { WatchValue } from './WatchValue'
import { PickFrom } from './PickFrom'
import { InputMapping } from './InputMapping'
import { baseEnv } from './sentence/env'
import { CondCard, ListCard, NumberCard, ResultCard, ScriptCard } from './sentence/Cards'
import { envForAction, envForRule } from './sentence/env'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

const EVENT_OPTIONS: { value: RuleEvent; label: string }[] = [
  { value: 'moved', label: 'a piece moves' },
  { value: 'changed', label: 'a value changes' },
  { value: 'acted', label: 'a player does an action' },
  { value: 'turn', label: 'the turn passes' },
  { value: 'always', label: 'something is true (checked all the time)' },
]

export function Advanced({ title = 'Advanced: edit as text or blocks', open, children }: { title?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="dz-advanced" open={open}>
      <summary>{title}</summary>
      <div className="dz-advanced-body">{children}</div>
    </details>
  )
}

export function RuleSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const r = (def.rules ?? [])[i]
  const p = `rules[${i}]`
  const upd = (n: RuleDef): void => update(d => ({ ...d, rules: (d.rules ?? []).map((x, j) => (j === i ? n : x)) }))
  const env = envForRule(def, r)
  const sentenceKinds: RuleEvent[] = ['moved', 'changed', 'acted', 'turn', 'always', 'check']
  if (!sentenceKinds.includes(r.on)) {
    return <><p className="dz-hint">This kind of rule is edited as text or blocks.</p><RuleFields path={p} rule={r} onChange={upd} /></>
  }
  return (
    <>
      <TextField path={`${p}.id`} slug label="Name" value={r.id} onChange={v => upd({ ...r, id: v })} />
      {r.on === 'check' ? <p className="dz-hint">This rule refuses an action when its condition is true.</p> : (
        <SelectField path={`${p}.on`} label="When" value={r.on} options={EVENT_OPTIONS}
          onChange={v => { const n: RuleDef = { ...r, on: v }; delete n.var; delete n.of; delete n.action; delete n.timer; upd(n) }} />
      )}
      {r.on === 'changed' && <WatchValue path={p} def={def} rule={r} onChange={upd} mode="sentence" />}
      {(r.on === 'acted' || r.on === 'check') && (
        <SelectField path={`${p}.action`} label="Which action" value={r.action ?? ''}
          options={[{ value: '', label: 'Any action' }, ...def.actions.filter(a => a.id).map(a => ({ value: a.id, label: a.label || a.id }))]}
          onChange={v => upd({ ...r, action: v || undefined })} />
      )}
      {r.on === 'always'
        ? <CondCard path={`${p}.if`} label="As soon as this is true" env={env} ro={readOnly} value={r.if} onChange={v => upd({ ...r, if: v ?? '' })} />
        : r.on === 'check'
          ? <CondCard path={`${p}.if`} label="Refuse it when" env={env} ro={readOnly} value={r.if} onChange={v => upd({ ...r, if: v ?? '' })} />
          : <CondCard path={`${p}.if`} label="Only if" optional hint="Leave empty to happen every time." env={env} ro={readOnly} value={r.if} onChange={v => upd({ ...r, if: v })} />}
      {r.on === 'check'
        ? <TextField path={`${p}.deny`} label="Message shown when refused" value={r.deny ?? ''} onChange={v => upd({ ...r, deny: v })} />
        : <ScriptCard path={`${p}.do`} label="Then" env={env} ro={readOnly} value={r.do} onChange={v => upd({ ...r, do: v ?? [] })} />}
      <Advanced><RuleFields path={p} rule={r} onChange={upd} /></Advanced>
    </>
  )
}

export function ActionSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const a = def.actions[i]
  const p = `actions[${i}]`
  const upd = (n: ActionDef): void => update(d => ({ ...d, actions: d.actions.map((x, j) => (j === i ? n : x)) }))
  const env = envForAction(def, a as { params?: { name: string; label?: string; kind?: string }[] })
  const reqs = a.require ?? []
  const stages = def.phases.filter(ph => ph.actions?.includes(a.id)).map(ph => ph.label || ph.id)
  const rename = (nextId: string): void => update(d => {
    const old = d.actions[i].id
    return { ...d, actions: d.actions.map((x, j) => (j === i ? { ...x, id: nextId } : x)), phases: d.phases.map(ph => (ph.actions?.includes(old) ? { ...ph, actions: ph.actions.map(x => (x === old ? nextId : x)) } : ph)) }
  })
  return (
    <>
      <div className="dz-grid-2">
        <TextField path={`${p}.id`} slug label="Name" value={a.id} onChange={rename} />
        <TextField path={`${p}.label`} label="Button text" value={a.label} onChange={v => upd({ ...a, label: v })} />
      </div>
      <p className="dz-hint">{stages.length > 0 ? `Players can do this in: ${stages.join(', ')}.` : 'No stage allows this yet. Use the menu, Allow in stage.'}</p>
      <ChoicesCard path={`${p}.params`} def={def} action={a} onChange={upd} readOnly={readOnly} />
      {reqs.map((r, k) => (
        <div key={k} className="dz-req">
          <CondCard path={`${p}.require[${k}].when`} label={k === 0 ? 'Only if' : 'And only if'} env={env} ro={readOnly} value={r.when}
            onChange={v => upd({ ...a, require: reqs.map((x, j) => (j === k ? { ...x, when: v ?? '' } : x)) })} />
          <TextField path={`${p}.require[${k}].message`} label="What to say if it is not allowed" value={r.message} onChange={v => upd({ ...a, require: reqs.map((x, j) => (j === k ? { ...x, message: v } : x)) })} />
          {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => upd({ ...a, require: reqs.filter((_, j) => j !== k) })}>Remove this condition</button>}
        </div>
      ))}
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => upd({ ...a, require: [...reqs, { when: '', message: 'You cannot do that now.' }] })}>Add a condition for when it is allowed</button>}
      <ScriptCard path={`${p}.effect`} label="What happens" env={env} ro={readOnly} value={a.effect} onChange={v => upd({ ...a, effect: v ?? [] })} />
      <InputMapping def={def} action={a} index={i} update={update} readOnly={readOnly} />
      <ActionComfort def={def} action={a} index={i} update={update} readOnly={readOnly} params={env.params.map(x => x.name)} />
      <Advanced><ActionFields def={def} index={i} update={update} /></Advanced>
    </>
  )
}

/** "Edit choices": what the player gives when doing an action (pick one, pick several, put in order, a number, a word). */
function ChoicesCard({ path, def, action: a, onChange, readOnly }: { path: string; def: GameDefinition; action: ActionDef; onChange: (a: ActionDef) => void; readOnly: boolean }) {
  const params = paramsOf(a)
  const names = params.map(x => x.name).filter(Boolean)
  const kindWord = (k: string | undefined): string => (k === 'pickMany' ? 'several things' : k === 'order' ? 'things in an order' : k === 'number' ? 'a number' : k === 'text' ? 'some text' : 'one thing')
  return (
    <details className="dz-card dz-choices" open={params.length > 0}>
      <summary className="dz-card-label">Choices the player makes ({params.length})</summary>
      {params.length === 0 && <p className="dz-hint">The player just presses the button. Add a choice if they should pick a card, a number or a word first.</p>}
      <ul className="dz-sublist">
        {params.map((pr, k) => (
          <li key={k} className="dz-subitem">
            <p className="dz-hint">The player chooses <strong>{pr.label || pr.name}</strong>: {kindWord(pr.kind)}.</p>
            <ParamEditor path={`${path}[${k}]`} param={pr} before={names.slice(0, k)} onChange={n => onChange(withParams(a, params.map((x, j) => (j === k ? n : x))))}
              fromSlot={set => <PickFrom path={`${path}[${k}].from`} def={def} value={pr.from} params={names.slice(0, k)} readOnly={readOnly} onChange={set} />} />
            {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange(withParams(a, params.filter((_, j) => j !== k)))}>Remove this choice<span className="sr-only"> {pr.name}</span></button>}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={params.length >= MAX_PARAMS}
          onClick={() => onChange(withParams(a, [...params, { name: uniqueId('choice', names), label: '', from: '' }]))}>Add a choice</button>
      )}
    </details>
  )
}

/** A stage: the sentences for what happens when it starts, ends and resumes. The rest of the stage stays in the form below. */
export function StageSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const ph = def.phases[i]
  const p = `phases[${i}]`
  const env = baseEnv(def)
  const upd = (n: typeof ph): void => update(d => ({ ...d, phases: d.phases.map((x, j) => (j === i ? n : x)) }))
  return (
    <>
      <ScriptCard path={`${p}.onEnter`} label="When the stage starts" optional env={env} ro={readOnly} value={ph.onEnter} onChange={v => upd({ ...ph, onEnter: v })} />
      <ScriptCard path={`${p}.onExit`} label="When the stage ends" optional env={env} ro={readOnly} value={ph.onExit} onChange={v => upd({ ...ph, onExit: v })} />
      <ScriptCard path={`${p}.onResume`} label="When the stage resumes" optional hint="Runs when a stage started on top of this one has finished and play comes back here." env={env} ro={readOnly} value={ph.onResume} onChange={v => upd({ ...ph, onResume: v })} />
      {ph.timeLimit !== undefined && <ScriptCard path={`${p}.onTimeout`} label="When time runs out" optional hint="Runs when the clock reaches zero, for example passing the turn." env={env} ro={readOnly} value={ph.onTimeout} onChange={v => upd({ ...ph, onTimeout: v })} />}
      {ph.mode === 'simultaneous' && <ScriptCard path={`${p}.afterAll`} label="After everyone has chosen" optional hint="Runs once all the secret choices have been revealed and carried out." env={env} ro={readOnly} value={ph.afterAll} onChange={v => upd({ ...ph, afterAll: v })} />}
      {ph.mode === 'simultaneous' && <ListCard path={`${p}.resolveOrder`} label="Order to reveal in" emptyHint="No order chosen: the choices are carried out in turn order." env={env} ro={readOnly} value={ph.resolveOrder} onChange={v => upd({ ...ph, resolveOrder: v })} />}
      <StageComfort def={def} index={i} update={update} readOnly={readOnly} />
      <Advanced title="Name, who acts, actions, clock and the rest" open><StageFields def={def} index={i} update={update} /></Advanced>
    </>
  )
}

/** A routine: its steps as a sentence card. */
export function RoutineSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const pr = (def.procedures ?? [])[i]
  const p = `procedures[${i}]`
  const env = baseEnv(def, { numberVars: pr.params, inputVars: pr.params })
  return (
    <>
      <ScriptCard path={`${p}.body`} label="Steps" env={env} ro={readOnly} value={pr.body}
        hint={pr.params.length > 0 ? `It is given: ${pr.params.join(', ')}.` : undefined}
        onChange={v => update(d => ({ ...d, procedures: (d.procedures ?? []).map((x, j) => (j === i ? { ...x, body: v ?? [] } : x)) }))} />
      <Advanced title="Name, inputs and the steps as text or blocks"><ProcedureFields def={def} index={i} update={update} /></Advanced>
    </>
  )
}

/** A calculation: its result as a sentence card. */
export function CalcSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const f = (def.functions ?? [])[i]
  const p = `functions[${i}]`
  const env = baseEnv(def, { numberVars: f.params, inputVars: f.params })
  return (
    <>
      <ResultCard path={`${p}.body`} label="The result is" env={env} ro={readOnly} value={f.body}
        hint={f.params.length > 0 ? `It is given: ${f.params.join(', ')}.` : undefined}
        onChange={v => update(d => ({ ...d, functions: (d.functions ?? []).map((x, j) => (j === i ? { ...x, body: v ?? '' } : x)) }))} />
      <Advanced title="Name, inputs and the result as text or blocks"><FunctionFields def={def} index={i} update={update} /></Advanced>
    </>
  )
}

/** A value: when it is worked out from other things, its formula is a sentence card (a count, a value, or a calculation with its inputs). */
export function ValueSentenceView({ def, index: i, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const v = def.vars[i]
  const env = baseEnv(def, { playerVars: v.scope === 'player' ? ['player'] : [] })
  const formula = v.compute !== undefined
    ? <NumberCard path={`vars[${i}].compute`} label="How it is worked out" env={env} ro={readOnly} value={v.compute}
      hint="A number, a value, a count, or one of your calculations with its inputs filled in."
      onChange={x => update(d => ({ ...d, vars: d.vars.map((y, j) => (j === i ? { ...y, compute: x ?? '' } : y)) }))} />
    : null
  return (
    <>
      {formula}
      {formula ? <Advanced title="Name, kind, who sees it and the formula as text or blocks"><VarFields def={def} index={i} update={update} /></Advanced> : <VarFields def={def} index={i} update={update} />}
    </>
  )
}
