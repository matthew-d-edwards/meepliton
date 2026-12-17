import { Link } from 'react-router-dom'
import type { ExpansionInfo, GameDefinition, OptionDef } from '../../../engine/types'
import { CheckField, NumberField, SegField, SelectField, TextField, uniqueId } from '../fields'
import { useDesigner } from '../context'
import { ListItem, Section, moveItem } from '../ui'
import { DiagnosticList } from '../ui'
import { useFieldDiagnostics } from '../context'
import { replaceAt } from './kv'

interface Props {
  def: GameDefinition
  update: (fn: (d: GameDefinition) => GameDefinition) => void
  /** Expansions of this game that the caller may use (section 16.4). */
  expansions: ExpansionInfo[]
  /** Whether "Make an expansion" is offered (the user may copy this game and it is not itself an expansion). */
  canMakeExpansion: boolean
  makingExpansion: boolean
  onMakeExpansion: () => void
  expansionError: string | null
}

const KINDS: { value: OptionDef['kind']; label: string }[] = [
  { value: 'toggle', label: 'On/off' },
  { value: 'choice', label: 'Choice' },
  { value: 'number', label: 'Number' },
]

function freshOption(kind: OptionDef['kind'], base: Pick<OptionDef, 'id' | 'label'>): OptionDef {
  if (kind === 'toggle') return { ...base, kind, default: false }
  if (kind === 'number') return { ...base, kind, min: 1, max: 10, default: 1 }
  return { ...base, kind, choices: [{ value: 'a', label: 'First choice' }, { value: 'b', label: 'Second choice' }], default: 'a' }
}

