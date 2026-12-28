// The objects of the game as a tree: Game, Player, each kind of piece, each place. Each group has its button to add one.
import { useId } from 'react'
import { places } from './model/boards'
import { Namer } from './Pick'
import { addKind, addPlace, addStage, keyOf as keyOfRef, objects, startIn, type Def, type ObjRef } from './model/objects'

interface Props { def: Def; selected: ObjRef; onSelect: (ref: ObjRef) => void; commit: (label: string, next: Def) => void; readOnly: boolean }

export function ObjectList({ def, selected, onSelect, commit, readOnly }: Props) {
  const all = objects(def)
  const heading = useId()
  const item = (ref: ObjRef, name: string) => (
    <li key={keyOfRef(ref)}>
      <button type="button" className="st-obj" aria-current={keyOfRef(ref) === keyOfRef(selected) ? 'true' : undefined} onClick={() => onSelect(ref)}>{name || '(no name)'}</button>
    </li>
  )
  const made = (label: string, next: Def) => {
    commit(label, next)
    const added = objects(next).find(o => !all.some(a => keyOfRef(a.ref) === keyOfRef(o.ref)))
    if (added) onSelect(added.ref)
  }
  const group = (on: 'stage' | 'piece' | 'place', title: string, add: string, build: (name: string) => Def) => (
    <li>
      <span className="st-group">
        <span id={`${heading}${on}`}>{title}</span>
        {!readOnly && <Namer className="st-quiet st-add" label={`New ${add.toLowerCase()}`} onName={name => made(`Add ${add.toLowerCase()}`, build(name))}>+ {add}</Namer>}
      </span>
      <ul aria-labelledby={`${heading}${on}`}>{all.filter(o => o.ref.on === on).map(o => item(o.ref, o.name))}</ul>
    </li>
  )
  const newPiece = (name: string) => {
    const next = addKind(def, { name }), first = places(def)[0]
    return first ? startIn(next, { kind: next.components.at(-1)!.id, place: first.id }) : next
  }
  return (
    <nav className="st-list" aria-label="Objects">
      <ul>
        {all.filter(o => o.ref.on === 'game' || o.ref.on === 'player').map(o => item(o.ref, o.name))}
        {group('stage', 'Stages', 'Stage', name => addStage(def, { name }))}
        {group('piece', 'Pieces', 'Piece kind', newPiece)}
        {group('place', 'Places', 'Place', name => addPlace(def, { name, each: false, sees: 'everyone' }))}
      </ul>
    </nav>
  )
}
