import { describe, expect, it } from 'vitest'
import { touching } from './blocks/movesOf'
import { builtRace } from './raceBuilt'
import { nameOf } from './model'

describe('a rule added from a piece\u2019s When', () => {
  const d = builtRace()
  const rule = d.rules![0]
  it('is listed under the piece and under the board, and titled by its sentence', () => {
    expect(touching(d, { kind: 'piece', id: d.components[0].id }).rules.map(r => r.id)).toEqual([rule.id])
    expect(touching(d, { kind: 'board', id: d.boards![0].id }).rules.map(r => r.id)).toEqual([rule.id])
    expect(nameOf(d, { kind: 'rule', id: rule.id })).toBe('When a piece reaches the last space of Track')
  })
})
