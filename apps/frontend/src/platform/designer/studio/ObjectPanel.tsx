// The selected object: Properties, Methods ("Players can") and Events / rulesets ("When"), always in that order.
import { useState, type ReactNode } from 'react'
import { readMethod, readScript, type Line } from './model/lines'
import {
  addColumn, addMethod, addProperty, addRuleset, columns, fromOf, kindName, objects, rename, rulesetName, setFrom, setRuleset, startIn,
  updateProperty, type Def, type Named, type ObjRef, type RulesetRef, type Target,
} from './model/objects'
import { atFor } from './model/reach'
import { NumberInput } from './Pick'
import { PieceTable } from './PieceTable'
import { PropertyForm, TYPE_WORDS } from './PropertyForm'
import { RulesetEditor } from './RulesetEditor'

interface Props {
  def: Def
  object: ObjRef
  open: RulesetRef | null
  setOpen: (at: RulesetRef | null) => void
  commit: (label: string, next: Def, coalesce?: boolean) => void
  onRemove: (target: Target) => void
}

export function linesOf(def: Def, at: RulesetRef): Line[] {
  if (at === 'setup') return readScript(def.setup)
  const [section, id] = at.split('.')
  if (section === 'actions') {
    const a = def.actions.find(x => x.id === id)
    return a ? readMethod(a) : []
  }
  return readScript(def.procedures?.find(p => p.id === id)?.body)
}

const Section = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section className="st-section" aria-label={title}>
    <h2>{title}{hint && <small> {hint}</small>}</h2>
    {children}
  </section>
)

const None = () => <p className="st-none">—</p>

