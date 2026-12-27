// The one dropdown every slot uses: a native select. Its options come from `model/reach.ts`. A thing that does not exist
// yet can be made from the end of the list: the name field takes the dropdown's place, and the new thing is chosen.
// The arrow keys (and typing) only look through a closed list: Enter, or leaving the field, takes the choice; Escape drops it.
import { HeldSelect } from '../HeldSelect'
import { useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Announce, focusAdded, focusSoon } from './focus'
import { places } from './model/boards'
import { addPlace, create, isShape, kindName, setMiddle, type Def, type Made, type NewThing, type Sees } from './model/objects'

/** `deep`: reached through something remembered; listed once "more…" is chosen. */
export interface Choice { words: string; group?: string; deep?: boolean }

/** The headings every list of values has, in this order; a heading of another kind comes before them. */
const ORDER = ['The game', 'Players', 'Pieces', 'Places', 'The bottom of', 'Calculations', 'New']
const rank = (g: string) => (!g ? -2 : g === 'You chose' ? -3 : g.startsWith('This ') ? -1 : ORDER.indexOf(g))

/** What an empty list is waiting for. */
const NONE: Record<string, string> = { Place: 'add a place first', 'Where it goes': 'add a place first', 'What moves': 'add a piece kind first', Each: 'add a piece kind or place first' }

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
  if (!choices.length && news[0]?.kind === 'place') {
    return <button type="button" className="st-quiet st-add" data-add="" aria-label={`${label}: ${news[0].words}`} onClick={() => setMaking(news[0]!)}>+ {news[0].words.replace('…', '')}</button>
  }
  const all: Choice[] = [...choices, ...news]
  // Named '', not undefined: a sort leaves what is undefined at the end, and what has no heading comes first.
  const groups = [...new Set(all.map(c => c.group ?? ''))].sort((a, b) => rank(a) - rank(b))
  const option = (c: Choice) => <option key={all.indexOf(c)} value={all.indexOf(c)}>{c.words}</option>
  const shut = (c: Choice, g: string) => !!c.deep && !more.includes(g) && all.indexOf(c) !== at
  /** "more…" is below every index of a choice. */
  const open = (i: number) => {
    setMore(m => [...m, groups[-2 - i]!])
    // The list is opened again, where the browser can.
    setTimeout(() => { try { select.current?.showPicker() } catch { /* it stays shut */ } })
  }
  const take = (i: number) => {
    if (i < -1) open(i)
    else if (i >= choices.length) { setType(''); setMaking(news[i - choices.length]!) } else if (i >= 0) onPick(i)
  }
  return (
    <HeldSelect ref={select} data-add={add ? '' : undefined} data-missing={!add && at < 0 && !shown ? '' : undefined} className={add ? 'st-slot st-slot-add' : 'st-slot'} aria-label={label} value={String(at < 0 ? -1 : at)}
      onPick={v => take(Number(v))} keeps={v => Number(v) >= 0 && Number(v) < choices.length}>
      {at < 0 && <option value={-1} disabled>{shown ?? label}</option>}
      {!all.length && <option value={-2} disabled>{NONE[label] ?? 'nothing to choose yet'}</option>}
      {groups.map((g, n) => {
        const here = all.filter(c => (c.group ?? '') === g)
        const mine = here.filter(c => !shut(c, g)).map(option)
        if (mine.length < here.length) mine.push(<option key="more" value={-2 - n}>more…</option>)
        return g ? <optgroup key={g} label={g}>{mine}</optgroup> : mine
      })}
    </HeldSelect>
  )
}

interface AddProps {
  label: string
  /** False while something else the thing needs is missing. */
  ready?: boolean
  row?: boolean
  autoFocus?: boolean
  /** The name as it is, when it is being changed. */
  initial?: string
  onAdd: (name: string) => void
  /** Given where the form stands in the place of the button or dropdown that asked for it: it can then be given up. */
  onCancel?: () => void
  children?: ReactNode
}

/** The options of a plain dropdown, from its values and their words. */
export const optionsOf = (all: readonly (readonly [value: string | number, words: string])[]) => all.map(([value, words]) => <option key={value} value={value}>{words}</option>)

