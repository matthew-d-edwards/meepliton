// A board each player has is named through its player (`me.mat`), as a player's zone is; a shared board by its name.
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { call, get, ref } from './ast'
import { baseEnv, boardChoices, describe as say } from './env'
import { slotItems, typeOf } from './slotTypes'

const def = {
  engine: 1, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [], zones: [], components: [], phases: [], actions: [], rules: [],
  boards: [{ id: 'map', label: 'Map', generate: { kind: 'grid', rows: 2, cols: 2 } }, { id: 'mat', label: 'Mat', scope: 'player', generate: { kind: 'grid', rows: 2, cols: 2 } }],
} as unknown as GameDefinition

describe('per-player boards in the rule palette', () => {
  const env = { ...baseEnv(def), actionId: 'play' }
  it('offers a shared board by name and a per-player board through its player', () => {
    const nodes = boardChoices(env).map(c => JSON.stringify(c.node))
    expect(nodes).toContain(JSON.stringify(ref('map')))
    expect(nodes).toContain(JSON.stringify(get(ref('me'), 'mat')))
    expect(nodes).not.toContain(JSON.stringify(ref('mat')))
  })
  it('knows me.mat is a board and says it as "your mat"', () => {
    expect(typeOf(get(ref('me'), 'mat'), env)).toBe('board')
    expect(say(get(ref('me'), 'mat'), env)).toBe('your mat')
  })
  it('offers it where a board is wanted', () => {
    expect(slotItems(env, 'board').map(i => JSON.stringify(i.node))).toContain(JSON.stringify(get(ref('me'), 'mat')))
    expect(typeOf(call('spaces', get(ref('me'), 'mat')), env)).toBe('list:space')
  })
})
