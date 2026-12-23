import { readSheet } from '../workshop/sheet/sheetModel'
import type { BoardDef, ComponentSet, GameDefinition, Json } from '../../../engine/types'
import { CheckField, NumberField, SelectField, TextField, uniqueId } from '../fields'
import { useDesigner, fieldId } from '../context'
import { ChipInput, DiagnosticList } from '../ui'
import { WhenControl } from '../slots/WhenControl'
import { BehaviourEditor } from './BehaviourEditor'
import { ItemsEditor } from './ItemsEditor'
import { useFieldDiagnostics } from '../context'
import { assetUrl } from '../api'
import { BoardEditor } from './BoardEditor'
import { KeyValueRows, parseScalar, renameKey, replaceAt } from './kv'
import { ValueList } from './ValueList'
import { WhoSees, countsAfterWhose, seenAfterWhose } from '../workshop/drawer/WhoSees'
import { withBoardWho } from '../../../engine/values'
import type { Scalar } from './kv'

/** Number of components one set generates. */
export function setCount(s: ComponentSet): number {
  const lengths = Object.values(s.product ?? {}).map(v => v.length)
  const hasProduct = lengths.length > 0
  const combos = lengths.reduce((a, b) => a * b, 1)
  const items = (s.items ?? []).reduce((n, it) => n + Math.max(0, it.count ?? s.count ?? 1), 0)
  // With items and no variations the set is just its items; otherwise items come on top of the variations.
  if (items > 0 && !hasProduct) return items
  return combos * Math.max(0, s.count ?? 1) + items
}

function omitScope(s: ComponentSet): ComponentSet {
  const { scope: _scope, ...rest } = s
  return rest
}

