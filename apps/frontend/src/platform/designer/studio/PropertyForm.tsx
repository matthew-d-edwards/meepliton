// The controls of one property (its type, its list of values, where it starts) and the "New property" form.
import { HeldSelect } from '../HeldSelect'
import { useContext, useRef, useState, type ReactNode } from 'react'
import { Announce, focusAdded, focusSoon } from './focus'
import { AddForm, NumberInput, optionsOf } from './Pick'
import { a } from './model/events'
import { addValue, isRef, kindName, needsValues, removeValue, renameValue, setType, valuesOf, type Def, type Listed, type PropRef, type T } from './model/objects'

/** The types on offer, by the word each is chosen as: a remembered piece is chosen by its kind (`piece:card`). */
const typeOptions = (def: Def, remembers: boolean): [value: string, words: string][] => [
  ['number', 'number'], ['text', 'text'], ['yesno', 'yes/no'], ['list', 'a word from a list'],
  ...(remembers ? [['player', 'a player'], ...def.components.map(c => [`piece:${c.id}`, a(kindName(def, c.id))]), ['place', 'a place or space']] as [string, string][] : []),
]
const typeOf = (value: string) => { const [type, of] = value.split(':') as [T, string?]; return { type, ...(of ? { of } : {}) } }

interface ValuesProps { def: Def; target: Listed; name: string; commit: (label: string, next: Def) => void; onUsed: (uses: string[]) => void }

