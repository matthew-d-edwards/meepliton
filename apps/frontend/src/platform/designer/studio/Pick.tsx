// The one dropdown every slot uses: a native select. Its options come from `model/reach.ts`. A thing that does not exist
// yet can be made from the end of the list: the name field takes the dropdown's place, and the new thing is chosen.
// The arrow keys (and typing) only look through a closed list: Enter, or leaving the field, takes the choice; Escape drops it.
import { useContext, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Announce, focusAdded, focusSoon } from './focus'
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
  /** Drawn as an add control: after a delete empties its list, focus comes here. */
  add?: boolean
}

export function Pick({ label, choices, at = -1, shown, onPick, news = [], def, add }: PickProps) {
  const [making, setMaking] = useState<New | null>(null)
  const [type, setType] = useState('')
  const [held, setHeld] = useState<number | null>(null)
  const browsing = useRef(false)
  const select = useRef<HTMLSelectElement>(null)
  const back = () => focusSoon(() => select.current)
  if (making && def) {
    const label = making.words.replace('…', '')
    const sort = type || (making.types?.[0]?.[0] ?? '')
    return (
      <AddForm label={label} onCancel={() => { setMaking(null); back() }}
        onAdd={name => { const made = create(def, making.kind, name, sort); setMaking(null); back(); making.done(made.def, made.id) }}>
        {making.types && making.types.length > 1 && (
          <select aria-label={`${label} type`} value={sort} onChange={e => setType(e.target.value)}>
            {making.types.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
          </select>
        )}
      </AddForm>
    )
  }
  const all: Choice[] = [...choices, ...news]
  const groups = [...new Set(all.map(c => c.group))]
  const option = (c: Choice) => <option key={all.indexOf(c)} value={all.indexOf(c)}>{c.words}</option>
  const take = (i: number) => {
    setHeld(null)
    if (i >= choices.length) { setType(''); setMaking(news[i - choices.length]!) } else if (i >= 0) onPick(i)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (held !== null && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); e.stopPropagation() }
    if (e.key === 'Escape') setHeld(null)
    else if (e.key === 'Enter' && held !== null) take(held)
    // The keys that change a closed list's value. Space and Alt+arrow open it, and a choice made there is meant.
    browsing.current = !e.altKey && !e.ctrlKey && !e.metaKey && (/^(Arrow|Home$|End$|Page)/.test(e.key) || (e.key.length === 1 && e.key !== ' '))
  }
  return (
    <select ref={select} data-add={add ? '' : undefined} className={add || (at < 0 && !shown) ? 'st-slot st-slot-add' : 'st-slot'} aria-label={label} value={held ?? (at < 0 ? -1 : at)}
      onKeyDown={onKeyDown} onPointerDown={() => { browsing.current = false }}
      onBlur={() => { if (held !== null && held !== at && held < choices.length) take(held); else setHeld(null) }}
      onChange={e => { const i = Number(e.target.value); if (browsing.current) setHeld(i); else take(i); browsing.current = false }}>
      {at < 0 && <option value={-1} disabled>{shown ?? label}</option>}
      {groups.map(g => {
        const mine = all.filter(c => c.group === g).map(option)
        return g ? <optgroup key={g} label={g}>{mine}</optgroup> : mine
      })}
    </select>
  )
}

interface AddProps {
  label: string
  /** False while something else the thing needs is missing. */
  ready?: boolean
  row?: boolean
  autoFocus?: boolean
  onAdd: (name: string) => void
  /** Given where the form stands in the place of the button or dropdown that asked for it: it can then be given up. */
  onCancel?: () => void
  children?: ReactNode
}

/** The one form that makes a named thing: its name, whatever else it needs, and Add. In place of a control it is not a form: it may sit inside one. */
export function AddForm({ label, ready = true, row, autoFocus, onAdd, onCancel, children }: AddProps) {
  const [name, setName] = useState('')
  const blocked = !name.trim() || !ready
  const add = () => {
    if (blocked) return
    if (!onCancel) focusAdded()
    onAdd(name.trim())
    setName('')
  }
  const Tag = onCancel ? 'span' : 'form'
  return (
    <Tag className={onCancel ? 'st-row st-new' : row ? 'st-form st-form-row' : 'st-form'} role={onCancel ? 'group' : undefined} aria-label={label}
      onSubmit={e => { e.preventDefault(); add() }}
      onKeyDown={onCancel && (e => { if (e.key === 'Escape') onCancel(); else if (e.key === 'Enter') { e.preventDefault(); add() } })}>
      {onCancel
        ? <input type="text" autoFocus aria-label={`${label} name`} placeholder={label} value={name} onChange={e => setName(e.target.value)} autoComplete="off" />
        : <label>{label}<input type="text" data-add="" autoFocus={autoFocus} value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>}
      {children}
      <button type={onCancel ? 'button' : 'submit'} className={onCancel ? 'st-quiet' : 'btn btn-secondary btn-sm'} disabled={blocked} onClick={onCancel && add}>Add</button>
      {onCancel && <button type="button" className="st-icon" aria-label="Cancel" onClick={onCancel}>×</button>}
    </Tag>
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
export function NumberInput({ label, value, onCommit, onClear, min, autoFocus }: { label: string; value: number | null; onCommit: (n: number) => void; onClear?: () => void; min?: number; autoFocus?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null)
  const announce = useContext(Announce)
  const take = () => {
    const n = Math.trunc(Number(typed))
    if (typed !== null && !typed.trim() && value !== null) onClear?.()
    if (typed?.trim() && Number.isFinite(n) && min !== undefined && n < min) announce(`${label}: at least ${min}`)
    if (typed?.trim() && Number.isFinite(n) && (min === undefined || n >= min) && n !== value) onCommit(n)
    setTyped(null)
  }
  return (
    <input type="number" className="st-num" aria-label={label} min={min} autoFocus={autoFocus} value={typed ?? (value === null ? '' : String(value))}
      onChange={e => setTyped(e.target.value)} onBlur={take} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); take() } }} />
  )
}
