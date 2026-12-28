// The one dropdown every slot uses: a native select. Its options come from `model/reach.ts`. A thing that does not exist
// yet can be made from the end of the list: the name field takes the dropdown's place, and the new thing is chosen.
// The arrow keys (and typing) only look through a closed list: Enter, or leaving the field, takes the choice; Escape drops it.
import { HeldSelect } from '../HeldSelect'
import { useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Announce, focusAdded, focusSoon } from './focus'
import { places } from './model/boards'
import { wants } from './model/reach'
import { create, kindName, type Def, type Made, type NewThing, type Sees } from './model/objects'

/** `deep`: reached through something remembered; listed once "more…" is chosen. */
export interface Choice { words: string; group?: string; deep?: boolean }

/** The headings every list of values has, in this order; a heading of another kind comes before them. */
const ORDER = ['The game', 'Players', 'Pieces', 'Places', 'The bottom of', 'Calculations', 'New']
const rank = (g: string) => (!g ? -2 : g === 'You chose' ? -3 : g.startsWith('This ') ? -1 : ORDER.indexOf(g))

/** What an empty list is waiting for. */
const NONE: Record<string, string> = { Place: 'add a place first', From: 'add a place first', 'Where it goes': 'add a place first', 'What moves': 'add a piece kind first', Each: 'add a piece kind or place first', Property: 'add a number property first' }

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
  if (making && def) {
    const label = making.words.replace('…', '')
    const sort = type || (making.types?.[0]?.[0] ?? '')
    return (
      <AddForm label={label} onCancel={() => { setMaking(null); back() }}
        onAdd={name => { const made = create(def, making.kind, name, sort); setMaking(null); back(); making.done(made.def, made.id) }}>
        {making.types && making.types.length > 1 && (
          <select aria-label={`${label} type`} value={sort} onChange={e => setType(e.target.value)}>
            {making.types.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
          </select>
        )}
      </AddForm>
    )
  }
  const all: Choice[] = [...choices, ...news]
  const empty = !shown || shown === '…' || shown === 'choose…'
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
    <HeldSelect ref={select} data-add={add ? '' : undefined} data-missing={!add && at < 0 && empty ? '' : undefined} className={add ? 'st-slot st-slot-add' : 'st-slot'} aria-label={label} value={String(at < 0 ? -1 : at)}
      onPick={v => take(Number(v))} keeps={v => Number(v) >= 0 && Number(v) < choices.length}>
      {at < 0 && <option value={-1} disabled>{add ? shown ?? label : empty ? `${wants(label)}…` : shown}</option>}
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
  onEmpty?: () => void
  children?: ReactNode
}

/** Window events, heard while this is on screen and first: so ahead of the editor's last save, which listens without capture. */
function useHeard(heard: Record<string, (e: Event) => void>) {
  const now = useRef(heard); now.current = heard
  useEffect(() => {
    const run = (e: Event) => now.current[e.type]!(e)
    const types = Object.keys(now.current)
    types.forEach(type => window.addEventListener(type, run, true))
    return () => types.forEach(type => window.removeEventListener(type, run, true))
  }, [])
}

/** The options of a plain dropdown, from its values and their words. */
export const optionsOf = (all: readonly (readonly [value: string | number, words: string])[]) => all.map(([value, words]) => <option key={value} value={value}>{words}</option>)

/** A button that turns into the name field; Enter takes it and Esc gives it up. */
export function Namer({ label, initial, onName, ...button }: { label: string; initial?: string; onName: (name: string) => void } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const [naming, setNaming] = useState(false)
  const own = useRef<HTMLButtonElement>(null)
  const close = () => { setNaming(false); focusSoon(() => (document.activeElement === document.body ? own.current : null)) } // not from where the player went
  if (!naming) return <button type="button" ref={own} {...button} onClick={() => setNaming(true)} />
  return <AddForm label={label} initial={initial} onCancel={close} onAdd={name => { onName(name); close() }} />
}

