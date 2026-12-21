// A move that picks a space: the conditions it offers, and how they read.
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition } from '../../../../engine/types'
import { type Starter, conditionStarters, stepStarters } from './objectMenu'
import { envForAction } from './env'
import { sayCond, sayExpr, sayStep } from './words'
import { bin, call, isNothing, isSomething, lambda, lit, ref } from './ast'

const def = {
  schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [], phases: [], rules: [],
  zones: [{ id: 'supply', label: 'Supply', scope: 'player', visibility: 'public', layout: 'row' }],
  components: [{ id: 'marker', zone: 'supply', scope: 'player', count: 5 }],
  boards: [{ id: 'grid', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3 } }],
  actions: [{ id: 'place', label: 'Place a marker', params: [{ name: 'spot', label: 'Space', from: 'spaces(grid)' }], require: [], effect: '' }],
} as unknown as GameDefinition

describe('a move that picks a space', () => {
  const env = envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
  const starters = (function flat(l: Starter<Expr>[]): Starter<Expr>[] { return l.flatMap(s => [s, ...flat(s.children ?? [])]) })(conditionStarters(env))
  const labels = starters.map(s => s.label)
  it('offers is empty, has a piece and has one of yours', () => {
    expect(labels).toContain('Space is empty')
    expect(labels).toContain('Space has a piece')
    expect(labels).toContain('Space has one of yours')
  })
  it('says each of them the way the menu does', () => {
    for (const [label, say] of [['Space is empty', 'is empty'], ['Space has a piece', 'has a piece'], ['Space has one of yours', 'has one of yours']]) {
      const made = starters.find(s => s.label === label)?.make?.()
      expect(made).toBeTruthy()
      expect(sayCond(made as never, env).toLowerCase()).toContain(say)
    }
  })
})

describe('a test on each space of "only those that"', () => {
  it('offers is empty, has a piece and has one of yours for the item of a filter', () => {
    const e = { ...envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] }), placeVars: ['s'], params: [] }
    const labels = conditionStarters(e).flatMap(s => [s.label, ...(s.children ?? []).map(c => c.label)])
    expect(labels).toContain('That space is empty')
    expect(labels.some(l => /has one of yours$/.test(l))).toBe(true)
    expect(labels.some(l => /has a /.test(l))).toBe(true)
  })
  it('offers a board is full and any player has 3 in a line once there is a board', () => {
    const flat = (l: Starter<unknown>[]): string[] => l.flatMap(s => [s.label, ...flat(s.children ?? [])])
    const labels = flat(conditionStarters(envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })))
    expect(labels.join('|')).toMatch(/Board is full/)
    expect(labels.join('|')).toMatch(/Any player has 3 in a line on Board/)
  })
})

describe('a test over a list', () => {
  it('offers any, every and none of a list, each a whole test over the first list in reach', () => {
    const flat = (l: Starter<unknown>[]): Starter<unknown>[] => l.flatMap(s => [s, ...flat(s.children ?? [])])
    const e = envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
    const all = flat(conditionStarters(e) as Starter<unknown>[])
    for (const [id, label] of [['anyOf', 'Any of a list\u2026'], ['allOf', 'Every one of a list\u2026'], ['noneOf', 'None of a list\u2026']]) {
      const st = all.find(x => x.id === id)
      expect(st?.label).toBe(label)
      expect(JSON.stringify(st?.make?.())).toContain(id === 'allOf' ? '"fn":"all"' : '"fn":"any"')
    }
  })
})

describe('Put on a space, with a supply each player has', () => {
  const env = envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
  const board = stepStarters(env).find(s => s.label === 'Board')
  const move = board?.children?.find(s => s.id === 'putTop-supply-grid')
  it('sits under the board and takes the top piece of the supply, with no extra pick of the piece', () => {
    expect(move?.label).toBe('Put the top piece of Supply on a space')
    expect(sayStep(move?.make?.() as never, env)).toBe('Move the top piece of your supply to Space')
  })
  it('makes its own space pick when the move has none', () => {
    const bare = envForAction({ ...def, actions: [{ ...def.actions[0], params: [] }] } as GameDefinition, { id: 'place', params: [] })
    const own = stepStarters(bare).find(s => s.label === 'Board')?.children?.find(s => s.id === 'putTop-supply-grid')
    expect(own?.newPick?.from).toBe('spaces(grid)')
    expect(own?.makeWith).toBeTypeOf('function')
  })
})

describe('the pick Four in a Row needs: empty, with every space below taken', () => {
  const e = envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
  const from = call('filter', call('spaces', ref('grid')), lambda('s', bin('&&', isNothing(ref('s')), call('all', call('ray', ref('s'), lit('s')), lambda('x', isSomething(ref('x')))))))
  it('reads in plain words, not worked out by hand', () => {
    const said = sayExpr(from as never, e)
    expect(said).not.toContain('worked out by hand')
    expect(said).toContain('every space in a line from')
    expect(said).toContain('going down')
  })
})
