// The one dropdown every slot uses: a native select. Its options come from `model/reach.ts`. A thing that does not exist
// yet can be made from the end of the list: the name field takes the dropdown's place, and the new thing is chosen.
// The arrow keys (and typing) only look through a closed list: Enter, or leaving the field, takes the choice; Escape drops it.
import type { Shape } from './model/boards'
import { useContext, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { ZoneLayout } from '../../../engine/types'
import { Announce, focusAdded, focusSoon } from './focus'
import { places } from './model/boards'
import { addBoard, addPlace, create, keyOf, objects, type Def, type NewThing, type Sees } from './model/objects'

/** `deep`: reached through something remembered; listed once "more…" is chosen. */
export interface Choice { words: string; group?: string; deep?: boolean }

/** The headings every list of values has, in this order; a heading of another kind comes before them. */
const ORDER = ['The game', 'Players', 'Pieces', 'Places', 'Calculations', 'New']
const rank = (g?: string) => (g === undefined ? -2 : g.startsWith('This ') ? -1 : ORDER.indexOf(g))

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
  const [more, setMore] = useState<string[]>([])
  const back = () => focusSoon(() => select.current)
  if (making?.kind === 'place' && def) {
    return <PlaceForm def={def} label="New place" onCancel={() => { setMaking(null); back() }}
      onAdd={(next, id) => { setMaking(null); back(); making.done(next, id) }} />
  }
  if (making && def) {
    const label = making.words.replace('…', '')
    const sort = type || (making.types?.[0]?.[0] ?? '')
    return (
      <AddForm label={label} onCancel={() => { setMaking(null); back() }}
        onAdd={name => { const made = create(def, making.kind as Exclude<NewThing, 'place'>, name, sort); setMaking(null); back(); making.done(made.def, made.id) }}>
        {making.types && making.types.length > 1 && (
          <select aria-label={`${label} type`} value={sort} onChange={e => setType(e.target.value)}>
            {making.types.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
          </select>
        )}
      </AddForm>
    )
  }
  const all: Choice[] = [...choices, ...news]
  const groups = [...new Set(all.map(c => c.group))].sort((a, b) => rank(a) - rank(b))
  const option = (c: Choice) => <option key={all.indexOf(c)} value={all.indexOf(c)}>{c.words}</option>
  const shut = (c: Choice, g?: string) => !!c.deep && !more.includes(g ?? '') && all.indexOf(c) !== at
  /** "more…" is below every index of a choice. */
  const open = (i: number) => {
    setMore(m => [...m, groups[-2 - i] ?? ''])
    // The list is opened again, where the browser can.
    setTimeout(() => { try { select.current?.showPicker() } catch { /* it stays shut */ } })
  }
  const take = (i: number) => {
    setHeld(null)
    if (i < -1) open(i)
    else if (i >= choices.length) { setType(''); setMaking(news[i - choices.length]!) } else if (i >= 0) onPick(i)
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
      {groups.map((g, n) => {
        const here = all.filter(c => c.group === g)
        const mine = here.filter(c => !shut(c, g)).map(option)
        if (mine.length < here.length) mine.push(<option key="more" value={-2 - n}>more…</option>)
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
  /** What Enter in the name does instead of adding. */
  onEnter?: () => void
}

/** The one form that makes a named thing: its name, whatever else it needs, and Add. In place of a control it is not a form: it may sit inside one. */
export function AddForm({ label, ready = true, row, autoFocus, onAdd, onCancel, onEnter, children }: AddProps) {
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
        : <label>{label}<input type="text" data-add="" autoFocus={autoFocus} value={name} onChange={e => setName(e.target.value)} autoComplete="off"
          onKeyDown={onEnter && (e => { if (e.key === 'Enter') { e.preventDefault(); onEnter() } })} /></label>}
      {children}
      <button type={onCancel ? 'button' : 'submit'} className={onCancel ? 'st-quiet' : 'btn btn-secondary btn-sm'} disabled={blocked} onClick={onCancel && add}>Add</button>
      {onCancel && <button type="button" className="st-icon" aria-label="Cancel" onClick={onCancel}>×</button>}
    </Tag>
  )
}

export const newPlace = (done: New['done']): New => ({ words: 'New place…', kind: 'place', group: 'New', done })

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

export type Made = ZoneLayout | 'board'
const SHAPES: [Shape, string][] = [['square', 'square grid'], ['hex', 'hex grid'], ['ring', 'ring of spaces'], ['map', 'spaces I link myself']]

export const LAYOUTS: [ZoneLayout, string][] = [['pile', 'stacked'], ['row', 'side by side'], ['fan', 'overlapping']]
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
      {radios<Made>('Made of', made, [...LAYOUTS, ...(board ? [['board', 'a board'] as [Made, string]] : [])], onMade)}
      {made !== 'board' && radios('How many', each ? 'each' : 'one', [['one', 'one, shared'], ['each', 'one for each player']], v => onEach(v === 'each'))}
      {made !== 'board' && radios<Sees>('Who sees the pieces', sees, [['everyone', 'everyone'], ['owner', 'only its player', !each], ['nobody', 'nobody']], onSees)}
    </>
  )
}

/**
 * The one form that makes a place or a board: its name, what it is made of, whose it is and who sees it. Where it stands in
 * the place of a dropdown (`onCancel`) it asks nothing of what starts there.
 */
export function PlaceForm({ def, label, onAdd, onCancel }: { def: Def; label: string; onAdd: (next: Def, id: string) => void; onCancel?: () => void }) {
  const [each, setEach] = useState(false)
  const [sees, setSees] = useState<Sees>('everyone')
  const [kind, setKind] = useState('')
  const [picked, setMade] = useState<Made>()
  // Until it is chosen: a player's own place shows all its pieces.
  const made = picked ?? (each ? 'fan' : 'pile')
  const [size, setSize] = useState({ rows: 5, cols: 5, count: 10 })
  const [shape, setShape] = useState<Shape>('square')
  const kinds = objects(def).filter(o => o.ref.on === 'piece')
  const add = (name: string) => {
    const next = made === 'board' ? addBoard(def, { name, shape, ...size }) : addPlace(def, { name, each, sees, layout: made, ...(kind ? { startsWith: kind } : {}) })
    onAdd(next, (made === 'board' ? next.boards! : next.zones).at(-1)!.id)
  }
  return (
    <AddForm label={label} autoFocus onAdd={add} onCancel={onCancel}>
      <PlaceChoices board made={made} each={each} sees={sees} onMade={setMade} onSees={setSees} onEach={is => { setEach(is); if (!is && sees === 'owner') setSees('everyone') }} />
      {made === 'board' ? (
        <>
          <label>Shape
            <select aria-label="Shape" value={shape} onChange={e => setShape(e.target.value as Shape)}>
              {SHAPES.map(([v, words]) => <option key={v} value={v}>{words}</option>)}
            </select>
          </label>
          {(shape === 'square' || shape === 'hex') && (
            <>
              <label>Rows<NumberInput label="Rows" min={1} value={size.rows} onCommit={rows => setSize(s => ({ ...s, rows }))} /></label>
              <label>Columns<NumberInput label="Columns" min={1} value={size.cols} onCommit={cols => setSize(s => ({ ...s, cols }))} /></label>
            </>
          )}
          {shape === 'ring' && <label>Spaces<NumberInput label="Spaces" min={3} value={size.count} onCommit={count => setSize(s => ({ ...s, count }))} /></label>}
        </>
      ) : !onCancel && kinds.length > 0 && (
        <label>Starts with
          <select value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">nothing</option>
            {kinds.map(k => <option key={keyOf(k.ref)} value={'id' in k.ref ? k.ref.id : ''}>{k.name}</option>)}
          </select>
        </label>
      )}
    </AddForm>
  )
}
