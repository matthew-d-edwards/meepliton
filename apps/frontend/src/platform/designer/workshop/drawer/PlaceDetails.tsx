// A place's Details tab: plain switches and steppers for what the old menu offered. Grouped under three short headings.
import { useState } from 'react'
import type { GameDefinition, Json, ZoneDef } from '../../../../engine/types'
import { WhenControl } from '../../slots/WhenControl'
import { DeclaredValues } from '../../tabs/PropertyDecl'
import { useWorkshop } from '../ctx'
import * as C from '../commands'
import { Fold } from './Fold'
import { Group, Pick, Seg, Stepper, Switch, Text } from './controls'
import { Seen, limitOf, setLimit, setSeen, setShuffle, shuffleAtStart } from './placeModel'
import { useEdit } from './useEdit'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

/** "Add value": the kinds a changeable value can be, then the list of them. Used by places and boards (pieces keep theirs in Advanced). */
export function ValuesBlock({ def, kind, id, state, onState, field = 'state' }: { def: GameDefinition; kind: 'place' | 'board'; id: string; state: Record<string, Json> | undefined; onState: (r: Record<string, Json>) => void; /** `linkState`: the values of a board's links, not its spaces (section 25). */ field?: 'state' | 'linkState' }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const [open, setOpen] = useState(false)
  const n = Object.keys(state ?? {}).length
  return (
    <Group title={field === 'linkState' ? 'Link values' : 'Values'}>
      {!ws.readOnly && (
        <Pick label="Add" value="" options={[{ value: '', label: 'Choose...' }, ...C.DECLARED_KINDS.map(k => ({ value: k.id, label: k.label }))]}
          onChange={v => { if (v) { setOpen(true); edit.quiet(field === 'linkState' ? 'Add a link value' : 'Add a value', d => C.addDeclaredValue(d, { kind, id }, v as (typeof C.DECLARED_KINDS)[number]['id'], field)) } }} />
      )}
      {n > 0 && (
        <Fold title="Edit" count={n} defaultOpen={false} open={open || undefined} onToggle={setOpen}>
          <DeclaredValues path={`${kind === 'place' ? 'zones' : 'boards'}[${(kind === 'place' ? def.zones : def.boards ?? []).findIndex(x => x.id === id)}].${field}`}
            label={field === 'linkState' ? 'Link values' : 'Changeable values'} hint="" addLabel="Add a number" rows={state ?? {}} def={def} onChange={onState} />
        </Fold>
      )}
    </Group>
  )
}

export function PlaceDetails({ def, index: i, update }: { def: GameDefinition; index: number; update: Update }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const z = def.zones[i]
  const ro = ws.readOnly
  const limit = limitOf(def, z.id)
  const here = def.components.filter(c => c.zone === z.id)
  const upd = (n: ZoneDef): void => update(d => ({ ...d, zones: d.zones.map((x, j) => (j === i ? n : x)) }))
  const addable = def.components.filter(c => c.zone !== z.id)
  return (
    <>
      <Text label="Label" value={z.label ?? ''} disabled={ro} onChange={v => upd({ ...z, label: v })} />
      <Group title="Who sees">
        <Seg label="Whose" value={z.scope} disabled={ro} options={[{ value: 'shared', label: 'Shared' }, { value: 'player', label: 'Each player' }]}
          onChange={v => upd({ ...z, scope: v, visibility: v === 'shared' && z.visibility === 'owner' ? 'public' : z.visibility })} />
        <Seg<Seen> label="Seen by" value={z.visibility} disabled={ro}
          options={[{ value: 'public', label: 'All' }, { value: 'owner', label: 'Owner', disabled: z.scope === 'shared' }, { value: 'top', label: 'Top only' }, { value: 'hidden', label: 'None' }]}
          onChange={v => edit.set('Change who sees it', d => setSeen(d, z.id, v))} />
        <Seg label="Layout" value={z.layout ?? 'pile'} disabled={ro} options={[{ value: 'pile', label: 'Pile' }, { value: 'row', label: 'Row' }, { value: 'fan', label: 'Fan' }]}
          onChange={v => upd({ ...z, layout: v })} />
      </Group>
      <Group title="Holds">
        <Switch label="Limit" on={limit !== null} disabled={ro} onChange={on => edit.set(on ? 'Limit how many fit' : 'No limit', d => setLimit(d, z.id, on ? 5 : null))} />
        {limit && <Stepper label="Fits" value={limit.max} min={1} max={999} disabled={ro} onChange={n => edit.set('Change the limit', d => setLimit(d, z.id, n))} />}
        <Switch label="Shuffle at start" on={shuffleAtStart(def, z.id)} disabled={ro} onChange={on => edit.set(on ? 'Shuffle it when the game starts' : 'Do not shuffle at the start', d => setShuffle(d, z.id, on))} />
        <Switch label="Live" on={z.live === true} disabled={ro} title="Piece rules work while pieces are here" onChange={on => { const n = { ...z }; if (on) n.live = true; else delete n.live; upd(n) }} />
        <Pick label="Start with" value="" disabled={ro || addable.length === 0} options={[{ value: '', label: here.length ? here.map(c => c.id).join(', ') : 'Nothing' }, ...addable.map(c => ({ value: c.id, label: c.id }))]}
          onChange={v => { if (v) edit.quiet('Set it up with a piece', d => C.startHere(d, v, z.id)) }} />
      </Group>
      <ValuesBlock def={def} kind="place" id={z.id} state={z.state}
        onState={r => { const n = { ...z }; if (Object.keys(r).length === 0) delete n.state; else n.state = r; upd(n) }} />
      <WhenControl path={`zones[${i}].when`} noun="place" when={z.when} onChange={v => { const n = { ...z }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}