/** The one form that makes a named thing: its name, whatever else it needs, and Add. In place of a control it is not a form: it may sit inside one. */
export function AddForm({ label, ready = true, row, autoFocus, initial, onAdd, onCancel, onEmpty = onCancel, children }: AddProps) {
  const [name, setName] = useState(initial ?? '')
  const blocked = !name.trim() || !ready
  const [why, setWhy] = useState('') // why it could not be added, said beside the box
  // The name as it stands now: taken once, whichever way the box is left.
  const held = useRef(name); held.current = name
  const add = (focus = true) => {
    const text = held.current.trim()
    if (!text || !ready) return
    if (focus && !onCancel) focusAdded()
    held.current = ''
    try { onAdd(text) } catch (e) { held.current = name; setWhy(`Not added: ${(e as Error).message}`); return }
    setWhy(''); setName('')
  }
  const latest = useRef(add); latest.current = add
  const cancel = () => { held.current = ''; onCancel!() }
  // Leaving the box, or the page, adds what was typed; what still lacks something makes leaving the page ask first.
  // A held pointer is let go before the box's own leaving is acted on, so nothing moves from under it. A name still held after leaving was not added.
  const down = useRef(false)
  const leave = (e: Event) => { flushSync(() => add(false)); if (held.current.trim()) e.preventDefault() }
  useHeard({ pointerdown: () => { down.current = true }, pointerup: () => { down.current = false }, pagehide: leave, beforeunload: leave })
  const left = () => (!held.current.trim() || held.current.trim() === initial ? onEmpty?.() : latest.current(false))
  const Tag = onCancel ? 'span' : 'form'
  return (
    <Tag className={onCancel ? 'st-row st-new' : row ? 'st-form st-form-row' : 'st-form'} role={onCancel ? 'group' : undefined} aria-label={label} tabIndex={-1}
      onSubmit={e => { e.preventDefault(); add() }}
      onBlur={e => {
        // Not when focus stays inside, nor when it is the window that loses it.
        if (e.currentTarget.contains(e.relatedTarget) || e.target === document.activeElement) return
        if (down.current) window.addEventListener('pointerup', () => setTimeout(left), { once: true }); else left()
      }}
      onKeyDown={onCancel && (e => { if (e.key === 'Escape') cancel(); else if (e.key === 'Enter') { e.preventDefault(); add() } })}>
      {onCancel
        ? <input type="text" autoFocus aria-label={`${label} name`} placeholder={`${label.replace(/ name$/, '')} name`} value={name} onChange={e => setName(e.target.value)} autoComplete="off" />
        : <label>{label}<input type="text" data-add="" autoFocus={autoFocus} value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>}
      {children}{why && <span className="st-mark" role="alert">{why}</span>}
      <button type={onCancel ? 'button' : 'submit'} className={onCancel ? 'st-quiet' : 'btn btn-secondary btn-sm'} disabled={blocked} onClick={onCancel && (() => add())}>{initial !== undefined ? 'Save' : onCancel ? label.replace(/^New /, 'Add ').replace(/ name$/, '') : 'Add'}</button>
      {onCancel && <button type="button" className="st-icon" aria-label="Cancel" onClick={cancel}>×</button>}
    </Tag>
  )
}

/** `value` and `onPick` of a place that is not there yet, one for each player: it is made with what starts in it. */
export const OWN_PLACE = '+each'

/** A dropdown of places. `own`: a kind of piece that may start in a new place each player has. */
export function PlacePick({ def, label, value, own, onPick }: { def: Def; label: string; value: string; own?: boolean; onPick: (place: string) => void }) {
  const all = [...places(def).map(z => ({ id: z.id, words: z.name })), ...(own ? [{ id: OWN_PLACE, words: 'a new place each player has' }] : [])]
  return <Pick label={label} shown="choose a place" choices={all} at={all.findIndex(z => z.id === value)} onPick={i => onPick(all[i]!.id)} />
}

/** A typed whole number, taken a moment after the typing stops, on Enter or on leaving the field. */
export function NumberInput({ label, value, onCommit, onClear, min, autoFocus, placeholder }: { placeholder?: string; label: string; value: number | null; onCommit: (n: number) => void; onClear?: () => void; min?: number; autoFocus?: boolean }) {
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
  // A page closed before that moment still takes it.
  useHeard({ pagehide: () => flushSync(apply) })
  const take = () => {
    if (typed !== null && !typed.trim() && value !== null) onClear?.()
    if (whole && min !== undefined && n < min) announce(`${label}: at least ${min}`)
    apply()
    setTyped(null)
  }
  return (
    <input type="number" className="st-num" aria-label={label} min={min} autoFocus={autoFocus} placeholder={placeholder} value={typed ?? (value === null ? '' : String(value))} onFocus={e => e.target.select()} onMouseUp={e => e.preventDefault()}
      onChange={e => setTyped(e.target.value)} onBlur={take} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); take() } }} />
  )
}

/** `+`: a grid that grows where pieces are put. */
type Layout = Made | 'square+' | 'hex+'
const LAYOUTS: [Layout, string][] = [['pile', 'none (a pile)'], ['row', 'none (a row)'], ['fan', 'none (a hand)'],
  ['square', 'square grid'], ['square+', 'square grid that grows'], ['hex', 'hex grid'], ['hex+', 'hex grid that grows'], ['ring', 'a ring'], ['map', 'ones I link']]
interface ChoicesProps { made: Made; grows?: boolean; each: boolean; sees: Sees; onMade: (made: Made, grows: boolean) => void; onEach: (each: boolean) => void; onSees: (sees: Sees) => void }

/** How a place is laid out, whose it is and who sees it: three choices made apart, every option in view. */
export function PlaceChoices({ made, grows, each, sees, onMade, onEach, onSees }: ChoicesProps) {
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
      {radios('Who has one', each ? 'each' : 'one', [['one', 'everyone shares one'], ['each', 'each player has their own']], v => onEach(v === 'each'))}
      {radios<Layout>('Spaces', grows ? `${made as 'square' | 'hex'}+` : made, LAYOUTS, v => onMade(v.replace('+', '') as Made, v.endsWith('+')))}
      {radios<Sees>('Who sees the pieces', sees, [['everyone', 'everyone'], ['owner', 'only its player', !each], ['nobody', 'nobody']], onSees)}
    </>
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