export function ObjectPanel({ def, object, open, setOpen, commit, onRemove }: Props) {
  const obj = objects(def).find(o => o.ref.on === object.on && (!('id' in o.ref) || ('id' in object && o.ref.id === object.id)))
  if (!obj) return null
  const places = def.zones.map(z => ({ id: z.id, name: z.label ?? z.id }))

  function row(named: Named, more?: ReactNode, editName = true, deletable = true) {
    const isOpen = open === named.ref
    const [section, id] = named.ref.split('.')
    const label = section === 'actions' ? (def.actions.find(a => a.id === id)?.label ?? '') : named.name
    return (
      <li key={named.ref} className="st-behaviour" data-open={isOpen || undefined}>
        <div className="st-row">
          <button type="button" className="st-open" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : named.ref)}>
            <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span> {named.ref === 'setup' || !editName ? named.name : label || '(no name)'}
          </button>
          {more}
          {isOpen && editName && named.ref !== 'setup' && (
            <input type="text" className="st-name" aria-label={`Name of ${label}`} value={label}
              onChange={e => commit('Rename', rename(def, { target: { on: 'ruleset', ref: named.ref }, name: e.target.value }), true)} />
          )}
          {deletable && <button type="button" className="st-icon st-end" aria-label={`Delete ${label}`} onClick={() => onRemove({ on: 'ruleset', ref: named.ref })}>×</button>}
        </div>
        {isOpen && (
          <RulesetEditor def={def} at={atFor(def, named.ref)} lines={linesOf(def, named.ref)} label={rulesetName(def, named.ref)}
            onChange={lines => commit(rulesetName(def, named.ref), setRuleset(def, { ref: named.ref, lines }), true)} />
        )}
      </li>
    )
  }

  const scope = object.on === 'game' ? 'shared' : 'player'
  return (
    <div className="st-panel">
      <header className="st-row st-head">
        {object.on === 'piece' || object.on === 'place' ? (
          <>
            <input type="text" className="st-title" aria-label="Name" value={obj.name}
              onChange={e => commit('Rename', rename(def, { target: object, name: e.target.value }), true)} />
            <span className="st-type">{object.on === 'piece' ? 'kind of piece' : 'place'}</span>
            <button type="button" className="st-quiet st-end" onClick={() => onRemove(object)}>Delete</button>
          </>
        ) : <h1 className="st-title">{obj.name}</h1>}
      </header>

      <Section title="Properties">
        {(object.on === 'game' || object.on === 'player') && (
          <>
            {obj.properties.length > 0 && (
              <table className="st-table st-props">
                <thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Starts at</th><th scope="col">On the table</th><th><span className="sr-only">Delete</span></th></tr></thead>
                <tbody>
                  {obj.properties.map(p => {
                    const v = def.vars.find(x => x.id === p.id && x.scope === scope)!
                    const start = (s: number | string | boolean) => commit('Start', updateProperty(def, { id: p.id, start: s }), true)
                    return (
                      <tr key={p.id}>
                        <td><input type="text" aria-label={`Name of ${p.name}`} value={p.name} onChange={e => commit('Rename', rename(def, { target: { on: 'property', id: p.id }, name: e.target.value }), true)} /></td>
                        <td title={p.values?.join(', ')}>{TYPE_WORDS[p.type]}</td>
                        <td>
                          {p.type === 'number' ? <NumberInput label={`${p.name} starts at`} value={Number(p.start) || 0} onCommit={start} />
                            : p.type === 'yesno' ? <input type="checkbox" aria-label={`${p.name} starts as yes`} checked={p.start === true} onChange={e => start(e.target.checked)} />
                            : p.type === 'list' ? (
                              <select aria-label={`${p.name} starts at`} value={String(p.start ?? '')} onChange={e => start(e.target.value)}>
                                {p.values?.map(x => <option key={x} value={x}>{x}</option>)}
                              </select>
                            ) : <input type="text" aria-label={`${p.name} starts at`} value={String(p.start ?? '')} onChange={e => start(e.target.value)} />}
                        </td>
                        <td><input type="checkbox" aria-label={`Show ${p.name} on the table`} checked={v.show === true} onChange={e => commit('Show', updateProperty(def, { id: p.id, show: e.target.checked }))} /></td>
                        <td><button type="button" className="st-icon" aria-label={`Delete ${p.name}`} onClick={() => onRemove({ on: 'property', id: p.id })}>×</button></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            <PropertyForm key={object.on} label="New property" withStart onAdd={p => commit('Add property', addProperty(def, { on: object.on, ...p }))} />
          </>
        )}
        {object.on === 'piece' && (
          <>
            <label className="st-row st-word">Starts in
              <select value={def.components.find(c => c.id === object.id)?.zone ?? ''} onChange={e => commit('Starts in', startIn(def, { kind: object.id, place: e.target.value }))}>
                <option value="">{places.length ? 'choose a place' : 'add a place first'}</option>
                {places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <PieceTable key={object.id} def={def} kind={object.id} commit={commit} onRemove={onRemove} />
            <PropertyForm key={`p-${object.id}`} label="New column" onAdd={p => commit('Add column', addColumn(def, { kind: object.id, ...p }))} />
          </>
        )}
        {object.on === 'place' && <PlaceFacts def={def} id={object.id} />}
      </Section>

      <Section title="Methods" hint="Players can">
        {obj.methods.length > 0 ? (
          <ul className="st-behaviours">
            {obj.methods.map(m => {
              const action = def.actions.find(a => `actions.${a.id}` === m.ref)!
              return row(m, object.on === 'piece' && (
                <label className="st-row st-word">from
                  <select aria-label={`${action.label} from`} value={fromOf(action)} onChange={e => commit('From', setFrom(def, { method: action.id, place: e.target.value }))}>
                    {places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
              ))
            })}
          </ul>
        ) : (object.on === 'player' || object.on === 'place') && <None />}
        {(object.on === 'game' || object.on === 'piece') && (
          <MethodForm key={'id' in object ? object.id : 'game'} places={object.on === 'piece' ? places : null}
            onAdd={(name, from) => {
              const next = addMethod(def, { on: object, name, from })
              commit('Add method', next)
              setOpen(`actions.${next.actions[next.actions.length - 1]!.id}`)
            }} />
        )}
      </Section>

      <Section title="Events" hint="When">
        {object.on === 'game' ? (
          <>
            <ul className="st-behaviours">{obj.events.map(e => row(e, undefined, false, false))}</ul>
            <h3>Rulesets</h3>
            <ul className="st-behaviours">{obj.rulesets.map(r => row(r))}</ul>
            <NameForm label="New ruleset" onAdd={name => {
              const next = addRuleset(def, { name })
              commit('Add ruleset', next)
              setOpen(`procedures.${next.procedures![next.procedures!.length - 1]!.id}`)
            }} />
          </>
        ) : <None />}
      </Section>
    </div>
  )
}

function PlaceFacts({ def, id }: { def: Def; id: string }) {
  const z = def.zones.find(x => x.id === id)!
  const starts = def.components.filter(c => c.zone === id).map(c => `${kindName(def, c.id)} (${c.items?.length ?? 0}${columns(def, c.id).length ? '' : ', no columns'})`)
  return (
    <dl className="st-facts">
      <dt>How many</dt><dd>{z.scope === 'player' ? 'one for each player' : 'one, shared'}</dd>
      <dt>Who sees the pieces</dt><dd>{z.visibility === 'public' ? 'everyone' : z.visibility === 'owner' ? 'only its player' : 'nobody'}</dd>
      <dt>Starts with</dt><dd>{starts.join(', ') || 'nothing'}</dd>
      <dt>Built in</dt><dd>count, top piece</dd>
    </dl>
  )
}

function NameForm({ label, onAdd, children, blocked }: { label: string; onAdd: (name: string) => void; children?: ReactNode; blocked?: boolean }) {
  const [name, setName] = useState('')
  return (
    <form className="st-form st-form-row" aria-label={label} onSubmit={e => { e.preventDefault(); if (name.trim() && !blocked) { onAdd(name.trim()); setName('') } }}>
      <label>{label}<input type="text" value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>
      {children}
      <button type="submit" className="btn btn-secondary btn-sm" disabled={!name.trim() || blocked}>Add</button>
    </form>
  )
}

/** A method of a piece kind says which place the piece is in; a method of the game is a button. */
function MethodForm({ places, onAdd }: { places: { id: string; name: string }[] | null; onAdd: (name: string, from?: string) => void }) {
  const [from, setFrom] = useState('')
  return (
    <NameForm label="New method" blocked={places !== null && !from} onAdd={name => onAdd(name, from || undefined)}>
      {places && (
        <label>From
          <select value={from} onChange={e => setFrom(e.target.value)}>
            <option value="">{places.length ? 'choose a place' : 'add a place first'}</option>
            {places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
    </NameForm>
  )
}
