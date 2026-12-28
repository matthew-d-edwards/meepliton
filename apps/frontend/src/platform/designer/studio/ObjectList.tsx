// The objects of the game as a tree: Game, Player, each kind of piece, each place. Each group has its button to add one.
import { useId, useState, type ReactNode } from 'react'
import { focusSoon } from './focus'
import { AddForm } from './Pick'
import { places } from './model/boards'
import { addKind, addPlace, addStage, keyOf as keyOfRef, objects, startIn, type Def, type ObjRef } from './model/objects'

interface Props { def: Def; selected: ObjRef; onSelect: (ref: ObjRef) => void; commit: (label: string, next: Def) => void; readOnly: boolean }

export function ObjectList({ def, selected, onSelect, commit, readOnly }: Props) {
  const all = objects(def)
  const [adding, setAdding] = useState(false)
  const heading = useId()
  const item = (ref: ObjRef, name: string) => (
    <li key={keyOfRef(ref)}>
      <button type="button" className="st-obj" aria-current={keyOfRef(ref) === keyOfRef(selected) ? 'true' : undefined} onClick={() => onSelect(ref)}>{name || '(no name)'}</button>
    </li>
  )
  const group = (on: 'stage' | 'piece' | 'place', title: string, add: string, make: () => void, form?: ReactNode) => (
    <li>
      <span className="st-group">
        <span id={`${heading}${on}`}>{title}</span>
        {!readOnly && <button type="button" className="st-quiet st-add" aria-expanded={on === 'stage' ? adding : undefined} onClick={make}>+ {add}</button>}
      </span>
      {form}
      <ul aria-labelledby={`${heading}${on}`}>{all.filter(o => o.ref.on === on).map(o => item(o.ref, o.name))}</ul>
    </li>
  )
  const done = (label: string, next: Def) => {
    commit(label, next)
    setAdding(false)
    const added = objects(next).filter(o => !all.some(a => keyOfRef(a.ref) === keyOfRef(o.ref)))[0]
    if (added) onSelect(added.ref)
    focusSoon(() => document.querySelector('.st-head .st-title'))
  }
  /** A piece kind or a place is made at once, under a name to type over; everything about it is chosen on its page. */
  const make = (label: string, base: string, build: (name: string) => Def) => {
    const names = all.map(o => o.name)
    let name = base
    for (let n = 2; names.includes(name); n++) name = `${base} ${n}`
    done(label, build(name))
    focusSoon(() => { const box = document.querySelector<HTMLInputElement>('.st-head input.st-title'); box?.select(); return box })
  }
  const newPiece = () => make('Add piece', 'Piece', name => {
    const next = addKind(def, { name })
    const first = places(def)[0]
    return first ? startIn(next, { kind: next.components.at(-1)!.id, place: first.id }) : next
  })
  return (
    <nav className="st-list" aria-label="Objects">
      <ul>
        {all.filter(o => o.ref.on === 'game' || o.ref.on === 'player').map(o => item(o.ref, o.name))}
        {group('stage', 'Stages', 'Stage', () => setAdding(!adding), adding && <AddForm label="Stage name" autoFocus onAdd={name => done('Add stage', addStage(def, { name }))} />)}
        {group('piece', 'Pieces', 'Piece kind', newPiece)}
        {group('place', 'Places', 'Place', () => make('Add place', 'Place', name => addPlace(def, { name, each: false, sees: 'everyone' })))}
      </ul>
    </nav>
  )
}
