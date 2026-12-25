import { describe, expect, it } from 'vitest'
import { actsOf, blank } from './model/objects'

describe('who acts', () => {
  // An MCP save stores expressions as trees; the editor wrote the same words as text.
  it('reads the tree of "current" or "all" as the choice it is', () => {
    const def = blank('A')
    const as = (active: unknown) => actsOf({ ...def, phases: [{ ...def.phases[0]!, active: active as string }] }, def.phases[0]!.id)
    expect(as({ op: 'ref', name: 'current' })).toBe('turn')
    expect(as({ op: 'ref', name: 'all' })).toBe('any')
  })
})
