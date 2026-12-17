import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { AbilityMap, ComponentSet, Expr, ItemDef, PropValue, Script } from '../../../engine/types'
import { NumberField, SLUG, TextField, uniqueId } from '../fields'
import { fieldId, pathMatches, useDesigner } from '../context'
import { ChipInput, DiagnosticList, WhenBadge } from '../ui'
import { hasWhen, whenState } from '../options'
import { WhenControl } from '../slots/WhenControl'
import { ExprSlot, ScriptSlot } from '../slots/RuleSlot'
import { BehaviourEditor, inferKind } from './BehaviourEditor'
import type { AbilityKind, Behaviour } from './BehaviourEditor'
import { parseScalar, renameKey, replaceAt } from './kv'
import { useFieldDiagnostics } from '../context'

type PropMap = NonNullable<ItemDef['props']>

function show(v: PropValue | PropValue[]): string {
  return Array.isArray(v) ? `[${v.join(', ')}]` : String(v)
}

/** Properties of one item. A property is either a single value or a list (shown as chips). */
function ItemProps({ path, props, onChange, readOnly }: { path: string; props: PropMap; onChange: (p: PropMap) => void; readOnly: boolean }) {
  const diags = useFieldDiagnostics(path)
  const entries = Object.entries(props)
  return (
    <div className="dz-field" id={fieldId(path)} tabIndex={-1}>
      <span className="dz-label">Properties of this item</span>
      <p className="dz-hint">
        Facts about this item. A property can be one value (a cost of 3) or a list of values, such as the symbols on a card: sun, key, leaf.
        Rules can read a list with, for example, count(card.symbols).
      </p>
      <ul className="dz-rows">
        {entries.map(([k, v], idx) => {
          const isList = Array.isArray(v)
          return (
            <li key={idx} className="dz-row dz-row-chips">
              <input aria-label={`Property name ${idx + 1}`} type="text" value={k} readOnly={readOnly} autoComplete="off" spellCheck={false}
                onChange={e => onChange(renameKey(props, k, e.target.value))} />
              <select aria-label={`Kind of value for ${k || `property ${idx + 1}`}`} value={isList ? 'list' : 'one'} disabled={readOnly}
                onChange={e => onChange({ ...props, [k]: e.target.value === 'list' ? (Array.isArray(v) ? v : (v === '' ? [] : [v])) : (Array.isArray(v) ? (v[0] ?? '') : v) })}>
                <option value="one">One value</option>
                <option value="list">A list</option>
              </select>
              {isList ? (
                <ChipInput id={`${fieldId(path)}-${idx}`} label={`Values of ${k || 'this property'}`} values={v.map(String)} readOnly={readOnly}
                  placeholder="Type a value and press Enter" onChange={vs => onChange({ ...props, [k]: vs.map(parseScalar) })} />
              ) : (
                <input aria-label={`Value of ${k || `property ${idx + 1}`}`} type="text" value={show(v)} readOnly={readOnly}
                  onChange={e => onChange({ ...props, [k]: parseScalar(e.target.value) })} />
              )}
              {!readOnly && <button type="button" className="dz-icon-btn" aria-label={`Remove property ${k || idx + 1}`} onClick={() => { const n = { ...props }; delete n[k]; onChange(n) }}>{'\u2715'}</button>}
            </li>
          )
        })}
      </ul>
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange({ ...props, [uniqueId('property', Object.keys(props))]: '' })}>Add a property</button>}
      <DiagnosticList items={diags} />
    </div>
  )
}

