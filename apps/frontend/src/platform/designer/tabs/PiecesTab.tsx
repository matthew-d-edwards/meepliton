import { useId } from 'react'
import type { ComponentSet, GameDefinition, Json, VarDef, ZoneDef } from '../../../engine/types'
import { CheckField, NumberField, SegField, SelectField, TextField, uniqueId } from '../fields'
import { useDesigner, fieldId } from '../context'
import { ChipInput, DiagnosticList, Field, ListItem, Section, moveItem } from '../ui'
import { useFieldDiagnostics } from '../context'

interface Props { def: GameDefinition; update: (fn: (d: GameDefinition) => GameDefinition) => void }

type Scalar = string | number | boolean

function parseScalar(raw: string): Scalar {
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (/^-?\d+$/.test(raw)) return Number(raw)
  return raw
}

function replaceAt<T>(list: T[], i: number, next: T): T[] {
  return list.map((x, j) => (j === i ? next : x))
}

/** Number of components one set generates. */
export function setCount(s: ComponentSet): number {
  const lengths = Object.values(s.product ?? {}).map(v => v.length)
  const combos = lengths.reduce((a, b) => a * b, 1)
  return combos * Math.max(0, s.count ?? 1)
}

function combos(product: Record<string, Scalar[]>, limit: number): Record<string, Scalar>[] {
  const keys = Object.keys(product)
  let out: Record<string, Scalar>[] = [{}]
  for (const k of keys) {
    const next: Record<string, Scalar>[] = []
    for (const o of out) for (const v of product[k]) { next.push({ ...o, [k]: v }); if (next.length >= limit) break }
    out = next.slice(0, limit)
  }
  return out.slice(0, limit)
}

function renameKey<V>(obj: Record<string, V>, from: string, to: string): Record<string, V> {
  const out: Record<string, V> = {}
  for (const [k, v] of Object.entries(obj)) out[k === from ? to : k] = v
  return out
}

function KeyValueRows({ path, label, rows, onChange, readOnly, addLabel }: {
  path: string
  label: string
  rows: Record<string, Scalar>
  onChange: (next: Record<string, Scalar>) => void
  readOnly: boolean
  addLabel: string
}) {
  const diags = useFieldDiagnostics(path)
  return (
    <div className="dz-field" id={fieldId(path)} tabIndex={-1}>
      <span className="dz-label">{label}</span>
      <ul className="dz-rows">
        {Object.entries(rows).map(([k, v]) => (
          <li key={k} className="dz-row">
            <input aria-label={`${label}: name`} type="text" value={k} readOnly={readOnly} onChange={e => onChange(renameKey(rows, k, e.target.value))} />
            <input aria-label={`${label}: value for ${k}`} type="text" value={String(v)} readOnly={readOnly} onChange={e => onChange({ ...rows, [k]: parseScalar(e.target.value) })} />
            {!readOnly && <button type="button" className="dz-icon-btn" aria-label={`Remove ${k}`} onClick={() => { const n = { ...rows }; delete n[k]; onChange(n) }}>{'\u2715'}</button>}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange({ ...rows, [uniqueId('name', Object.keys(rows))]: '' })}>{addLabel}</button>
      )}
      <DiagnosticList items={diags} />
    </div>
  )
}

function ProductEditor({ path, set, onChange, readOnly }: { path: string; set: ComponentSet; onChange: (s: ComponentSet) => void; readOnly: boolean }) {
  const product = (set.product ?? {}) as Record<string, Scalar[]>
  const diags = useFieldDiagnostics(path)
  const entries = Object.entries(product)
  const total = setCount(set)
  const counts = entries.map(([k, v]) => `${v.length} ${k}`)
  const line = entries.length === 0
    ? `${Math.max(0, set.count ?? 1)} component${(set.count ?? 1) === 1 ? '' : 's'}`
    : `${counts.join(' \u00d7 ')}${(set.count ?? 1) !== 1 ? ` \u00d7 ${set.count} copies` : ''} = ${total} components`
  const preview = combos(product, 6)
  const setProduct = (p: Record<string, Scalar[]>): void => onChange({ ...set, product: p })
  return (
    <div className="dz-field" id={fieldId(path)} tabIndex={-1}>
      <span className="dz-label">Variations</span>
      <p className="dz-hint">Each property is a list of values. One component is made for every combination (for example 4 suits and 13 ranks make 52 cards).</p>
      <ul className="dz-rows">
        {entries.map(([k, values]) => (
          <li key={k} className="dz-row dz-row-chips">
            <input aria-label="Property name" type="text" value={k} readOnly={readOnly} onChange={e => setProduct(renameKey(product, k, e.target.value))} />
            <ChipInput
              id={`${fieldId(path)}-${k}`}
              label={`Values for ${k}`}
              values={values.map(String)}
              readOnly={readOnly}
              onChange={vs => setProduct({ ...product, [k]: vs.map(parseScalar) })}
            />
            {!readOnly && <button type="button" className="dz-icon-btn" aria-label={`Remove property ${k}`} onClick={() => { const n = { ...product }; delete n[k]; setProduct(n) }}>{'\u2715'}</button>}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setProduct({ ...product, [uniqueId('property', Object.keys(product))]: [] })}>Add a property</button>
      )}
      <p className="dz-count" aria-live="polite">{line}</p>
      {entries.length > 0 && total > 0 && (
        <ul className="dz-tags" aria-label="First few components">
          {preview.map((c, i) => <li key={i} className="dz-tag">{Object.values(c).join(' ')}</li>)}
          {total > preview.length && <li className="dz-tag dz-tag-more">{'\u2026'}</li>}
        </ul>
      )}
      <DiagnosticList items={diags} />
    </div>
  )
}

