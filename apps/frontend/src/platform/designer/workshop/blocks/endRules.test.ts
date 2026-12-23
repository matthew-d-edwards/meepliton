import { describe, expect, it } from 'vitest'
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import { readLineRule, syncLineRule } from './endRules'
import { blocksOf, statusOf } from './blockModel'
import { endsOf } from '../sentence/objectMenu'
import { ref } from '../sentence/ast'
import { readPattern, writePattern } from '../sentence/patterns'
import { sayCond } from '../sentence/words'
import { baseEnv } from '../sentence/env'

const game = (over: Partial<GameDefinition> = {}): GameDefinition => ({
  id: 'g', name: 'G', players: { min: 2, max: 2 }, vars: [], zones: [], phases: [], actions: [],
  components: [{ id: 'mark', scope: 'player' }], boards: [{ id: 'board', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3, diagonals: true } }],
  rules: [], ...over,
} as unknown as GameDefinition)

const entry = (d: GameDefinition, id: string): GameDefinition => endsOf(d, { kind: 'board', id: 'board' }).find(e => e.id === id)!.run(d)!.def

describe('In a row and Is full', () => {
  it('are offered for a board with spaces to line up on, In a row only when players have pieces', () => {
    const ids = (d: GameDefinition): string[] => endsOf(d, { kind: 'board', id: 'board' }).map(e => e.id)
    expect(ids(game())).toEqual(['line', 'full'])
    expect(ids(game({ components: [] }))).toEqual(['full'])
    expect(ids(game({ boards: [] }))).toEqual([])
  })

  it('write ordinary rules that read back as C2 and C3', () => {
    const d = entry(entry(game(), 'full'), 'line')
    // In a row sits before Board full, so a last move that fills the board and makes a line is a win.
    expect(d.rules?.map(r => r.id)).toEqual(['inALine', 'boardIsFull'])
    const [line, full] = d.rules ?? []
    expect(readPattern(line.if)).toMatchObject({ pattern: { id: 'anyLine' }, blanks: { n: 3 } })
    expect(readPattern(full.if)?.pattern.id).toBe('full')
    expect(sayCond(line.if as never, baseEnv(d))).toContain('someone gets 3 in a row on')
    expect(blocksOf(d).map(b => statusOf(d, b))).toEqual(['ok', 'ok'])
  })

  it('a rule written by hand keeps its two numbers the same', () => {
    const d = entry(game(), 'line')
    expect(readLineRule(d.rules?.[0] as never)).toEqual({ n: 3, board: 'board' })
    const edited = syncLineRule({ ...(d.rules?.[0] as RuleDef), if: writePattern('anyLine', { n: 5, board: ref('board') }, baseEnv(d)) }, d)
    expect(readPattern((edited.do as { args: unknown[] }[])[0].args[0])).toMatchObject({ blanks: { n: 5 } })
  })
})
