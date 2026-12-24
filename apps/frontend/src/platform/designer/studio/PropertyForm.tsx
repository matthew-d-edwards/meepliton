// "New property": a name, a type and, for a list, its values. Used for a piece kind's properties and for the game's and players' properties.
import { useState } from 'react'
import { setType, type Def, type ListTarget, type T } from './model/objects'

export const TYPE_WORDS: Record<T, string> = { number: 'number', text: 'text', yesno: 'yes/no', list: 'list', player: 'player', piece: 'piece', place: 'place' }
const OFFERED: T[] = ['number', 'text', 'yesno', 'list']

interface TypeProps { def: Def; target: ListTarget; name: string; type: T; commit: (label: string, next: Def) => void; onUsed: (uses: string[]) => void }

const options = OFFERED.map(t => <option key={t} value={t}>{TYPE_WORDS[t]}</option>)

/** The type of a property already made; refused, with what uses it, while a change would break something. */
export function TypeSelect({ def, target, name, type, commit, onUsed }: TypeProps) {
  return (
    <select aria-label={`Type of ${name}`} value={type} onChange={e => {
      const result = setType(def, { target, type: e.target.value as T })
      if ('uses' in result) onUsed(result.uses)
      else commit('Type', result.def)
    }}>
      {!OFFERED.includes(type) && <option value={type}>{TYPE_WORDS[type]}</option>}
      {options}
    </select>
  )
}

export interface NewProperty { name: string; type: T; values?: string[]; start?: number }

export function PropertyForm({ label, withStart, onAdd }: { label: string; withStart?: boolean; onAdd: (p: NewProperty) => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState<T>('number')
  const [values, setValues] = useState('')
  const [start, setStart] = useState('')
  const list = values.split('\n').map(v => v.trim()).filter(Boolean)
  return (
    <form className="st-form st-form-row" aria-label={label} onSubmit={e => {
      e.preventDefault()
      if (!name.trim() || (type === 'list' && list.length === 0)) return
      onAdd({ name: name.trim(), type, ...(type === 'list' ? { values: list } : {}), ...(withStart && type === 'number' && start !== '' ? { start: Math.trunc(Number(start)) } : {}) })
      setName(''); setType('number'); setValues(''); setStart('')
    }}>
      <label>{label}<input type="text" value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>
      <label>Type
        <select value={type} onChange={e => setType(e.target.value as T)}>
          {options}
        </select>
      </label>
      {type === 'list' && <label>Values, one per line<textarea rows={3} value={values} onChange={e => setValues(e.target.value)} /></label>}
      {withStart && type === 'number' && <label>Starts at<input type="number" className="st-num" value={start} placeholder="0" onChange={e => setStart(e.target.value)} /></label>}
      <button type="submit" className="btn btn-secondary btn-sm" disabled={!name.trim() || (type === 'list' && list.length === 0)}>Add</button>
    </form>
  )
}
