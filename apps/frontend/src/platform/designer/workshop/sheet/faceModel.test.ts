import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { readColour, readShape, withSeatColour, writeShape } from './faceModel'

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
  it('ticking per player changes the colour only, never the shape or label', () => {
    const d = withSeatColour(game('player'), 'marker')
    expect(d.view?.card?.outline).toBeUndefined()
    expect(d.view?.card?.label).toBeUndefined()
  })
  it('Shape is its own choice: a disc has no text, and Card puts it back', () => {
    const d = writeShape(game('player'), 'disc')
    expect([readShape(d), d.view?.card?.label, d.view?.card?.aspect]).toEqual(['disc', '""', '100'])
    const back = writeShape(d, 'card')
    expect([readShape(back), back.view?.card?.label, back.view?.card?.outline]).toEqual(['card', undefined, undefined])
  })
})
