// The one list of values: what a piece type, a zone or a board's spaces or links remember (format reference, 33.1).
// An entry is a name, a kind (PropertyFields), who it is seen by (33.2) and, on a board, whether it is on the spaces or the links.
import { useContext, useState } from 'react'
import type { GameDefinition, ValueDef, VarDef } from '../../../engine/types'
import { columnNamesOf, valuesOf, withValues } from '../../../engine/values'
import type { ValueOwner } from '../../../engine/values'
import { useDesigner, useFieldDiagnostics, fieldId } from '../context'
import { CheckField, NumberField, SelectField, TextField, uniqueId } from '../fields'
import { ExprSlot } from '../slots/RuleSlot'
import { DiagnosticList } from '../ui'
import { DECLARED_KINDS, addDeclaredValue, slug } from '../workshop/commands'
import { hasAlternatives, numberProps, presetOf, readTotal, totalCompute } from '../workshop/total'
import type { Total } from '../workshop/total'
import { usesOf } from '../workshop/model'
import { useRuleText } from '../workshop/advanced'
import { WorkshopContext } from '../workshop/ctx'
import { Fold } from '../workshop/drawer/Fold'
import { Picker } from '../workshop/Picker'
import { Group, Seg } from '../workshop/drawer/controls'
import { tableAfterWho } from '../workshop/drawer/placeModel'
import { SeenBy } from '../workshop/drawer/WhoSees'
import { PropertyFields } from './PropertyDecl'
import type { Decl } from './PropertyDecl'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

/** What a game's own value carries besides its declaration (a label, whether it shows, how it is worked out): kept when the kind editor hands back a fresh declaration. */
type Row = ValueDef & Partial<Pick<VarDef, 'scope' | 'label' | 'show' | 'compute' | 'display' | 'icon' | 'when'>>
const KEPT = ['on', 'visibility', 'scope', 'label', 'show', 'compute', 'display', 'icon', 'when'] as const

function withDecl(old: Row, n: Decl): Row {
  const out: Row = { id: old.id, ...n }
  const o = out as unknown as Record<string, unknown>
  for (const k of KEPT) if (old[k] !== undefined) o[k] = old[k]
  return out
}

