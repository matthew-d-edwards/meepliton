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
import { useSetup } from './Lines'
import { StartValue, currentStart, setStart, startOptions } from './startWith'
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
      <Group title="Starts">
        <StartWith def={def} place={z.id} update={update} />
      </Group>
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

/** "Start with": nothing, all of a piece type, or the top few of a pile (dealt to each player on a player's place). Shows what it is now; Nothing always works. */
function StartWith({ def, place, update }: { def: GameDefinition; place: string; update: Update }) {
  const ws = useWorkshop()
  const setup = useSetup(update)
  const edit = useEdit()
  const now = setup ? currentStart(def, setup.steps, place) : { value: '' as StartValue, n: 1 }
  const options = startOptions(def, place, now.value)
  const set = (value: StartValue, n: number): void => { if (setup) edit.set('Change what it starts with', d => setStart(d, setup.steps, place, value, n)) }
  // A counted piece (tokens, alike all through) that starts here: how many is said here, and in the piece's own sheet (the same number).
  const counted = now.value.startsWith('all:') ? def.components.find(c => c.id === now.value.slice(4) && typeof c.count === 'number' && !c.product && (c.items ?? []).length === 0) : undefined
  const dealt = def.zones.find(x => x.id === place)?.scope === 'player'
  return (
    <>
      <Pick label="Start with" value={now.value} disabled={ws.readOnly || !setup} why={ws.readOnly ? 'Read only' : 'Start steps written by hand'} options={options}
        onChange={v => set(v as StartValue, dealt ? 5 : 1)} />
      {now.value.startsWith('top:') && <Stepper label="How many" value={now.n} min={1} max={99} disabled={ws.readOnly} onChange={n => set(now.value, n)} />}
      {counted !== undefined && <Stepper label="How many" value={counted.count ?? 1} min={1} max={500} disabled={ws.readOnly} onChange={n => edit.set('Change how many start here', d => ({ ...d, components: d.components.map(c => (c.id === counted.id ? { ...c, count: n } : c)) }))} />}
    </>
  )
}
