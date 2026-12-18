import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { buildFlow } from './flowModel'
import { readNext, setNext } from './nextModel'

const game = (phases: unknown[]): GameDefinition => ({ schemaVersion: 1, meta: { name: 'B', description: '', minPlayers: 2, maxPlayers: 2 }, components: [], zones: [], vars: [], actions: [], phases }) as unknown as GameDefinition

describe('setNext', () => {
  it('treats a step whose only exit is enter(...) as read-only, not as none', () => {
    const d = game([
      { id: 'a', label: 'A', active: 'current', actions: [], onEnter: 'enter("b");' },
      { id: 'b', label: 'B', active: 'current', actions: [], onEnter: 'goto("a");' },
    ])
    const r = readNext(d, buildFlow(d), 'a')
    expect(r.kind).not.toBe('none')
    expect(setNext(d, 'a', 'b')).toBeNull()
  })
  it('still sets the way on for a step with no exit at all', () => {
    const d = game([{ id: 'a', label: 'A', active: 'current', actions: [] }, { id: 'b', label: 'B', active: 'current', actions: [], onEnter: 'goto("a");' }])
    expect(readNext(d, buildFlow(d), 'a').kind).toBe('none')
    expect(setNext(d, 'a', 'b')?.phases[0].onEnter).toBe('goto("b");')
  })
})
