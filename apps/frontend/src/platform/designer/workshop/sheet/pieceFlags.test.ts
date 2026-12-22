import { describe, expect, it } from 'vitest'
import type { ComponentSet, GameDefinition } from '../../../../engine/types'
import { setPerPlayer, startsWrong } from './pieceFlags'

const def = (zones: { id: string; scope: 'shared' | 'player' }[]): GameDefinition => ({ components: [], zones: zones.map(z => ({ ...z, visibility: 'public' })) } as unknown as GameDefinition)
const piece: ComponentSet = { id: 'man', zone: 'table' }

describe('Per player', () => {
  const withSet = (zones: { id: string; scope: 'shared' | 'player' }[]): GameDefinition => ({ ...def(zones), components: [piece] } as unknown as GameDefinition)
  it('makes a place each player has when the game has none, and starts the set there', () => {
    const d = setPerPlayer(withSet([{ id: 'table', scope: 'shared' }]), 'man', true)
    expect(d.zones.find(z => z.id === 'supply')).toMatchObject({ scope: 'player', label: 'Supply' })
    expect(d.components[0]).toMatchObject({ zone: 'supply', scope: 'player' })
  })
  it('uses the place the game already has', () => {
    const d = setPerPlayer(withSet([{ id: 'table', scope: 'shared' }, { id: 'hand', scope: 'player' }]), 'man', true)
    expect(d.zones.length).toBe(2)
    expect(d.components[0].zone).toBe('hand')
    const back = setPerPlayer(d, 'man', false)
    expect(back.components[0]).toEqual({ id: 'man', zone: 'table' })
  })
  it('says plainly when a per-player piece starts in a shared place', () => {
    const d = def([{ id: 'table', scope: 'shared' }])
    expect(startsWrong(d, { ...piece, scope: 'player' })).toMatch(/shared place/)
    expect(startsWrong(d, piece)).toBeNull()
  })
  it('an add-on with no places at all does not fail', () => {
    expect(startsWrong({ components: [] } as unknown as GameDefinition, piece)).toBeNull()
  })
})

describe('per player drops the place it leaves', () => {
  it('a Supply made for the set is replaced, not kept empty beside the new one', () => {
    const d0 = { components: [{ id: 'man', zone: 'supply' }], zones: [{ id: 'supply', label: 'Supply', scope: 'shared', visibility: 'public', layout: 'row' }] } as unknown as GameDefinition
    const d = setPerPlayer(d0, 'man', true)
    expect(d.zones.map(z => z.label)).toEqual(['Supply'])
    expect(d.zones[0].scope).toBe('player')
  })
})

describe('ticking Each player', () => {
  it('changes ownership, its supply and colour only: no board spaces, no new start rule, same face', async () => {
    const { withSeatColour } = await import('./faceModel')
    const { settlePlacing, placementsOf } = await import('../boardEdit/placing')
    const d0 = { components: [{ id: 'man', zone: 'table', count: 1 }], zones: [{ id: 'table', scope: 'shared', visibility: 'public' }], boards: [{ id: 'board', label: 'Board', generate: { kind: 'grid', rows: 4, cols: 4 } }], view: {}, setup: [] } as unknown as GameDefinition
    const d = settlePlacing(withSeatColour(setPerPlayer(d0, 'man', true), 'man'), 'man')
    expect(placementsOf(d)).toEqual([])
    expect(d.view?.card?.label).toBeUndefined()
    expect(d.components[0]).toMatchObject({ scope: 'player', count: 1 })
    expect(d.zones.find(z => z.id === d.components[0].zone)).toMatchObject({ scope: 'player' })
  })
})
