import { describe, expect, it } from 'vitest'
import type { ComponentSet, GameDefinition } from '../../../../engine/types'
import { addFlag, flagsOf, perPlayerBlock, removeFlag, startsWrong } from './pieceFlags'
import { togglesOf } from '../blocks/mech/verbs'

const def = (zones: { id: string; scope: 'shared' | 'player' }[]): GameDefinition => ({ components: [], zones: zones.map(z => ({ ...z, visibility: 'public' })) } as unknown as GameDefinition)
const piece: ComponentSet = { id: 'man', zone: 'table' }

describe('Per player', () => {
  it('cannot be ticked with no place each player has, and says why', () => {
    expect(perPlayerBlock(def([{ id: 'table', scope: 'shared' }]), piece)).toBe('Add a place each player has first')
    expect(perPlayerBlock(def([{ id: 'table', scope: 'shared' }, { id: 'hand', scope: 'player' }]), piece)).toBeNull()
  })
  it('says plainly when a per-player piece starts in a shared place', () => {
    const d = def([{ id: 'table', scope: 'shared' }])
    expect(startsWrong(d, { ...piece, perPlayer: true })).toMatch(/shared place/)
    expect(startsWrong(d, piece)).toBeNull()
  })
  it('an add-on with no places at all does not fail', () => {
    expect(perPlayerBlock({ components: [] } as unknown as GameDefinition, piece)).toBe('Add a place each player has first')
    expect(startsWrong({ components: [] } as unknown as GameDefinition, piece)).toBeNull()
  })
})

describe('yes/no values', () => {
  it('adds one that the Promote tile can use, and takes it away again', () => {
    const r = addFlag(piece, 'Crowned!', [])
    if ('error' in r) throw new Error(r.error)
    expect(flagsOf(r.set)).toEqual(['Crowned'])
    expect(togglesOf(r.set)).toEqual(['Crowned'])
    expect(removeFlag(r.set, 'Crowned').state).toBeUndefined()
  })
  it('refuses empty, taken and reserved names', () => {
    expect(addFlag(piece, ' ', [])).toEqual({ error: 'Give it a name' })
    expect(addFlag(piece, 'rank', ['rank'])).toEqual({ error: 'That name is taken' })
    expect(addFlag(piece, 'owner', [])).toEqual({ error: 'That name is taken' })
    const r = addFlag(piece, 'king', [])
    if ('error' in r) throw new Error(r.error)
    expect(addFlag(r.set, 'king', [])).toEqual({ error: 'That name is taken' })
  })
})
