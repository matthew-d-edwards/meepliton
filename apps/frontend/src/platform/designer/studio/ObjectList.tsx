// The objects of the game as a tree: Game, Player, each kind of piece, each place. Each group has its button to add one:
// the thing is made at once, with a name to type over on its page.
import { useId, useRef } from 'react'
import { same } from './model/ast'
import { places } from './model/boards'
import { addKind, addPlace, addStage, keyOf as keyOfRef, objects, startIn, withStudio, type Def, type ObjRef } from './model/objects'

/** `naming`: the thing was just made, and its name is to be typed. */
interface Props { def: Def; selected: ObjRef; onSelect: (ref: ObjRef, naming?: boolean) => void; commit: (label: string, next: Def) => void; readOnly: boolean }

export function ObjectList({ def, selected, onSelect, commit, readOnly }: Props) {
  const all = objects(def)
  const heading = useId()
  const item = (ref: ObjRef, name: string) => (
    <li key={keyOfRef(ref)}>
      <button type="button" className="st-obj" aria-current={keyOfRef(ref) === keyOfRef(selected) ? 'true' : undefined} onClick={() => onSelect(ref)}>{name || '(no name)'}</button>
    </li>
  )
  // The last thing made here: pressed again with nothing done to it, the button goes back to its name rather than make another.
  const last = useRef<{ ref: ObjRef; def: Def }>()
  const made = (on: 'stage' | 'piece' | 'place', label: string, base: string, build: (name: string) => Def) => {
    const was = last.current
    if (was && was.ref.on === on && keyOfRef(was.ref) === keyOfRef(selected) && same(withStudio(def, {}), was.def)) return onSelect(was.ref, true)
    let name = base
    for (let n = 2; all.some(o => o.name === name); n++) name = `${base} ${n}`
    const next = build(name)
    commit(label, next)
    const added = objects(next).find(o => !all.some(a => keyOfRef(a.ref) === keyOfRef(o.ref)))!
    last.current = { ref: added.ref, def: withStudio(next, {}) }
    onSelect(added.ref, true)
  }
  const group = (on: 'stage' | 'piece' | 'place', title: string, add: string, base: string, build: (name: string) => Def) => (
    <li>
      <span className="st-group">
        <span id={`${heading}${on}`}>{title}</span>
        {!readOnly && <button type="button" className="st-quiet st-add" onClick={() => made(on, `Add ${add.toLowerCase()}`, base, build)}>+ {add}</button>}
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
        {group('stage', 'Stages', 'Stage', 'Stage', name => addStage(def, { name }))}
        {group('piece', 'Pieces', 'Piece kind', 'Piece', newPiece)}
        {group('place', 'Places', 'Place', 'Place', name => addPlace(def, { name, each: false, sees: 'everyone' }))}
      </ul>
    </nav>
  )
}
