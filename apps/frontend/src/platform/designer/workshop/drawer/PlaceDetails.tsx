// A place's Details tab: plain switches and steppers for what the old menu offered. Grouped under three short headings.
import type { GameDefinition, ZoneDef } from '../../../../engine/types'
import { WhenControl } from '../../slots/WhenControl'
import { ValueList } from '../../tabs/ValueList'
import { withZoneWho } from '../../../../engine/values'
import * as C from '../commands'
import { useWorkshop } from '../ctx'
import { numberProps } from '../total'
import { nameOf } from '../model'
import { Group, Pick, Seg, Stepper, Switch, Text } from './controls'
import { limitOf, setLimit, setSeen, setShuffle, setWhose, shuffleAtStart } from './placeModel'
import { useEdit } from './useEdit'
import { WhoSees } from './WhoSees'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function PlaceDetails({ def, index: i, update }: { def: GameDefinition; index: number; update: Update }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const z = def.zones[i]
  const ro = ws.readOnly
  const limit = limitOf(def, z.id)
  const upd = (n: ZoneDef): void => update(d => ({ ...d, zones: d.zones.map((x, j) => (j === i ? n : x)) }))
  return (
    <>
      <Text label="Label" value={z.label ?? ''} disabled={ro} onChange={v => upd({ ...z, label: v })} />
      <Group title="Holds">
        <Switch label="Limit" on={limit !== null} disabled={ro} onChange={on => edit.set(on ? 'Limit how many fit' : 'No limit', d => setLimit(d, z.id, on ? 5 : null))} />
        {limit && <Stepper label="Fits" value={limit.max} min={1} max={999} disabled={ro} onChange={n => edit.set('Change the limit', d => setLimit(d, z.id, n))} />}
        <Switch label="Shuffle at start" on={shuffleAtStart(def, z.id)} disabled={ro} onChange={on => edit.set(on ? 'Shuffle at start: on' : 'Shuffle at start: off', d => setShuffle(d, z.id, on))} />
        <Pick label="Show a total of" value="" disabled={ro} options={[{ value: '', label: 'Choose...' }, { value: '#', label: 'How many pieces' }, ...numberProps(def).map(p => ({ value: p, label: p }))]}
          onChange={v => { if (v) edit.run('Add a total', d => C.addTotal(d, z.id, v === '#' ? '' : v)) }} />
        <Switch label="Live" on={z.live === true} disabled={ro} title="Piece rules work while pieces are here" onChange={on => { const n = { ...z }; if (on) n.live = true; else delete n.live; upd(n) }} />
      </Group>
      <ValueList path={`zones[${i}].vars`} def={def} owner={{ kind: 'place', id: z.id }} whose={z.scope} update={update} />
      <WhenControl path={`zones[${i}].when`} noun="place" when={z.when} onChange={v => { const n = { ...z }; if (v === undefined) delete n.when; else n.when = v; upd(n) }} />
    </>
  )
}

/** Whose a place is and who sees what is in it: at the top of the place's panel, where a designer looks first. */
export function PlaceWho({ def, index: i, update }: { def: GameDefinition; index: number; update: Update }) {
  const ws = useWorkshop()
  const edit = useEdit()
  const z = def.zones[i]
  const ro = ws.readOnly
  const upd = (n: ZoneDef): void => update(d => ({ ...d, zones: d.zones.map((x, j) => (j === i ? n : x)) }))
  return (
    <div className="dz-form">
        <WhoSees name={z.label || z.id} whose={z.scope} seen={z.visibility} counts={z.counts} disabled={ro}
          onWhose={v => {
            const name = nameOf(def, { kind: 'place', id: z.id })
            const go = (): void => edit.set(v === 'player' ? `${name} now belongs to each player` : `${name} is shared again`, d => setWhose(d, z.id, v))
            if (v === 'player' && z.scope === 'shared') ws.confirmUses({ kind: 'place', id: z.id }, `${name} is used as shared`, 'Make it each player\u2019s', go); else go()
          }}
          onSeen={v => edit.set('Change who sees it', d => setSeen(d, z.id, v))}
          onCounts={v => upd(withZoneWho({ ...z, counts: v }))}>
          <Seg label="Layout" value={z.layout ?? 'pile'} disabled={ro} options={[{ value: 'pile', label: 'Pile' }, { value: 'row', label: 'Row' }, { value: 'fan', label: 'Fan' }]}
            onChange={v => upd({ ...z, layout: v })} />
        </WhoSees>
    </div>
  )
}