function ItemEditor({ path, item, set, onChange, onDone }: {
  path: string; item: ItemDef; set: ComponentSet; onChange: (i: ItemDef) => void; onDone: () => void
}) {
  const { readOnly } = useDesigner()
  const behaviour: Behaviour = { abilities: item.abilities, rules: item.rules as Behaviour['rules'], modifiers: item.modifiers }
  const defaults: Behaviour = { abilities: set.abilities, modifiers: set.modifiers }
  return (
    <section className="dz-item-editor" aria-label={`Editing item ${item.id || '(no name)'}`}>
      <div className="dz-item-editor-head">
        <h3 className="dz-subhead">Item: {item.id || '(no name)'}</h3>
        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onDone}>Done</button>
      </div>
      <div className="dz-grid-2">
        <TextField path={`${path}.id`} slug label="Name" value={item.id} onChange={v => onChange({ ...item, id: v })} />
        <NumberField path={`${path}.count`} label="Copies of this item" min={1} value={item.count ?? set.count ?? 1}
          hint="How many of this item the game makes." onChange={v => onChange({ ...item, count: v })} />
      </div>
      <ItemProps path={`${path}.props`} props={item.props ?? {}} readOnly={readOnly}
        onChange={p => { const n = { ...item }; if (Object.keys(p).length === 0) delete n.props; else n.props = p; onChange(n) }} />
      <BehaviourEditor path={path} scope="item" value={behaviour} defaults={defaults}
        onChange={b => {
          const n: ItemDef = { ...item }
          delete n.abilities; delete n.rules; delete n.modifiers
          if (b.abilities) n.abilities = b.abilities
          if (b.rules) n.rules = b.rules
          if (b.modifiers) n.modifiers = b.modifiers
          onChange(n)
        }} />
      <WhenControl path={`${path}.when`} noun="item" when={item.when}
        onChange={v => { const n = { ...item }; if (v === undefined) delete n.when; else n.when = v; onChange(n) }} />
    </section>
  )
}

function matches(item: ItemDef, q: string): boolean {
  if (q === '') return true
  const hay = [item.id, ...Object.entries(item.props ?? {}).map(([k, v]) => `${k} ${show(v)}`), ...Object.keys(item.abilities ?? {})].join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(t => hay.includes(t))
}

interface Props { path: string; set: ComponentSet; onChange: (s: ComponentSet) => void }

/**
 * The items of one piece type as a table: filter, select, duplicate, remove, and
 * "edit ability for selected items" (section 15.2). One item at a time opens for full editing.
 */
