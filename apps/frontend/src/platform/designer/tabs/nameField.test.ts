import { describe, expect, it } from 'vitest'
import { renameInBody } from '../workshop/rename'
import { idFromName } from './RulesTab'

describe('names with spaces', () => {
  it('make an id silently', () => {
    expect(idFromName('Double score', [])).toBe('doubleScore')
    expect(idFromName('  step  targets! ', [])).toBe('stepTargets')
    expect(idFromName('2 times', [])).toBe('n2Times')
    expect(idFromName('???', [])).toBeNull()
    expect(idFromName('Helper', ['helper'])).toBe('helper2')
  })
  it('rename an input where the body uses it, in text and in steps, and not inside quotes', () => {
    expect(renameInBody('x * 2 + 1 == "x"', 'x', 'amount')).toBe('amount * 2 + 1 == "x"')
    expect(renameInBody([{ op: 'assign', target: { op: 'ref', name: 'me' }, value: { op: 'ref', name: 'x' } }], 'x', 'n')).toEqual([{ op: 'assign', target: { op: 'ref', name: 'me' }, value: { op: 'ref', name: 'n' } }])
    expect(renameInBody({ op: 'ref', name: 'x' }, 'x', 'x')).toEqual({ op: 'ref', name: 'x' })
  })
})
