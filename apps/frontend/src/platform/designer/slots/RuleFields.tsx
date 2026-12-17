import { useId, useMemo } from 'react'
import type { GameDefinition, PieceRuleDef, RuleDef, RuleEvent } from '../../../engine/types'
import { SelectField, TextField } from '../fields'
import { fieldId, useDesigner, useFieldDiagnostics } from '../context'
import { DiagnosticList, InfoButton } from '../ui'
import { ExprSlot, ScriptSlot } from './RuleSlot'
import { WhenControl } from './WhenControl'
import { WatchValue } from '../workshop/WatchValue'
import { watchKindOf } from '../workshop/sentence/env'

export const EVENTS: { value: Exclude<RuleEvent, 'always'>; label: string }[] = [
  { value: 'moved', label: 'a piece moves' },
  { value: 'changed', label: 'a value changes' },
  { value: 'acted', label: 'a player does an action' },
  { value: 'turn', label: 'the turn passes' },
  { value: 'timer', label: 'a clock runs out' },
]

export const EVENT_HELP: Record<RuleEvent, string> = {
  moved: 'Runs after any piece changes place. piece is the piece, from is where it was, to is where it is now.',
  changed: 'Runs after the chosen value changes. old and new are the value before and after.',
  acted: 'Runs after a player\u2019s action has happened. me is the player, action is the name of the action.',
  turn: 'Runs after it becomes someone else\u2019s turn. previous is the player whose turn just ended.',
  timer: 'Runs when a clock you started with startTimer runs out. Give the clock the same name you started it with.',
  always: 'Runs whenever the condition is true, once everything else has finished.',
  check: 'Refuses an action whenever the condition is true, and shows the message. It is checked before the action happens.',
}

/** Names a rule can use, depending on what it reacts to. */
export function eventNames(rule: { on: RuleEvent; var?: string; of?: string }, def: GameDefinition): string[] {
  switch (rule.on) {
    case 'moved': return ['piece', 'from', 'to']
    case 'changed': return rule.var === undefined && rule.of !== undefined
      ? [...(['piece', 'place'].includes(watchKindOf(def, rule.of)) ? ['thing'] : watchKindOf(def, rule.of) === 'player' ? ['thing', 'player'] : []), 'old', 'new']
      : [...(def.vars.find(v => v.id === rule.var)?.scope === 'player' ? ['player'] : []), 'old', 'new']
    case 'acted': return ['me', 'action']
    case 'turn': return ['previous']
    default: return []
  }
}