/** A button that turns into the name field; Enter takes it and Esc gives it up. */
export function Namer({ label, initial, onName, ...button }: { label: string; initial?: string; onName: (name: string) => void } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const [naming, setNaming] = useState(false)
  const own = useRef<HTMLButtonElement>(null)
  const close = () => { setNaming(false); focusSoon(() => own.current) }
  if (!naming) return <button type="button" ref={own} {...button} onClick={() => setNaming(true)} />
  return <AddForm label={label} initial={initial} onCancel={close} onAdd={name => { onName(name); close() }} />
}

/** The one form that makes a named thing: its name, whatever else it needs, and Add. In place of a control it is not a form: it may sit inside one. */
export function AddForm({ label, ready = true, row, autoFocus, initial, onAdd, onCancel, children }: AddProps) {
  const [name, setName] = useState(initial ?? '')
  const blocked = !name.trim() || !ready
  // Typed and not added is nowhere yet: leaving the page asks first.
  const unadded = name.trim() !== (initial ?? '')
  useEffect(() => {
    if (!unadded) return undefined
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unadded])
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
        ? <input type="text" autoFocus aria-label={`${label} name`} placeholder={`${label.replace(/ name$/, '')} name`} value={name} onChange={e => setName(e.target.value)} autoComplete="off" />
        : <label>{label}<input type="text" data-add="" autoFocus={autoFocus} placeholder={label} value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>}
      {children}
      <button type={onCancel ? 'button' : 'submit'} className={onCancel ? 'st-quiet' : 'btn btn-secondary btn-sm'} disabled={blocked} onClick={onCancel && add}>{initial !== undefined ? 'Save' : onCancel ? label.replace(/^New /, 'Add ').replace(/ name$/, '') : 'Add'}</button>
      {onCancel && <button type="button" className="st-icon" aria-label="Cancel" onClick={onCancel}>×</button>}
    </Tag>
  )
}

/** A dropdown of places, ending with "New place…". */
export function PlacePick({ def, label, value, shown = 'choose a place', onPick }: { def: Def; label: string; value: string; shown?: string; onPick: (place: string, def: Def) => void }) {
  return (
    <Pick label={label} def={def} choices={places(def).map(z => ({ words: z.name }))} at={places(def).findIndex(z => z.id === value)}
      shown={shown} onPick={i => onPick(places(def)[i]!.id, def)} news={[{ words: 'New place…', kind: 'place', group: 'New', done: (next, id) => onPick(id, next) }]} />
  )
}

/** A typed whole number, taken a moment after the typing stops, on Enter or on leaving the field. */
export function NumberInput({ label, value, onCommit, onClear, min, autoFocus }: { label: string; value: number | null; onCommit: (n: number) => void; onClear?: () => void; min?: number; autoFocus?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null)
  const announce = useContext(Announce)
  const n = Math.trunc(Number(typed))
  const whole = !!typed?.trim() && Number.isFinite(n)
  const apply = () => { if (whole && (min === undefined || n >= min) && n !== value) onCommit(n) }
  const soon = useRef(apply)
  soon.current = apply
  useEffect(() => {
    const t = setTimeout(() => soon.current(), 400)
    return () => clearTimeout(t)
  }, [typed])
  const take = () => {
    if (typed !== null && !typed.trim() && value !== null) onClear?.()
    if (whole && min !== undefined && n < min) announce(`${label}: at least ${min}`)
    apply()
    setTyped(null)
  }
  return (
    <input type="number" className="st-num" aria-label={label} min={min} autoFocus={autoFocus} value={typed ?? (value === null ? '' : String(value))}
      onChange={e => setTyped(e.target.value)} onBlur={take} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); take() } }} />
  )
}

/** `+`: a grid that grows where pieces are put. */
type Layout = Made | 'square+' | 'hex+'
const LAYOUTS: [Layout, string][] = [['pile', 'stacked, no spaces'], ['row', 'side by side, no spaces'], ['fan', 'overlapping, no spaces'],
  ['square', 'square grid of spaces'], ['square+', 'square grid that grows'], ['hex', 'hex grid of spaces'], ['hex+', 'hex grid that grows'], ['ring', 'ring of spaces'], ['map', 'spaces I link myself']]
