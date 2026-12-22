// A place's Details tab: plain switches and steppers for what the old menu offered. Grouped under three short headings.
import type { GameDefinition, ZoneDef } from '../../../../engine/types'
import { WhenControl } from '../../slots/WhenControl'
import { ValueList } from '../../tabs/ValueList'
import { withZoneWho } from '../../../../engine/values'
import { useWorkshop } from '../ctx'
import * as C from '../commands'
import { Group, Pick, Seg, Stepper, Switch, Text } from './controls'
import { limitOf, setLimit, setSeen, setShuffle, shuffleAtStart, tableAfterWho } from './placeModel'
import { useEdit } from './useEdit'
import { WhoSees, countsAfterWhose, seenAfterWhose } from './WhoSees'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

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
      <WhoSees whose={z.scope} seen={z.visibility} counts={z.counts} disabled={ro}
        onWhose={v => update(d => tableAfterWho({ ...d, zones: d.zones.map((x, j) => (j === i ? withZoneWho({ ...z, scope: v, visibility: seenAfterWhose(v, z.visibility), counts: countsAfterWhose(v, z.counts ?? 'public') }) : x)) }, z.id, v))}
        onSeen={v => edit.set('Change who sees it', d => setSeen(d, z.id, v))}
        onCounts={v => upd(withZoneWho({ ...z, counts: v }))}>
        <Seg label="Layout" value={z.layout ?? 'pile'} disabled={ro} options={[{ value: 'pile', label: 'Pile' }, { value: 'row', label: 'Row' }, { value: 'fan', label: 'Fan' }]}
          onChange={v => upd({ ...z, layout: v })} />
      </WhoSees>
      <Group title="Holds">
        <Switch label="Limit" on={limit !== null} disabled={ro} onChange={on => edit.set(on ? 'Limit how many fit' : 'No limit', d => setLimit(d, z.id, on ? 5 : null))} />
        {limit && <Stepper label="Fits" value={limit.max} min={1} max={999} disabled={ro} onChange={n => edit.set('Change the limit', d => setLimit(d, z.id, n))} />}
        <Switch label="Shuffle at start" on={shuffleAtStart(def, z.id)} disabled={ro} onChange={on => edit.set(on ? 'Shuffle at start: on' : 'Shuffle at start: off', d => setShuffle(d, z.id, on))} />
        <Switch label="Live" on={z.live === true} disabled={ro} title="Piece rules work while pieces are here" onChange={on => { const n = { ...z }; if (on) n.live = true; else delete n.live; upd(n) }} />
        <Pick label="Start with" value="" disabled={ro || addable.length === 0} why={ro ? 'Read only' : 'No pieces to add'} options={[{ value: '', label: here.length ? here.map(c => c.id).join(', ') : 'Nothing' }, ...addable.map(c => ({ value: c.id, label: c.id }))]}
          onChange={v => { if (v) edit.quiet('Set it up with a piece', d => C.startHere(d, v, z.id)) }} />
      </Group>
      <ValueList path={`zones[${i}].vars`} def={def} owner={{ kind: 'place', id: z.id }} whose={z.scope} update={update} />
      <WhenControl path={`zones[${i}].when`} noun="place" when={z.when} onChange={v => { const n = { ...z }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}
