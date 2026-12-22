import { describe, expect, it } from 'vitest'
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import { addEndRule, lineReason, readLineRule, setLineRule, syncLineRule } from './endRules'
import { handMadeTiles } from './handMade'
import { ref } from '../sentence/ast'
import { readPattern, writePattern } from '../sentence/patterns'
import { sayCond } from '../sentence/words'
import { baseEnv } from '../sentence/env'

const game = (over: Partial<GameDefinition> = {}): GameDefinition => ({
  id: 'g', name: 'G', players: { min: 2, max: 2 }, vars: [], zones: [], phases: [], actions: [],
  components: [{ id: 'mark', scope: 'player' }], boards: [{ id: 'board', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3, diagonals: true } }],
  rules: [], ...over,
} as unknown as GameDefinition)

describe('In a line and Board full tiles', () => {
  it('are off until there is a board, and In a line until pieces belong to each player', () => {
    expect(lineReason(game({ boards: [] }), 'end.full')).toMatch(/board/)
    expect(lineReason(game({ components: [] }), 'end.line')).toMatch(/each player/)
    expect(lineReason(game({ components: [] }), 'end.full')).toBeNull()
    expect(lineReason(game(), 'end.line')).toBeNull()
  })

  it('write ordinary rules that read back as C2 and C3, and light their tiles', () => {
    let d = game()
    d = addEndRule(d, 'end.full')?.def as GameDefinition
    d = addEndRule(d, 'end.line')?.def as GameDefinition
    // In a line sits before Board full, so a last move that fills the board and makes a line is a win.
    expect(d.rules?.map(r => r.id)).toEqual(['inALine', 'boardFull'])
    const [line, full] = d.rules ?? []
    expect(readPattern(line.if)).toMatchObject({ pattern: { id: 'anyLine' }, blanks: { n: 3 } })
    expect(readPattern(full.if)?.pattern.id).toBe('full')
    expect(Array.isArray(line.do) && line.do.map(s => s.op)).toEqual(['do'])
    expect(sayCond(line.if as never, baseEnv(d))).toContain('someone gets 3 in a row on')
    expect(handMadeTiles(d).map(h => [h.tile, h.note])).toEqual([['end.line', '3 in a row on Board'], ['end.full', 'Board is full']])
  })

  it('the number is held once, in the condition, and the tile changes it there', () => {
    const d = addEndRule(game(), 'end.line')?.def as GameDefinition
    const winners = (d.rules?.[0].do as { args: unknown[] }[])[0].args[0]
    expect(readPattern(winners)).toMatchObject({ pattern: { id: 'lineWinners' }, blanks: { n: 3 } })
    const d4 = setLineRule(d, 'inALine', { n: 4 }) as GameDefinition
    expect(readLineRule(d4.rules?.[0] as never)).toEqual({ n: 4, board: 'board' })
    // The winners follow the condition, in the tile and when the rule is edited on its own page.
    expect(readPattern((d4.rules?.[0].do as { args: unknown[] }[])[0].args[0])).toMatchObject({ blanks: { n: 4 } })
    const edited = syncLineRule({ ...(d.rules?.[0] as RuleDef), if: writePattern('anyLine', { n: 5, board: ref('board') }, baseEnv(d)) }, d)
    expect(readPattern((edited.do as { args: unknown[] }[])[0].args[0])).toMatchObject({ blanks: { n: 5 } })
  })

  it('a second click does not matter to the lights: a rule you wrote by text is not recognised', () => {
    const d = game({ rules: [{ id: 'r', on: 'always', if: 'count(board) == 0', do: 'endGame(players);' }] as never })
    expect(handMadeTiles(d)).toEqual([])
  })
})
