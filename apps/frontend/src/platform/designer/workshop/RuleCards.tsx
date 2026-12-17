// The sentence view of a rule and of an action: what the Inspector shows first. The full text/blocks form stays one click away.
import { ReactNode } from 'react'
import type { ActionDef, GameDefinition, RuleDef, RuleEvent } from '../../../engine/types'
import { SelectField, TextField } from '../fields'
import { RuleFields } from '../slots/RuleFields'
import { ActionFields } from '../tabs/RulesTab'
import { CondCard, ScriptCard } from './sentence/Cards'
import { envForAction, envForRule } from './sentence/env'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

const EVENT_OPTIONS: { value: RuleEvent; label: string }[] = [
  { value: 'moved', label: 'a piece moves' },
  { value: 'changed', label: 'a value changes' },
  { value: 'acted', label: 'a player does an action' },
  { value: 'turn', label: 'the turn passes' },
  { value: 'always', label: 'something is true (checked all the time)' },
]

export function Advanced({ title = 'Advanced: edit as text or blocks', children }: { title?: string; children: ReactNode }) {
  return (
    <details className="dz-advanced">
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
          onChange={v => { const n: RuleDef = { ...r, on: v }; delete n.var; delete n.action; delete n.timer; upd(n) }} />
      )}
      {r.on === 'changed' && (
        <SelectField path={`${p}.var`} label="Which value" value={r.var ?? ''}
          options={[{ value: '', label: 'Choose a value' }, ...def.vars.filter(v => v.id).map(v => ({ value: v.id, label: v.label || v.id }))]}
          onChange={v => upd({ ...r, var: v || undefined })} />
      )}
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
      {(a.params ?? []).length > 0 && (
        <ul className="dz-sublist dz-summary">
          {(a.params ?? []).map((pr, k) => (
            <li key={k}>The player chooses <strong>{pr.label || pr.name}</strong>{typeof pr.from === 'string' && pr.from ? <> from <code>{pr.from}</code></> : null}</li>
          ))}
        </ul>
      )}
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
      <Advanced><ActionFields def={def} index={i} update={update} /></Advanced>
    </>
  )
}
