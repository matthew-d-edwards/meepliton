import { describe, expect, it } from 'vitest'
import { phoneSpans, planFlow } from './flow'
import type { Inventory } from './inventory'
import { r, wd } from './testkit'

const inv = (o: Partial<Pick<Inventory, 'boards' | 'zones'>>): Pick<Inventory, 'boards' | 'zones'> => ({ boards: [], zones: [], ...o })
const z = (id: string, layout: 'pile' | 'row' | 'fan' = 'pile', display: 'pieces' | 'count' = 'pieces') => ({ id, label: id, layout, display })
const ids = (l: { item: { widget: { id: string } } }[]) => l.map(x => x.item.widget.id)
const at = r(1, 1, 4, 2)

describe('plan 4.6: lanes of a derived wide table', () => {
  it('a board is the main area; shared heaps move to the side with the players and the log', () => {
    const list = [
      wd('title', 'title', at), wd('turn', 'turn', at), wd('land', 'board', at, { of: 'land' }), wd('bag', 'zone', at, { of: 'bag' }),
      wd('me', 'me', at), wd('actions', 'actions', at), wd('players', 'players', at), wd('log', 'log', at),
    ].map(widget => ({ widget }))
    const plan = planFlow(list, inv({ boards: [{ id: 'land', label: 'land', aspect: 1, display: 'pieces' }], zones: [z('bag')] }))
    expect(ids(plan.head)).toEqual(['title', 'turn'])
    expect(ids(plan.main)).toEqual(['land', 'me', 'actions'])
    expect(ids(plan.side)).toEqual(['bag', 'players', 'log'])
    expect(plan.head[0].size).toBe('caption')
    expect(plan.side[0].size).toBe('pile')
  })
  it('with no board the heaps are the main area, then you, then the actions', () => {
    const list = [wd('me', 'me', at), wd('d', 'zone', at, { of: 'deck' }), wd('x', 'zone', at, { of: 'discard' }), wd('actions', 'actions', at), wd('log', 'log', at)].map(widget => ({ widget }))
    const plan = planFlow(list, inv({ zones: [z('deck'), z('discard')] }))
    expect(ids(plan.main)).toEqual(['d', 'x', 'me', 'actions', 'log'])
    expect(ids(plan.side)).toEqual([])
  })
  it('rows of pieces stay in the main area, counts are chips on the side', () => {
    const list = [wd('cap', 'zone', at, { of: 'captured' }), wd('n', 'zone', at, { of: 'n' })].map(widget => ({ widget }))
    const plan = planFlow(list, inv({ zones: [z('captured', 'row'), z('n', 'pile', 'count')] }))
    expect(ids(plan.main)).toEqual(['cap'])
    expect(plan.side[0].size).toBe('chip')
  })
})

describe('plan 4.6: the phone rows', () => {
  it('neighbouring small things pair up, a lone one takes the row', () => {
    expect(phoneSpans([8, 4, 4, 8, 4, 8, 4, 4, 4])).toEqual([8, 4, 4, 8, 8, 8, 4, 4, 8])
  })
})