function onlyScalars(r: Record<string, Json>): Record<string, Scalar> {
  const out: Record<string, Scalar> = {}
  for (const [k, v] of Object.entries(r)) if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v
  return out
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

function ProductEditor({ path, set, onChange, readOnly }: { path: string; set: ComponentSet; onChange: (s: ComponentSet) => void; readOnly: boolean }) {
  const product = (set.product ?? {}) as Record<string, Scalar[]>
  const diags = useFieldDiagnostics(path)
  const entries = Object.entries(product)
  const total = setCount(set)
  const counts = entries.map(([k, v]) => `${v.length} ${k}`)
  const line = entries.length === 0 && (set.items?.length ?? 0) > 0
    ? `No variations: the pieces come from the ${set.items?.length} items below (${total} pieces)`
    : entries.length === 0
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

type UpdateFn = (fn: (d: GameDefinition) => GameDefinition) => void
interface ItemProps { def: GameDefinition; index: number; update: UpdateFn }

/** The editing form of one piece type (a component set). Shared by the tabbed editor and the Workshop inspector. */
export function PieceTypeFields({ def, index: i, update, inDrawer = false }: ItemProps & { inDrawer?: boolean }) {
  const { readOnly, base } = useDesigner()
  const s = def.components[i]
  const p = `components[${i}]`
  const upd = (n: ComponentSet): void => update(d => ({ ...d, components: replaceAt(d.components, i, n) }))
  const zoneChoices = [
    ...(def.extends && base ? base.zones.filter(z => !(def.remove ?? []).includes(`zones/${z.id}`) && !def.zones.some(o => o.id === z.id)) : []),
    ...def.zones,
  ]
  const startZones = zoneChoices.filter(z => z.scope === (s.scope === 'player' ? 'player' : 'shared') && z.id)
  return (
    <>
        <TextField path={`${p}.id`} slug label="Name" value={s.id} onChange={v => upd({ ...s, id: v })} />
        <CheckField path={`${p}.scope`} label="One set for each player" readOnly={readOnly}
          checked={s.scope === 'player'} onChange={on => upd(on ? { ...s, scope: 'player' } : omitScope(s))} />
        <p className="dz-hint">Each piece then has an owner (the player it was made for). Its starting zone must be a zone that belongs to each player.</p>
        <SelectField
          path={`${p}.zone`}
          label="Starts in zone"
          hint={s.scope === 'player' ? 'Choose one of the zones that belong to each player.' : 'Only shared zones can hold the starting pieces.'}
          value={s.zone}
          options={[
            ...(startZones.some(z => z.id === s.zone) ? [] : [{ value: s.zone, label: s.zone || 'Choose a zone' }]),
            ...startZones.map(z => ({ value: z.id, label: z.label || z.id })),
          ]}
          onChange={v => upd({ ...s, zone: v })}
        />
        {/* A piece with a sheet says how many in the sheet's own row ("\u00D7 2 decks"), once. */}
        {!(inDrawer && readSheet(s) !== null) && <NumberField path={`${p}.count`} label="Copies of each" min={1} value={s.count ?? 1} onChange={v => upd({ ...s, count: v })} />}
        <ProductEditor path={`${p}.product`} set={s} readOnly={readOnly} onChange={upd} />
        <ItemsEditor path={p} set={s} onChange={upd} />
        <KeyValueRows
          path={`${p}.props`}
          label="Fixed properties"
          hint="Facts about each piece that never change, such as a suit or a point value."
          addLabel="Add a fixed property"
          rows={s.props ?? {}}
          readOnly={readOnly}
          onChange={r => upd({ ...s, props: onlyScalars(r) })}
        />
        {!inDrawer && <ValueList path={`${p}.vars`} def={def} owner={{ kind: 'piece', id: s.id }} update={update} />}
        <BehaviourEditor path={p} scope="type" value={{ abilities: s.abilities, rules: s.rules, modifiers: s.modifiers }}
          onChange={b => {
            const n: ComponentSet = { ...s }
            delete n.abilities; delete n.rules; delete n.modifiers
            if (b.abilities) n.abilities = b.abilities
            if (b.rules) n.rules = b.rules
            if (b.modifiers) n.modifiers = b.modifiers
            upd(n)
          }} />
        <WhenControl path={`${p}.when`} noun="piece type" when={s.when} onChange={v => { const n = { ...s }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}

/** The editing form of one board (spaces, links, picture). */
export function BoardFields({ def, index: i, update, inDrawer = false }: ItemProps & { inDrawer?: boolean }) {
  const { readOnly } = useDesigner()
  const diags = useFieldDiagnostics('boards')
  const b = (def.boards ?? [])[i]
  const p = `boards[${i}]`
  const artName = def.style?.boards?.[b.id]?.image
  const artId = artName ? def.assets?.find(a => a.name === artName)?.id : undefined
  const edit = (fn: (x: BoardDef) => BoardDef): void => update(d => ({ ...d, boards: (d.boards ?? []).map((x, k) => (k === i ? fn(x) : x)) }))
  const own = diags.filter(d => d.path === p)
  return (
    <>
        {!inDrawer && <WhoSees whose={b.scope ?? 'shared'} seen={b.visibility ?? 'public'} counts={b.counts ?? 'public'} disabled={readOnly}
          onWhose={v => edit(x => withBoardWho(x, v, seenAfterWhose(v, x.visibility ?? 'public'), countsAfterWhose(v, x.counts ?? 'public')))}
          onSeen={v => edit(x => withBoardWho(x, x.scope ?? 'shared', v, x.counts ?? 'public'))}
          onCounts={v => edit(x => withBoardWho(x, x.scope ?? 'shared', x.visibility ?? 'public', v))} />}
        <CheckField path={`${p}.live`} label="Live: pieces on this board have their rules switched on" readOnly={readOnly}
          checked={b.live ?? false} onChange={on => edit(x => { const n = { ...x }; if (on) n.live = true; else delete n.live; return n })} />
        <BoardEditor inDrawer={inDrawer} board={b} index={i} edit={edit} imageUrl={artId ? assetUrl(artId) : null} />
        {!inDrawer && <ValueList path={`${p}.vars`} def={def} owner={{ kind: 'board', id: b.id }} whose={b.scope ?? 'shared'} update={update} />}
        <WhenControl path={`${p}.when`} noun="board" when={b.when} onChange={v => edit(x => { const n = { ...x }; if (v === undefined) delete n.when; else n.when = v; return n })} />
        <DiagnosticList items={own} />
    </>
  )
}
