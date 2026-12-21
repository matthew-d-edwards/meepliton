import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { readColour, withSeatColour } from './faceModel'

const game = (scope?: 'player'): GameDefinition => ({
  schemaVersion: 5, meta: { name: 'X', minPlayers: 2, maxPlayers: 2, teams: 'none' }, zones: [{ id: 'home', scope: 'player', visibility: 'public', layout: 'row' }],
  components: [{ id: 'marker', zone: 'home', count: 1, ...(scope ? { scope } : {}) }], vars: [], functions: [], setup: '', phases: [], actions: [], view: {},
} as unknown as GameDefinition)

describe('colour per player', () => {
  it('a set each player has is coloured by seat unless the designer chose otherwise', () => {
    const d = withSeatColour(game('player'), 'marker')
    expect(readColour(d, 'marker').kind).toBe('seat')
    expect(d.view?.card?.color).toBe('seatColor(card.owner)')
  })
  it('a shared set is left alone, and loses the seat colour when it stops being per player', () => {
    expect(readColour(withSeatColour(game(), 'marker'), 'marker').kind).toBe('none')
    const d = withSeatColour(game('player'), 'marker')
    const shared = { ...d, components: d.components.map(c => ({ ...c, scope: undefined })) } as GameDefinition
    expect(readColour(withSeatColour(shared, 'marker'), 'marker').kind).toBe('none')
  })
  it('a set each player has is drawn as round discs, unless the table has its own outline or holds cards', () => {
    const d = withSeatColour(game('player'), 'marker')
    expect(d.view?.card?.outline).toBe('"round"')
    expect(d.view?.card?.label).toBe('""')
    expect(d.view?.card?.aspect).toBe('100')
    const own = { ...game('player'), view: { card: { outline: '"rect"' } } } as unknown as GameDefinition
    expect(withSeatColour(own, 'marker').view?.card?.outline).toBe('"rect"')
    const deck = { ...game('player'), components: [{ id: 'marker', zone: 'home', scope: 'player', product: { suit: ['a'], rank: ['1'] }, count: 1 }] } as unknown as GameDefinition
    expect(withSeatColour(deck, 'marker').view?.card?.outline).toBeUndefined()
  })
})