function Entry({ path, def, v, home, canOwn, onChange, onRemove, otherIds, columns }: {
  path: string; def: GameDefinition; v: Row; home: ValueOwner['kind']; canOwn: boolean; onChange: (n: Row) => void; onRemove: () => void; otherIds: string[]
  /** Columns of the same piece's sheet: a name they have is not free. */
  columns: string[]
}) {
  const [note, setNote] = useState('')
  const { readOnly } = useDesigner()
  const ws = useContext(WorkshopContext)
  const { id, on, visibility, scope, label, show, compute, display, icon, when, ...decl } = v
  const set = (patch: Partial<Row>): void => {
    const n: Row = { ...v, ...patch }
    for (const k of Object.keys(n) as (keyof Row)[]) if (n[k] === undefined) delete n[k]
    onChange(n)
  }
  const calc = compute !== undefined
  // Worked out from the pieces kept in a place: no rule changes it, and the place says whose it is.
  const total = home === 'game' ? readTotal(def, { scope: scope ?? 'shared', compute }) : null
  const calculated = (formula: string, whose: VarDef['scope'] | undefined = scope): Row => {
    const n: Row = { id: v.id, ...(whose ? { scope: whose } : {}) }
    if (label) n.label = label; if (show) n.show = show; if (when !== undefined) n.when = when
    if (visibility && (whose === 'player' || visibility !== 'owner')) n.visibility = visibility
    n.compute = formula
    return n
  }
  const asTotal = (t: Total): Row => calculated(totalCompute(def, t), def.zones.find(z => z.id === t.place)?.scope)
  // A formula is typed text: it waits behind "Show rule text" (unless the value already has one).
  const ruleText = useRuleText()
  return (
    <li className="dz-subitem" aria-label={v.id}>
      {home === 'game'
        // One name. Its short form (what rules write) follows it until something reads the value.
        ? <TextField path={`${path}.label`} label="Name" value={label ?? ''} onChange={x => {
          const free = x.trim() !== '' && usesOf(def, { kind: 'value', id: v.id }).length === 0
          const next = free ? uniqueId(slug(x), otherIds) : v.id
          set(next !== v.id ? { id: next, label: x } : { label: x })
        }} />
        : <TextField path={`${path}.id`} slug label="Name" value={v.id} hint={note || undefined} onChange={x => {
          if (x === v.id) return
          const clash = otherIds.includes(x) || columns.includes(x)
          setNote(clash ? `\u201C${x}\u201D is already a ${columns.includes(x) ? 'column of this piece' : 'value here'}. Pick another name.` : '')
          if (!clash) set({ id: x })
        }} />}
      {home === 'game' && !total && (
        <Seg<'shared' | 'player'> label="Whose" name={v.id} value={scope === 'player' ? 'player' : 'shared'} disabled={readOnly}
          options={[{ value: 'shared', label: 'Nobody \u2014 shared' }, { value: 'player', label: 'Each player' }]}
          onChange={x => set({ scope: x, visibility: x === 'shared' && visibility === 'owner' ? undefined : visibility })} />
      )}
      {home === 'game' && !total && (ruleText || calc) && (
        <CheckField path={`${path}.compute`} label="Calculated" readOnly={readOnly} checked={calc}
          onChange={x => { if (x) onChange(calculated('')); else { const n = calculated(''); delete n.compute; n.initial = 0; onChange(n) } }} />
      )}
      {calc && !total
        ? <ExprSlot path={`${path}.compute`} label="Formula" value={compute} params={scope === 'player' ? ['player'] : []} onChange={x => set({ compute: x ?? '' })} />
        : (
          <PropertyFields path={path} value={decl as Decl} noun="value" readOnly={readOnly} def={def} onChange={n => onChange(withDecl(total ? { ...v, compute: undefined } : v, n))}
            extra={home === 'game' ? {
              label: def.zones.length === 0 ? 'A total of pieces in a place (add a place first)' : 'A total of pieces in a place', active: total !== null, disabled: def.zones.length === 0,
              onPick: () => onChange(asTotal({ place: (def.zones.find(z => z.scope === (scope ?? 'shared')) ?? def.zones[0]).id, prop: numberProps(def)[0] ?? '' })),
              children: total && (
                <>
                  <SelectField path={`${path}.compute`} label="Total of" value={total.prop} options={[{ value: '', label: 'How many pieces' }, ...numberProps(def).map(p => ({ value: p, label: p }))]}
                    onChange={p => onChange(asTotal({ place: total.place, prop: p, ...(p !== '' && hasAlternatives(def, p) ? { limit: total.limit ?? presetOf(def, p)?.limit } : {}) }))} />
                  {(total.limit !== undefined || (total.prop !== '' && hasAlternatives(def, total.prop))) && <NumberField path={`${path}.limit`} label="Best total not over" required hint={total.limit === undefined ? 'Required' : undefined} min={-1000000} max={1000000} value={total.limit} onChange={n => onChange(asTotal({ ...total, limit: n }))} />}
                  <SelectField path={`${path}.place`} label="In" value={total.place} options={def.zones.map(z => ({ value: z.id, label: z.label || z.id }))} onChange={z => onChange(asTotal({ ...total, place: z }))} />
                </>
              ),
            } : undefined} />
        )}
      <SeenBy name={v.id} seen={visibility ?? 'public'} canOwn={canOwn} disabled={readOnly} onSeen={x => set({ visibility: x === 'public' ? undefined : x })} />
      {home === 'board' && (
        <Seg<'space' | 'link'> label="On" name={v.id} value={on === 'link' ? 'link' : 'space'} disabled={readOnly}
          options={[{ value: 'space', label: 'Spaces' }, { value: 'link', label: 'Links' }]}
          onChange={x => set({ on: x === 'link' ? 'link' : undefined })} />
      )}
      {home === 'game' && <CheckField path={`${path}.show`} label="Show" readOnly={readOnly} checked={show ?? false} onChange={x => set({ show: x ? true : undefined })} />}
      <DiagnosticFor path={path} />
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => (home === 'game' && ws ? ws.requestDelete({ kind: 'value', id }) : onRemove())}>Remove {id}</button>}
    </li>
  )
}

