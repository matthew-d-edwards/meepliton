import type { BoardDef, ComponentSet, GameDefinition, Json, VarDef, ZoneDef, ZoneScope, ZoneVisibility } from '../../../engine/types'
import { CheckField, NumberField, SegField, SelectField, TextField, uniqueId } from '../fields'
import { useDesigner, fieldId } from '../context'
import { ChipInput, DiagnosticList, ListItem, Section, moveItem } from '../ui'
import { WhenControl } from '../slots/WhenControl'
import { BaseElements, replacesTag } from './BaseElements'
import { BehaviourEditor } from './BehaviourEditor'
import { ItemsEditor } from './ItemsEditor'
import { useFieldDiagnostics } from '../context'
import { assetUrl } from '../api'
import { ExprSlot } from '../slots/RuleSlot'
import { BoardEditor } from './BoardEditor'
import { KeyValueRows, parseScalar, renameKey, replaceAt } from './kv'
import { DeclaredValues, PropertyFields, stripDecl } from './PropertyDecl'
import type { Scalar } from './kv'

interface Props { def: GameDefinition; update: (fn: (d: GameDefinition) => GameDefinition) => void }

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

/** Pieces for a whole table: per-player sets repeat once for every player (counted at the largest table). */
function tableCount(s: ComponentSet, players: number): number {
  return setCount(s) * (s.scope === 'player' ? players : 1)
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

export function PiecesTab({ def, update }: Props) {
  const { readOnly, base } = useDesigner()
  const total = def.components.reduce((n, s) => n + tableCount(s, def.meta.maxPlayers), 0)
  const boards = def.boards ?? []
  const diags = useFieldDiagnostics('boards')

  const setComponents = (fn: (l: ComponentSet[]) => ComponentSet[]): void => update(d => ({ ...d, components: fn(d.components) }))
  const setBoards = (fn: (l: BoardDef[]) => BoardDef[]): void => update(d => ({ ...d, boards: fn(d.boards ?? []) }))
  const setZones = (fn: (l: ZoneDef[]) => ZoneDef[]): void => update(d => ({ ...d, zones: fn(d.zones) }))
  const setVars = (fn: (l: VarDef[]) => VarDef[]): void => update(d => ({ ...d, vars: fn(d.vars) }))

  return (
    <div className="dz-form">
      <Section title="Component sets" hint="Cards, tokens, tiles. Describe a set once and the game makes every piece. Name single pieces as items to give each its own properties and abilities." paths={['components']}>
        <ul className="dz-list">
          {def.components.map((s, i) => {
            const p = `components[${i}]`
            return (
              <ListItem key={i} path={p} noun="set" index={i} count={def.components.length} title={s.id} summary={s.scope === 'player' ? `${setCount(s)} per player` : `${setCount(s)} pieces`}
                when={s.when} tags={replacesTag(def, base, 'components', s.id)}
                onMove={d => setComponents(l => moveItem(l, i, d))} onRemove={() => setComponents(l => l.filter((_, j) => j !== i))}>
                <PieceTypeFields def={def} index={i} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setComponents(l => [...l, { id: uniqueId('set', l.map(x => x.id)), zone: def.zones.find(z => z.scope === 'shared' && z.id)?.id ?? '', product: {}, count: 1 }])}>Add a component set</button>
        )}
        <BaseElements section="components" noun="piece type" def={def} update={update} />
        <p className={total > 2000 ? 'dz-count dz-count-warn' : 'dz-count'}>
          {total > 2000 && <span aria-hidden="true">{'\u25B2'} </span>}
          {total > 2000 ? `Warning: Over the 2,000 component limit (${total} pieces).` : `${total} pieces in total`}
        </p>
        <DiagnosticList items={useFieldDiagnostics('components')} />
      </Section>

      <Section title="Boards and maps" hint="A board is a set of spaces joined by links. Start from a ready-made layout (grid, honeycomb, track), draw your own map, or both. Every space works like a zone, so pieces can move onto it." paths={['boards']}>
        <ul className="dz-list">
          {boards.map((b, i) => {
            const p = `boards[${i}]`
            const counted = (b.spaces?.length ?? 0)
            return (
              <ListItem key={i} path={p} noun="board" index={i} count={boards.length} title={b.id} when={b.when} tags={replacesTag(def, base, 'boards', b.id)}
                summary={`${b.generate ? b.generate.kind : 'hand-made'}${counted ? ` + ${counted} space${counted === 1 ? '' : 's'}` : ''}`}
                onMove={d => setBoards(l => moveItem(l, i, d))} onRemove={() => setBoards(l => l.filter((_, j) => j !== i))}>
                <BoardFields def={def} index={i} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBoards(l => [...l, { id: uniqueId('board', l.map(x => x.id)), label: 'Board', generate: { kind: 'grid', rows: 8, cols: 8 } }])}>Add a board</button>
        )}
        <BaseElements section="boards" noun="board" def={def} update={update} />
        <p className="dz-hint">To show a picture behind a board, choose one in the Look and art tab.</p>
        <DiagnosticList items={diags.filter(d => d.path === 'boards')} />
      </Section>

      <Section title="Zones" hint="Places where pieces can be: a deck, a hand, a table row." paths={['zones']}>
        <ul className="dz-list">
          {def.zones.map((z, i) => {
            const p = `zones[${i}]`
            return (
              <ListItem key={i} path={p} noun="zone" index={i} count={def.zones.length} title={z.id} summary={`${z.scope === 'shared' ? 'shared' : 'each player'} \u00b7 ${z.layout ?? 'pile'}${z.live ? ' \u00b7 live' : ''}`}
                when={z.when} tags={replacesTag(def, base, 'zones', z.id)}
                onMove={d => setZones(l => moveItem(l, i, d))} onRemove={() => setZones(l => l.filter((_, j) => j !== i))}>
                <ZoneFields def={def} index={i} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setZones(l => [...l, { id: uniqueId('zone', l.map(x => x.id)), label: '', scope: 'shared', visibility: 'public', layout: 'row' }])}>Add a zone</button>
        )}
      </Section>

      <BaseElements section="zones" noun="zone" def={def} update={update} />

      <Section title="Variables" hint="Numbers, words or yes/no values the game remembers, such as score." paths={['vars']}>
        <ul className="dz-list">
          {def.vars.map((v, i) => {
            const p = `vars[${i}]`
            return (
              <ListItem key={i} path={p} noun="variable" index={i} count={def.vars.length} title={v.id} summary={`${v.scope === 'shared' ? 'whole game' : 'each player'}`}
                when={v.when} tags={replacesTag(def, base, 'vars', v.id)}
                onMove={d => setVars(l => moveItem(l, i, d))} onRemove={() => setVars(l => l.filter((_, j) => j !== i))}>
                <VarFields def={def} index={i} update={update} />
              </ListItem>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setVars(l => [...l, { id: uniqueId('score', l.map(x => x.id)), label: '', scope: 'player', initial: 0, show: true }])}>Add a variable</button>
        )}
        <BaseElements section="vars" noun="variable" def={def} update={update} />
      </Section>
    </div>
  )
}

type UpdateFn = (fn: (d: GameDefinition) => GameDefinition) => void
interface ItemProps { def: GameDefinition; index: number; update: UpdateFn }

/** The editing form of one piece type (a component set). Shared by the tabbed editor and the Workshop inspector. */
export function PieceTypeFields({ def, index: i, update }: ItemProps) {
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
        <NumberField path={`${p}.count`} label="Copies of each" min={1} value={s.count ?? 1} onChange={v => upd({ ...s, count: v })} />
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
        <DeclaredValues
          path={`${p}.state`}
          label="Changeable values"
          hint="Values each piece remembers and your rules can change, such as which way a tile is turned or whether it is wounded. Say what each can be, and where it starts."
          addLabel="Add a changeable value"
          rows={s.state ?? {}}
          def={def}
          onChange={r => { const n = { ...s }; if (Object.keys(r).length === 0) delete n.state; else n.state = r; upd(n) }}
        />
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
/** Whose a place container is and who sees its pieces: the same two fields for a zone and for a board. */
function WhoFields({ path, noun, scope, visibility, onChange }: { path: string; noun: 'zone' | 'board'; scope: ZoneScope; visibility: ZoneVisibility; onChange: (scope: ZoneScope, visibility: ZoneVisibility) => void }) {
  const { readOnly } = useDesigner()
  return (
    <>
      <SegField
        path={`${path}.scope`} label={`Whose ${noun} is it?`} readOnly={readOnly} value={scope}
        options={[{ value: 'shared', label: 'Shared by everyone' }, { value: 'player', label: 'One for each player' }]}
        onChange={v => onChange(v, v === 'shared' && visibility === 'owner' ? 'public' : visibility)}
      />
      <SelectField
        path={`${path}.visibility`} label="Who sees the cards?" value={visibility}
        options={[
          { value: 'public', label: 'Everyone sees all cards' },
          { value: 'owner', label: 'Only the owner', disabled: scope === 'shared' },
          { value: 'hidden', label: 'Nobody (face down)' },
          { value: 'top', label: 'Only the top card' },
        ]}
        onChange={v => onChange(scope, v)}
      />
    </>
  )
}

export function BoardFields({ def, index: i, update }: ItemProps) {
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
        <WhoFields path={p} noun="board" scope={b.scope ?? 'shared'} visibility={b.visibility ?? 'public'}
          onChange={(scope, visibility) => edit(x => { const n = { ...x }; if (scope === 'shared') delete n.scope; else n.scope = scope; if (visibility === 'public') delete n.visibility; else n.visibility = visibility; return n })} />
        <CheckField path={`${p}.live`} label="Live: pieces on this board have their rules switched on" readOnly={readOnly}
          checked={b.live ?? false} onChange={on => edit(x => { const n = { ...x }; if (on) n.live = true; else delete n.live; return n })} />
        <BoardEditor board={b} index={i} edit={edit} imageUrl={artId ? assetUrl(artId) : null} />
        <DeclaredValues
          path={`${p}.state`}
          label="Changeable values of each space"
          hint="Facts every space of this board remembers, such as whether it is flooded. Each space starts with the value given here."
          addLabel="Add a changeable value"
          rows={b.state ?? {}}
          def={def}
          onChange={r => edit(x => { const n = { ...x }; if (Object.keys(r).length === 0) delete n.state; else n.state = r; return n })}
        />
        <WhenControl path={`${p}.when`} noun="board" when={b.when} onChange={v => edit(x => { const n = { ...x }; if (v === undefined) delete n.when; else n.when = v; return n })} />
        <DiagnosticList items={own} />
    </>
  )
}

/** The editing form of one zone (a place). */
export function ZoneFields({ def, index: i, update }: ItemProps) {
  const z = def.zones[i]
  const p = `zones[${i}]`
  const upd = (n: ZoneDef): void => update(d => ({ ...d, zones: replaceAt(d.zones, i, n) }))
  const { readOnly } = useDesigner()
  return (
    <>
        <div className="dz-grid-2">
          <TextField path={`${p}.id`} slug label="Name" value={z.id} onChange={v => upd({ ...z, id: v })} />
          <TextField path={`${p}.label`} label="Label shown to players" value={z.label ?? ''} onChange={v => upd({ ...z, label: v })} />
        </div>
        <WhoFields path={p} noun="zone" scope={z.scope} visibility={z.visibility} onChange={(scope, visibility) => upd({ ...z, scope, visibility })} />
        <SegField
          path={`${p}.layout`} label="Layout" readOnly={readOnly} value={z.layout ?? 'pile'}
          options={[{ value: 'pile', label: '\u25A3 Pile' }, { value: 'row', label: '\u25AD\u25AD\u25AD Row' }, { value: 'fan', label: '\u2312 Fan' }]}
          onChange={v => upd({ ...z, layout: v })}
        />
        <CheckField path={`${p}.live`} label="Live: pieces here have their rules switched on" readOnly={readOnly}
          checked={z.live ?? false} onChange={on => { const n = { ...z }; if (on) n.live = true; else delete n.live; upd(n) }} />
        <p className="dz-hint">Piece rules and modifiers only work while the piece is in a live zone or board, for example an area for pieces in play. Hands and decks are usually not live.</p>
        <DeclaredValues
          path={`${p}.state`}
          label="Changeable values of this place"
          hint="Facts about the place itself that rules can change, such as whether a market is open. Everyone can see them."
          addLabel="Add a changeable value"
          rows={z.state ?? {}}
          def={def}
          onChange={r => { const n = { ...z }; if (Object.keys(r).length === 0) delete n.state; else n.state = r; upd(n) }}
        />
        <WhenControl path={`${p}.when`} noun="zone" when={z.when} onChange={v => { const n = { ...z }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}

/** The editing form of one variable (a value). */
export function VarFields({ def, index: i, update }: ItemProps) {
  const { readOnly } = useDesigner()
  const v = def.vars[i]
  const p = `vars[${i}]`
  const upd = (n: VarDef): void => update(d => ({ ...d, vars: replaceAt(d.vars, i, n) }))
  return (
    <>
        <div className="dz-grid-2">
          <TextField path={`${p}.id`} slug label="Name" value={v.id} onChange={x => upd({ ...v, id: x })} />
          <TextField path={`${p}.label`} label="Label shown to players" value={v.label ?? ''} onChange={x => upd({ ...v, label: x })} />
        </div>
        <SegField
          path={`${p}.scope`} label="Kept for" readOnly={readOnly} value={v.scope}
          options={[{ value: 'shared', label: 'The whole game' }, { value: 'player', label: 'Each player' }]}
          onChange={x => upd({ ...v, scope: x, visibility: x === 'shared' && v.visibility === 'owner' ? 'public' : v.visibility })}
        />
        <CheckField path={`${p}.compute`} label="Worked out automatically (calculated from other values, never set directly)" readOnly={readOnly}
          checked={v.compute !== undefined}
          onChange={on => { const n = { ...v }; if (on) { delete n.initial; n.compute = '' } else { delete n.compute; n.initial = 0 } upd(n) }} />
        {v.compute !== undefined ? (
          <ExprSlot path={`${p}.compute`} label="How it is worked out" value={v.compute}
            params={v.scope === 'player' ? ['player'] : []}
            hint={v.scope === 'player' ? 'It is recalculated each time it is read, once for each player. Example: count(player.hand) * 2' : 'It is recalculated each time it is read.'}
            onChange={x => upd({ ...v, compute: x ?? '' })} />
        ) : (
          <PropertyFields path={p} value={v} noun="value" readOnly={readOnly} def={def}
            onChange={n => upd({ ...stripDecl(v), ...n })} />
        )}
        <SelectField
          path={`${p}.visibility`} label="Who can see it"
          value={v.visibility ?? 'public'}
          options={[
            { value: 'public', label: 'Everyone' },
            { value: 'owner', label: 'Only that player', disabled: v.scope === 'shared' },
            { value: 'hidden', label: 'Nobody (only the rules can use it)' },
          ]}
          onChange={x => upd({ ...v, visibility: x === 'public' ? undefined : x })}
        />
        <CheckField path={`${p}.show`} label="Show to players" readOnly={readOnly} checked={v.show ?? false} onChange={x => upd({ ...v, show: x })} />
        <WhenControl path={`${p}.when`} noun="variable" when={v.when} onChange={x => { const n = { ...v }; if (x === undefined) delete n.when; else n.when = x; upd(n) }} />
    </>
  )
}