export function OptionsTab({ def, update, expansions, canMakeExpansion, makingExpansion, onMakeExpansion, expansionError }: Props) {
  const { readOnly, base, baseProblem } = useDesigner()
  const options = def.options ?? []
  const setOptions = (fn: (l: OptionDef[]) => OptionDef[]): void => update(d => {
    const next = fn(d.options ?? [])
    const n = { ...d }
    if (next.length === 0) delete n.options; else n.options = next
    return n
  })
  const removeDiags = useFieldDiagnostics('remove')
  const extDiags = useFieldDiagnostics('extends')

  return (
    <div className="dz-form">
      <Section title="Options" hint="Choices the host makes before a game starts, such as a shorter game. Pieces, actions, stages and rules can be tied to an option with \u201COnly included when\u2026\u201D." paths={['options']}>
        <ul className="dz-list">
          {options.map((o, i) => {
            const p = `options[${i}]`
            const upd = (n: OptionDef): void => setOptions(l => replaceAt(l, i, n))
            return (
              <ListItem key={i} path={p} noun="option" index={i} count={options.length} title={o.id}
                summary={`${o.label || ''} \u00b7 ${KINDS.find(k => k.value === o.kind)?.label ?? o.kind}`}
                onMove={d => setOptions(l => moveItem(l, i, d))} onRemove={() => setOptions(l => l.filter((_, j) => j !== i))}>
                <div className="dz-grid-2">
                  <TextField path={`${p}.id`} slug label="Name" hint="Rules read it as option.name, for example option.harbour." value={o.id} onChange={v => upd({ ...o, id: v })} />
                  <TextField path={`${p}.label`} label="Label" value={o.label} onChange={v => upd({ ...o, label: v })} />
                </div>
                <SegField path={`${p}.kind`} label="Type" readOnly={readOnly} value={o.kind} options={KINDS}
                  hint="Switching kind resets this option's settings below."
                  onChange={k => upd(freshOption(k, { id: o.id, label: o.label }))} />
                {o.kind === 'toggle' && (
                  <CheckField path={`${p}.default`} label="On at start" readOnly={readOnly} checked={o.default === true} onChange={on => upd({ ...o, default: on })} />
                )}
                {o.kind === 'number' && (
                  <div className="dz-grid-4">
                    <NumberField path={`${p}.min`} label="Smallest" value={o.min ?? 1} onChange={v => upd({ ...o, min: v })} />
                    <NumberField path={`${p}.max`} label="Largest" value={o.max ?? 10} onChange={v => upd({ ...o, max: v })} />
                    <NumberField path={`${p}.default`} label="Start" value={typeof o.default === 'number' ? o.default : 1} onChange={v => upd({ ...o, default: v })} />
                  </div>
                )}
                {o.kind === 'choice' && (
                  <>
                    <ul className="dz-sublist" aria-label={`Choices for ${o.id}`}>
                      {(o.choices ?? []).map((c, j) => (
                        <li key={j} className="dz-subitem">
                          <div className="dz-grid-2">
                            <TextField path={`${p}.choices[${j}].value`} slug label="Value" value={c.value}
                              onChange={v => upd({ ...o, choices: replaceAt(o.choices ?? [], j, { ...c, value: v }), default: o.default === c.value ? v : o.default })} />
                            <TextField path={`${p}.choices[${j}].label`} label="Label" value={c.label}
                              onChange={v => upd({ ...o, choices: replaceAt(o.choices ?? [], j, { ...c, label: v }) })} />
                          </div>
                          {!readOnly && (
                            <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={(o.choices ?? []).length <= 2}
                              onClick={() => { const rest = (o.choices ?? []).filter((_, k) => k !== j); upd({ ...o, choices: rest, default: o.default === c.value ? (rest[0]?.value ?? '') : o.default }) }}>
                              Remove<span className="sr-only"> {c.label || c.value}</span>
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                    {!readOnly && (
                      <button type="button" className="btn btn-secondary btn-sm dz-tap"
                        onClick={() => upd({ ...o, choices: [...(o.choices ?? []), { value: uniqueId('choice', (o.choices ?? []).map(c => c.value)), label: 'New choice' }] })}>Add choice</button>
                    )}
                    <SelectField path={`${p}.default`} label="Start" value={String(o.default)}
                      options={(o.choices ?? []).map(c => ({ value: c.value, label: c.label || c.value }))} onChange={v => upd({ ...o, default: v })} />
                  </>
                )}
              </ListItem>
            )
          })}
        </ul>
        {options.length === 0 && <p className="dz-hint">No options</p>}
        {!readOnly && (
          <div className="dz-actions">
            <button type="button" className="btn btn-secondary btn-sm dz-tap"
              onClick={() => setOptions(l => [...l, freshOption('toggle', { id: uniqueId('option', l.map(x => x.id)), label: 'New option' })])}>Add on/off</button>
            <button type="button" className="btn btn-secondary btn-sm dz-tap"
              onClick={() => setOptions(l => [...l, freshOption('choice', { id: uniqueId('option', l.map(x => x.id)), label: 'New option' })])}>Add choice</button>
            <button type="button" className="btn btn-secondary btn-sm dz-tap"
              onClick={() => setOptions(l => [...l, freshOption('number', { id: uniqueId('option', l.map(x => x.id)), label: 'New option' })])}>Add number</button>
          </div>
        )}
        {def.extends && base && (base.options ?? []).length > 0 && (
          <div>
            <h3 className="dz-subhead">Base game options</h3>
            <ul className="dz-base-list" aria-label="Options from the base game">
              {(base.options ?? []).map(o => <li key={o.id} className="dz-base-row"><span className="dz-base-name">{o.id}<span className="dz-base-label"> {o.label}</span></span></li>)}
            </ul>
          </div>
        )}
      </Section>

      <Section title="Add-ons" paths={['extends', 'remove']}
        hint={def.extends ? 'Cannot be played alone: its parts are added to the base game when a table is created. Each list shows the base game\u2019s parts; Replace copies one here to change, Remove takes it out. A part with the same name replaces the base part.' : 'Adds to this game, or replaces and removes parts of it, without changing it.'}>
        {def.extends ? (
          <>
            <p>
              Expansion of{' '}
              {base ? <strong>{base.meta.name}</strong> : baseProblem ? <span>{baseProblem}</span> : <span aria-busy="true">loading{'\u2026'}</span>}
              {' '}<Link to={`/designer/${def.extends}`} className="dz-link">Open base game</Link>
            </p>
            {(def.remove ?? []).length > 0 && (
              <>
                <h3 className="dz-subhead">Taken out</h3>
                <ul className="dz-base-list" aria-label="Removed from the base game">
                  {(def.remove ?? []).map(r => (
                    <li key={r} className="dz-base-row">
                      <span className="dz-base-name">{r.replace('/', ': ')}</span>
                      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => update(d => {
                        const next = (d.remove ?? []).filter(x => x !== r)
                        const n = { ...d }
                        if (next.length === 0) delete n.remove; else n.remove = next
                        return n
                      })}>Bring back<span className="sr-only"> {r}</span></button>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <DiagnosticList items={[...extDiags, ...removeDiags]} />
          </>
        ) : (
          <>
            {expansions.length === 0 ? <p className="dz-hint">No add-ons</p> : (
              <ul className="dz-base-list" aria-label="Expansions of this game">
                {expansions.map(e => (
                  <li key={e.id} className="dz-base-row">
                    <span className="dz-base-name">{e.name}{e.ownerName ? <span className="dz-base-label"> by {e.ownerName}</span> : null}</span>
                    <span className="dz-tag">{e.isValid ? 'Ready' : 'Needs fixes'}</span>
                    <Link to={`/designer/${e.id}`} className="btn btn-secondary btn-sm dz-tap">Open<span className="sr-only"> {e.name}</span></Link>
                  </li>
                ))}
              </ul>
            )}
            {canMakeExpansion && (
              <div className="dz-actions">
                <button type="button" className="btn btn-primary dz-tap" disabled={makingExpansion} aria-busy={makingExpansion} onClick={onMakeExpansion}>
                  {makingExpansion ? 'Making\u2026' : 'Make add-on'}
                </button>
              </div>
            )}
            {expansionError && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {expansionError}</p>}
          </>
        )}
      </Section>
    </div>
  )
}
