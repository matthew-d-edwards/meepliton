// "New property": a name, a type and, for a list, its values. Used for a piece kind's properties and for the game's and players' properties.
import { useState } from 'react'
import { AddForm, NumberInput } from './Pick'
import { addValue, needsValues, removeValue, renameValue, setType, valuesOf, type Def, type ListTarget, type T } from './model/objects'

export const TYPE_WORDS: Record<T, string> = { number: 'number', text: 'text', yesno: 'yes/no', list: 'list', player: 'player', piece: 'piece', place: 'place' }
const OFFERED: T[] = ['number', 'text', 'yesno', 'list']

interface ValuesProps { def: Def; target: ListTarget; name: string; commit: (label: string, next: Def) => void; onUsed: (uses: string[]) => void }

/** The words of a list, editable after it is made. Renaming one rewrites what uses it; one in use cannot be removed. */
function ValuesEditor({ def, target, name, commit, onUsed }: ValuesProps) {
  const values = valuesOf(def, target)
  const [added, setAdded] = useState('')
  const add = () => { if (added.trim()) { commit('Add value', addValue(def, { target, value: added.trim() })); setAdded('') } }
  return (
    <details className="st-list-values">
      <summary aria-label={`${name}: list of values`}>list ({values.length})</summary>
      <ul>
        {values.map((v, i) => (
          <li key={v}>
            <input type="text" aria-label={`${name} value ${i + 1}`} defaultValue={v}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
              onBlur={e => {
                const to = e.target.value.trim()
                if (to && to !== v && !values.includes(to)) commit('Rename value', renameValue(def, { target, from: v, to }))
                else e.target.value = v
              }} />
            <button type="button" className="st-icon" aria-label={`Remove ${v}`} disabled={values.length < 2} onClick={() => {
              const result = removeValue(def, { target, value: v })
              if ('uses' in result) onUsed(result.uses)
              else commit('Remove value', result.def)
            }}>×</button>
          </li>
        ))}
        <li>
          <input type="text" aria-label={`New ${name} value`} placeholder="New value" value={added} onChange={e => setAdded(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
          <button type="button" className="st-quiet" disabled={!added.trim()} onClick={add}>Add</button>
        </li>
      </ul>
    </details>
  )
}

interface TypeProps extends ValuesProps { type: T }

const options = OFFERED.map(t => <option key={t} value={t}>{TYPE_WORDS[t]}</option>)

/** The type of a property already made, and a list's words; a change is refused, with what uses it, while a change would break something. */
export function TypeSelect({ def, target, name, type, commit, onUsed }: TypeProps) {
  const [asking, setAsking] = useState<string | null>(null)
  const change = (next: T, values?: string[]) => {
    const result = setType(def, { target, type: next, ...(values ? { values } : {}) })
    if ('uses' in result) onUsed(result.uses)
    else commit('Type', result.def)
    setAsking(null)
  }
  const list = words(asking ?? '')
  return (
    <>
      <select aria-label={`Type of ${name}`} value={asking === null ? type : 'list'} onChange={e => {
        const next = e.target.value as T
        if (next === 'list' && needsValues(def, target)) setAsking('')
        else change(next)
      }}>
        {!OFFERED.includes(type) && <option value={type}>{TYPE_WORDS[type]}</option>}
        {options}
      </select>
      {asking !== null && (
        <span className="st-ask">
          <textarea rows={3} autoFocus aria-label={`${name} values, one per line`} placeholder="values, one per line" value={asking} onChange={e => setAsking(e.target.value)} />
          <button type="button" className="st-quiet" disabled={list.length === 0} onClick={() => change('list', list)}>OK</button>
          <button type="button" className="st-icon" aria-label="Cancel" onClick={() => setAsking(null)}>×</button>
        </span>
      )}
      {type === 'list' && <ValuesEditor def={def} target={target} name={name} commit={commit} onUsed={onUsed} />}
    </>
  )
}

const words = (text: string) => [...new Set(text.split('\n').map(v => v.trim()).filter(Boolean))]

export interface NewProperty { name: string; type: T; values?: string[]; start?: Start }
type Start = number | string | boolean

/** The starting value of a property, asked for in the way its type is typed. */
export function StartInput({ label, type, values, value, onChange }: { label: string; type: T; values?: string[]; value: unknown; onChange: (v: Start) => void }) {
  if (type === 'number') return <NumberInput label={label} value={Number(value) || 0} onCommit={onChange} />
  if (type === 'yesno') return <input type="checkbox" aria-label={label} checked={value === true} onChange={e => onChange(e.target.checked)} />
  if (type === 'list') return (
    <select aria-label={label} value={String(value ?? '')} onChange={e => onChange(e.target.value)}>
      {values?.map(x => <option key={x} value={x}>{x}</option>)}
    </select>
  )
  return <input type="text" aria-label={label} value={String(value ?? '')} onChange={e => onChange(e.target.value)} />
}

export function PropertyForm({ label, withStart, onAdd }: { label: string; withStart?: boolean; onAdd: (p: NewProperty) => void }) {
  const [type, setType] = useState<T>('number')
  const [values, setValues] = useState('')
  const [start, setStart] = useState<Start>()
  const list = words(values)
  return (
    <AddForm label={label} row ready={type !== 'list' || list.length > 0} onAdd={name => {
      // A list value typed over since it was picked falls back to the first.
      const kept = type === 'list' && !list.includes(String(start)) ? undefined : start
      onAdd({ name, type, ...(type === 'list' ? { values: list } : {}), ...(kept === undefined ? {} : { start: kept }) })
      setType('number'); setValues(''); setStart(undefined)
    }}>
      <label>Type
        <select value={type} onChange={e => { setType(e.target.value as T); setStart(undefined) }}>
          {options}
        </select>
      </label>
      {type === 'list' && <label>Values, one per line<textarea rows={3} value={values} onChange={e => setValues(e.target.value)} /></label>}
      {withStart && <label>Starts at<StartInput label="Starts at" type={type} values={list} value={start} onChange={setStart} /></label>}
    </AddForm>
  )
}
