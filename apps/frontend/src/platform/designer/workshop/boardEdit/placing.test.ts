import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { placeOn, sharesStart } from './placing'

const base = (): GameDefinition => ({
  engine: 1, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [],
  zones: [{ id: 'table', label: 'Table', scope: 'shared', visibility: 'public', layout: 'pile' }],
  boards: [{ id: 'b', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3 } }],
  components: [{ id: 'tokens', zone: 'table', count: 3 }, { id: 'mine', zone: 'table', scope: 'player', count: 2 }],
  phases: [], actions: [], rules: [],
} as unknown as GameDefinition)

describe('a piece that starts in a place of its own', () => {
  it('is in a place for each player when the piece is one for each player', () => {
    const def = base()
    expect(sharesStart(def, 'mine')).toBe(true)
    const r = placeOn(def, { piece: 'mine', owner: 'seat:1', board: 'b', ids: ['0,0'] })
    if ('error' in r) throw new Error(r.error)
    const home = r.def.components.find(c => c.id === 'mine')!.zone
    expect(home).not.toBe('table')
    expect(r.def.zones.find(z => z.id === home)?.scope).toBe('player')
  })

  it('stays a shared place for a shared piece', () => {
    const r = placeOn(base(), { piece: 'tokens', owner: 'none', board: 'b', ids: ['0,0'] })
    if ('error' in r) throw new Error(r.error)
    const home = r.def.components.find(c => c.id === 'tokens')!.zone
    expect(r.def.zones.find(z => z.id === home)?.scope).toBe('shared')
  })
})

describe('a piece that starts on a corner or a side', () => {
  it('is found with space() for a corner and link() for a side, in separate steps', () => {
    const r = placeOn(base(), { piece: 'tokens', owner: 'none', board: 'b', ids: ['v0,0', 'v0,0-v0,1'] })
    if ('error' in r) throw new Error(r.error)
    const text = JSON.stringify(r.def.setup)
    expect(text).toContain('"fn":"space"')
    expect(text).toContain('"fn":"link"')
    expect(Array.isArray(r.def.setup) ? r.def.setup.length : 0).toBe(2)
  })
  it('writes the same single step as before when no side is placed', () => {
    const r = placeOn(base(), { piece: 'tokens', owner: 'none', board: 'b', ids: ['0,0', 'v0,0'] })
    if ('error' in r) throw new Error(r.error)
    expect(JSON.stringify(r.def.setup)).not.toContain('"fn":"link"')
    expect(Array.isArray(r.def.setup) ? r.def.setup.length : 0).toBe(1)
  })
})

describe('a board each player has', () => {
  const mats = (): GameDefinition => ({ ...base(), boards: [{ id: 'mat', label: 'Mat', scope: 'player', generate: { kind: 'grid', rows: 2, cols: 2 } }] } as unknown as GameDefinition)
  it('takes a seat\'s pieces onto that seat\'s own copy', () => {
    const r = placeOn(mats(), { piece: 'mine', owner: 'each', board: 'mat', ids: ['0,0'] })
    if ('error' in r) throw new Error(r.error)
    const text = JSON.stringify(r.def.setup)
    expect(text).toContain('"prop":"mat"')
  })
  it('does not take a shared piece', () => {
    expect('error' in placeOn(mats(), { piece: 'tokens', owner: 'none', board: 'mat', ids: ['0,0'] })).toBe(true)
  })
})
