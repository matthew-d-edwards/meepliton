// The objects of the game as a tree: Game, Player, each kind of piece, each place. "+" adds a kind or a place.
import { useId, useState, type ReactNode } from 'react'
import { addKind, addPlace, objects, type Def, type ObjRef, type Sees } from './model/objects'

export const keyOfRef = (r: ObjRef): string => ('id' in r ? `${r.on}:${r.id}` : r.on)

interface Props { def: Def; selected: ObjRef; onSelect: (ref: ObjRef) => void; commit: (label: string, next: Def) => void; readOnly: boolean }

export function ObjectList({ def, selected, onSelect, commit, readOnly }: Props) {
  const all = objects(def)
  const [adding, setAdding] = useState<'piece' | 'place' | null>(null)
  const item = (ref: ObjRef, name: string) => (
    <li key={keyOfRef(ref)}>
      <button type="button" className="st-obj" aria-current={keyOfRef(ref) === keyOfRef(selected) ? 'true' : undefined} onClick={() => onSelect(ref)}>{name || '(no name)'}</button>
    </li>
  )
  const group = (on: 'piece' | 'place', title: string, add: string, form: ReactNode) => (
    <li>
      <span className="st-group">
        <span>{title}</span>
        {!readOnly && <button type="button" className="st-icon" aria-label={add} aria-expanded={adding === on} onClick={() => setAdding(adding === on ? null : on)}>+</button>}
      </span>
      {adding === on && form}
      <ul>{all.filter(o => o.ref.on === on).map(o => item(o.ref, o.name))}</ul>
    </li>
  )
  const done = (label: string, next: Def) => {
    commit(label, next)
    setAdding(null)
    const added = objects(next).filter(o => !all.some(a => keyOfRef(a.ref) === keyOfRef(o.ref)))[0]
    if (added) onSelect(added.ref)
  }
  return (
    <nav className="st-list" aria-label="Objects">
      <ul>
        {all.filter(o => o.ref.on === 'game' || o.ref.on === 'player').map(o => item(o.ref, o.name))}
        {group('piece', 'Pieces', 'Add a kind of piece', <KindForm onAdd={name => done('Add piece', addKind(def, { name }))} />)}
        {group('place', 'Places', 'Add a place', <PlaceForm def={def} onAdd={p => done('Add place', addPlace(def, p))} />)}
      </ul>
    </nav>
  )
}

function KindForm({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState('')
  return (
    <form className="st-form" onSubmit={e => { e.preventDefault(); if (name.trim()) onAdd(name.trim()) }}>
      <label>Name<input type="text" autoFocus value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>
      <button type="submit" className="btn btn-primary btn-sm" disabled={!name.trim()}>Add</button>
    </form>
  )
}

interface ChoicesProps { each: boolean; sees: Sees; onEach: (each: boolean) => void; onSees: (sees: Sees) => void }

/** Whose a place is and who sees it, every option in view. */
export function PlaceChoices({ each, sees, onEach, onSees }: ChoicesProps) {
  const id = useId()
  function radios<V extends string>(legend: string, value: V, options: [V, string, boolean?][], pick: (v: V) => void) {
    return (
      <fieldset className="st-values">
        <legend>{legend}</legend>
        {options.map(([v, words, off]) => (
          <label key={v}><input type="radio" name={`${id}${legend}`} checked={value === v} disabled={off} onChange={() => pick(v)} />{words}</label>
        ))}
      </fieldset>
    )
  }
  return (
    <>
      {radios('How many', each ? 'each' : 'one', [['one', 'one, shared'], ['each', 'one for each player']], v => onEach(v === 'each'))}
      {radios<Sees>('Who sees the pieces', sees, [['everyone', 'everyone'], ['owner', 'only its player', !each], ['nobody', 'nobody']], onSees)}
    </>
  )
}

export interface NewPlace { name: string; each: boolean; sees: Sees; startsWith?: string }

function PlaceForm({ def, onAdd }: { def: Def; onAdd: (p: NewPlace) => void }) {
  const [name, setName] = useState('')
  const [each, setEach] = useState(false)
  const [sees, setSees] = useState<Sees>('everyone')
  const [kind, setKind] = useState('')
  const kinds = objects(def).filter(o => o.ref.on === 'piece')
  return (
    <form className="st-form" onSubmit={e => {
      e.preventDefault()
      if (name.trim()) onAdd({ name: name.trim(), each, sees, ...(kind ? { startsWith: kind } : {}) })
    }}>
      <label>Name<input type="text" autoFocus value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>
      <PlaceChoices each={each} sees={sees} onSees={setSees} onEach={is => { setEach(is); if (!is && sees === 'owner') setSees('everyone') }} />
      {kinds.length > 0 && (
        <label>Starts with
          <select value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">nothing</option>
            {kinds.map(k => <option key={keyOfRef(k.ref)} value={'id' in k.ref ? k.ref.id : ''}>{k.name}</option>)}
          </select>
        </label>
      )}
      <button type="submit" className="btn btn-primary btn-sm" disabled={!name.trim()}>Add</button>
    </form>
  )
}
