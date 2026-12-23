import { useEffect, useState } from 'react'
import { spaced } from '../workshop/sentence/words'
import { renameInBody } from '../workshop/rename'
import { PHASE_EVENT_WORDS } from '../../../engine/phaseRules'
import type { ActionDef, Expr, FunctionDef, GameDefinition, PhaseDef, PhaseRuleDef, ProcedureDef, RuleDef } from '../../../engine/types'
import { CheckField, SegField, SelectField, TextField, uniqueId } from '../fields'
import { useDesigner, fieldId } from '../context'
import { Field, InfoButton, ListItem, moveItem } from '../ui'
import { ExprSlot, ScriptSlot } from '../slots/RuleSlot'
import { RuleFields } from '../slots/RuleFields'
import { withClock } from '../workshop/sections/StepPanel'
import { WhenControl } from '../slots/WhenControl'
import { MAX_PARAMS, ParamEditor, paramsOf, withParams } from './ParamEditor'

function replaceAt<T>(list: T[], i: number, next: T): T[] {
  return list.map((x, j) => (j === i ? next : x))
}

type ActiveChoice = 'current' | 'all' | 'rule'
function activeChoice(a: Expr | undefined): ActiveChoice {
  if (a === undefined || a === 'current') return 'current'
  if (a === 'all') return 'all'
  return 'rule'
}


type UpdateFn = (fn: (d: GameDefinition) => GameDefinition) => void
interface ItemProps { def: GameDefinition; index: number; update: UpdateFn }