interface ChoicesProps { eachWords?: string; made: Made; grows?: boolean; each: boolean; sees: Sees; onMade: (made: Made, grows: boolean) => void; onEach: (each: boolean) => void; onSees: (sees: Sees) => void }

/** How a place is laid out, whose it is and who sees it: three choices made apart, every option in view. */
export function PlaceChoices({ eachWords = 'one for each player', made, grows, each, sees, onMade, onEach, onSees }: ChoicesProps) {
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
      {/* Asked first: a new player's place starts out overlapping, so this is settled before how it is laid out is read. */}
      {radios('How many', each ? 'each' : 'one', [['one', 'one, shared'], ['each', eachWords]], v => onEach(v === 'each'))}
      {radios<Layout>('Laid out', grows ? `${made as 'square' | 'hex'}+` : made, LAYOUTS, v => onMade(v.replace('+', '') as Made, v.endsWith('+')))}
      {radios<Sees>('Who sees the pieces', sees, [['everyone', 'everyone'], ['owner', 'only its player', !each], ['nobody', 'nobody']], onSees)}
    </>
  )
}

/**
 * The one form that makes a place: its name, how it is laid out, whose it is and who sees it. Where it stands in the place
 * of a dropdown (`onCancel`) it asks nothing of what starts there.
 */
export function PlaceForm({ def, label, onAdd, onCancel }: { def: Def; label: string; onAdd: (next: Def, id: string) => void; onCancel?: () => void }) {
  const [each, setEach] = useState(false)
  const [sees, setSees] = useState<Sees>('everyone')
  const [kind, setKind] = useState('')
  const [picked, setMade] = useState<Made>()
  // Until it is chosen: a player's own place shows all its pieces.
  const made = picked ?? (each ? 'fan' : 'pile')
  const [size, setSize] = useState({ rows: 5, cols: 5, count: 10 })
  const [grows, setGrows] = useState(false)
  const grid = made === 'square' || made === 'hex'
  const add = (name: string) => {
    const next = addPlace(def, { name, each, sees, layout: made, ...size, ...(grows ? { grows, rows: 1, cols: 1 } : {}), ...(kind && !isShape(made) ? { startsWith: kind } : {}) })
    const id = (isShape(made) ? next.boards! : next.zones).at(-1)!.id
    onAdd(kind && grows ? setMiddle(next, { board: id, kind }) : next, id)
  }
  return (
    <AddForm label={label} autoFocus onAdd={add} onCancel={onCancel}>
      {/* A choice not yet made follows "how many": said where the eye is. */}
      <PlaceChoices eachWords={picked ? undefined : 'one for each player, overlapping'} made={made} grows={grows} each={each} sees={sees} onMade={(m, g) => { setMade(m); setGrows(g) }} onSees={setSees} onEach={is => { setEach(is); if (!is && sees === 'owner') setSees('everyone') }} />
      {grid && !grows && (
        <>
          <label>Rows<NumberInput label="Rows" min={1} value={size.rows} onCommit={rows => setSize(s => ({ ...s, rows }))} /></label>
          <label>Columns<NumberInput label="Columns" min={1} value={size.cols} onCommit={cols => setSize(s => ({ ...s, cols }))} /></label>
        </>
      )}
      {grows && <MiddlePick def={def} value={kind} onPick={setKind} />}
      {made === 'ring' && <label>Spaces<NumberInput label="Spaces" min={3} value={size.count} onCommit={count => setSize(s => ({ ...s, count }))} /></label>}
      {!isShape(made) && !onCancel && def.components.length > 0 && (
        <label>Starts with
          <select value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">nothing</option>
            {def.components.map(c => <option key={c.id} value={c.id}>{kindName(def, c.id)}</option>)}
          </select>
        </label>
      )}
    </AddForm>
  )
}

/** The one piece a growing board begins with. */
export function MiddlePick({ def, value, onPick }: { def: Def; value: string; onPick: (kind: string) => void }) {
  if (!def.components.length) return null
  return (
    <span className="st-row st-word">starts with one
      <select aria-label="Starts in the middle" value={value} onChange={e => onPick(e.target.value)}>
        <option value="">— nothing</option>
        {def.components.map(c => <option key={c.id} value={c.id}>{kindName(def, c.id)}</option>)}
      </select>
      in the middle
    </span>
  )
}