/** Clock names found in `startTimer("name", …)` calls, as text or as blocks. */
export function timerNames(def: GameDefinition): string[] {
  const json = JSON.stringify(def)
  const out = new Set<string>()
  for (const m of json.matchAll(/startTimer\(\s*\\"([A-Za-z0-9_]+)\\"/g)) out.add(m[1])
  for (const m of json.matchAll(/"fn":"startTimer","args":\[\{"op":"lit","value":"([A-Za-z0-9_]+)"/g)) out.add(m[1])
  return [...out]
}

interface Props<R extends RuleDef | PieceRuleDef> {
  path: string
  rule: R
  onChange: (r: R) => void
  /** Extra names the rule can use, for example `self` for a rule that lives on a piece. */
  extraNames?: string[]
  /** Piece rules may also be "whenever this is true" rules. */
  allowAlways?: boolean
  /** Show the "Only included when" control. */
  withWhen?: boolean
  noun?: string
}

/** One rule: its name, what it reacts to, its condition and its steps. Shared by game rules and piece rules. */
export function RuleFields<R extends RuleDef | PieceRuleDef>({ path, rule: r, onChange, extraNames = [], allowAlways, withWhen = true, noun = 'rule' }: Props<R>) {
  const { definition } = useDesigner()
  const timers = useMemo(() => timerNames(definition), [definition])
  const listId = useId()
  const names = [...extraNames, ...eventNames(r, definition)]
  const upd = (n: R): void => onChange(n)
  const timerDiags = useFieldDiagnostics(`${path}.timer`)
  const events: { value: RuleEvent; label: string }[] = allowAlways
    ? [...EVENTS, { value: 'always', label: 'something is true (checked last)' }]
    : r.on === 'check' ? [...EVENTS, { value: 'check', label: 'a player tries something (refuse it)' }] : EVENTS
  return (
    <>
      <TextField path={`${path}.id`} slug label="Name" value={r.id} onChange={v => upd({ ...r, id: v })} />
      <SelectField path={`${path}.on`} label="When" value={r.on} hint={EVENT_HELP[r.on]} options={events}
        onChange={v => { const n: R = { ...r, on: v }; delete n.var; delete (n as { of?: string }).of; delete n.action; delete n.timer; upd(n) }} />
      {r.on === 'changed' && <WatchValue path={path} def={definition} rule={r} onChange={upd} mode="text" keepVar={allowAlways} />}
      {r.on === 'acted' && (
        <SelectField path={`${path}.action`} label="Which action" value={r.action ?? ''}
          options={[{ value: '', label: 'Any action' }, ...definition.actions.filter(a => a.id).map(a => ({ value: a.id, label: a.label ? `${a.label} (${a.id})` : a.id }))]}
          onChange={v => upd({ ...r, action: v || undefined })} />
      )}
      {r.on === 'timer' && (
        <div className={`dz-field${timerDiags.some(d => d.severity === 'error') ? ' dz-field-invalid' : ''}`}>
          <span className="dz-label-row"><label className="dz-label" htmlFor={fieldId(`${path}.timer`)}>Clock name</label><InfoButton label="About the clock name" text={`The name you gave startTimer, for example "harvest".${timers.length > 0 ? ` Clocks started in this game: ${timers.join(', ')}.` : ' No clock is started anywhere in this game yet.'}`} /></span>
          <input id={fieldId(`${path}.timer`)} type="text" list={listId} value={r.timer ?? ''} autoComplete="off" spellCheck={false}
            aria-describedby={`${fieldId(`${path}.timer`)}-hint`} onChange={e => upd({ ...r, timer: e.target.value || undefined })} />
          <datalist id={listId}>{timers.map(t => <option key={t} value={t} />)}</datalist>
          <span id={`${fieldId(`${path}.timer`)}-hint`} hidden>
            The name you gave startTimer, for example {'"'}harvest{'"'}.{timers.length > 0 ? ` Clocks started in this game: ${timers.join(', ')}.` : ' No clock is started anywhere in this game yet.'}
          </span>
          <DiagnosticList items={timerDiags} />
        </div>
      )}
      {r.on === 'check' && (
        <SelectField path={`${path}.action`} label="Which action" value={r.action ?? ''}
          options={[{ value: '', label: 'Any action' }, ...definition.actions.filter(a => a.id).map(a => ({ value: a.id, label: a.label ? `${a.label} (${a.id})` : a.id }))]}
          onChange={v => upd({ ...r, action: v || undefined })} />
      )}
      {r.on === 'check' ? (
        <>
          <ExprSlot path={`${path}.if`} label="Refuse it when this is true" value={r.if} params={['me', 'action', ...names]} onChange={v => upd({ ...r, if: v ?? '' })} />
          <TextField path={`${path}.deny`} label="Message shown when refused" value={(r as RuleDef).deny ?? ''} onChange={v => upd({ ...r, deny: v } as R)} />
        </>
      ) : r.on === 'always' ? (
        <ExprSlot path={`${path}.if`} label="Whenever this is true" value={r.if} params={names} onChange={v => upd({ ...r, if: v ?? '' })} />
      ) : (
        <ExprSlot path={`${path}.if`} label="Only if (optional)" optional value={r.if} params={names}
          hint="Leave empty to run every time this happens." onChange={v => upd({ ...r, if: v })} />
      )}
      {r.on !== 'check' && <ScriptSlot path={`${path}.do`} label="Then do" value={r.do} params={names} onChange={v => upd({ ...r, do: v ?? [] })} />}
      {withWhen && (
        <WhenControl path={`${path}.when`} noun={noun} when={r.when} onChange={v => { const n: R = { ...r }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
      )}
    </>
  )
}
