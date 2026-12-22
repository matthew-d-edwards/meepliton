import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { endHand, endPile, endReach } from './mech/end'

const def = { zones: [{ id: 'hand', label: 'Hand', scope: 'player' }], vars: [{ id: 'score', label: 'Score', scope: 'player' }] } as unknown as GameDefinition

describe('who wins by an end tile', () => {
  it('says it by the end rule', () => {
    expect(endHand.winsBy?.(def, { place: 'hand' })).toBe('the player whose Hand is empty')
    expect(endReach.winsBy?.(def, { value: 'score', n: 10 })).toBe('the player who reaches 10 score')
    expect(endPile.winsBy?.({ zones: [{ id: 'pile', label: 'Pile', scope: 'shared' }] } as unknown as GameDefinition, { place: 'pile' })).toBe('the player who empties Pile')
  })
  it('the reach rule says its number once, in the condition', () => {
    const out = endReach.generate({ def, id: (_l: string, b: string) => b } as never, { value: 'score', n: 20 })
    const rule = 'rules' in out ? out.rules?.[0] : undefined
    expect(String(rule?.if)).toContain('>= 20')
    expect(`${rule?.do}`.match(/\d+/g)).toBeNull()
  })
})
