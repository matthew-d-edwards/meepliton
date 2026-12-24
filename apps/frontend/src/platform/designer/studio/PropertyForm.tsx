// "New property": a name, a type and, for a list, its values. Used for a piece kind's properties and for the game's and players' properties.
import { useState } from 'react'
import { NumberInput } from './Pick'
import { needsValues, setType, type Def, type ListTarget, type T } from './model/objects'

export const TYPE_WORDS: Record<T, string> = { number: 'number', text: 'text', yesno: 'yes/no', list: 'list', player: 'player', piece: 'piece', place: 'place' }
const OFFERED: T[] = ['number', 'text', 'yesno', 'list']

interface TypeProps { def: Def; target: ListTarget; name: string; type: T; commit: (label: string, next: Def) => void; onUsed: (uses: string[]) => void }

const options = OFFERED.map(t => <option key={t} value={t}>{TYPE_WORDS[t]}</option>)

/** The type of a property already made; refused, with what uses it, while a change would break something. */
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
  const [name, setName] = useState('')
  const [type, setType] = useState<T>('number')
  const [values, setValues] = useState('')
  const [start, setStart] = useState<Start>()
  const list = words(values)
  return (
    <form className="st-form st-form-row" aria-label={label} onSubmit={e => {
      e.preventDefault()
      if (!name.trim() || (type === 'list' && list.length === 0)) return
      // A list value typed over since it was picked falls back to the first.
      const kept = type === 'list' && !list.includes(String(start)) ? undefined : start
      onAdd({ name: name.trim(), type, ...(type === 'list' ? { values: list } : {}), ...(kept === undefined ? {} : { start: kept }) })
      ;(document.activeElement as HTMLElement | null)?.blur()
      setName(''); setType('number'); setValues(''); setStart(undefined)
    }}>
      <label>{label}<input type="text" value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>
      <label>Type
        <select value={type} onChange={e => { setType(e.target.value as T); setStart(undefined) }}>
          {options}
        </select>
      </label>
      {type === 'list' && <label>Values, one per line<textarea rows={3} value={values} onChange={e => setValues(e.target.value)} /></label>}
      {withStart && <label>Starts at<StartInput label="Starts at" type={type} values={list} value={start} onChange={setStart} /></label>}
      <button type="submit" className="btn btn-secondary btn-sm" disabled={!name.trim() || (type === 'list' && list.length === 0)}>Add</button>
    </form>
  )
}
