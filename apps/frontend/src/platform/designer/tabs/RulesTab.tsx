import { useEffect, useState } from 'react'
import { spaced } from '../workshop/sentence/words'
import { renameInBody } from '../workshop/rename'
import { PHASE_EVENT_WORDS } from '../../../engine/phaseRules'
import type { ActionDef, Expr, FunctionDef, GameDefinition, PhaseDef, PhaseRuleDef, ProcedureDef, RuleDef } from '../../../engine/types'
import { CheckField, SegField, SelectField, TextField, uniqueId } from '../fields'
import { useDesigner, fieldId } from '../context'
import { Field, InfoButton, ListItem, Section, moveItem } from '../ui'
import { ExprSlot, ScriptSlot } from '../slots/RuleSlot'
import { EVENTS, RuleFields } from '../slots/RuleFields'
import { withClock } from '../workshop/sections/StepPanel'
import { WhenControl } from '../slots/WhenControl'
import { BaseElements, replacesTag } from './BaseElements'
import { MAX_PARAMS, ParamEditor, paramsOf, withParams } from './ParamEditor'

interface Props { def: GameDefinition; update: (fn: (d: GameDefinition) => GameDefinition) => void }

function replaceAt<T>(list: T[], i: number, next: T): T[] {
  return list.map((x, j) => (j === i ? next : x))
}

/** Swap within one group of rules (the group is a list of positions in the full list). */
function moveWithin<T>(list: T[], group: number[], pos: number, delta: -1 | 1): T[] {
  const a = group[pos]
  const b = group[pos + delta]
  if (b === undefined) return list
  const next = list.slice()
  ;[next[a], next[b]] = [next[b], next[a]]
  return next
}

type ActiveChoice = 'current' | 'all' | 'rule'
function activeChoice(a: Expr | undefined): ActiveChoice {
  if (a === undefined || a === 'current') return 'current'
  if (a === 'all') return 'all'
  return 'rule'
}

