// The objects of the game as a tree: Game, Player, each kind of piece, each place. Each group has its button to add one.
import { useId, useRef } from 'react'
import { focusSoon } from './focus'
import { places } from './model/boards'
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
  const group = (on: 'stage' | 'piece' | 'place', title: string, add: string, onAdd: () => void) => (
    <li>
      <span className="st-group">
        <span id={`${heading}${on}`}>{title}</span>
        {!readOnly && <button type="button" className="st-quiet st-add" onClick={onAdd}>+ {add}</button>}
      </span>
      <ul aria-labelledby={`${heading}${on}`}>{all.filter(o => o.ref.on === on).map(o => item(o.ref, o.name))}</ul>
    </li>
  )
  /** A thing is made at once, under a name to type over; everything about it is chosen on its page. */
  // Pressed again while the last one made is still untouched, it is that one again, not a second.
  const fresh = useRef<{ label: string; ref: ObjRef; as: string }>()
  const make = (label: string, base: string, build: (name: string) => Def) => {
    const select = (ref: ObjRef) => {
      onSelect(ref)
      focusSoon(() => { const box = document.querySelector<HTMLInputElement>('.st-head input.st-title'); box?.select(); return box })
    }
    if (fresh.current?.label === label && fresh.current.as === JSON.stringify(def)) return select(fresh.current.ref)
    const names = all.map(o => o.name)
    let name = base
    for (let n = 2; names.includes(name); n++) name = `${base} ${n}`
    const next = build(name)
    commit(label, next)
    const added = objects(next).find(o => !all.some(a => keyOfRef(a.ref) === keyOfRef(o.ref)))
    if (!added) return
    fresh.current = { label, ref: added.ref, as: JSON.stringify(next) }
    select(added.ref)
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
        {group('stage', 'Stages', 'Stage', () => make('Add stage', 'Stage', name => addStage(def, { name })))}
        {group('piece', 'Pieces', 'Piece kind', newPiece)}
        {group('place', 'Places', 'Place', () => make('Add place', 'Place', name => addPlace(def, { name, each: false, sees: 'everyone' })))}
      </ul>
    </nav>
  )
}
