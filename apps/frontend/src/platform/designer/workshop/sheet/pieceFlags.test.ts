import { describe, expect, it } from 'vitest'
import type { ComponentSet, GameDefinition } from '../../../../engine/types'
import { perPlayerBlock, startsWrong } from './pieceFlags'

const def = (zones: { id: string; scope: 'shared' | 'player' }[]): GameDefinition => ({ components: [], zones: zones.map(z => ({ ...z, visibility: 'public' })) } as unknown as GameDefinition)
const piece: ComponentSet = { id: 'man', zone: 'table' }

describe('Per player', () => {
  it('cannot be ticked with no place each player has, and says why', () => {
    expect(perPlayerBlock(def([{ id: 'table', scope: 'shared' }]), piece)).toBe('Add a place each player has first')
    expect(perPlayerBlock(def([{ id: 'table', scope: 'shared' }, { id: 'hand', scope: 'player' }]), piece)).toBeNull()
  })
  it('says plainly when a per-player piece starts in a shared place', () => {
    const d = def([{ id: 'table', scope: 'shared' }])
    expect(startsWrong(d, { ...piece, scope: 'player' })).toMatch(/shared place/)
    expect(startsWrong(d, piece)).toBeNull()
  })
  it('an add-on with no places at all does not fail', () => {
    expect(perPlayerBlock({ components: [] } as unknown as GameDefinition, piece)).toBe('Add a place each player has first')
    expect(startsWrong({ components: [] } as unknown as GameDefinition, piece)).toBeNull()
  })
})
