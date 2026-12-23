// A newcomer made three spots with a limit of one, then pieces for each player: a spot vanished and its limit named a place that was gone.
import { describe, expect, it } from 'vitest'
import { BLANK } from '../raceBuilt'
import { settle } from '../blocks/blockModel'
import { buildItem } from '../palette/items'
import { setLimit } from './placeModel'
import { setPerPlayer } from '../sheet/pieceFlags'
import type { GameDefinition } from '../../../../engine/types'

const add = (d: GameDefinition, item: string, answer?: Parameters<typeof buildItem>[3]): { def: GameDefinition; id: string } => {
  const r = buildItem(d, item, { layout: 'wide' }, answer)
  if (!r.ok) throw new Error(r.message)
  return { def: settle(d, r.def), id: r.made.select?.id ?? '' }
}
function spots(): GameDefinition {
  let d = BLANK
  for (const label of ['Forest', 'Quarry', 'Market']) {
    const a = add(d, 'area', { kind: 'place', a: { whose: 'shared', seen: 'public', label } })
    d = settle(a.def, setLimit(a.def, a.id, 1))
  }
  return d
}

describe('pieces added beside places that have a limit', () => {
  it('leaves every place, for pieces each player has and for shared ones', () => {
    for (const whose of ['player', 'shared'] as const) {
      const d = spots()
      const made = add(d, 'piece', { kind: 'thing', a: { name: 'Worker', whose, n: 2, sides: 6, start: '' } }).def
      expect(made.zones.map(z => z.label)).toEqual(expect.arrayContaining(['Forest', 'Quarry', 'Market']))
      expect(made.zones.filter(z => d.zones.some(x => x.id === z.id))).toHaveLength(3)
      expect(made.components[0].zone).not.toBe(d.zones[0].id)
    }
  })
  it('the Per player tick keeps a place a rule names, even with nothing left in it', () => {
    const d = spots()
    const held = { ...d, components: [{ id: 'worker', zone: d.zones[0].id, count: 2 }] }
    expect(setPerPlayer(held, 'worker', true).zones.map(z => z.label)).toContain('Forest')
  })
  it('beside a hand, puts pieces in a supply of their own and leaves no empty holding place behind', () => {
    const d = add(add(BLANK, 'deck', { kind: 'deck', a: { decks: 1, number: true, worth: {} } }).def, 'hand').def
    const made = add(d, 'piece', { kind: 'thing', a: { name: 'Worker', whose: 'player', n: 2, sides: 6, start: '' } }).def
    expect(made.zones.map(z => z.id)).toEqual([...d.zones.map(z => z.id), 'supply'])
    expect(made.components.find(c => c.id === 'Worker')?.zone).toBe('supply')
    const own = add(d, 'piece', { kind: 'thing', a: { name: 'Worker', whose: 'player', n: 2, sides: 6, start: '$mine' } }).def
    expect(own.zones.map(z => z.label)).toEqual([...d.zones.map(z => z.label), 'Workers'])
    expect(own.components.find(c => c.id === 'Worker')?.zone).toBe('workers')
  })
})
