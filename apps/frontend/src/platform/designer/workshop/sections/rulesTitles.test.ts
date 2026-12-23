// The Rules overview's titles and names: a rule by its condition, a calculation by its display name, a grammatical end line.
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition } from '../../../../engine/types'
import { loadExamples } from '../../../../../scripts/exampleGames'
import { titleConds, titleWith } from '../RuleCard'
import { listThings } from '../model'
import { bin, call, cmd, ref } from '../sentence/ast'
import { writePattern } from '../sentence/patterns'
import { sayStep } from '../sentence/words'
import { baseEnv } from '../sentence/env'

const def = (): GameDefinition => {
  const d = structuredClone(loadExamples().get('checkers') as GameDefinition)
  const cond: Expr = bin('<', call('count', ref('players')), 2)
  d.rules = [{ id: 'whenItBecomesTrueThat', on: 'always', if: cond, do: [] } as never]
  return d
}

describe('Rules overview', () => {
  it('titles a rule that would read "When it becomes true that" by its condition', () => {
    const d = def()
    const conds = titleConds(d, 'whenItBecomesTrueThat')
    expect(conds.length).toBe(1)
    const t = titleWith(d, 'whenItBecomesTrueThat', conds as Expr[])
    expect(t).toMatch(/^When /)
    expect(t).not.toMatch(/becomes true/)
  })
  it('shows a calculation by its display name', () => {
    const names = listThings(loadExamples().get('checkers') as GameDefinition).filter(r => r.thing.kind === 'calc').map(r => r.name)
    expect(names).toContain('Jump targets')
    expect(names.some(n => /[a-z][A-Z]/.test(n))).toBe(false)
  })
  it('titles a rule that ends the game on a line "When someone gets 4 in a row on Board" and says the end "they win"', () => {
    const d = structuredClone(loadExamples().get('checkers') as GameDefinition)
    const blanks = { n: 4, board: ref(d.boards![0].id) }
    const r = { id: '', on: 'always' as const, if: writePattern('anyLine', blanks, baseEnv(d)), do: [cmd('endGame', writePattern('lineWinners', blanks, baseEnv(d)))] }
    d.rules = [{ ...r, id: 'whenItBecomesTrueThat' } as never]
    expect(titleWith(d, 'whenItBecomesTrueThat', titleConds(d, 'whenItBecomesTrueThat') as Expr[])).toMatch(/^When someone gets 4 in a row on /)
    expect(sayStep((r.do as never[])[0], baseEnv(d))).toBe('End the game, they win')
  })
})