export function PiecesTab({ def, update }: Props) {
  const { readOnly } = useDesigner()
  const sharedZones = def.zones.filter(z => z.scope === 'shared' && z.id)
  const total = def.components.reduce((n, s) => n + setCount(s), 0)

  const setComponents = (fn: (l: ComponentSet[]) => ComponentSet[]): void => update(d => ({ ...d, components: fn(d.components) }))
  const setZones = (fn: (l: ZoneDef[]) => ZoneDef[]): void => update(d => ({ ...d, zones: fn(d.zones) }))
  const setVars = (fn: (l: VarDef[]) => VarDef[]): void => update(d => ({ ...d, vars: fn(d.vars) }))

  return (
    <div className="dz-form">
      <Section title="Component sets" hint="Cards, tokens, tiles. Describe a set once and the game makes every piece." paths={['components']}>
        <ul className="dz-list">
          {def.components.map((s, i) => {
            const p = `components[${i}]`
            const upd = (n: ComponentSet): void => setComponents(l => replaceAt(l, i, n))
            return (
              <ListItem key={i} path={p} noun="set" index={i} count={def.components.length} title={s.id} summary={`${setCount(s)} pieces`}
                onMove={d => setComponents(l => moveItem(l, i, d))} onRemove={() => setComponents(l => l.filter((_, j) => j !== i))}>
                <TextField path={`${p}.id`} slug label="Name" value={s.id} onChange={v => upd({ ...s, id: v })} />
                <SelectField
                  path={`${p}.zone`}
                  label="Starts in zone"
                  hint="Only shared zones can hold the starting pieces."
                  value={s.zone}
                  options={[
                    ...(sharedZones.some(z => z.id === s.zone) ? [] : [{ value: s.zone, label: s.zone || 'Choose a zone' }]),
                    ...sharedZones.map(z => ({ value: z.id, label: z.label || z.id })),
                  ]}
                  onChange={v => upd({ ...s, zone: v })}
                />
                <NumberField path={`${p}.count`} label="Copies of each" min={1} value={s.count ?? 1} onChange={v => upd({ ...s, count: v })} />
                <ProductEditor path={`${p}.product`} set={s} readOnly={readOnly} onChange={upd} />
                <KeyValueRows
                  path={`${p}.props`}
                  label="Fixed properties"
                  addLabel="Add a fixed property"
                  rows={(s.props ?? {}) as Record<string, Scalar>}
                  readOnly={readOnly}
                  onChange={props => upd({ ...s, props })}
                />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setComponents(l => [...l, { id: uniqueId('set', l.map(x => x.id)), zone: sharedZones[0]?.id ?? '', product: {}, count: 1 }])}>Add a component set</button>
        )}
        <p className={total > 2000 ? 'dz-count dz-count-warn' : 'dz-count'}>
          {total > 2000 && <span aria-hidden="true">{'\u25B2'} </span>}
          {total > 2000 ? `Warning: Over the 2,000 component limit (${total} pieces).` : `${total} pieces in total`}
        </p>
        <DiagnosticList items={useFieldDiagnostics('components')} />
      </Section>

      <Section title="Zones" hint="Places where pieces can be: a deck, a hand, a table row." paths={['zones']}>
        <ul className="dz-list">
          {def.zones.map((z, i) => {
            const p = `zones[${i}]`
            const upd = (n: ZoneDef): void => setZones(l => replaceAt(l, i, n))
            return (
              <ListItem key={i} path={p} noun="zone" index={i} count={def.zones.length} title={z.id} summary={`${z.scope === 'shared' ? 'shared' : 'each player'} \u00b7 ${z.layout ?? 'pile'}`}
                onMove={d => setZones(l => moveItem(l, i, d))} onRemove={() => setZones(l => l.filter((_, j) => j !== i))}>
                <div className="dz-grid-2">
                  <TextField path={`${p}.id`} slug label="Name" value={z.id} onChange={v => upd({ ...z, id: v })} />
                  <TextField path={`${p}.label`} label="Label shown to players" value={z.label ?? ''} onChange={v => upd({ ...z, label: v })} />
                </div>
                <SegField
                  path={`${p}.scope`} label="Whose zone is it?" readOnly={readOnly} value={z.scope}
                  options={[{ value: 'shared', label: 'Shared by everyone' }, { value: 'player', label: 'One for each player' }]}
                  onChange={v => upd({ ...z, scope: v, visibility: v === 'shared' && z.visibility === 'owner' ? 'public' : z.visibility })}
                />
                <SelectField
                  path={`${p}.visibility`} label="Who sees the cards?" value={z.visibility}
                  options={[
                    { value: 'public', label: 'Everyone sees all cards' },
                    { value: 'owner', label: 'Only the owner', disabled: z.scope === 'shared' },
                    { value: 'hidden', label: 'Nobody (face down)' },
                    { value: 'top', label: 'Only the top card' },
                  ]}
                  onChange={v => upd({ ...z, visibility: v })}
                />
                <SegField
                  path={`${p}.layout`} label="Layout" readOnly={readOnly} value={z.layout ?? 'pile'}
                  options={[{ value: 'pile', label: '\u25A3 Pile' }, { value: 'row', label: '\u25AD\u25AD\u25AD Row' }, { value: 'fan', label: '\u2312 Fan' }]}
                  onChange={v => upd({ ...z, layout: v })}
                />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setZones(l => [...l, { id: uniqueId('zone', l.map(x => x.id)), label: '', scope: 'shared', visibility: 'public', layout: 'row' }])}>Add a zone</button>
        )}
      </Section>

      <Section title="Variables" hint="Numbers, words or yes/no values the game remembers, such as score." paths={['vars']}>
        <ul className="dz-list">
          {def.vars.map((v, i) => {
            const p = `vars[${i}]`
            const upd = (n: VarDef): void => setVars(l => replaceAt(l, i, n))
            const type: 'number' | 'text' | 'yesno' = typeof v.initial === 'number' ? 'number' : typeof v.initial === 'boolean' ? 'yesno' : 'text'
            const setType = (t: typeof type): void => upd({ ...v, initial: (t === 'number' ? 0 : t === 'yesno' ? false : '') as Json })
            return (
              <ListItem key={i} path={p} noun="variable" index={i} count={def.vars.length} title={v.id} summary={`${v.scope === 'global' ? 'whole game' : 'each player'}`}
                onMove={d => setVars(l => moveItem(l, i, d))} onRemove={() => setVars(l => l.filter((_, j) => j !== i))}>
                <div className="dz-grid-2">
                  <TextField path={`${p}.id`} slug label="Name" value={v.id} onChange={x => upd({ ...v, id: x })} />
                  <TextField path={`${p}.label`} label="Label shown to players" value={v.label ?? ''} onChange={x => upd({ ...v, label: x })} />
                </div>
                <SegField
                  path={`${p}.scope`} label="Kept for" readOnly={readOnly} value={v.scope}
                  options={[{ value: 'global', label: 'The whole game' }, { value: 'player', label: 'Each player' }]}
                  onChange={x => upd({ ...v, scope: x })}
                />
                <div className="dz-grid-2">
                  <SelectField
                    path={`${p}.type`} label="Kind of value" value={type}
                    options={[{ value: 'number', label: 'Number' }, { value: 'text', label: 'Text' }, { value: 'yesno', label: 'Yes or no' }]}
                    onChange={setType}
                  />
                  <InitialValue path={`${p}.initial`} v={v} type={type} onChange={upd} />
                </div>
                <CheckField path={`${p}.show`} label="Show to players" readOnly={readOnly} checked={v.show ?? false} onChange={x => upd({ ...v, show: x })} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setVars(l => [...l, { id: uniqueId('score', l.map(x => x.id)), label: '', scope: 'player', initial: 0, show: true }])}>Add a variable</button>
        )}
      </Section>
    </div>
  )
}

function InitialValue({ path, v, type, onChange }: { path: string; v: VarDef; type: 'number' | 'text' | 'yesno'; onChange: (v: VarDef) => void }) {
  const id = useId()
  if (type === 'number') {
    return <NumberField path={path} label="Starts at" value={typeof v.initial === 'number' ? v.initial : 0} onChange={n => onChange({ ...v, initial: n })} />
  }
  if (type === 'yesno') {
    return (
      <SelectField path={path} label="Starts as" value={v.initial === true ? 'yes' : 'no'}
        options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]} onChange={x => onChange({ ...v, initial: x === 'yes' })} />
    )
  }
  return (
    <Field path={path} label="Starts as">
      {a => <input id={a.id || id} type="text" value={typeof v.initial === 'string' ? v.initial : ''} readOnly={a.readOnly} aria-describedby={a.describedBy} onChange={e => onChange({ ...v, initial: e.target.value })} />}
    </Field>
  )
}