export function RulesTab({ def, update }: Props) {
  const { readOnly, base } = useDesigner()
  const functions = def.functions ?? []
  const setFunctions = (fn: (l: FunctionDef[]) => FunctionDef[]): void => update(d => ({ ...d, functions: fn(d.functions ?? []) }))
  const rules = def.rules ?? []
  const procedures = def.procedures ?? []
  const setRules = (fn: (l: RuleDef[]) => RuleDef[]): void => update(d => ({ ...d, rules: fn(d.rules ?? []) }))
  const setProcedures = (fn: (l: ProcedureDef[]) => ProcedureDef[]): void => update(d => ({ ...d, procedures: fn(d.procedures ?? []) }))
  const triggered = rules.map((_, i) => i).filter(i => rules[i].on !== 'always')
  const standing = rules.map((_, i) => i).filter(i => rules[i].on === 'always')
  const setPhases = (fn: (l: PhaseDef[]) => PhaseDef[]): void => update(d => ({ ...d, phases: fn(d.phases) }))
  const setActions = (fn: (l: ActionDef[]) => ActionDef[]): void => update(d => ({ ...d, actions: fn(d.actions) }))


  return (
    <div className="dz-form">
      <section className="dz-explainer" aria-labelledby="dz-explainer-h">
        <h2 className="dz-section-title" id="dz-explainer-h">How a turn is worked out</h2>
        <p className="dz-hint">
          Each time a player does something, the game first checks that it is allowed, then carries it out. Next it looks for anything
          that should follow: the rules under <strong>When something happens</strong> run for each thing that just happened, and then the
          rules under <strong>Always true</strong> are checked. If a step asked to change stage, that happens last, and the checks start
          again. When nothing is left to do, the result is saved. If any step goes wrong, the whole move is cancelled and nothing changes.
        </p>
      </section>

      <Section title="Setup" hint="Runs once when the game starts: shuffle, deal, set starting values." paths={['setup']}>
        <ScriptSlot path="setup" label="Setup steps" optional value={def.setup} onChange={v => update(d => ({ ...d, setup: v }))} />
      </Section>

      <Section title="Stages" hint="The stages of a game, such as bidding, then playing. The first stage starts after setup. A stage says who can act, how they act, and which actions are allowed." paths={['phases']}>
        <ul className="dz-list">
          {def.phases.map((ph, i) => {
            const p = `phases[${i}]`
            return (
              <ListItem key={i} path={p} noun="stage" index={i} count={def.phases.length} title={ph.id} summary={`${ph.label ?? ''}${ph.timeLimit !== undefined ? ' \u00b7 timed' : ''}`}
                when={ph.when} tags={replacesTag(def, base, 'phases', ph.id)}
                onMove={d => setPhases(l => moveItem(l, i, d))} onRemove={() => setPhases(l => l.filter((_, j) => j !== i))}>
                <StageFields def={def} index={i} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPhases(l => [...l, { id: uniqueId('stage', l.map(x => x.id)), label: '', actions: [] }])}>Add a stage</button>
        )}
        <BaseElements section="phases" noun="stage" def={def} update={update} />
      </Section>

      <Section title="Actions" hint="Things a player can do. Each one can ask the player to choose something." paths={['actions']}>
        <ul className="dz-list">
          {def.actions.map((a, i) => {
            const p = `actions[${i}]`
            return (
              <ListItem key={i} path={p} noun="action" index={i} count={def.actions.length} title={a.id} summary={a.label}
                when={a.when} tags={replacesTag(def, base, 'actions', a.id)}
                onMove={d => setActions(l => moveItem(l, i, d))} onRemove={() => setActions(l => l.filter((_, j) => j !== i))}>
                <ActionFields def={def} index={i} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActions(l => [...l, { id: uniqueId('action', l.map(x => x.id)), label: 'New action', params: [], require: [], effect: [] }])}>Add an action</button>
        )}
        <BaseElements section="actions" noun="action" def={def} update={update} />
      </Section>

      <Section title="When something happens" hint="Rules that react to an event: when a piece moves, a value changes, a player does an action or the turn passes. The rule can also check a condition first." paths={['rules']}>
        <ul className="dz-list">
          {triggered.map((ri, pos) => {
            const r = rules[ri]
            const p = `rules[${ri}]`
            const upd = (n: RuleDef): void => setRules(l => replaceAt(l, ri, n))
            const ev = EVENTS.find(e => e.value === r.on)
            const watched = r.on === 'changed' ? ` ${r.of || '(choose a value)'}` : r.on === 'acted' && r.action ? ` ${r.action}` : r.on === 'timer' ? ` ${r.timer || '(name the clock)'}` : ''
            return (
              <ListItem key={ri} path={p} noun="rule" index={pos} count={triggered.length} title={r.id} summary={`when ${ev?.label ?? r.on}${watched}`}
                when={r.when} tags={replacesTag(def, base, 'rules', r.id)}
                onMove={d => setRules(l => moveWithin(l, triggered, pos, d))} onRemove={() => setRules(l => l.filter((_, j) => j !== ri))}>
                <RuleFields path={p} rule={r} onChange={upd} />
              </ListItem>
            )
          })}
        </ul>
        {triggered.length === 0 && <p className="dz-hint">No rules yet.</p>}
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRules(l => [...l, { id: uniqueId('rule', l.map(x => x.id)), on: 'moved', do: [] }])}>Add a rule</button>
        )}
      </Section>

      <Section title="Always true" hint="Rules that apply whenever a condition holds once everything else has finished, such as a win, a loss or a clean-up." paths={['rules']}>
        <p className="dz-warning-note">
          <span aria-hidden="true">{'\u25B2'} </span>
          Careful: the steps of one of these rules must make its own condition false (for example by removing the piece or ending the game).
          Otherwise the rule fires again and again until the game stops it and cancels the move.
        </p>
        <ul className="dz-list">
          {standing.map((ri, pos) => {
            const r = rules[ri]
            const p = `rules[${ri}]`
            return (
              <ListItem key={ri} path={p} noun="rule" index={pos} count={standing.length} title={r.id} summary="always true" when={r.when} tags={replacesTag(def, base, 'rules', r.id)}
                onMove={d => setRules(l => moveWithin(l, standing, pos, d))} onRemove={() => setRules(l => l.filter((_, j) => j !== ri))}>
                <StandingRuleFields def={def} index={ri} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {standing.length === 0 && <p className="dz-hint">No rules yet.</p>}
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRules(l => [...l, { id: uniqueId('always', l.map(x => x.id)), on: 'always', if: '', do: [] }])}>Add an always-true rule</button>
        )}
        <BaseElements section="rules" noun="rule" def={def} update={update} />
      </Section>

      <Section title="Reusable steps" hint="A named list of steps you can run from any other rule or action, like dealing a hand. Run one by writing its name with its inputs, for example dealHand(5). A reusable step cannot run itself." paths={['procedures']}>
        <ul className="dz-list">
          {procedures.map((pr, i) => {
            const p = `procedures[${i}]`
            return (
              <ListItem key={i} path={p} noun="reusable step" index={i} count={procedures.length} title={pr.id} summary={`(${pr.params.join(', ')})`}
                when={pr.when} tags={replacesTag(def, base, 'procedures', pr.id)}
                onMove={d => setProcedures(l => moveItem(l, i, d))} onRemove={() => setProcedures(l => l.filter((_, j) => j !== i))}>
                <ProcedureFields def={def} index={i} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setProcedures(l => [...l, { id: uniqueId('steps', l.map(x => x.id)), params: [], body: [] }])}>Add a reusable step</button>
        )}
        <BaseElements section="procedures" noun="reusable step" def={def} update={update} />
      </Section>

      <Section title="Helpers" hint="Reusable calculations. Give a calculation a name, then use it in any rule. A helper works something out; it does not change anything." paths={['functions']}>
        <ul className="dz-list">
          {functions.map((f, i) => {
            const p = `functions[${i}]`
            return (
              <ListItem key={i} path={p} noun="helper" index={i} count={functions.length} title={f.id} summary={`(${f.params.join(', ')})`}
                onMove={d => setFunctions(l => moveItem(l, i, d))} onRemove={() => setFunctions(l => l.filter((_, j) => j !== i))}>
                <FunctionFields def={def} index={i} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFunctions(l => [...l, { id: uniqueId('helper', l.map(x => x.id)), params: ['x'], body: '' }])}>Add a helper</button>
        )}
        <BaseElements section="functions" noun="helper" def={def} update={update} />
      </Section>

      <Section title="Scoring" hint="Optional. Give each player a score when the game ends, used for rankings." paths={['result']}>
        <ExprSlot path="result.score" label="Score for each player" optional value={def.result?.score} params={['player']}
          hint="For example: player.points"
          onChange={v => update(d => { const n = { ...d }; if (v === undefined) delete n.result; else n.result = { ...(d.result ?? {}), score: v }; return n })} />
      </Section>
    </div>
  )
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

/** The editing form of one "whenever this is true" rule. */
export function StandingRuleFields({ def, index: ri, update }: ItemProps) {
  const r = (def.rules ?? [])[ri]
  const p = `rules[${ri}]`
  const upd = (n: RuleDef): void => update(d => ({ ...d, rules: (d.rules ?? []).map((x, j) => (j === ri ? n : x)) }))
  return (
    <>
        <TextField path={`${p}.id`} slug label="Name" value={r.id} onChange={v => upd({ ...r, id: v })} />
        <ExprSlot path={`${p}.if`} label="Whenever this is true" value={r.if} onChange={v => upd({ ...r, if: v ?? '' })} />
        <ScriptSlot path={`${p}.do`} label="Then do" value={r.do} onChange={v => upd({ ...r, do: v ?? [] })} />
        <WhenControl path={`${p}.when`} noun="rule" when={r.when} onChange={v => { const n = { ...r }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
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
