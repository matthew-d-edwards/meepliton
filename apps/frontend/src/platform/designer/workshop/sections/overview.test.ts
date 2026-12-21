import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import { moveLine } from '../RuleCard'
import { touching } from '../blocks/movesOf'
import { overviewOf } from './overviewModel'

const examples = loadExamples()
const clone = (d: GameDefinition): GameDefinition => JSON.parse(JSON.stringify(d)) as GameDefinition

describe('the Rules page lists the whole game', () => {
  it.each([...examples.keys()])('%s: every move and every rule, steps in the turn order', game => {
    const def = examples.get(game) as GameDefinition
    const o = overviewOf(def)
    const moves = new Set([...o.steps.flatMap(s => s.moves), ...o.loose])
    for (const a of def.actions) expect(moves.has(a.id), `${game} move ${a.id}`).toBe(true)
    expect(o.rules).toEqual((def.rules ?? []).map(r => r.id))
    expect(o.steps.map(s => s.id).sort()).toEqual(def.phases.map(p => p.id).sort())
    // The first step of the turn comes first.
    if (def.phases.length > 0) expect(o.steps[0].id).toBe(def.phases[0].id)
  })

  it('lists a move however it was made, and a thing\'s panel filters the same moves', () => {
    const def = clone(examples.get('crazy-eights') ?? [...examples.values()][0])
    const o = overviewOf(def)
    const listed = new Set(o.steps.flatMap(s => s.moves))
    for (const z of def.zones) for (const a of touching(def, { kind: 'place', id: z.id }).moves) expect(listed.has(a.id) || o.loose.includes(a.id)).toBe(true)
  })

  it('keeps a move that is in no step apart, and a step\'s moves in its own order', () => {
    const def = clone(examples.get('crazy-eights') ?? [...examples.values()][0])
    def.actions.push({ id: 'spare', label: 'Spare', effect: '' } as GameDefinition['actions'][number])
    def.phases[0].actions = ['spare', ...(def.phases[0].actions ?? [])].reverse()
    const o = overviewOf(def)
    expect(o.steps[0].moves).toEqual(def.phases[0].actions)
    const other = clone(def)
    other.phases[0].actions = (def.phases[0].actions ?? []).filter(a => a !== 'spare')
    expect(overviewOf(other).loose).toContain('spare')
  })
})

describe('two moves with the same effect read differently', () => {
  const does = 'Move Card to Pile, and 3 more steps'
  it('by the list each picks from, and by when it is allowed', () => {
    const a = moveLine(does, 'your hand where not cards wild for that card', 'Only if it fits')
    const b = moveLine(does, 'your hand where cards wild for that card', null)
    expect(a).not.toBe(b)
    expect(moveLine(does, null, 'Only if it fits')).not.toBe(moveLine(does, null, null))
    expect(moveLine(does, null, null)).toBe(does)
  })
})