/** The editing form of one stage (phase). Shared by the tabbed editor and the Workshop inspector. */
export function StageFields({ def, index: i, update }: ItemProps) {
  const { readOnly, base } = useDesigner()
  const ph = def.phases[i]
  const p = `phases[${i}]`
  const upd = (n: PhaseDef): void => update(d => ({ ...d, phases: replaceAt(d.phases, i, n) }))
  const choice = activeChoice(ph.active)
  const simultaneous = ph.mode === 'simultaneous'
  const actionChoices = [
    ...(def.extends && base ? base.actions.filter(a => !(def.remove ?? []).includes(`actions/${a.id}`) && !def.actions.some(o => o.id === a.id)) : []),
    ...def.actions,
  ]
  return (
    <>
        <div className="dz-grid-2">
          <TextField path={`${p}.id`} slug label="Name" value={ph.id} onChange={v => upd({ ...ph, id: v })} />
          <TextField path={`${p}.label`} label="Label shown to players" value={ph.label ?? ''} onChange={v => upd({ ...ph, label: v })} />
        </div>
        <TextField path={`${p}.prompt`} label="Prompt for the player" hint="Shown to whoever can act, for example Choose your bid." value={ph.prompt ?? ''} onChange={v => upd({ ...ph, prompt: v })} />
        <SelectField
          path={choice === 'rule' ? `${p}.activeChoice` : `${p}.active`}
          label="Who can act"
          value={choice}
          options={[
            { value: 'current', label: 'The current player' },
            { value: 'all', label: 'Everyone' },
            { value: 'rule', label: 'A rule I write (for example, everyone who has not passed)' },
          ]}
          onChange={v => {
            const n = { ...ph }
            if (v === 'current') delete n.active
            else if (v === 'all') n.active = 'all'
            else n.active = { op: 'ref', name: 'current' }
            upd(n)
          }}
        />
        {choice === 'rule' && (
          <ExprSlot path={`${p}.active`} label="Rule for who can act" value={ph.active}
            hint="Work out a player, or a list of players. Only these players can act in this stage."
            onChange={v => upd({ ...ph, active: v ?? 'current' })} />
        )}
        <SegField
          path={`${p}.mode`} label="How they act" readOnly={readOnly} value={ph.mode ?? 'turns'}
          hint={simultaneous ? 'Each player picks one action in secret. Nobody sees the others\u2019 picks until everyone has chosen, then the picks are revealed and carried out one by one.' : 'An action takes effect as soon as it is chosen. With several players able to act, anyone may go first.'}
          options={[
            { value: 'turns', label: 'One at a time, each move happens straight away' },
            { value: 'simultaneous', label: 'Everyone chooses in secret, then all are revealed' },
          ]}
          onChange={v => { const n = { ...ph }; if (v === 'turns') delete n.mode; else n.mode = v; upd(n) }}
        />
        <fieldset className="dz-field dz-fieldset" id={fieldId(`${p}.actions`)} tabIndex={-1}>
          <legend className="dz-label">Actions allowed in this stage</legend>
          {actionChoices.length === 0 && <p className="dz-hint">Add some actions first.</p>}
          {actionChoices.map(a => (
            <CheckField key={a.id} path={`${p}.actions`} label={a.label || a.id} readOnly={readOnly}
              checked={ph.actions?.includes(a.id) ?? false}
              onChange={on => upd({ ...ph, actions: on ? [...(ph.actions ?? []), a.id] : (ph.actions ?? []).filter(x => x !== a.id) })} />
          ))}
        </fieldset>
        <fieldset className="dz-field dz-fieldset dz-clock" id={fieldId(`${p}.clock`)} tabIndex={-1}>
          <legend className="dz-label">Clock <InfoButton label="About the clock" text="The clock starts when the stage starts, and starts again whenever the players who can act change. When a stage where everyone chooses in secret runs out, the choices already made are carried out." /></legend>
          <CheckField path={`${p}.timeLimit`} label="This stage has a time limit" readOnly={readOnly}
            checked={ph.timeLimit !== undefined}
            onChange={on => upd(withClock(ph, on ? 60 : null))} />
          {ph.timeLimit !== undefined && (
            <ExprSlot path={`${p}.timeLimit`} label="Seconds allowed" value={ph.timeLimit}
              hint="A number of seconds from 1 to 86,400, or a rule that works one out. For example: 60, or 30 + 10 * count(me.hand)."
              onChange={v => upd({ ...ph, timeLimit: v ?? '' })} />
          )}
        </fieldset>
        {simultaneous && (
          <>
            <ExprSlot path={`${p}.resolveOrder`} label="Order to reveal in" optional value={ph.resolveOrder}
              hint="A list of players. Leave empty to follow the turn order."
              onChange={v => upd({ ...ph, resolveOrder: v })} />
          </>
        )}
        <ul className="dz-list">
          {(ph.rules ?? []).map((r, ri) => {
            const rp = `${p}.rules[${ri}]`
            const setRules = (rules: PhaseRuleDef[]): void => upd({ ...ph, rules })
            return (
              <ListItem key={ri} path={rp} noun="rule" index={ri} count={ph.rules?.length ?? 0} title={r.id ?? `${ph.id}.${r.on}`} summary={`when ${PHASE_EVENT_WORDS[r.on].toLowerCase()}`}
                onMove={d => setRules(moveItem(ph.rules ?? [], ri, d))} onRemove={() => setRules((ph.rules ?? []).filter((_, j) => j !== ri))}>
                <RuleFields path={rp} phase={ph} rule={r as RuleDef} onChange={n => setRules((ph.rules ?? []).map((x, j) => (j === ri ? (n as PhaseRuleDef) : x)))} withWhen={false} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => upd({ ...ph, rules: [...(ph.rules ?? []), { on: 'entered', do: [] }] })}>Add a rule to this stage</button>
        )}
        <WhenControl path={`${p}.when`} noun="stage" when={ph.when} onChange={v => { const n = { ...ph }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}

/** The editing form of one action. */
/** `picks: false` leaves out the choices: a card that already edits them (the Workshop's move card) keeps one editor for each. */
export function ActionFields({ def, index: i, update, picks = true }: ItemProps & { picks?: boolean }) {
  const { readOnly } = useDesigner()
  const a = def.actions[i]
  const p = `actions[${i}]`
  const upd = (n: ActionDef): void => update(d => ({ ...d, actions: replaceAt(d.actions, i, n) }))
  const params = paramsOf(a)
  const names = params.map(x => x.name).filter(Boolean)
  const reqs = a.require ?? []
  function renameAction(_i: number, nextId: string): void {
    update(d => {
      const old = d.actions[i].id
      return {
        ...d,
        actions: replaceAt(d.actions, i, { ...d.actions[i], id: nextId }),
        phases: d.phases.map(ph => (ph.actions?.includes(old) ? { ...ph, actions: ph.actions.map(x => (x === old ? nextId : x)) } : ph)),
      }
    })
  }
  return (
    <>
        <div className="dz-grid-2">
          <TextField path={`${p}.id`} slug label="Name" value={a.id} onChange={v => renameAction(i, v)} />
          <TextField path={`${p}.label`} label="Button text" value={a.label} onChange={v => upd({ ...a, label: v })} />
        </div>

        {picks && <>
        <h3 className="dz-subhead">What the player chooses <InfoButton label="About choices" text={`Each choice is something the player gives when doing this action: a card, several cards, a number or a word. An action can ask for up to ${MAX_PARAMS} choices.`} /></h3>
        <ul className="dz-sublist">
          {params.map((pr, k) => (
            <li key={k} className="dz-subitem">
              <ParamEditor path={`${p}.params[${k}]`} param={pr} earlier={params.slice(0, k)}
                onChange={n => upd(withParams(a, replaceAt(params, k, n)))} />
              {!readOnly && <button type="button" className="btn btn-secondary btn-sm" onClick={() => upd(withParams(a, params.filter((_, j) => j !== k)))}>Remove this choice<span className="sr-only"> {pr.name}</span></button>}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" disabled={params.length >= MAX_PARAMS}
            title={params.length >= MAX_PARAMS ? `An action can ask for at most ${MAX_PARAMS} choices.` : undefined}
            onClick={() => upd(withParams(a, [...params, { name: uniqueId('choice', names), label: '', from: '' }]))}>Add a choice</button>
        )}
        </>}

        <h3 className="dz-subhead">Rules for allowing it</h3>
        <ul className="dz-sublist">
          {reqs.map((r, k) => (
            <li key={k} className="dz-subitem">
              <ExprSlot path={`${p}.require[${k}].when`} label="Only allowed when" value={r.when} params={names}
                onChange={v => upd({ ...a, require: replaceAt(reqs, k, { ...r, when: v ?? '' }) })} />
              <TextField path={`${p}.require[${k}].message`} label="Message if not allowed" value={r.message} onChange={v => upd({ ...a, require: replaceAt(reqs, k, { ...r, message: v }) })} />
              {!readOnly && <button type="button" className="btn btn-secondary btn-sm" onClick={() => upd({ ...a, require: reqs.filter((_, j) => j !== k) })}>Remove this rule</button>}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => upd({ ...a, require: [...reqs, { when: '', message: '' }] })}>Add a rule</button>
        )}

        <ScriptSlot path={`${p}.effect`} label="What happens" value={a.effect} params={names} onChange={v => upd({ ...a, effect: v ?? [] })} />
        <WhenControl path={`${p}.when`} noun="action" when={a.when} onChange={v => { const n = { ...a }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}

/** A name typed as plain words ("Double score") and the id made from it silently ("doubleScore"); null when it holds no letters. */
export function idFromName(name: string, taken: string[]): string | null {
  const words = name.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
  if (words.length === 0) return null
  let id = words.map((w, i) => (i === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w.charAt(0).toUpperCase() + w.slice(1))).join('')
  if (!/^[a-z]/.test(id)) id = `n${id}`
  if (!taken.includes(id)) return id
  let n = 2
  while (taken.includes(`${id}${n}`)) n++
  return `${id}${n}`
}

/** The Name of a routine or calculation: words with spaces are fine, the id behind them is made silently when the box is left. */
export function NameField({ path, id, taken, onId }: { path: string; id: string; taken: string[]; onId: (id: string) => void }) {
  const words = spaced(id)
  const [draft, setDraft] = useState(words)
  useEffect(() => setDraft(words), [words])
  const commit = (): void => {
    const next = idFromName(draft, taken.filter(x => x !== id))
    if (next === null) setDraft(words)
    else if (next !== id) onId(next)
    else setDraft(words)
  }
  return (
    <Field path={`${path}.id`} label="Name">
      {x => <input id={x.id} type="text" value={draft} readOnly={x.readOnly} aria-describedby={x.describedBy} autoComplete="off" spellCheck={false}
        onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit() } }} />}
    </Field>
  )
}

/** The names a routine or calculation is given when it is used: one box each, and renaming one renames it wherever the body uses it. */
export function InputsField({ path, values, onChange, kinds, onKind }: { path: string; values: string[]; onChange: (v: string[], renamed?: { from: string; to: string }) => void; kinds?: Record<string, string>; onKind?: (name: string, kind: 'piece' | 'player' | 'space' | undefined) => void }) {
  const add = (): void => { let n = 1; while (values.includes(`input${n}`)) n++; onChange([...values, values.includes('x') ? `input${n}` : 'x']) }
  return (
    <Field path={`${path}.params`} label="Inputs">
      {x => (
        <div className="dz-chips">
          <ul className="dz-chip-list" aria-label="Inputs">
            {values.map((v, i) => (
              <li key={i} className="dz-chip">
                <InputName value={v} others={values.filter((_, j) => j !== i)} disabled={x.readOnly} onRename={to => onChange(values.map((y, j) => (j === i ? to : y)), { from: v, to })} />
                {onKind && <select className="dz-sl" aria-label={`What ${v} is`} value={kinds?.[v] ?? ''} disabled={x.readOnly} onChange={e => onKind(v, (e.target.value || undefined) as 'piece' | 'player' | 'space' | undefined)}>
                  <option value="">anything</option><option value="piece">a piece</option><option value="player">a player</option><option value="space">a space</option>
                </select>}
                {!x.readOnly && <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((_, j) => j !== i))}>{'\u2715'}</button>}
              </li>
            ))}
          </ul>
          {!x.readOnly && <button type="button" id={x.id} className="dz-quiet" onClick={add}>Add input</button>}
        </div>
      )}
    </Field>
  )
}

function InputName({ value, others, disabled, onRename }: { value: string; others: string[]; disabled?: boolean; onRename: (to: string) => void }) {
  const words = spaced(value)
  const [draft, setDraft] = useState(words)
  useEffect(() => setDraft(words), [words])
  const commit = (): void => {
    const to = idFromName(draft, others)
    if (to === null || to === value) setDraft(words); else onRename(to)
  }
  return <input type="text" aria-label={`Input ${value}`} value={draft} readOnly={disabled} size={Math.max(4, draft.length)} autoComplete="off" spellCheck={false}
    onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit() } }} />
}

