import { describe, expect, it } from 'vitest'
import { pickClass, isListPick, itemsOf, nounOfFrom, walkItems } from './picks'
import type { GameDefinition } from '../../../../engine/types'
import { uniqueLabel } from '../../fields'

describe('picks', () => {
  it('tells the kinds of pick apart', () => {
    expect(pickClass({ kind: 'amounts' })).toBe('amounts')
    expect(pickClass({ kind: 'order', start: undefined })).toBe('order')
    expect(isListPick({ name: 'r', label: 'R', kind: 'pickMany' })).toBe(true)
    expect(isListPick({ name: 'p', label: 'P', kind: 'pick' })).toBe(false)
  })
  it('a walk without next is a list of links', () => {
    expect(walkItems({ name: 'w', label: 'W' })).toBe('link')
    expect(walkItems({ name: 'w', label: 'W', next: { kind: 'ref', name: 'x' } as never })).toBe('space')
  })
})

describe('uniqueLabel', () => {
  it('numbers a repeated label', () => {
    expect(uniqueLabel('Board', [])).toBe('Board')
    expect(uniqueLabel('Board', ['Board'])).toBe('Board 2')
    expect(uniqueLabel('Board', ['board', 'Board 2'])).toBe('Board 3')
  })
})

describe('a pick is named from what it picks from', () => {
  const def = { zones: [{ id: 'draw', scope: 'shared' }, { id: 'hand', scope: 'player' }], components: [{ id: 'cards', zone: 'draw' }, { id: 'discs', zone: 'hand' }], boards: [] } as unknown as GameDefinition
  it('uses the noun of the set that starts in the place', () => {
    expect(nounOfFrom('draw', def)).toBe('Card')
    expect(nounOfFrom('me.hand', def)).toBe('Disc')
  })
  it('says Space, Player or Number for the other things', () => {
    expect(nounOfFrom('spaces(board)', def)).toBe('Space')
    expect(nounOfFrom('players', def)).toBe('Player')
    expect(nounOfFrom('[1, 2, 3]', def)).toBe('Number')
    expect(nounOfFrom('', def)).toBeNull()
  })
})

describe('what a list cut down from another holds', () => {
  const def = { zones: [{ id: 'draw', scope: 'shared' }], components: [], boards: [] } as unknown as GameDefinition
  it('only the empty spaces of a board are spaces, written as a tree or as text', () => {
    const tree = { op: 'call', fn: 'filter', args: [{ op: 'call', fn: 'spaces', args: [{ op: 'ref', name: 'grid' }] }, { op: 'lambda', param: 's', body: true }] } as never
    expect(itemsOf(tree, def)).toBe('space')
    expect(itemsOf('filter(spaces(grid), s => count(s) == 0)', def)).toBe('space')
    expect(itemsOf('sortBy(filter(players, p => true), p => p.seat)', def)).toBe('player')
    expect(itemsOf('filter(draw, c => c.rank == 8)', def)).toBe('piece')
  })
})
