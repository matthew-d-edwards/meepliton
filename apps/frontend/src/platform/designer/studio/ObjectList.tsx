// The objects of the game as a tree: Game, Player, each kind of piece, each place. Each group has its button to add one.
import { useId, useState, type ReactNode } from 'react'
import type { ZoneLayout } from '../../../engine/types'
import { focusSoon } from './focus'
import { AddForm, NumberInput } from './Pick'
import { addBoard, addKind, addPlace, keyOf as keyOfRef, objects, type Def, type ObjRef, type Sees } from './model/objects'

interface Props { def: Def; selected: ObjRef; onSelect: (ref: ObjRef) => void; commit: (label: string, next: Def) => void; readOnly: boolean }

export function ObjectList({ def, selected, onSelect, commit, readOnly }: Props) {
  const all = objects(def)
  const [adding, setAdding] = useState<'piece' | 'place' | null>(null)
  const heading = useId()
  const item = (ref: ObjRef, name: string) => (
    <li key={keyOfRef(ref)}>
      <button type="button" className="st-obj" aria-current={keyOfRef(ref) === keyOfRef(selected) ? 'true' : undefined} onClick={() => onSelect(ref)}>{name || '(no name)'}</button>
    </li>
  )
  const group = (on: 'piece' | 'place', title: string, add: string, form: ReactNode) => (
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
        {group('piece', 'Pieces', 'Piece kind', <AddForm label="Name" autoFocus onAdd={name => done('Add piece', addKind(def, { name }))} />)}
        {group('place', 'Places', 'Place', <PlaceForm def={def} onAdd={p => done('Add place', p.board ? addBoard(def, { name: p.name, ...p.board }) : addPlace(def, p))} />)}
      </ul>
    </nav>
  )
}

export type Made = ZoneLayout | 'board'
interface ChoicesProps { made: Made; each: boolean; sees: Sees; onMade: (made: Made) => void; onEach: (each: boolean) => void; onSees: (sees: Sees) => void; board?: boolean }

/** What a place is made of, whose it is and who sees it, every option in view. `board`: it may be made of squares. */
export function PlaceChoices({ made, each, sees, onMade, onEach, onSees, board }: ChoicesProps) {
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
      {radios<Made>('Made of', made, [['pile', 'a pile'], ['row', 'a row'], ['fan', 'a fan'], ...(board ? [['board', 'a board of squares'] as [Made, string]] : [])], onMade)}
      {made !== 'board' && radios('How many', each ? 'each' : 'one', [['one', 'one, shared'], ['each', 'one for each player']], v => onEach(v === 'each'))}
      {made !== 'board' && radios<Sees>('Who sees the pieces', sees, [['everyone', 'everyone'], ['owner', 'only its player', !each], ['nobody', 'nobody']], onSees)}
    </>
  )
}

export interface NewPlace { name: string; each: boolean; sees: Sees; layout?: ZoneLayout; startsWith?: string; board?: { rows: number; cols: number } }

function PlaceForm({ def, onAdd }: { def: Def; onAdd: (p: NewPlace) => void }) {
  const [each, setEach] = useState(false)
  const [sees, setSees] = useState<Sees>('everyone')
  const [kind, setKind] = useState('')
  const [made, setMade] = useState<Made>('pile')
  const [size, setSize] = useState({ rows: 5, cols: 5 })
  const kinds = objects(def).filter(o => o.ref.on === 'piece')
  return (
    <AddForm label="Name" autoFocus onAdd={name => onAdd(made === 'board' ? { name, each: false, sees: 'everyone', board: size } : { name, each, sees, layout: made, ...(kind ? { startsWith: kind } : {}) })}>
      <PlaceChoices board made={made} each={each} sees={sees} onMade={setMade} onSees={setSees} onEach={is => { setEach(is); if (!is && sees === 'owner') setSees('everyone') }} />
      {made === 'board' ? (
        <>
          <label>Rows<NumberInput label="Rows" min={1} value={size.rows} onCommit={rows => setSize(s => ({ ...s, rows }))} /></label>
          <label>Columns<NumberInput label="Columns" min={1} value={size.cols} onCommit={cols => setSize(s => ({ ...s, cols }))} /></label>
        </>
      ) : (
        <>
          {kinds.length > 0 && (
            <label>Starts with
              <select value={kind} onChange={e => setKind(e.target.value)}>
                <option value="">nothing</option>
                {kinds.map(k => <option key={keyOfRef(k.ref)} value={'id' in k.ref ? k.ref.id : ''}>{k.name}</option>)}
              </select>
            </label>
          )}
        </>
      )}
    </AddForm>
  )
}