export function ItemsEditor({ path, set, onChange }: Props) {
  const { readOnly, focusRequest, diagnostics, previewValues } = useDesigner()
  const items = set.items ?? []
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [confirming, setConfirming] = useState<number | null>(null)
  const [bulkName, setBulkName] = useState('')
  const [bulkNew, setBulkNew] = useState(false)
  const [bulkKinds, setBulkKinds] = useState<Record<string, AbilityKind>>({})
  const [bulkValue, setBulkValue] = useState<Script | Expr | undefined>(undefined)
  const [manyText, setManyText] = useState('')
  const [status, setStatus] = useState('')
  const editorRef = useRef<HTMLDivElement>(null)
  const baseId = useId()

  const setItems = (fn: (l: ItemDef[]) => ItemDef[]): void => {
    const next = fn(items)
    const n: ComponentSet = { ...set }
    if (next.length === 0) delete n.items; else n.items = next
    onChange(n)
  }

  // A problem inside an item opens that item.
  useEffect(() => {
    if (!focusRequest) return
    const m = new RegExp(`^${path.replace(/[[\]]/g, '\\$&')}\\.items\\[(\\d+)\\]`).exec(focusRequest.path)
    if (m) setEditing(Number(m[1]))
  }, [focusRequest, path])

  const shown = useMemo(() => items.map((it, i) => ({ it, i })).filter(({ it }) => matches(it, filter)), [items, filter])
  const shownIdx = shown.map(s => s.i)
  const allShownSelected = shown.length > 0 && shownIdx.every(i => selected.includes(i))
  const typeAbilities = Object.keys(set.abilities ?? {})
  const abilityOptions = [...new Set([...typeAbilities, ...items.flatMap(i => Object.keys(i.abilities ?? {}))])]

  function toggle(i: number, on: boolean): void { setSelected(s => (on ? [...s, i] : s.filter(x => x !== i))) }

  function duplicate(i: number): void {
    const copy = JSON.parse(JSON.stringify(items[i])) as ItemDef
    copy.id = uniqueId(`${items[i].id || 'item'}Copy`, items.map(x => x.id))
    setItems(l => [...l.slice(0, i + 1), copy, ...l.slice(i + 1)])
    setSelected([])
    setEditing(i + 1)
    setStatus(`Duplicated ${items[i].id} as ${copy.id}`)
  }

  function remove(i: number): void {
    const id = items[i].id
    setItems(l => l.filter((_, j) => j !== i))
    setSelected(s => s.filter(x => x !== i).map(x => (x > i ? x - 1 : x)))
    setEditing(e => (e === null ? null : e === i ? null : e > i ? e - 1 : e))
    setConfirming(null)
    setStatus(`Removed item ${id}`)
  }

  function addMany(): void {
    const names = manyText.split(',').map(s => s.trim()).filter(Boolean)
    if (names.length === 0) return
    const taken = items.map(x => x.id)
    const fresh = names.map(n => { const id = uniqueId(SLUG.test(n) ? n : n.replace(/[^A-Za-z0-9]+/g, '').replace(/^[^a-z]+/, '') || 'item', taken); taken.push(id); return { id } })
    setItems(l => [...l, ...fresh])
    setManyText('')
    setStatus(`Added ${fresh.length} item${fresh.length === 1 ? '' : 's'}`)
  }

  const bulkKind: AbilityKind = bulkKinds[bulkName] ?? inferKind(bulkName, (set.abilities ?? {})[bulkName] ?? bulkValue)
  const bulkReady = bulkName !== '' && SLUG.test(bulkName) && selected.length > 0

  function chooseBulk(name: string): void {
    if (name === '__new') { setBulkNew(true); setBulkName(''); setBulkValue(undefined); return }
    setBulkNew(false)
    setBulkName(name)
    const d = (set.abilities ?? {})[name]
    setBulkValue(d === undefined ? undefined : JSON.parse(JSON.stringify(d)) as Script | Expr)
  }

  function applyBulk(): void {
    if (!bulkReady) return
    const value: Script | Expr = isEmpty(bulkValue) ? (bulkKind === 'script' ? [] : '') : (bulkValue as Script | Expr)
    setItems(l => l.map((it, i) => (selected.includes(i) ? { ...it, abilities: { ...(it.abilities ?? {}), [bulkName]: value } as AbilityMap } : it)))
    setStatus(`Set ${bulkName} on ${selected.length} item${selected.length === 1 ? '' : 's'}`)
  }
  function clearBulk(): void {
    if (!bulkReady) return
    setItems(l => l.map((it, i) => {
      if (!selected.includes(i) || !it.abilities || !(bulkName in it.abilities)) return it
      const a = { ...it.abilities }
      delete a[bulkName]
      const n = { ...it }
      if (Object.keys(a).length === 0) delete n.abilities; else n.abilities = a
      return n
    }))
    setStatus(`${bulkName} on ${selected.length} item${selected.length === 1 ? '' : 's'} now uses the piece type\u2019s version`)
  }

  const problemsFor = (i: number): number => diagnostics.filter(d => pathMatches(d.path, `${path}.items[${i}]`)).length

  return (
    <div className="dz-items" id={fieldId(`${path}.items`)} tabIndex={-1}>
      <h3 className="dz-subhead">Items ({items.length})</h3>
      <p className="dz-hint">
        Single named pieces of this type, such as one card or one building. Each can have its own properties and abilities. Use the filter and the checkboxes to work on many at once.
      </p>
      <p className="sr-only" role="status" aria-live="polite">{status}</p>

      {items.length > 0 && (
        <div className="dz-field">
          <label className="dz-label" htmlFor={`${baseId}-filter`}>Filter items</label>
          <input id={`${baseId}-filter`} type="search" value={filter} placeholder="Name, property value or ability" autoComplete="off" onChange={e => setFilter(e.target.value)} />
          <p className="dz-count" aria-live="polite">{filter ? `${shown.length} of ${items.length} items match` : `${items.length} items`}{selected.length > 0 ? ` \u00b7 ${selected.length} selected` : ''}</p>
        </div>
      )}

      {items.length > 0 && (
        <div className="dz-table-wrap dz-items-wrap" role="region" aria-label={`Items of ${set.id || 'this piece type'}`} tabIndex={0}>
          <table className="dz-table dz-items-table">
            <thead>
              <tr>
                <th scope="col" className="dz-col-check">
                  <input type="checkbox" aria-label="Select all items shown" checked={allShownSelected} disabled={readOnly || shown.length === 0}
                    onChange={e => setSelected(e.target.checked ? [...new Set([...selected, ...shownIdx])] : selected.filter(i => !shownIdx.includes(i)))} />
                </th>
                <th scope="col">Item</th>
                <th scope="col">Overrides</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ it, i }) => {
                const over = Object.keys(it.abilities ?? {})
                const probs = problemsFor(i)
                const out = hasWhen(it.when) && whenState(it.when, previewValues) === 'excluded'
                const props = Object.entries(it.props ?? {})
                return (
                  <tr key={i} className={`${selected.includes(i) ? 'on' : ''}${out ? ' dz-row-excluded' : ''}`}>
                    <td className="dz-col-check">
                      <input type="checkbox" aria-label={`Select item ${it.id || i + 1}`} checked={selected.includes(i)} disabled={readOnly} onChange={e => toggle(i, e.target.checked)} />
                    </td>
                    <th scope="row" className="dz-item-cell">
                      <span className="dz-item-id">{it.id || `Item ${i + 1}`}</span>
                      {props.length > 0 && <span className="dz-item-props">{props.map(([k, v]) => `${k}: ${show(v)}`).join(' \u00b7 ')}</span>}
                      {hasWhen(it.when) && <WhenBadge when={it.when} />}
                      {probs > 0 && <span className="dz-item-problems"><span aria-hidden="true">{'\u2716'} </span>{probs} problem{probs === 1 ? '' : 's'}</span>}
                    </th>
                    <td>
                      {over.length === 0
                        ? <span className="dz-muted">Uses the defaults</span>
                        : <ul className="dz-chip-list" aria-label={`Abilities that ${it.id || `item ${i + 1}`} overrides`}>{over.map(n => <li key={n} className="dz-tag">{n}</li>)}</ul>}
                    </td>
                    <td className="dz-col-actions">
                      <button type="button" className="btn btn-secondary btn-sm dz-tap" aria-expanded={editing === i}
                        onClick={() => { setEditing(editing === i ? null : i); requestAnimationFrame(() => editorRef.current?.scrollIntoView({ block: 'nearest' })) }}>
                        {editing === i ? 'Close' : readOnly ? 'View' : 'Edit'}<span className="sr-only"> item {it.id || i + 1}</span>
                      </button>
                      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => duplicate(i)}>Duplicate<span className="sr-only"> item {it.id || i + 1}</span></button>}
                      {!readOnly && (confirming === i ? (
                        <span className="dz-confirm" role="group" aria-label={`Remove item ${it.id}?`}>
                          Remove?
                          <button type="button" className="dz-link-btn" onClick={() => remove(i)}>Yes</button>
                          <button type="button" className="dz-link-btn" onClick={() => setConfirming(null)}>No</button>
                        </span>
                      ) : (
                        <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setConfirming(i)}>Remove<span className="sr-only"> item {it.id || i + 1}</span></button>
                      ))}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p className="dz-hint dz-pad">No item matches {'\u201C'}{filter}{'\u201D'}.</p>}
        </div>
      )}
      {items.length === 0 && <p className="dz-hint">No items yet. Without items, this piece type is made from the variations above.</p>}

      {!readOnly && (
        <div className="dz-items-add">
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => { const id = uniqueId('item', items.map(x => x.id)); setItems(l => [...l, { id }]); setEditing(items.length); setStatus(`Added item ${id}`) }}>Add an item</button>
          <div className="dz-field">
            <label className="dz-label" htmlFor={`${baseId}-many`}>Add several items by name</label>
            <div className="dz-row">
              <input id={`${baseId}-many`} type="text" value={manyText} placeholder="mill, forge, harbour" autoComplete="off"
                onChange={e => setManyText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addMany() } }} />
              <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={manyText.trim() === ''} onClick={addMany}>Add these items</button>
            </div>
            <p className="dz-hint">Separate names with commas. Letters and numbers only.</p>
          </div>
        </div>
      )}

      {!readOnly && selected.length > 0 && (
        <section className="dz-bulk" aria-label="Edit ability for selected items">
          <h3 className="dz-subhead">Edit ability for {selected.length} selected item{selected.length === 1 ? '' : 's'}</h3>
          <p className="dz-hint">Choose an ability, write it once, and give it to every selected item. Items keep their other settings.</p>
          <div className="dz-field">
            <label className="dz-label" htmlFor={`${baseId}-ab`}>Ability</label>
            <select id={`${baseId}-ab`} value={bulkNew ? '__new' : bulkName} onChange={e => chooseBulk(e.target.value)}>
              <option value="">Choose an ability{'\u2026'}</option>
              {abilityOptions.map(n => <option key={n} value={n}>{n}</option>)}
              <option value="__new">A new ability{'\u2026'}</option>
            </select>
          </div>
          {bulkNew && (
            <div className="dz-field">
              <label className="dz-label" htmlFor={`${baseId}-nn`}>Name of the new ability</label>
              <input id={`${baseId}-nn`} type="text" value={bulkName} autoComplete="off" spellCheck={false} placeholder="onPlay"
                aria-invalid={bulkName !== '' && !SLUG.test(bulkName) || undefined} onChange={e => setBulkName(e.target.value)} />
              <fieldset className="dz-field dz-fieldset">
                <legend className="dz-label">Kind of ability</legend>
                <div className="dz-seg">
                  {(['script', 'expr'] as const).map(k => (
                    <label key={k} className={`dz-seg-opt${bulkKind === k ? ' on' : ''}`}>
                      <input type="radio" name={`${baseId}-bk`} checked={bulkKind === k} onChange={() => { setBulkKinds(x => ({ ...x, [bulkName]: k })); setBulkValue(undefined) }} />
                      {k === 'script' ? 'Does something (steps)' : 'Works something out (a value)'}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
          {bulkName !== '' && SLUG.test(bulkName) && (bulkKind === 'script'
            ? <ScriptSlot path={`${path}.bulkAbility`} label={`Steps for ${bulkName}`} optional value={bulkValue as Script | undefined} params={['self', 'me', 'args']} onChange={v => setBulkValue(v)} />
            : <ExprSlot path={`${path}.bulkAbility`} label={`Value of ${bulkName}`} optional value={bulkValue as Expr | undefined} params={['self']} onChange={v => setBulkValue(v)} />)}
          <div className="dz-actions">
            <button type="button" className="btn btn-primary dz-tap" disabled={!bulkReady} onClick={applyBulk}>Give {bulkName || 'it'} to {selected.length} item{selected.length === 1 ? '' : 's'}</button>
            <button type="button" className="btn btn-secondary dz-tap" disabled={!bulkReady} onClick={clearBulk}>Use the default on {selected.length} item{selected.length === 1 ? '' : 's'}</button>
            <button type="button" className="btn btn-secondary dz-tap" onClick={() => setSelected([])}>Clear selection</button>
          </div>
        </section>
      )}

      {editing !== null && items[editing] && (
        <div ref={editorRef}>
          <ItemEditor key={editing} path={`${path}.items[${editing}]`} item={items[editing]} set={set} onDone={() => setEditing(null)}
            onChange={i => setItems(l => replaceAt(l, editing, i))} />
        </div>
      )}
      <DiagnosticList items={useFieldDiagnostics(`${path}.items`).filter(d => d.path === `${path}.items`)} />
    </div>
  )
}

function isEmpty(v: Script | Expr | undefined): boolean {
  return v === undefined || v === '' || (Array.isArray(v) && v.length === 0)
}
