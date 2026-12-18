// The one list of values: what a piece type, a zone or a board's spaces or links remember (format reference, 33.1).
// An entry is a name, a kind (PropertyFields), who it is seen by (33.2) and, on a board, whether it is on the spaces or the links.
import { useState } from 'react'
import type { GameDefinition, ValueDef } from '../../../engine/types'
import { valuesOf, withValues } from '../../../engine/values'
import type { ValueOwner } from '../../../engine/values'
import { useDesigner, useFieldDiagnostics, fieldId } from '../context'
import { TextField } from '../fields'
import { DiagnosticList } from '../ui'
import { DECLARED_KINDS, addDeclaredValue } from '../workshop/commands'
import { Fold } from '../workshop/drawer/Fold'
import { Group, Pick, Seg } from '../workshop/drawer/controls'
import { SeenBy } from '../workshop/drawer/WhoSees'
import { PropertyFields } from './PropertyDecl'
import type { Decl } from './PropertyDecl'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

/** Keeps what is not part of the declaration when the kind editor hands back a fresh declaration. */
function withDecl(old: ValueDef, n: Decl): ValueDef {
  const out: ValueDef = { id: old.id, ...n }
  if (old.on) out.on = old.on
  if (old.visibility) out.visibility = old.visibility
  return out
}

function Entry({ path, def, v, home, canOwn, onChange, onRemove, otherIds }: {
  path: string; def: GameDefinition; v: ValueDef; home: ValueOwner['kind']; canOwn: boolean; onChange: (n: ValueDef) => void; onRemove: () => void; otherIds: string[]
}) {
  const { readOnly } = useDesigner()
  const { id, on, visibility, ...decl } = v
  const set = (patch: Partial<ValueDef>): void => {
    const n: ValueDef = { ...v, ...patch }
    for (const k of Object.keys(n) as (keyof ValueDef)[]) if (n[k] === undefined) delete n[k]
    onChange(n)
  }
  return (
    <li className="dz-subitem" aria-label={v.id}>
      <TextField path={`${path}.id`} slug label="Name" value={v.id} onChange={x => { if (x !== v.id && !otherIds.includes(x)) set({ id: x }) }} />
      <PropertyFields path={path} value={decl as Decl} noun="value" readOnly={readOnly} def={def} onChange={n => onChange(withDecl(v, n))} />
      <SeenBy seen={visibility ?? 'public'} canOwn={canOwn} disabled={readOnly} onSeen={x => set({ visibility: x === 'public' ? undefined : x })} />
      {home === 'board' && (
        <Seg<'space' | 'link'> label="On" value={on === 'link' ? 'link' : 'space'} disabled={readOnly}
          options={[{ value: 'space', label: 'Spaces' }, { value: 'link', label: 'Links' }]}
          onChange={x => set({ on: x === 'link' ? 'link' : undefined })} />
      )}
      <DiagnosticFor path={path} />
      {!readOnly && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onRemove}>Remove {id}</button>}
    </li>
  )
}

function DiagnosticFor({ path }: { path: string }) {
  const diags = useFieldDiagnostics(path).filter(d => d.path === path)
  return <DiagnosticList items={diags} />
}

/**
 * The values of one piece type, zone or board. `whose` is the container's own scope: "owner" is offered only where there is one
 * (a piece always has one; a zone or board that is shared has none).
 */
export function ValueList({ path, def, owner, whose, update }: { path: string; def: GameDefinition; owner: ValueOwner; whose?: 'shared' | 'player'; update: Update }) {
  const { readOnly } = useDesigner()
  const [open, setOpen] = useState(false)
  const vars = valuesOf(def, owner)
  const canOwn = owner.kind === 'piece' || whose === 'player'
  const write = (next: ValueDef[]): void => update(d => withValues(d, owner, next))
  const add = (kind: (typeof DECLARED_KINDS)[number]['id']): void => {
    setOpen(true)
    update(d => addDeclaredValue(d, owner, kind)?.def ?? d)
  }
  return (
    <Group title="Values">
      {!readOnly && (
        <Pick label="Add" value="" options={[{ value: '', label: 'Choose...' }, ...DECLARED_KINDS.map(k => ({ value: k.id, label: k.label }))]}
          onChange={v => { if (v) add(v as (typeof DECLARED_KINDS)[number]['id']) }} />
      )}
      {vars.length > 0 && (
        <Fold title="Edit" count={vars.length} defaultOpen={false} open={open || undefined} onToggle={setOpen}>
          <ul className="dz-sublist" id={fieldId(path)} tabIndex={-1}>
            {vars.map((v, k) => (
              <Entry key={k} path={`${path}[${k}]`} def={def} v={v} home={owner.kind} canOwn={canOwn}
                otherIds={vars.filter((_, j) => j !== k).map(x => x.id)}
                onChange={n => write(vars.map((x, j) => (j === k ? n : x)))} onRemove={() => write(vars.filter((_, j) => j !== k))} />
            ))}
          </ul>
        </Fold>
      )}
    </Group>
  )
}

