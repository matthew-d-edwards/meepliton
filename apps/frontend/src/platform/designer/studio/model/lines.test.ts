import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bin, call, cmd, get, lambda, list, lit, not, path, ref, same, type Expr, type Stmt } from './ast'
import { readCond, readGiveBack, readMethod, readRuleset, readScript, writeCond, writeGiveBack, writeMethod, writeRuleset, written, type Line } from './lines'
import type { ActionDef } from '../../../../engine/types'

const assign = (target: Expr, value: Expr): Stmt => ({ op: 'assign', target, value })
const when = (cond: Expr, ...then: Stmt[]): Stmt => ({ op: 'if', cond, then })
const each = (of: Expr, ...body: Stmt[]): Stmt => ({ op: 'foreach', var: 'each', in: of, do: body })
const x = (body: Expr) => lambda('x', body)

const coins = path('me', 'coins')
const move = cmd('move', ref('this'), ref('pile'))
const draw = cmd('move', call('take', call('reverse', ref('pile')), 1), path('me', 'hand'))
const rich = bin('>=', path('x', 'points'), 20)

const tests: Record<string, Expr> = {
  compare: bin('<', coins, path('this', 'cost')),
  text: bin('==', path('this', 'power'), lit('Gain')),
  placeCount: bin('==', call('count', ref('pile')), 0),
  top: bin('!=', call('last', ref('pile')), ref('this')),
  owner: bin('==', call('owner', ref('this')), ref('me')),
  oneOf: call('contains', list(lit('a'), lit('b')), path('this', 'power')),
  any: call('any', ref('players'), x(rich)),
  none: not(call('any', path('me', 'hand'), x(rich))),
  howMany: bin('>', call('count', ref('players'), x(rich)), 1),
  nested: call('any', ref('players'), x(call('any', path('x', 'hand'), x(rich)))),
  and: bin('&&', bin('&&', bin('>', coins, 1), bin('<', coins, 5)), bin('!=', coins, 3)),
  or: bin('||', bin('>', coins, 1), bin('<', coins, 0)),
}

const shapes: Record<string, Stmt | Stmt[]> = {
  set: assign(coins, 3),
  setEntry: assign(ref('round'), path('this', 'cost')),
  add: assign(coins, bin('+', coins, path('this', 'coins'))),
  subtract: assign(coins, bin('-', coins, 2)),
  nextPlayer: assign(ref('current'), call('next', ref('current'))),
  move,
  bottom: cmd('move', ref('this'), ref('pile'), lit('bottom')),
  all: cmd('move', ref('pile'), ref('other')),
  draw,
  shuffle: cmd('shuffle', ref('pile')),
  endMe: [cmd('endGame', list(ref('me'))), cmd('stop')],
  endNobody: [cmd('endGame', list()), cmd('stop')],
  endMatching: [cmd('endGame', call('filter', ref('players'), x(rich))), cmd('stop')],
  endMost: [cmd('endGame', call('filter', ref('players'), x(bin('==', path('x', 'points'), call('max', call('map', ref('players'), x(path('x', 'points')))))))), cmd('stop')],
  endFewest: [cmd('endGame', call('filter', ref('players'), x(bin('==', path('x', 'points'), call('min', call('map', ref('players'), x(path('x', 'points')))))))), cmd('stop')],
  run: cmd('afterATurn'),
  condition: when(tests['compare']!, move),
  endThenMore: when(tests['compare']!, cmd('endGame', list()), cmd('stop'), move),
  several: when(tests['and']!, move, draw, cmd('stop')),
  stopOnly: when(tests['or']!, cmd('stop')),
  forEach: each(ref('players'), draw, when(tests['any']!, move)),
  ...Object.fromEntries(Object.entries(tests).map(([k, t]) => [`if ${k}`, when(t, move)])),
}

const raws: Record<string, Stmt> = {
  else: { op: 'if', cond: tests['compare']!, then: [move], else: [move] },
  emptyElse: { op: 'if', cond: tests['compare']!, then: [move], else: [] },
  local: { op: 'var', name: 'n', value: 1 },
  otherCommand: cmd('log', lit('hi')),
  goto: cmd('leave'),
  ruleWithArgs: cmd('deal', 3),
  bareStop: cmd('stop'),
  endWithoutStop: cmd('endGame', list()),
  stopFirst: when(tests['compare']!, cmd('stop'), move),
  nestedIf: when(tests['compare']!, when(tests['compare']!, move)),
  mixed: when(bin('&&', bin('||', tests['compare']!, tests['text']!), tests['top']!), move),
  rightNested: when(bin('&&', tests['compare']!, bin('&&', tests['text']!, tests['top']!)), move),
  sum: assign(coins, bin('+', 1, coins)),
  product: assign(coins, bin('*', coins, 2)),
  otherLoopName: { op: 'foreach', var: 'p', in: ref('players'), do: [move] },
  computedSet: each(call('filter', ref('players'), x(rich)), move),
  drawUnreversed: cmd('move', call('take', ref('pile'), 1), ref('other')),
  noted: { ...move, note: 'why' } as Stmt,
  withId: { ...assign(coins, 1), id: 's1' } as Stmt,
  textExpr: assign(coins, 'me.coins + 1'),
  otherLambdaName: when(call('any', ref('players'), lambda('p', rich)), move),
}

