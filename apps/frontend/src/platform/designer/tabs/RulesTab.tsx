import type { ActionDef, FunctionDef, GameDefinition, PhaseDef } from '../../../engine/types'
import { CheckField, SelectField, TextField, uniqueId } from '../fields'
import { useDesigner, fieldId } from '../context'
import { ChipInput, Field, ListItem, Section, moveItem } from '../ui'
import { ExprSlot, ScriptSlot } from '../slots/RuleSlot'

interface Props { def: GameDefinition; update: (fn: (d: GameDefinition) => GameDefinition) => void }

function replaceAt<T>(list: T[], i: number, next: T): T[] {
  return list.map((x, j) => (j === i ? next : x))
}

export function RulesTab({ def, update }: Props) {
  const { readOnly } = useDesigner()
  const functions = def.functions ?? []
  const setFunctions = (fn: (l: FunctionDef[]) => FunctionDef[]): void => update(d => ({ ...d, functions: fn(d.functions ?? []) }))
  const setPhases = (fn: (l: PhaseDef[]) => PhaseDef[]): void => update(d => ({ ...d, phases: fn(d.phases) }))
  const setActions = (fn: (l: ActionDef[]) => ActionDef[]): void => update(d => ({ ...d, actions: fn(d.actions) }))

  function renameAction(i: number, nextId: string): void {
    update(d => {
      const old = d.actions[i].id
      return {
        ...d,
        actions: replaceAt(d.actions, i, { ...d.actions[i], id: nextId }),
        phases: d.phases.map(p => (p.actions?.includes(old) ? { ...p, actions: p.actions.map(a => (a === old ? nextId : a)) } : p)),
      }
    })
  }

  return (
    <div className="dz-form">
      <Section title="Setup" hint="Runs once when the game starts: shuffle, deal, set starting values." paths={['setup']}>
        <ScriptSlot path="setup" label="Setup steps" optional value={def.setup} onChange={v => update(d => ({ ...d, setup: v }))} />
      </Section>

      <Section title="Phases" hint="The stages of a game. The first phase starts after setup." paths={['phases']}>
        <ul className="dz-list">
          {def.phases.map((ph, i) => {
            const p = `phases[${i}]`
            const upd = (n: PhaseDef): void => setPhases(l => replaceAt(l, i, n))
            return (
              <ListItem key={i} path={p} noun="phase" index={i} count={def.phases.length} title={ph.id} summary={ph.label}
                onMove={d => setPhases(l => moveItem(l, i, d))} onRemove={() => setPhases(l => l.filter((_, j) => j !== i))}>
                <div className="dz-grid-2">
                  <TextField path={`${p}.id`} slug label="Name" value={ph.id} onChange={v => upd({ ...ph, id: v })} />
                  <TextField path={`${p}.label`} label="Label shown to players" value={ph.label ?? ''} onChange={v => upd({ ...ph, label: v })} />
                </div>
                <div className="dz-grid-2">
                  <SelectField path={`${p}.active`} label="Who acts" value={ph.active ?? 'current'}
                    options={[{ value: 'current', label: 'Current player' }, { value: 'all', label: 'Everyone at once' }]}
                    onChange={v => upd({ ...ph, active: v })} />
                  <TextField path={`${p}.prompt`} label="Hint for the player" value={ph.prompt ?? ''} onChange={v => upd({ ...ph, prompt: v })} />
                </div>
                <ScriptSlot path={`${p}.onEnter`} label="When this phase starts" optional value={ph.onEnter} onChange={v => upd({ ...ph, onEnter: v })} />
                <fieldset className="dz-field dz-fieldset" id={fieldId(`${p}.actions`)} tabIndex={-1}>
                  <legend className="dz-label">Actions players can take</legend>
                  {def.actions.length === 0 && <p className="dz-hint">Add some actions first.</p>}
                  {def.actions.map(a => (
                    <CheckField key={a.id} path={`${p}.actions`} label={a.label || a.id} readOnly={readOnly}
                      checked={ph.actions?.includes(a.id) ?? false}
                      onChange={on => upd({ ...ph, actions: on ? [...(ph.actions ?? []), a.id] : (ph.actions ?? []).filter(x => x !== a.id) })} />
                  ))}
                </fieldset>
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPhases(l => [...l, { id: uniqueId('phase', l.map(x => x.id)), label: '', active: 'current', actions: [] }])}>Add a phase</button>
        )}
      </Section>

      <Section title="Actions" hint="Things a player can do. Each one can ask the player to choose something." paths={['actions']}>
        <ul className="dz-list">
          {def.actions.map((a, i) => {
            const p = `actions[${i}]`
            const upd = (n: ActionDef): void => setActions(l => replaceAt(l, i, n))
            const params = a.params ?? []
            const names = params.map(x => x.name).filter(Boolean)
            const reqs = a.require ?? []
            return (
              <ListItem key={i} path={p} noun="action" index={i} count={def.actions.length} title={a.id} summary={a.label}
                onMove={d => setActions(l => moveItem(l, i, d))} onRemove={() => setActions(l => l.filter((_, j) => j !== i))}>
                <div className="dz-grid-2">
                  <TextField path={`${p}.id`} slug label="Name" value={a.id} onChange={v => renameAction(i, v)} />
                  <TextField path={`${p}.label`} label="Button text" value={a.label} onChange={v => upd({ ...a, label: v })} />
                </div>

                <h3 className="dz-subhead">What the player chooses</h3>
                <ul className="dz-sublist">
                  {params.map((pr, k) => (
                    <li key={k} className="dz-subitem">
                      <div className="dz-grid-2">
                        <TextField path={`${p}.params[${k}].name`} slug label="Name" value={pr.name} onChange={v => upd({ ...a, params: replaceAt(params, k, { ...pr, name: v }) })} />
                        <TextField path={`${p}.params[${k}].label`} label="Label" value={pr.label ?? ''} onChange={v => upd({ ...a, params: replaceAt(params, k, { ...pr, label: v }) })} />
                      </div>
                      <ExprSlot path={`${p}.params[${k}].from`} label="Choices to pick from" value={pr.from}
                        params={names.slice(0, k)} onChange={v => upd({ ...a, params: replaceAt(params, k, { ...pr, from: v ?? '' }) })} />
                      {!readOnly && <button type="button" className="btn btn-secondary btn-sm" onClick={() => upd({ ...a, params: params.filter((_, j) => j !== k) })}>Remove this choice</button>}
                    </li>
                  ))}
                </ul>
                {!readOnly && (
                  <button type="button" className="btn btn-secondary btn-sm" disabled={params.length >= 2}
                    title={params.length >= 2 ? 'An action can ask for at most two choices.' : undefined}
                    onClick={() => upd({ ...a, params: [...params, { name: uniqueId('choice', names), label: '', from: '' }] })}>Add a choice</button>
                )}
                {params.length >= 2 && <p className="dz-hint">An action can ask for at most two choices.</p>}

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
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActions(l => [...l, { id: uniqueId('action', l.map(x => x.id)), label: 'New action', params: [], require: [], effect: [] }])}>Add an action</button>
        )}
      </Section>

      <Section title="Functions" hint="Reusable helpers. Give a calculation a name, then use it in any rule." paths={['functions']}>
        <ul className="dz-list">
          {functions.map((f, i) => {
            const p = `functions[${i}]`
            const upd = (n: FunctionDef): void => setFunctions(l => replaceAt(l, i, n))
            return (
              <ListItem key={i} path={p} noun="function" index={i} count={functions.length} title={f.id} summary={`(${f.params.join(', ')})`}
                onMove={d => setFunctions(l => moveItem(l, i, d))} onRemove={() => setFunctions(l => l.filter((_, j) => j !== i))}>
                <TextField path={`${p}.id`} slug label="Name" value={f.id} onChange={v => upd({ ...f, id: v })} />
                <Field path={`${p}.params`} label="Inputs">
                  {x => <ChipInput id={x.id} label="Inputs" values={f.params} readOnly={x.readOnly} describedBy={x.describedBy} placeholder="Type a name and press Enter" onChange={v => upd({ ...f, params: v })} />}
                </Field>
                <ExprSlot path={`${p}.body`} label="Result" value={f.body} params={f.params} onChange={v => upd({ ...f, body: v ?? '' })} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFunctions(l => [...l, { id: uniqueId('helper', l.map(x => x.id)), params: ['x'], body: '' }])}>Add a function</button>
        )}
      </Section>
    </div>
  )
}