function DiagnosticFor({ path }: { path: string }) {
  const diags = useFieldDiagnostics(path).filter(d => d.path === path)
  return <DiagnosticList items={diags} />
}

/**
 * The values of one piece type, zone, board, or the game itself (`owner.kind === 'game'`, whose `id` says shared or player values).
 * `whose` is the container's own scope: "owner" is offered only where there is one (a piece always has one; a zone or board that is shared has none).
 */
export function ValueList({ path, def, owner, whose, update, startOpen = false, title = 'Values', only }: {
  path: string; def: GameDefinition; owner: ValueOwner; whose?: 'shared' | 'player'; update: Update; startOpen?: boolean; title?: string; /** One value's own line: that value, not the list. */ only?: string
}) {
  const { readOnly } = useDesigner()
  const [open, setOpen] = useState(startOpen)
  const vars = valuesOf(def, owner)
  const game = owner.kind === 'game'
  // A number every card carries is a column of its sheet; what a piece keeps and changes while playing is a different thing, and says so.
  const changing = owner.kind === 'piece' && title === 'Values'
  const canOwn = owner.kind === 'piece' || (game ? owner.id === 'player' : whose === 'player')
  // A game value that changes hands leaves (or joins) the table's own boxes: a player's value shows in the player's panel.
  const write = (next: ValueDef[]): void => update(d => {
    const out = withValues(d, owner, next)
    if (!game) return out
    return (next as Row[]).reduce((acc, v) => (v.id && (v.scope === 'player') !== (owner.id === 'player') ? tableAfterWho(acc, v.id, v.scope === 'player' ? 'player' : 'shared', 'value') : acc), out)
  })
  // A game value is told apart from the others by its place in the game's one list of values; so are its problems.
  const at = game ? def.vars.flatMap((v, i) => (v.scope === owner.id ? [i] : [])) : []
  const taken = game ? def.vars.map(x => x.id) : vars.map(x => x.id)
  const [askAt, setAskAt] = useState<{ x: number; y: number } | null>(null)
  const add = (kind: (typeof DECLARED_KINDS)[number]['id']): void => {
    setOpen(true)
    update(d => addDeclaredValue(d, owner, kind)?.def ?? d)
  }
  return (
    <Group title={changing ? 'Changes in play' : title}>
      {!readOnly && (
        <div className="dz-dr-row">
          <button type="button" className="dz-quiet" aria-haspopup="listbox" aria-expanded={askAt !== null} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAskAt({ x: r.left, y: r.bottom + 4 }) }}>{changing ? '+ Add one that changes' : '+ Add a value'}</button>
          {askAt && <Picker title="Add a value" nodes={DECLARED_KINDS.map(k => ({ id: k.id, label: k.label, value: k.id }))} at={askAt} onClose={() => setAskAt(null)} onPick={n => { setAskAt(null); add(n.value as (typeof DECLARED_KINDS)[number]['id']) }} />}
        </div>
      )}
      {vars.length > 0 && (
        <Fold title="Edit" count={only ? undefined : vars.length} defaultOpen={false} open={open || undefined} onToggle={setOpen}>
          <ul className="dz-sublist" id={fieldId(path)} tabIndex={-1}>
            {vars.map((v, k) => (only === undefined || v.id === only) && (
              <Entry key={k} path={game ? `vars[${at[k]}]` : `${path}[${k}]`} def={def} v={v} home={owner.kind} canOwn={canOwn}
                otherIds={taken.filter(x => x !== v.id)} columns={owner.kind === 'piece' ? columnNamesOf(def.components.find(c => c.id === owner.id)) : []}
                onChange={n => write(vars.map((x, j) => (j === k ? n : x)))} onRemove={() => write(vars.filter((_, j) => j !== k))} />
            ))}
          </ul>
        </Fold>
      )}
    </Group>
  )
}
