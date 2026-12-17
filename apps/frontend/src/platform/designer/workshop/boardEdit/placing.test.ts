import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { placeOn, sharesStart } from './placing'

const base = (): GameDefinition => ({
  engine: 1, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [],
  zones: [{ id: 'table', label: 'Table', scope: 'shared', visibility: 'public', layout: 'pile' }],
  boards: [{ id: 'b', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3 } }],
  components: [{ id: 'tokens', zone: 'table', count: 3 }, { id: 'mine', zone: 'table', perPlayer: true, count: 2 }],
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
