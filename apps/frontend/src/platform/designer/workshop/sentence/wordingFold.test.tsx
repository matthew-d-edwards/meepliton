// Wording: a loop around one step folds into the step; they / their for the player whose turn it is; a pick reads "one of ..."; a list of
// directions worked out is "in each of"; a long line loses its middle, never its end. Built by hand, so no server is needed.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { Mid } from '../drawer/Lines'
import { pickPhrase } from '../rules/MoveCard'
import { eventPhrase } from '../rules/events'
import { baseEnv, envForRule } from './env'
import { StepList } from './Steps'
import { sayCondBrief, sayExpr, sayStepBrief } from './words'

const call = (fn: string, ...args: Expr[]): Expr => ({ op: 'call', fn, args })
const ref = (name: string): Expr => ({ op: 'ref', name })
const get = (target: Expr, prop: string): Expr => ({ op: 'get', target, prop })
const DEF = {
  schemaVersion: 4, meta: { name: 'Race', description: '', minPlayers: 2, maxPlayers: 4 },
  components: [{ id: 'pawns', zone: 'home', count: 4, scope: 'player', props: { kind: 'pawn' }, vars: [] }],
  zones: [{ id: 'home', label: 'Home', scope: 'player' }], phases: [], actions: [],
  boards: [{ id: 'board', label: 'Board', generate: { kind: 'grid', rows: 4, cols: 4 } }],
  vars: [{ id: 'score', label: 'Score', scope: 'player', initial: 0 }, { id: 'roll', label: 'Roll', initial: 0 }],
  functions: [{ id: 'directionsToMove', params: ['piece'], body: call('list') }],
} as unknown as GameDefinition

describe('a loop around one step is said in the step', () => {
  const env = baseEnv(DEF)
  it('Set each player\u2019s Score, not For each player, set that player\u2019s Score', () => {
    const s: Stmt = { op: 'foreach', var: 'p', in: ref('players'), do: [{ op: 'assign', target: get(ref('p'), 'score'), value: 0 } as unknown as Stmt] }
    expect(sayStepBrief(s, env)).toBe('Set each player\u2019s score to 0')
  })
  it('keeps the loop when the step names the item twice', () => {
    const s: Stmt = { op: 'foreach', var: 'p', in: ref('players'), do: [{ op: 'assign', target: get(ref('p'), 'score'), value: get(ref('p'), 'score') } as unknown as Stmt] }
    expect(sayStepBrief(s, env)).toMatch(/^For each player/)
  })
})

describe('they and their', () => {
  const rule = { id: 'r', on: 'turn', do: [] }
  it('a turn rule says they / their for the player whose turn it is', () => {
    const env = envForRule(DEF, rule as never)
    expect(sayExpr(ref('current'), env)).toBe('they')
    expect(sayExpr(get(ref('current'), 'score'), env)).toBe('their score')
  })
  it('elsewhere it is still the current player', () => {
    expect(sayExpr(ref('current'), baseEnv(DEF))).toBe('the current player')
  })
  it('the event names its actor: A player\u2019s turn starts', () => {
    expect(eventPhrase(DEF, { id: 'turn' })).toBe('A player\u2019s turn starts')
  })
})

describe('a pick', () => {
  it('reads "one of your pieces on Board that has jump landings"', () => {
    expect(pickPhrase('pick', 'your pieces on Board that have jump landings')).toBe('one of your pieces on Board that has jump landings')
    expect(pickPhrase(undefined, 'the players')).toBe('one of the players')
    expect(pickPhrase('pick', 'every space of Board')).toBe('one of the spaces of Board')
    expect(pickPhrase('pickMany', 'your pieces on Board')).toBe('several of your pieces on Board')
    expect(pickPhrase('pick', null)).toBe('one thing')
    expect(pickPhrase('number', 'x')).toBe('a number')
  })
})

describe('directions', () => {
  it('a direction is "going down"; a list of directions is "in each of" them', () => {
    const env = baseEnv(DEF)
    expect(sayExpr(call('ray', ref('piece'), { op: 'lit', value: 's' } as Expr), env)).toMatch(/ going /)
    expect(sayExpr(call('ray', ref('piece'), call('directionsToMove', ref('piece'))), env)).toMatch(/in each of directions to move/)
  })
})

describe('a list of directions', () => {
  it('is said as the board says them', () => {
    const dirs = { op: 'list', items: ['n', 's', 'w', 'e'].map(value => ({ op: 'lit', value })) } as unknown as Expr
    expect(sayExpr(dirs, baseEnv(DEF))).toBe('up, down, left, right')
  })
})

describe('a long line', () => {
  it('wraps, with its condition on a second line and nothing cut', () => {
    const text = 'Move \u2014 Move Piece to Space, and 1 more step \u00B7 from your pieces on Board \u00B7 Only if none of your pieces on Board has jump landings'
    const html = renderToStaticMarkup(<Mid text={text} />)
    expect(html).toMatch(/dz-mid-only">Only if none of your pieces on Board has jump landings</)
    expect(html).not.toContain('\u2026')
    expect(html.replace(/<[^>]+>/g, '')).toBe(text.replace(' \u00B7 Only if', 'Only if'))
  })
  it('a short line is left alone', () => { expect(renderToStaticMarkup(<Mid text="Shuffle Bank" />)).not.toContain('dz-mid-only') })
})

describe('a loop in the editable sentence', () => {
  const text = (s: Stmt): string => renderToStaticMarkup(<StepList steps={[s]} env={baseEnv(DEF)} ro={false} onChange={() => undefined} />).replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const destroy = (v: string): Stmt => ({ op: 'do', fn: 'destroy', args: [ref(v)] })
  it('one step that names the item once reads "Take each of Home out of the game", the list a chip', () => {
    const html = renderToStaticMarkup(<StepList steps={[{ op: 'foreach', var: 'c', in: ref('home'), do: [destroy('c')] }]} env={baseEnv(DEF)} ro={false} onChange={() => undefined} />)
    expect(text({ op: 'foreach', var: 'c', in: ref('home'), do: [destroy('c')] })).toMatch(/Take each of .* out of the game/)
    expect(html).toContain('aria-label="Which list')
    expect(html).not.toContain('For each')
  })
  it('keeps the loop block when it has two steps', () => {
    expect(text({ op: 'foreach', var: 'c', in: ref('home'), do: [destroy('c'), destroy('c')] })).toContain('For each')
  })
})

describe('a card allowed onto a pile reads as one sentence', () => {
  const eq = (col: string): Expr => ({ op: 'binary', operator: '==', left: get(ref('card'), col), right: get(call('last', ref('pile')), col) })
  const or = (a: Expr, b: Expr): Expr => ({ op: 'binary', operator: '||', left: a, right: b })
  const env = baseEnv({ ...DEF, zones: [{ id: 'pile', label: 'Pile', scope: 'shared' }] } as unknown as GameDefinition)
  it('names the columns once, and keeps the other way in', () => {
    const empty: Expr = { op: 'binary', operator: '==', left: call('count', ref('pile')), right: 0 }
    const t = sayCondBrief(or(or(empty, eq('rank')), eq('suit')), env)
    expect(t).toMatch(/^(The )?[Cc]ard has the same rank or suit as the top \w+ of Pile, or .*empty$/)
    expect(t).not.toContain('\u2026')
    expect(t).not.toMatch(/things is true/)
  })
})
