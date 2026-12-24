// The one dropdown every slot uses: a native select. Its options come from `model/reach.ts`. A thing that does not exist
// yet can be made from the end of the list: the name field takes the dropdown's place, and the new thing is chosen.
import { useState, type ReactNode } from 'react'
import { places } from './model/boards'
import { create, type Def, type NewThing } from './model/objects'

export interface Choice { words: string; group?: string }

/** A thing the dropdown can make. */
export interface New { words: string; kind: NewThing; group?: string; types?: [value: string, words: string][]; done: (def: Def, id: string) => void }

interface PickProps {
  label: string
  choices: Choice[]
  /** The chosen one; -1 shows `shown` (a value that is not on offer, or nothing chosen yet). */
  at?: number
  shown?: string
  onPick: (index: number) => void
  news?: New[]
  def?: Def
}

export function Pick({ label, choices, at = -1, shown, onPick, news = [], def }: PickProps) {
  const [making, setMaking] = useState<New | null>(null)
  if (making && def) return <NewName label={making.words.replace('…', '')} types={making.types}
    onCancel={() => setMaking(null)}
    onAdd={(name, type) => { const made = create(def, making.kind, name, type); setMaking(null); making.done(made.def, made.id) }} />
  const all: Choice[] = [...choices, ...news]
  const groups = [...new Set(all.map(c => c.group))]
  const option = (c: Choice) => <option key={all.indexOf(c)} value={all.indexOf(c)}>{c.words}</option>
  return (
    <select className={at < 0 && !shown ? 'st-slot st-slot-add' : 'st-slot'} aria-label={label} value={at < 0 ? -1 : at}
      onChange={e => { const i = Number(e.target.value); if (i >= choices.length) setMaking(news[i - choices.length]!); else if (i >= 0) onPick(i) }}>
      {at < 0 && <option value={-1} disabled>{shown ?? label}</option>}
      {groups.map(g => {
        const mine = all.filter(c => c.group === g).map(option)
        return g ? <optgroup key={g} label={g}>{mine}</optgroup> : mine
      })}
    </select>
  )
}

/** A name (and, for a property, a type) typed where the dropdown was. Not a form: it may sit inside one. */
export function NewName({ label, types, onAdd, onCancel }: { label: string; types?: [string, string][]; onAdd: (name: string, type: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState(types?.[0]?.[0] ?? '')
  const add = () => { if (name.trim()) onAdd(name.trim(), type) }
  return (
    <span className="st-row st-new" role="group" aria-label={label}
      onKeyDown={e => { if (e.key === 'Escape') onCancel(); else if (e.key === 'Enter') { e.preventDefault(); add() } }}>
      <input type="text" autoFocus aria-label={`${label} name`} placeholder={label} value={name} onChange={e => setName(e.target.value)} autoComplete="off" />
      {types && types.length > 1 && (
        <select aria-label={`${label} type`} value={type} onChange={e => setType(e.target.value)}>
          {types.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
        </select>
      )}
      <button type="button" className="st-quiet" disabled={!name.trim()} onClick={add}>Add</button>
      <button type="button" className="st-icon" aria-label="Cancel" onClick={onCancel}>×</button>
    </span>
  )
}

interface AddProps {
  label: string
  /** False while something else the thing needs is missing. */
  ready?: boolean
  row?: boolean
  autoFocus?: boolean
  onAdd: (name: string) => void
  children?: ReactNode
}

/** The one form that makes a named thing: its name, whatever else it needs, and Add. */
export function AddForm({ label, ready = true, row, autoFocus, onAdd, children }: AddProps) {
  const [name, setName] = useState('')
  const blocked = !name.trim() || !ready
  return (
    <form className={row ? 'st-form st-form-row' : 'st-form'} aria-label={label} onSubmit={e => {
      e.preventDefault()
      if (blocked) return
      onAdd(name.trim())
      ;(document.activeElement as HTMLElement | null)?.blur()
      setName('')
    }}>
      <label>{label}<input type="text" autoFocus={autoFocus} value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>
      {children}
      <button type="submit" className="btn btn-secondary btn-sm" disabled={blocked}>Add</button>
    </form>
  )
}

const PLACE_SORTS: [string, string][] = [['one', 'shared'], ['each', 'one each player']]
export const newPlace = (done: New['done']): New => ({ words: 'New place…', kind: 'place', group: 'New', types: PLACE_SORTS, done })

/** A dropdown of places, ending with "New place…". */
export function PlacePick({ def, label, value, shown = 'choose a place', onPick }: { def: Def; label: string; value: string; shown?: string; onPick: (place: string, def: Def) => void }) {
  return (
    <Pick label={label} def={def} choices={places(def).map(z => ({ words: z.name }))} at={places(def).findIndex(z => z.id === value)}
      shown={shown} onPick={i => onPick(places(def)[i]!.id, def)} news={[newPlace((next, id) => onPick(id, next))]} />
  )
}

/** A typed whole number, taken on Enter or on leaving the field, so no half-typed one is ever applied. */
export function NumberInput({ label, value, onCommit, min, autoFocus }: { label: string; value: number | null; onCommit: (n: number) => void; min?: number; autoFocus?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null)
  const take = () => {
    const n = Math.trunc(Number(typed))
    if (typed?.trim() && Number.isFinite(n) && (min === undefined || n >= min) && n !== value) onCommit(n)
    setTyped(null)
  }
  return (
    <input type="number" className="st-num" aria-label={label} min={min} autoFocus={autoFocus} value={typed ?? (value === null ? '' : String(value))}
      onChange={e => setTyped(e.target.value)} onBlur={take} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); take() } }} />
  )
}
