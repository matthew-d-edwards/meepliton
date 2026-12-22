import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { baseEnv } from './env'
import { ref } from './ast'
import { writeDraw } from './patterns'
import { sayStep } from './words'

const game = (component: Record<string, unknown>): GameDefinition => ({
  schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 },
  components: [{ id: 'tokens', zone: 'pile', ...component }],
  zones: [{ id: 'pile', label: 'Pile', scope: 'shared', visibility: 'public' }, { id: 'hand', scope: 'player', visibility: 'owner' }],
  phases: [], actions: [],
} as unknown as GameDefinition)

const draw = (n: Parameters<typeof writeDraw>[0]['n']) => writeDraw({ who: ref('me'), hand: 'hand', pile: ref('pile'), n })

describe('a draw from a place of tokens is a take', () => {
  it('says "take up to 2 tokens from Pile", not "draw How many"', () => {
    const env = baseEnv(game({ count: 12 }), { params: [{ name: 'howMany', label: 'How many', kind: 'number', numeric: true, max: 'min(2, count(pile))' }] })
    expect(sayStep(draw(ref('howMany')), env)).toBe('You take up to 2 tokens from Pile')
  })
  it('keeps "draw" for a pile of different pieces', () => {
    const env = baseEnv(game({ product: { rank: [1, 2, 3] } }))
    expect(sayStep(draw(1), env)).toMatch(/^You draw 1 from Pile/)
  })
})
