import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { endHand, endPile, endReach } from './mech/end'

const def = { zones: [{ id: 'hand', label: 'Hand', scope: 'player' }], vars: [{ id: 'score', label: 'Score', scope: 'player' }] } as unknown as GameDefinition

describe('who wins by an end tile', () => {
  it('says it by the end rule', () => {
    expect(endHand.winsBy?.(def, { place: 'hand' })).toBe('the player whose Hand is empty')
    expect(endReach.winsBy?.(def, { value: 'score', n: 10 })).toBe('the player who reaches 10 score')
    expect(endPile.winsBy?.(def, {})).toBe('nobody')
  })
})
