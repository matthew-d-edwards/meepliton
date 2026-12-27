// The objects of the game as a tree: Game, Player, each kind of piece, each place. Each group has its button to add one.
import { useId, useState, type ReactNode } from 'react'
import { focusSoon } from './focus'
import { AddForm, NumberInput, OWN_PLACE, PlacePick } from './Pick'
import { places, startPlace } from './model/boards'
import { addKind, addPlace, addStage, keyOf as keyOfRef, kindName, objects, setCount, startIn, startInOwn, type Def, type ObjRef } from './model/objects'

interface Props { def: Def; selected: ObjRef; onSelect: (ref: ObjRef) => void; commit: (label: string, next: Def) => void; readOnly: boolean }

export function ObjectList({ def, selected, onSelect, commit, readOnly }: Props) {
  const all = objects(def)
  const [adding, setAdding] = useState<'stage' | 'piece' | null>(null)
  const heading = useId()
  // A new kind of piece says where it starts.
  const [starts, setStarts] = useState('')
  // A second kind kept with the first is often one kind that differs in a property.
  const [count, setNumber] = useState(1)
  const there = starts ? def.components.filter(c => startPlace(c) === starts) : []
  const item = (ref: ObjRef, name: string) => (
    <li key={keyOfRef(ref)}>
      <button type="button" className="st-obj" aria-current={keyOfRef(ref) === keyOfRef(selected) ? 'true' : undefined} onClick={() => onSelect(ref)}>{name || '(no name)'}</button>
    </li>
  )
  const group = (on: 'stage' | 'piece' | 'place', title: string, add: string, form: ReactNode, make?: () => void) => (
    <li>
      <span className="st-group">
        <span id={`${heading}${on}`}>{title}</span>
        {!readOnly && <button type="button" className="st-quiet st-add" aria-expanded={make ? undefined : adding === on} onClick={make ?? (() => on !== 'place' && setAdding(adding === on ? null : on))}>+ {add}</button>}
      </span>
      {adding === on && form}
      <ul aria-labelledby={`${heading}${on}`}>{all.filter(o => o.ref.on === on).map(o => item(o.ref, o.name))}</ul>
    </li>
  )
  const done = (label: string, next: Def) => {
    commit(label, next)
    setAdding(null)
    const added = objects(next).filter(o => !all.some(a => keyOfRef(a.ref) === keyOfRef(o.ref)))[0]
    if (added) onSelect(added.ref)
    focusSoon(() => document.querySelector('.st-head .st-title'))
  }
  /** A place is made at once, under a name to type over; everything about it is chosen on its page. */
  const newPlace = () => {
    const names = places(def).map(z => z.name)
    let name = 'Place'
    for (let n = 2; names.includes(name); n++) name = `Place ${n}`
    done('Add place', addPlace(def, { name, each: false, sees: 'everyone' }))
    focusSoon(() => { const box = document.querySelector<HTMLInputElement>('.st-head input.st-title'); box?.select(); return box })
  }
  return (
    <nav className="st-list" aria-label="Objects">
      <ul>
        {all.filter(o => o.ref.on === 'game' || o.ref.on === 'player').map(o => item(o.ref, o.name))}
        {group('stage', 'Stages', 'Stage', <AddForm label="Stage name" autoFocus onAdd={name => done('Add stage', addStage(def, { name }))} />)}
        {group('piece', 'Pieces', 'Piece kind', (
          <AddForm label="Piece kind name" autoFocus ready={starts === OWN_PLACE || places(def).some(z => z.id === starts)} onAdd={name => {
            const next = addKind(def, { name })
            const kind = next.components.at(-1)!.id
            const counted = count === 1 ? next : setCount(next, kind, count)
            done('Add piece', starts === OWN_PLACE ? startInOwn(counted, kind) : startIn(counted, { kind, place: starts }))
            setNumber(1)
          }}>
            <label>Starts in<PlacePick def={def} label="Starts in" value={starts} own onPick={setStarts} /></label>
            <label>How many<NumberInput label="How many" min={1} value={count} onCommit={setNumber} />{(starts === OWN_PLACE || places(def).find(z => z.id === starts)?.each) && 'each'}</label>
            {there.map(c => (
              <button key={c.id} type="button" className="st-link" onClick={() => { setAdding(null); setStarts(''); onSelect({ on: 'piece', id: c.id }) }}>or add a property to {kindName(def, c.id)}</button>
            ))}
          </AddForm>
        ))}
        {group('place', 'Places', 'Place', null, newPlace)}
      </ul>
    </nav>
  )
}