/** The words of a list, editable after it is made. Renaming one rewrites what uses it; one in use cannot be removed. */
export function ValuesEditor({ def, target, name, commit, onUsed }: ValuesProps) {
  const values = valuesOf(def, target)
  const [added, setAdded] = useState('')
  const announce = useContext(Announce)
  const add = () => {
    if (!added.trim()) return
    if (values.includes(added.trim())) return announce(`${added.trim()} is already in the list`)
    focusAdded(); commit('Add value', addValue(def, { target, value: added.trim() })); setAdded('')
  }
  return (
    <details className="st-list-values" data-list="">
      <summary aria-label={`${name}: list of values`}>list ({values.length})</summary>
      <ul>
        {values.map((v, i) => (
          <li key={v}>
            <input type="text" aria-label={`${name} value ${i + 1}`} defaultValue={v}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
              onBlur={e => {
                const to = e.target.value.trim()
                if (to && to !== v && !values.includes(to)) commit('Rename value', renameValue(def, { target, from: v, to }))
                else { if (values.includes(to) && to !== v) announce(`${to} is already in the list`); e.target.value = v }
              }} />
            <button type="button" className="st-icon" data-del="value" aria-label={`Remove ${v}`} disabled={values.length < 2} onClick={() => {
              const result = removeValue(def, { target, value: v })
              if ('uses' in result) onUsed(result.uses)
              else commit('Remove value', result.def)
            }}>×</button>
          </li>
        ))}
        <li>
          <input type="text" data-add="" aria-label={`New ${name} value`} placeholder="New value" value={added} onChange={e => setAdded(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
          <button type="button" className="st-quiet" disabled={!added.trim()} onClick={add}>Add</button>
        </li>
      </ul>
    </details>
  )
}

/** `warn`: what a change of type would take with it, asked about first. */
interface TypeProps extends ValuesProps { target: PropRef; type: T; of?: string; warn?: string; /** It may hold a player, a piece or a place. */ remembers: boolean }

/** The type of a property already made, and a list's words; a change is refused, with what uses it, while a change would break something. */
export function TypeSelect({ def, target, name, type, of, remembers, warn, commit, onUsed }: TypeProps) {
  const [asking, setAsking] = useState<string | null>(null)
  const select = useRef<HTMLSelectElement>(null)
  const change = (next: string, values?: string[]) => {
    const result = setType(def, { target, ...typeOf(next), ...(values ? { values } : {}) })
    if ('uses' in result) onUsed(result.uses)
    else if (!warn || window.confirm(warn)) commit('Type', result.def)
    if (asking !== null) focusSoon(() => select.current)
    setAsking(null)
  }
  const list = words(asking ?? '')
  return (
    <>
      <HeldSelect ref={select} aria-label={`Type of ${name}`} value={asking === null ? (of ? `${type}:${of}` : type) : 'list'} onPick={v => (v === 'list' && needsValues(def, target) ? setAsking('') : change(v))}>
        {optionsOf(typeOptions(def, remembers))}
      </HeldSelect>
      {asking !== null && (
        <span className="st-ask">
          <textarea rows={3} autoFocus aria-label={`${name} values, one per line`} placeholder="values, one per line" value={asking} onChange={e => setAsking(e.target.value)} />
          <button type="button" className="st-quiet" disabled={list.length === 0} onClick={() => change('list', list)}>OK</button>
          <button type="button" className="st-icon" aria-label="Cancel" onClick={() => { setAsking(null); focusSoon(() => select.current) }}>×</button>
        </span>
      )}
      {type === 'list' && <ValuesEditor def={def} target={target} name={name} commit={commit} onUsed={onUsed} />}
    </>
  )
}

const words = (text: string) => [...new Set(text.split('\n').map(v => v.trim()).filter(Boolean))]

export interface NewProperty { name: string; type: T; of?: string; values?: string[]; start?: Start; changes?: boolean; worked?: boolean; link?: boolean }
type Start = number | string | boolean

/** The starting value of a property, asked for in the way its type is typed. */
export function StartInput({ label, type, values, value, onChange, none, blank }: { label: string; type: T; values?: string[]; value: unknown; onChange: (v: Start) => void; /** A list may start with nothing. */ none?: boolean; /** Not filled in is shown as that. */ blank?: boolean }) {
  const unset = blank && value === undefined
  if (type === 'number') return <NumberInput label={label} value={unset ? null : Number(value) || 0} onCommit={onChange} onClear={blank ? () => onChange('') : undefined} />
  if (type === 'yesno') return <input type="checkbox" aria-label={label} checked={value === true} onChange={e => onChange(e.target.checked)} />
  if (type === 'list') return (
    <HeldSelect aria-label={label} value={unset ? '' : String(value ?? values?.[0] ?? '')} onPick={v => onChange(v)}>
      {values?.map(x => <option key={x} value={x}>{x}</option>)}
      {(none || unset) && <option value="">—</option>}
    </HeldSelect>
  )
  return <input type="text" aria-label={label} value={String(value ?? '')} onChange={e => onChange(e.target.value)} />
}

/** A player's value that the others are not shown. `atOnce`: it is set by a choice everyone makes together, which is carried out, and so seen, only when all have chosen. */
export function SeenBy({ name, own, atOnce, onChange }: { name: string; own: boolean; atOnce: boolean; onChange: (own: boolean) => void }) {
  return (
    <HeldSelect aria-label={`Who sees ${name}`} value={own ? 'own' : 'all'} onPick={v => onChange(v === 'own')}>
      {optionsOf([['all', atOnce ? 'everyone, once all have chosen' : 'everyone'], ['own', atOnce ? 'only its player, never shown' : 'only its player']])}
    </HeldSelect>
  )
}

/** `each` is how a property that does not change is filled in; every property can also change in play or be worked out. */
export function PropertyForm({ def, label, each, links, whose, onAdd }: { def: Def; label: string; each?: string; /** A board drawn by hand: its links can have it too. */ links?: boolean; /** Whose it will be, where that can be changed. */ whose?: ReactNode; onAdd: (p: NewProperty) => void }) {
  const first = each ? 'each' : 'changes'
  const [chosen, setFilled] = useState<'each' | 'changes' | 'worked'>(first)
  const [onLinks, setOnLinks] = useState(false)
  const [picked, setPicked] = useState('number')
  const { type, of } = typeOf(picked)
  // What remembers something is never typed in, and starts with nothing.
  // A link's property changes in play.
  const link = links && onLinks
  const filled = link || (isRef(type) && chosen === 'each') ? 'changes' : chosen
  const withStart = filled === 'changes' && !isRef(type)
  const [values, setValues] = useState('')
  const [start, setStart] = useState<Start>()
  const list = words(values)
  return (
    <AddForm label={label} row ready={type !== 'list' || list.length > 0} onAdd={name => {
      // A list value typed over since it was picked falls back to the first.
      const kept = type === 'list' && start !== '' && !list.includes(String(start)) ? undefined : start
      onAdd({ name, type, ...(of ? { of } : {}), ...(type === 'list' ? { values: list } : {}), ...(!withStart || kept === undefined ? {} : { start: kept }),
        ...(link ? { link: true } : each && filled === 'changes' ? { changes: true } : {}), ...(filled === 'worked' ? { worked: true } : {}) })
      setPicked('number'); setValues(''); setStart(undefined); setFilled(first)
    }}>
      {whose}
      {links && (
        <label>On
          <select value={onLinks ? 'link' : 'space'} onChange={e => setOnLinks(e.target.value === 'link')}>
            {optionsOf([['space', 'each space'], ['link', 'each link']])}
          </select>
        </label>
      )}
      <label>Type
        <select value={picked} onChange={e => { setPicked(e.target.value); setStart(undefined) }}>
          {optionsOf(typeOptions(def, true))}
        </select>
      </label>
      {!link && (
        <label>Value
          <select value={filled} onChange={e => setFilled(e.target.value as typeof filled)}>
            {each && !isRef(type) && <option value="each">{each}</option>}
            <option value="changes">set by rules</option>
            <option value="worked">worked out from…</option>
          </select>
        </label>
      )}
      {type === 'list' && <label>Values, one per line<textarea rows={3} value={values} onChange={e => setValues(e.target.value)} /></label>}
      {withStart && <label>Starts at<StartInput label="Starts at" type={type} values={list} value={start} onChange={setStart} none /></label>}
    </AddForm>
  )
}
