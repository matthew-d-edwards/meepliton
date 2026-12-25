// The objects of the game as a tree: Game, Player, each kind of piece, each place. Each group has its button to add one.
import { useId, useState, type ReactNode } from 'react'
import { focusSoon } from './focus'
import { AddForm, PlaceForm } from './Pick'
import { addKind, addStage, keyOf as keyOfRef, objects, type Def, type ObjRef } from './model/objects'

interface Props { def: Def; selected: ObjRef; onSelect: (ref: ObjRef) => void; commit: (label: string, next: Def) => void; readOnly: boolean }

export function ObjectList({ def, selected, onSelect, commit, readOnly }: Props) {
  const all = objects(def)
  const [adding, setAdding] = useState<'stage' | 'piece' | 'place' | null>(null)
  const heading = useId()
  const item = (ref: ObjRef, name: string) => (
    <li key={keyOfRef(ref)}>
      <button type="button" className="st-obj" aria-current={keyOfRef(ref) === keyOfRef(selected) ? 'true' : undefined} onClick={() => onSelect(ref)}>{name || '(no name)'}</button>
    </li>
  )
  const group = (on: 'stage' | 'piece' | 'place', title: string, add: string, form: ReactNode) => (
    <li>
      <span className="st-group">
        <span id={`${heading}${on}`}>{title}</span>
        {!readOnly && <button type="button" className="st-quiet st-add" aria-expanded={adding === on} onClick={() => setAdding(adding === on ? null : on)}>+ {add}</button>}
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
  return (
    <nav className="st-list" aria-label="Objects">
      <ul>
        {all.filter(o => o.ref.on === 'game' || o.ref.on === 'player').map(o => item(o.ref, o.name))}
        {group('stage', 'Stages', 'Stage', <AddForm label="Stage name" autoFocus onAdd={name => done('Add stage', addStage(def, { name }))} />)}
        {group('piece', 'Pieces', 'Piece kind', <AddForm label="Piece kind name" autoFocus onAdd={name => done('Add piece', addKind(def, { name }))} />)}
        {group('place', 'Places', 'Place', <PlaceForm def={def} label="Place name" onAdd={next => done('Add place', next)} />)}
      </ul>
    </nav>
  )
}
