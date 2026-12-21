import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition } from '../../../../engine/types'
import { arithNames, parseArith, printArith, wordAt } from './arith'
import { bin, get, ref } from './ast'
import { baseEnv } from './env'

const def = {
  id: 'g', name: 'G', players: { min: 2, max: 2 },
  vars: [
    { id: 'score', label: 'Score', scope: 'player', type: 'number', initial: 0 },
    { id: 'turnTotal', label: 'Turn total', scope: 'player', type: 'number', initial: 0 },
    { id: 'target', label: 'Target', scope: 'shared', type: 'number', initial: 20 },
    { id: 'suit', label: 'Suit to match', scope: 'shared', type: 'text', initial: 'hearts' },
    { id: 'king\u2019s', label: 'King\u2019s share', scope: 'shared', type: 'number', initial: 1 },
    { id: 'king', label: 'King', scope: 'shared', type: 'number', initial: 1 },
  ],
  zones: [], components: [], boards: [], phases: [], actions: [], rules: [],
  functions: [{ id: 'bonus', params: [], body: '3' }, { id: 'tax', params: ['x'], body: 'x' }],
} as unknown as GameDefinition
const env = { ...baseEnv(def), actionId: 'play' }
const names = arithNames(env)
const node = (text: string): Expr => { const r = parseArith(text, env); if ('error' in r) throw new Error(r.error); return r.node }
const error = (text: string): string => { const r = parseArith(text, env); return 'error' in r ? r.error : 'no error' }

describe('typed arithmetic', () => {
  it('offers the game\u2019s own numbers and calculations with no inputs, not the ones that need inputs', () => {
    const labels = names.map(n => n.label)
    expect(labels).toContain('Target')
    expect(labels.some(l => /turn total/i.test(l))).toBe(true)
    expect(labels).toContain('Bonus')
    expect(labels).not.toContain('Tax')
    expect(labels).not.toContain('Suit to match')
  })
  it('puts \u00D7 and \u00F7 before + and \u2212, left to right, with brackets', () => {
    expect(node('1 + 2 * 3')).toEqual(bin('+', 1, bin('*', 2, 3)))
    expect(node('(1 + 2) * 3')).toEqual(bin('*', bin('+', 1, 2), 3))
    expect(node('10 - 4 - 3')).toEqual(bin('-', bin('-', 10, 4), 3))
    expect(node('8 / 4 / 2')).toEqual(bin('/', bin('/', 8, 4), 2))
  })
  it('takes a name without its leading your, the or a', () => {
    const n = names.find(x => x.label === 'your score')
    expect(n).toBeDefined()
    expect(node('score + 1')).toEqual(node('your score + 1'))
  })
  it('takes x \u00D7 * and \u2212 \u2013 \u00F7 as the same operators, and a lone x only between two terms', () => {
    expect(node('2 x 3')).toEqual(bin('*', 2, 3))
    expect(node('2 \u00D7 3')).toEqual(node('2*3'))
    expect(node('9 \u2212 4')).toEqual(bin('-', 9, 4))
    expect(node('9 \u00F7 3')).toEqual(bin('/', 9, 3))
    expect(error('x + 1')).toMatch(/Nothing called/)
  })
  it('a leading minus is a negative number, or 0 minus the thing', () => {
    expect(node('-3')).toBe(-3)
    expect(node('2 - -3')).toEqual(bin('-', 2, -3))
    expect(node('-Target')).toEqual(bin('-', 0, node('Target')))
  })
  it('names are matched without case, the longest first, apostrophes alike', () => {
    expect(node('target + 1')).toEqual(bin('+', node('Target'), 1))
    expect(node('king\u2019s share')).toEqual(node("King's share"))
    expect(JSON.stringify(node("King's share"))).toContain('king\u2019s')
    expect(JSON.stringify(node('King * 2'))).not.toContain('king\u2019s')
    expect(JSON.stringify(node("King's share + King"))).toContain('"king"')
  })
  it('says what is wrong and keeps nothing', () => {
    expect(error('Scroe + 1')).toBe('Nothing called \u201CScroe\u201D.')
    expect(error('Suit to match + 1')).toBe('\u201CSuit to match\u201D is not a number.')
    expect(error('2.5')).toBe('Whole numbers only.')
    expect(error('(Target + 1')).toBe('A bracket is not closed.')
    expect(error('Target + 1)')).toBe('A bracket is not opened.')
    expect(error('Target \u00D7')).toBe('Something is missing after \u00D7.')
    expect(error('Target / 0')).toBe('Can\u2019t divide by 0.')
    for (const t of ['Target > 2', '"a"', 'max(1, 2)', '3 % 2']) expect(error(t)).toBe('Only numbers, names and + \u2212 \u00D7 \u00F7 ( ) can go here.')
    expect(error('1 2')).toMatch(/need/)
    expect(error('')).toMatch(/Type/)
  })
  it('prints what it parsed, with brackets only where they are needed', () => {
    for (const t of ['1 + 2 \u00D7 3', '(1 + 2) \u00D7 3', '10 \u2212 (4 \u2212 3)', '10 \u2212 4 \u2212 3', '8 \u00F7 (4 \u00F7 2)', '2 \u00D7 Target + 1', '\u2212Target', '7']) {
      const n = node(t)
      expect(printArith(n, env)).toBe(t)
      expect(node(printArith(n, env) as string)).toEqual(n)
    }
    expect(printArith(node('2 * (3 + 4)'), env)).toBe('2 \u00D7 (3 + 4)')
  })
  it('does not print a part it cannot type: a %, a block, a test', () => {
    expect(printArith(bin('%', ref('target'), 2), env)).toBeNull()
    expect(printArith(bin('+', { op: 'call', fn: 'count', args: [ref('hand'), { op: 'lambda', param: 'c', body: true }] } as unknown as Expr, 1), env)).toBeNull()
    expect(printArith(bin('>', 1, 2), env)).toBeNull()
    expect(printArith(bin('+', get(ref('me'), 'nothing'), 1), env)).toBeNull()
    expect(printArith(2.5, env)).toBeNull()
  })
  it('finds the word at the caret', () => {
    expect(wordAt('Turn t', 6)).toEqual({ word: 'Turn t', from: 0 })
    expect(wordAt('2 \u00D7 Tur', 7)).toEqual({ word: 'Tur', from: 4 })
    expect(wordAt('Score + ', 8)).toEqual({ word: '', from: 8 })
  })
})