const law = (stmts: Stmt[]) => expect(writeRuleset(readRuleset(stmts))).toEqual(stmts)

describe('lines', () => {
  it.each(Object.entries(shapes))('understands %s', (_name, shape) => {
    const stmts = [shape].flat()
    const read = readRuleset(stmts)
    expect(read).toHaveLength(1)
    expect(read[0]!.kind).not.toBe('raw')
    expect(JSON.stringify(read)).not.toContain('"raw"')
    law(stmts)
  })

  it.each(Object.entries(raws))('keeps %s as it is', (_name, stmt) => {
    const [read] = readRuleset([stmt])
    expect(read).toEqual({ kind: 'raw', stmt })
    expect((read as Extract<Line, { kind: 'raw' }>).stmt).toBe(stmt)
    law([stmt])
  })

  it('writes no second Stop after an ending', () => {
    const [read] = readRuleset([when(tests['compare']!, cmd('endGame', list()), cmd('stop'))])
    expect(writeRuleset([{ ...(read as Extract<Line, { kind: 'if' }>), stop: true }])).toEqual([when(tests['compare']!, cmd('endGame', list()), cmd('stop'))])
  })

  it('keeps what it does not know inside For each', () => {
    const inner = each(ref('players'), each(ref('players'), move), raws['local']!, move)
    const [read] = readRuleset([inner])
    expect((read as Extract<Line, { kind: 'each' }>).lines.map(l => l.kind)).toEqual(['raw', 'raw', 'do'])
    law([inner])
  })

  it('reads conditions, and refuses those it cannot write back', () => {
    for (const t of Object.values(tests)) expect(writeCond(readCond(t)!)).toEqual(t)
    expect(readCond(bin('+', 1, 2))).toBeNull()
    expect(readCond(not(tests['compare']!))).toBeNull()
  })

  it('reads and writes give-back chains', () => {
    const chain: Expr = { op: 'cond', if: tests['compare']!, then: 1, else: { op: 'cond', if: tests['text']!, then: coins, else: 0 } }
    const read = readGiveBack(chain)!
    expect(read.cases.map(c => c.give)).toEqual([1, coins])
    expect(writeGiveBack(read)).toEqual(chain)
    expect(readGiveBack(7)).toEqual({ cases: [], otherwise: 7 })
    expect(readGiveBack(bin('+', 1, 2))).toBeNull()
  })

  it('shows require and effect as one ruleset with Refuse lines on top', () => {
    const action: ActionDef = {
      id: 'a', label: 'A',
      require: [{ when: not(tests['compare']!), message: 'No' }, { when: tests['top']!, message: 'Odd' }],
      effect: [move],
    }
    const lines = readMethod(action)
    expect(lines.map(l => l.kind)).toEqual(['refuse', 'rawRefuse', 'do'])
    expect(writeMethod(action, lines)).toEqual(action)
    expect(() => writeMethod(action, [lines[2]!, lines[0]!])).toThrow(/top/)
    expect(writeMethod({ id: 'b', label: 'B', effect: [] }, [])).toEqual({ id: 'b', label: 'B', effect: [] })
  })

  it('writes a Refuse line that ended up below another at the top, and never throws', () => {
    const lines: Line[] = [{ kind: 'do', do: { do: 'shuffle', place: ref('pile') } }, { kind: 'refuse', cond: { join: 'and', tests: [{ t: 'cmp', left: coins, op: '<', right: 1 }] }, message: 'No' }]
    expect(writeMethod({ id: 'a', label: 'A', effect: [] }, written(lines)).require).toHaveLength(1)
  })

  it('reads an empty script, and not one written as text', () => {
    expect(readScript('')).toEqual([])
    expect(() => readScript('move(a, b);')).toThrow()
  })

  // The parsed form of every text in the example games, made by the server's parser (scripts/genExampleAsts.ts).
  const fixtures = ['../../workshop/sentence/fixtures/example-asts.json', '../../workshop/__built__/asts.json']
    .flatMap(f => Object.values(JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')) as Record<string, Expr | Stmt[]>))

  it('obeys the law on every example script', () => {
    const scripts = fixtures.filter((n): n is Stmt[] => Array.isArray(n))
    expect(scripts.length).toBeGreaterThan(200)
    for (const s of scripts) expect(same(writeRuleset(readRuleset(s)), s)).toBe(true)
  })

  it('obeys the law on every example expression, as a requirement, a condition and an answer', () => {
    const exprs = fixtures.filter((n): n is Expr => !Array.isArray(n))
    for (const e of exprs) {
      const action: ActionDef = { id: 'a', label: 'A', require: [{ when: e, message: 'm' }, { when: not(e), message: 'n' }], effect: [when(e, move), assign(get(ref('me'), 'v'), e)] }
      expect(writeMethod(action, readMethod(action))).toEqual(action)
      const cond = readCond(e)
      if (cond) expect(writeCond(cond)).toEqual(e)
      const give = readGiveBack(e)
      if (give) expect(writeGiveBack(give)).toEqual(e)
    }
  })
})
