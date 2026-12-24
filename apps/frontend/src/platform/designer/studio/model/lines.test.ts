import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bin, call, cmd, get, lambda, list, lit, not, path, ref, same, type Expr, type Stmt } from './ast'
import { readMethod, readRuleset, readScript, writeMethod, writeRuleset, written, EMPTY, type Line } from './lines'
import { addElse, dropLine, moveLine } from './lineEdits'
import { kindIn } from './events'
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
  none: not(call('any', call('pieces', lit('item')), x(rich))),
  howMany: bin('>', call('count', ref('players'), x(rich)), 1),
  nested: call('any', ref('players'), x(call('any', kindIn(path('x', 'hand'), 'item'), x(rich)))),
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
  endMe: cmd('endGame', list(ref('me'))),
  endNobody: cmd('endGame', list()),
  endMatching: cmd('endGame', call('filter', ref('players'), x(rich))),
  endMost: cmd('endGame', call('filter', ref('players'), x(bin('==', path('x', 'points'), call('max', call('map', ref('players'), x(path('x', 'points')))))))),
  endFewest: cmd('endGame', call('filter', ref('players'), x(bin('==', path('x', 'points'), call('min', call('map', ref('players'), x(path('x', 'points')))))))),
  run: cmd('afterATurn'),
  condition: when(tests['compare']!, move),
  endThenMore: when(tests['compare']!, cmd('endGame', list()), move),
  several: when(tests['and']!, move, draw, cmd('stop')),
  stopOnly: when(tests['or']!, cmd('stop')),
  forEach: each(ref('players'), draw, when(tests['any']!, move)),
  ...Object.fromEntries(Object.entries(tests).map(([k, t]) => [`if ${k}`, when(t, move)])),
}

// A Set takes a number worked out like any other value.
Object.assign(shapes, { sum: assign(coins, bin('+', 1, coins)), product: assign(coins, bin('*', coins, 2)) })

const raws: Record<string, Stmt> = {
  emptyElse: { op: 'if', cond: tests['compare']!, then: [move], else: [] },
  local: { op: 'var', name: 'n', value: 1 },
  otherCommand: cmd('log', lit('hi')),
  goto: cmd('leave'),
  ruleWithArgs: cmd('deal', 3),
  bareStop: cmd('stop'),
  stopFirst: when(tests['compare']!, cmd('stop'), move),
  mixed: when(bin('&&', bin('||', tests['compare']!, bin('&&', tests['text']!, tests['top']!)), tests['top']!), move),
  rightNested: when(bin('&&', tests['compare']!, bin('&&', tests['text']!, tests['top']!)), move),
  otherLoopName: { op: 'foreach', var: 'p', in: ref('players'), do: [move] },
  // A set narrowed some way Studio does not write.
  computedSet: each(call('take', ref('players'), 2), move),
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
    expect(read).toEqual({ kind: 'raw', code: stmt })
    expect((read as Extract<Line, { kind: 'raw' }>).code).toBe(stmt)
    law([stmt])
  })

  it('keeps what it does not know inside For each', () => {
    const inner = each(ref('players'), each(ref('players'), move), raws['local']!, move)
    const [read] = readRuleset([inner])
    expect((read as { do: { lines: Line[] } }).do.lines.map(l => l.kind)).toEqual(['do', 'raw', 'do'])
    law([inner])
  })

  it('understands an If and a For each inside an If, and a For each inside a For each', () => {
    const nested = when(tests['compare']!, when(tests['compare']!, each(ref('players'), each(ref('players'), move))))
    const [read] = readRuleset([nested])
    expect(JSON.stringify(read)).not.toContain('"raw"')
    law([nested])
  })

  it('keeps a condition it cannot write back as Advanced', () => {
    for (const t of Object.values(tests)) expect(readRuleset([when(t, move)])[0]!.kind).toBe('if')
    for (const e of [bin('+', 1, 2), not(tests['compare']!)]) expect(readRuleset([when(e, move)])[0]!.kind).toBe('raw')
  })

  it('shows require and effect as one ruleset with Refuse lines on top', () => {
    const action: ActionDef = {
      id: 'a', label: 'A',
      require: [{ when: not(tests['compare']!), message: 'No' }, { when: tests['top']!, message: 'Odd' }],
      effect: [move],
    }
    const lines = readMethod(action)
    expect(lines.map(l => l.kind)).toEqual(['refuse', 'raw', 'do'])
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
    }
  })
})

describe('Otherwise lines', () => {
  const move = { op: 'do', fn: 'move', args: [ref('this'), ref('pile')] } as Stmt
  const [first, otherwiseIf, last] = readRuleset([{ op: 'if', cond: bin('>', ref('round'), 1), then: [move], else: [{ op: 'if', cond: bin('>', ref('round'), 2), then: [move], else: [move] }] }]) as [Line, Line, Line]
  const plain: Line = { kind: 'do', do: { do: 'pass' } }

  it('reads an else chain as lines and keeps them together', () => {
    expect([first, otherwiseIf, last].map(l => l.kind === 'if' && !!l.else)).toEqual([false, true, true])
    expect(writeRuleset([first, otherwiseIf, last])).toEqual([{ op: 'if', cond: bin('>', ref('round'), 1), then: [move], else: [{ op: 'if', cond: bin('>', ref('round'), 2), then: [move], else: [move] }] }])
    expect(moveLine([first, otherwiseIf, last, plain], 0, 1)).toEqual([plain, first, otherwiseIf, last])
    expect(moveLine([first, otherwiseIf, last], 2, -1)).toBeNull()
    expect(moveLine([first, otherwiseIf, last], 1, -1)).toBeNull()
  })

  it('makes the next one an If when its If goes, and writes none after an unfinished If', () => {
    expect(dropLine([first, otherwiseIf, last], 0).map(l => l.kind === 'if' && !!l.else)).toEqual([false, true])
    expect(written(addElse([{ kind: 'if', cond: { join: 'and', tests: [EMPTY] }, then: [{ do: 'pass' }] }, plain], 0, false))).toEqual([plain])
    expect(written(addElse([first], 0, false))).toEqual([first])
  })
})