/** The editing form of one reusable step (procedure). `head` false when the sentence view above already shows the Name and Inputs. */
export function ProcedureFields({ def, index: i, update, head = true }: ItemProps & { head?: boolean }) {
  const pr = (def.procedures ?? [])[i]
  const p = `procedures[${i}]`
  const upd = (n: ProcedureDef): void => update(d => ({ ...d, procedures: (d.procedures ?? []).map((x, j) => (j === i ? n : x)) }))
  return (
    <>
        {head && <TextField path={`${p}.id`} slug label="Name" value={pr.id} onChange={v => upd({ ...pr, id: v })} />}
        {head && <InputsField path={p} values={pr.params} onChange={(v, r) => upd({ ...pr, params: v, body: r ? renameInBody(pr.body, r.from, r.to) : pr.body })} />}
        <ScriptSlot path={`${p}.body`} label="Steps" value={pr.body} params={pr.params} onChange={v => upd({ ...pr, body: v ?? [] })} />
        <WhenControl path={`${p}.when`} noun="reusable step" when={pr.when} onChange={v => { const n = { ...pr }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}

/** The editing form of one helper calculation (function). */
export function FunctionFields({ def, index: i, update, head = true }: ItemProps & { head?: boolean }) {
  const f = (def.functions ?? [])[i]
  const p = `functions[${i}]`
  const upd = (n: FunctionDef): void => update(d => ({ ...d, functions: (d.functions ?? []).map((x, j) => (j === i ? n : x)) }))
  return (
    <>
        {head && <TextField path={`${p}.id`} slug label="Name" value={f.id} onChange={v => upd({ ...f, id: v })} />}
        {head && <InputsField path={p} values={f.params} onChange={(v, r) => upd({ ...f, params: v, body: r ? renameInBody(f.body, r.from, r.to) : f.body })} />}
        <ExprSlot path={`${p}.body`} label="Result" value={f.body} params={f.params} onChange={v => upd({ ...f, body: v ?? '' })} />
        <WhenControl path={`${p}.when`} noun="calculation" when={f.when} onChange={v => { const n = { ...f }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}
