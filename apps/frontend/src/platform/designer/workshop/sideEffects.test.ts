import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { sayRule } from './RuleCard'
import { limitOf, setLimit } from './drawer/placeModel'

const def = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 2 }, components: [], vars: [], actions: [], phases: [],
  zones: [{ id: 'row', label: 'Row', scope: 'shared', visibility: 'public', layout: 'row' }] } as unknown as GameDefinition

describe('what a toggle adds reads as a line', () => {
  it('a limit is a rule that says no, and reads so', () => {
    const d = setLimit(def, 'row', 10)
    const r = d.rules?.find(x => x.id === limitOf(d, 'row')?.ruleId)
    expect(r).toBeDefined()
    expect(sayRule(r!, { count: 0, first: null, leads: [], more: 0 } as never)).toBe('Says no: Row is full.')
  })
  it('a rule that does something is still read from its steps', () => {
    expect(sayRule({ id: 'x', on: 'check', deny: 'No.', do: [] } as never, { count: 1, first: 'Do it', leads: ['Do it'], more: 0 } as never)).toBe('Do it')
  })
})

describe('a move with several steps', () => {
  it('lists the first steps, not "and 2 more steps"', () => {
    expect(sayRule({ id: 'x', on: 'check', do: [] } as never, { count: 4, first: 'Draw 1', leads: ['Draw 1', 'Pass the turn'], more: 2 } as never)).toBe('Draw 1 \u00B7 Pass the turn \u00B7 2 more')
  })
})
