// The phrases a Checkers built from Blank used to read badly, and what they read as now. Built by hand, so no server is needed.
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { baseEnv, envForAction } from './env'
import { readPattern, writePattern } from './patterns'
import { sayCondBrief, sayExpr, sayStep } from './words'

const call = (fn: string, ...args: Expr[]): Expr => ({ op: 'call', fn, args })
const ref = (name: string): Expr => ({ op: 'ref', name })
const lit = (value: string): Expr => ({ op: 'lit', value })
const lambda = (param: string, body: Expr): Expr => ({ op: 'lambda', param, body }) as unknown as Expr
const not = (operand: Expr): Expr => ({ op: 'unary', operator: '!', operand })

const DEF = {
  schemaVersion: 4, meta: { name: 'Checkers', description: '', minPlayers: 2, maxPlayers: 2 },
  components: [{ id: 'pieces', zone: 'supply', count: 12, scope: 'player', props: { kind: 'token' }, vars: [] }],
  zones: [{ id: 'supply', label: 'Supply', scope: 'player' }], phases: [], actions: [],
  boards: [{ id: 'board', label: 'Board', generate: { kind: 'grid', rows: 8, cols: 8 } }], vars: [],
  functions: [{ id: 'jumpLandings', params: ['piece'], body: call('spaces', ref('board')) }],
} as unknown as GameDefinition
const env = baseEnv(DEF)

const mine = (): Expr => writePattern('piecesOn', { who: ref('me'), board: ref('board') }, env)
const hasLandings = (v: string): Expr => ({ op: 'binary', operator: '>', left: call('count', call('jumpLandings', ref(v))), right: 0 })

describe('wording of a built Checkers', () => {
  it('names a player’s pieces as "your pieces on Board"', () => {
    expect(sayExpr(mine(), env)).toBe('your pieces on Board')
  })
  it('draws it the same way in the editor, and keeps the player blank for any other player', () => {
    expect(readPattern(mine())?.pattern.say(readPattern(mine())?.blanks ?? {})).toEqual(['your pieces on', { blank: 'board' }])
    const theirs = writePattern('piecesOn', { who: call('next', ref('me')), board: ref('board') }, env)
    expect(readPattern(theirs)?.pattern.say(readPattern(theirs)?.blanks ?? {})).toContainEqual({ blank: 'who', after: '\u2019s' })
  })
  it('says the first player, not the first of all players', () => {
    expect(sayExpr(call('first', ref('players')), env)).toBe('the first player')
  })
  it('says a calculation of one piece as "has"', () => {
    expect(sayExpr(hasLandings('piece'), envForAction(DEF, { params: [{ name: 'piece', label: 'Piece' }] }))).toBe('Piece has jump landings')
  })
  it('says the pieces that have it without repeating the noun', () => {
    expect(sayExpr(call('filter', mine(), lambda('c', hasLandings('c'))), env)).toBe('your pieces on Board that have jump landings')
  })
  it('says "none of your pieces on Board has jump landings"', () => {
    expect(sayExpr(not(call('any', mine(), lambda('x', hasLandings('x')))), env)).toBe('none of your pieces on Board has jump landings')
    expect(sayCondBrief(not(call('any', mine(), lambda('x', hasLandings('x')))) as Expr, env)).toBe('none of your pieces on Board has jump landings')
  })
  it('says two "none of your pieces has" tests about the same pieces as one', () => {
    const none = (fn: string): Expr => not(call('any', mine(), lambda('x', { op: 'binary', operator: '>', left: call('count', call(fn, ref('x'))), right: 0 } as Expr)))
    const env2 = baseEnv({ ...DEF, functions: [...(DEF.functions ?? []), { id: 'stepTargets', params: ['piece'], body: call('spaces', ref('board')) }] } as unknown as GameDefinition)
    const both = { op: 'binary', operator: '&&', left: none('jumpLandings'), right: none('stepTargets') } as unknown as Expr
    expect(sayExpr(both, env2)).toBe('none of your pieces on Board has jump landings or step targets')
    expect(sayCondBrief(both, env2)).toBe('none of your pieces on Board has jump landings or step targets')
  })
  it('says a painted board set-up as one line', () => {
    const paint: Stmt = { op: 'foreach', var: 'pos', in: { op: 'list', items: [lit('0,1'), lit('0,3')] }, do: [{ op: 'do', fn: 'move', args: [call('last', { op: 'get', target: call('at', ref('players'), 1), prop: 'supply' } as Expr), call('space', ref('board'), ref('pos'))] }] }
    expect(sayStep(paint, env)).toBe('Set up Board as painted: 2 pieces from the second player\u2019s Supply')
  })
  it('names a roll as a die, an end as who wins', () => {
    expect(sayStep({ op: 'var', name: 'roll', value: call('random', 1, 6) }, env)).toBe('Roll a 6-sided die')
    expect(sayStep({ op: 'do', fn: 'endGame', args: [{ op: 'list', items: [call('next', ref('current'))] }] }, env)).toBe('End the game: the next player wins')
  })
})
