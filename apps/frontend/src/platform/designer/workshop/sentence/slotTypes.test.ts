// Typed slots: every slot of every formula and step in the example games has a type; reading a node into slots and writing each
// slot back gives the same node; and the short menus are short and offer only things of the right type.
// The rules of the examples are text in the game files; `fixtures/example-asts.json` holds what the server's parser makes of them,
// so these tests need no server.
import { LEVEL_MAX, findRows, fromSlotItems, levelRows, reach } from '../pickerModel'
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Lambda, Stmt } from '../../../../engine/types'
import { loadExamples } from '../../../../../scripts/exampleGames'
import { examplePieces, nodeOf } from './exampleAsts'
import { Arg, bin, call, cmd, get, isCall, isLambda, lambda, lit, ref } from './ast'
import { Env, baseEnv, envForAction, withNumber, withRemembered } from './env'
import {
  SlotType, bindElem, callWants, childWants, elemKindOf, leafId, makeByCount, readByCount, slotItems,
  testOptions, typeOf, varType, writeByCount,
} from './slotTypes'

const isNodeExpr = (n: unknown): n is Exclude<Expr, string | number | boolean | null> => typeof n === 'object' && n !== null && 'op' in (n as object)
const SLOT_TYPES: readonly SlotType[] = ['number', 'bool', 'text', 'piece', 'place', 'space', 'board', 'player', 'list', 'list:player', 'list:space', 'list:piece', 'amounts', 'any', 'unknown']

/** The types a step's slots need, in the order of its children: a command's arguments; for the other steps their own parts. */
function stepWants(s: { op: string } & Record<string, unknown>, env: Env): SlotType[] {
  switch (s.op) {
    case 'do': {
      const args = (s.args as Arg[]) ?? []
      const n = args.length
      const fill = (...t: SlotType[]): SlotType[] => Array.from({ length: n }, (_, i) => t[i] ?? 'any')
      switch (s.fn as string) {
        case 'move': return fill('any', 'place', 'text')
        case 'destroy': return fill('piece')
        case 'shuffle': return fill('place')
        case 'moveAmounts': return fill('place', 'place', 'amounts', 'text')
        case 'create': return fill('text', 'place', 'number')
        case 'goto': case 'enter': case 'log': return fill('text')
        case 'endGame': return fill('list:player')
        case 'prompt': return fill('player', 'text')
        case 'hold': return fill('text')
        default: return fill()
      }
    }
    case 'assign': return ['any', typeOf(s.target as Expr, env)]
    case 'var': return ['any']
    case 'foreach': return ['list']
    case 'if': return ['bool']
    default: return []
  }
}
/** One slot of a node: what it needs, what is in it, the names it can see, and how to put a new value in. */
interface ChildSlot { want: SlotType; node: Arg; env: Env; put: (v: Arg) => Expr }
/** The slots of an expression, in order. A part that is a lambda is its body, seen with the lambda's name bound. */
function childSlots(n: Expr, env: Env): ChildSlot[] {
  if (!isNodeExpr(n)) return []
  const w = childWants(n, env)
  switch (n.op) {
    case 'get': return [{ want: w[0], node: n.target, env, put: v => ({ ...n, target: v as Expr }) }]
    case 'binary': return [
      { want: w[0], node: n.left, env, put: v => ({ ...n, left: v as Expr }) },
      { want: w[1], node: n.right, env, put: v => ({ ...n, right: v as Expr }) },
    ]
    case 'unary': return [{ want: w[0], node: n.operand, env, put: v => ({ ...n, operand: v as Expr }) }]
    case 'cond': return [
      { want: w[0], node: n.if, env, put: v => ({ ...n, if: v as Expr }) },
      { want: w[1], node: n.then, env, put: v => ({ ...n, then: v as Expr }) },
      { want: w[2], node: n.else, env, put: v => ({ ...n, else: v as Expr }) },
    ]
    case 'list': return n.items.map((it, i) => ({ want: w[i], node: it, env, put: v => ({ ...n, items: n.items.map((x, j) => (j === i ? (v as Expr) : x)) }) }))
    case 'call': {
      const ek = elemKindOf(n.args[0], env)
      return n.args.map((a, i) => {
        if (isLambda(a)) {
          const bound = bindElem(env, a.param, n.fn === 'distance' ? 'piece' : ek)
          return { want: w[i], node: a.body, env: bound, put: (v: Arg) => ({ ...n, args: n.args.map((x, j) => (j === i ? ({ op: 'lambda', param: a.param, body: v as Expr } as Lambda) : x)) }) }
        }
        return { want: w[i], node: a, env, put: (v: Arg) => ({ ...n, args: n.args.map((x, j) => (j === i ? v : x)) }) }
      })
    }
    default: return []
  }
}
/** The slots of a step, and the lists of steps inside it. Names a step makes are seen by the steps after it. */
function stmtSlots(s: Stmt, env: Env): { slots: ChildSlot[]; inner: { steps: Stmt[]; env: Env; put: (v: Stmt[]) => Stmt }[] } {
  const w = stepWants(s as unknown as { op: string } & Record<string, unknown>, env)
  const wrap = (f: (v: Expr) => Stmt) => (v: Arg): Expr => f(v as Expr) as unknown as Expr
  switch (s.op) {
    case 'do': return { slots: s.args.map((a, i) => ({ want: w[i], node: a, env, put: wrap(v => ({ ...s, args: s.args.map((x, j) => (j === i ? v : x)) })) })), inner: [] }
    case 'assign': return { slots: [{ want: w[0], node: s.target, env, put: wrap(v => ({ ...s, target: v })) }, { want: w[1], node: s.value, env, put: wrap(v => ({ ...s, value: v })) }], inner: [] }
    case 'var': return { slots: [{ want: w[0], node: s.value, env, put: wrap(v => ({ ...s, value: v })) }], inner: [] }
    case 'foreach': return { slots: [{ want: w[0], node: s.in, env, put: wrap(v => ({ ...s, in: v })) }], inner: [{ steps: s.do, env: bindElem(env, s.var, elemKindOf(s.in, env)), put: v => ({ ...s, do: v }) }] }
    case 'if': return {
      slots: [{ want: w[0], node: s.cond, env, put: wrap(v => ({ ...s, cond: v })) }],
      inner: [{ steps: s.then, env, put: v => ({ ...s, then: v }) }, ...(s.else ? [{ steps: s.else, env, put: (v: Stmt[]) => ({ ...s, else: v }) }] : [])],
    }
    default: return { slots: [], inner: [] }
  }
}
/** What the steps after a step can see: a die roll or a remembered value is a number. */
function afterStep(s: Stmt, env: Env): Env { return s.op === 'var' ? withNumber(env, s.name) : env }

const examples = loadExamples()
const pieces = examplePieces(examples)

interface Tally { slots: number; byType: Map<SlotType, number>; unknown: number; menus: number; widest: number; checked: Set<string> }

function checkExpr(n: Expr, env: Env, t: Tally): void {
  const own = typeOf(n, env)
  expect(SLOT_TYPES).toContain(own)
  const slots = childSlots(n, env)
  expect(slots.length).toBe(typeof n === 'object' && n !== null ? (childWants(n, env).length) : 0)
  for (const s of slots) {
    t.slots++
    expect(SLOT_TYPES).toContain(s.want)
    t.byType.set(s.want, (t.byType.get(s.want) ?? 0) + 1)
    if (s.want === 'unknown') t.unknown++
    // Reading the slot and writing it back, as the editor does when nothing was changed, gives the same node.
    expect(s.put(s.node)).toEqual(n)
    menuFor(s.env, s.want, t)
    if (typeof s.node === 'object' && s.node !== null && s.node.op !== 'lambda') checkExpr(s.node as Expr, s.env, t)
  }
  // A "by player count" number reads and writes back the same.
  const bc = readByCount(n)
  if (bc) expect(writeByCount(bc)).toEqual(n)
}

function menuFor(env: Env, want: SlotType, t: Tally): void {
  const key = `${want}|${env.params.map(p => p.name).join(',')}|${env.events.join(',')}|${env.playerVars.join(',')}|${env.pieceVars.join(',')}|${(env.placeVars ?? []).join(',')}|${env.numberVars.join(',')}|${(env.remembered ?? []).map(r => r.name).join(',')}`
  if (t.checked.has(key)) return
  t.checked.add(key)
  const all = slotItems(env, want)
  const nodes = fromSlotItems(all)
  const top = levelRows(nodes, true)
  t.menus++
  t.widest = Math.max(t.widest, top.length)
  // The top of every menu fits, everything is under it, and what a search finds is also short and holds an entry's own words.
  expect(top.length).toBeLessThanOrEqual(LEVEL_MAX)
  expect(reach(nodes).entries).toBe(all.length)
  expect(findRows(nodes, 'e').length).toBeLessThanOrEqual(LEVEL_MAX)
  for (const n of nodes.slice(0, 3)) expect(findRows(nodes, n.label).map(x => x.node?.id)).toContain(n.id)
}

function checkSteps(steps: Stmt[], env: Env, t: Tally): void {
  let cur = env
  for (const s of steps) {
    const { slots, inner } = stmtSlots(s, cur)
    for (const sl of slots) {
      t.slots++
      expect(SLOT_TYPES).toContain(sl.want)
      t.byType.set(sl.want, (t.byType.get(sl.want) ?? 0) + 1)
      if (sl.want === 'unknown') t.unknown++
      expect(sl.put(sl.node)).toEqual(s)
      menuFor(sl.env, sl.want, t)
      if (typeof sl.node === 'object' && sl.node !== null) checkExpr(sl.node as Expr, sl.env, t)
    }
    for (const i of inner) {
      expect(i.put(i.steps)).toEqual(s)
      checkSteps(i.steps, i.env, t)
    }
    cur = afterStep(s, cur)
  }
}

describe('slot types over the example games', () => {
  const tally: Tally = { slots: 0, byType: new Map(), unknown: 0, menus: 0, widest: 0, checked: new Set() }
  it('has the rules of every example game', () => {
    expect(new Set(pieces.map(i => i.game)).size).toBe(examples.size)
    expect(pieces.length).toBeGreaterThan(400)
  })
  it.each([...examples.keys()])('%s: every slot has a type, reads and writes back the same, and has a short menu', game => {
    for (const p of pieces.filter(x => x.game === game)) {
      const node = nodeOf(p)
      if (p.kind === 'expr') checkExpr(node as Expr, p.env, tally)
      else checkSteps(node as Stmt[], p.env, tally)
    }
  })
  it('every slot got a type, and none is left unknown', () => {
    expect(tally.slots).toBeGreaterThan(2000)
    expect(tally.unknown).toBe(0)
    for (const t of tally.byType.keys()) expect(SLOT_TYPES).toContain(t)
    // The kinds of slot the examples use, so the counts are not all "any".
    for (const t of ['number', 'bool', 'piece', 'place', 'player', 'list', 'text', 'any'] as SlotType[]) expect(tally.byType.get(t) ?? 0).toBeGreaterThan(0)
    expect(tally.widest).toBeLessThanOrEqual(LEVEL_MAX)
  })
})

describe('slot typing for every node kind the sentence model has', () => {
  const def = examples.get('crazy-eights') as GameDefinition
  const env = baseEnv(def, { params: [{ name: 'card', label: 'Card' }], pieceVars: ['c'] })
  const c = ref('card')
  const n = (fn: string, ...a: Arg[]): Expr => call(fn, ...a)
  const cases: [string, Expr, SlotType, SlotType[]][] = [
    ['number', 3, 'number', []], ['yes or no', true, 'bool', []], ['nothing', null, 'any', []], ['word', lit('x'), 'text', []],
    ['value of the game', ref('activeSuit'), 'text', []], ['players', ref('players'), 'list:player', []], ['you', ref('me'), 'player', []],
    ['a place', ref('deck'), 'place', []], ['a piece', c, 'piece', []],
    ['a column of a piece', get(c, 'rank'), 'text', ['any']], ['a value of a player', get(ref('me'), 'name'), 'text', ['any']],
    ['plus', bin('+', 1, 2), 'number', ['number', 'number']], ['minus', bin('-', 1, 2), 'number', ['number', 'number']], ['times', bin('*', 1, 2), 'number', ['number', 'number']],
    ['divided', bin('/', 1, 2), 'number', ['number', 'number']], ['remainder', bin('%', 1, 2), 'number', ['number', 'number']],
    ['is', bin('==', get(c, 'rank'), lit('2')), 'bool', ['any', 'text']], ['is at least', bin('>=', 1, 2), 'bool', ['number', 'number']],
    ['and', bin('&&', true, false), 'bool', ['bool', 'bool']], ['or', bin('||', true, false), 'bool', ['bool', 'bool']],
    ['not', { op: 'unary', operator: '!', operand: true }, 'bool', ['bool']],
    ['if then otherwise', { op: 'cond', if: true, then: 1, else: 2 }, 'number', ['bool', 'number', 'number']],
    ['a list I write', { op: 'list', items: [1, 2] }, 'list', ['any', 'any']],
    ['min', n('min', 1, 2), 'number', ['number', 'number']], ['max', n('max', 1, 2), 'number', ['number', 'number']],
    ['count', n('count', ref('deck')), 'number', ['list']], ['sum of a list', n('sum', ref('deck')), 'number', ['list']],
    ['min of a list', n('min', ref('deck')), 'number', ['list']], ['max of a list', n('max', ref('deck')), 'number', ['list']],
    ['count with a test', n('count', ref('deck'), lambda('c', true)), 'number', ['list', 'bool']], ['sum', n('sum', ref('deck'), lambda('c', 1)), 'number', ['list', 'number']],
    ['first of players', n('first', ref('players')), 'player', ['list']], ['last', n('last', ref('players')), 'player', ['list']], ['last of a place', n('last', ref('deck')), 'piece', ['list']], ['first of a place', n('first', ref('deck')), 'piece', ['list']],
    ['at', n('at', ref('players'), 0), 'player', ['list', 'number']], ['indexOf', n('indexOf', ref('players'), ref('me')), 'number', ['list', 'any']],
    ['str', n('str', 1), 'text', ['any']], ['minBy', n('minBy', ref('players'), lambda('p', 1)), 'list:player', ['list', 'bool']],
    ['join', n('join', ref('players'), lit(',')), 'text', ['list', 'text']], ['go', n('go', ref('s'), lit('n')), 'space', ['space', 'text']],
    ['distance', n('distance', ref('a'), ref('b'), lambda('l', 1)), 'number', ['space', 'space', 'number']], ['distance by steps', n('distance', ref('a'), ref('b')), 'number', ['space', 'space']],
    ['reachable', n('reachable', ref('s'), null, lambda('t', true)), 'list:space', ['space', 'bool', 'bool']],
    ['any', n('any', ref('players'), lambda('p', true)), 'bool', ['list', 'bool']], ['all', n('all', ref('players'), lambda('p', true)), 'bool', ['list', 'bool']],
    ['count of nothing', bin('==', n('count', ref('deck')), 0), 'bool', ['any', 'number']], ['contains', n('contains', ref('players'), ref('me')), 'bool', ['list', 'any']],
    ['containsText', n('containsText', lit('a'), lit('b')), 'bool', ['text', 'text']], ['startsWith', n('startsWith', lit('a'), lit('b')), 'bool', ['text', 'text']],
    ['next', n('next', ref('me')), 'player', ['player']], ['prev', n('prev', ref('me')), 'player', ['player']], ['owner', n('owner', c), 'player', ['piece']],
    ['abs', n('abs', 1), 'number', ['number']], ['seatColor', n('seatColor', ref('me')), 'text', ['player']], ['zoneOf', n('zoneOf', c), 'place', ['piece']],
    ['spaceOf', n('spaceOf', c), 'space', ['piece']], ['row of a space', get(ref('s'), 'row'), 'number', ['any']], ['column of a space', get(ref('s'), 'col'), 'number', ['any']],
    ['rows', n('rows', ref('b')), 'number', ['board']], ['cols', n('cols', ref('b')), 'number', ['board']], ['length', n('length', ref('players')), 'number', ['list']],
    ['opponents', n('opponents', ref('me')), 'list:player', ['player']], ['teammates', n('teammates', ref('me')), 'list:player', ['player']],
    ['directions', n('directions', ref('grid')), 'list', ['board']], ['turn', n('turn', ref('grid'), lit('n'), 1), 'text', ['board', 'text', 'number']], ['allOn', n('allOn', ref('s')), 'list:piece', ['space']], ['linksAt', n('linksAt', ref('s')), 'list:space', ['space']],
    ['filter', n('filter', ref('players'), lambda('p', true)), 'list:player', ['list', 'bool']], ['map', n('map', ref('players'), lambda('p', 1)), 'list', ['list', 'bool']],
    ['without', n('without', ref('players'), ref('me')), 'list:player', ['list', 'any']], ['reverse', n('reverse', ref('players')), 'list:player', ['list']],
    ['take', n('take', ref('players'), 1), 'list:player', ['list', 'number']], ['drop', n('drop', ref('players'), 1), 'list:player', ['list', 'number']],
    ['range', n('range', 1, 3), 'list', ['number', 'number']], ['sortBy', n('sortBy', ref('players'), lambda('p', 1)), 'list:player', ['list', 'bool']],
    ['random', n('random', 1, 6), 'number', ['number', 'number']],
    ['a calculation of the game', n('suitSymbol', c), 'any', ['any']],
  ]
  it.each(cases)('%s', (_name, node, gives, wants) => {
    expect(typeOf(node, env)).toBe(gives)
    const w = typeof node === 'object' && node !== null ? childWants(node, env) : []
    if (isCall(node)) expect(w.length).toBe(node.args.length)
    // Only the lambda bodies are loose: they take the type of what they do ("bool" for a test, "number" for a value) — never "unknown".
    for (const t of w) expect(t).not.toBe('unknown')
    if (typeof node === 'object' && node !== null && wants.length > 0 && !('fn' in node && ['map', 'minBy'].includes(node.fn))) expect(w.slice(0, wants.length)).toEqual(wants)
  })

  const stmts: [string, Stmt, SlotType[]][] = [
    ['move', cmd('move', c, ref('discard')), ['any', 'place']], ['move to the bottom', cmd('move', c, ref('discard'), lit('bottom')), ['any', 'place', 'text']],
    ['reveal', cmd('reveal', c, lit('nobody')), ['any', 'any']], ['shuffle', cmd('shuffle', ref('deck')), ['place']], ['destroy', cmd('destroy', c), ['piece']],
    ['create', cmd('create', lit('cards'), ref('deck'), 2), ['text', 'place', 'number']], ['leave', cmd('leave'), []], ['enter', cmd('enter', lit('play')), ['text']],
    ['goto', cmd('goto', lit('play')), ['text']], ['log', cmd('log', lit('hi')), ['text']], ['endGame', cmd('endGame', ref('players')), ['list:player']],
    ['prompt', cmd('prompt', ref('me'), lit('q')), ['player', 'text']], ['hold', cmd('hold', lit('q')), ['text']], ['resume', cmd('resume'), []], ['cancel', cmd('cancel'), []],
    ['a routine', cmd('someRoutine', 1, 2), ['any', 'any']],
    ['assign', { op: 'assign', target: ref('activeSuit'), value: lit('clubs') }, ['any', 'text']],
    ['var', { op: 'var', name: 'x', value: 1 }, ['any']],
    ['foreach', { op: 'foreach', var: 'p', in: ref('players'), do: [] }, ['list']],
    ['if', { op: 'if', cond: true, then: [] }, ['bool']],
  ]
  it.each(stmts)('step %s', (_name, st, wants) => {
    const { slots } = stmtSlots(st, env)
    expect(slots.map(s => s.want)).toEqual(wants)
    for (const s of slots) expect(s.put(s.node)).toEqual(st)
  })
  it('a name a step remembers is seen by the steps after it', () => {
    const e2 = afterStep({ op: 'var', name: 'roll', value: call('random', 1, 6) }, env)
    expect(typeOf(ref('roll'), e2)).toBe('number')
    expect(withNumber(env, 'x').numberVars).toContain('x')
    expect(withRemembered(env, { name: 'y', kind: 'player' }).remembered?.[0].kind).toBe('player')
  })
  it('a loop name is a player, a piece or a space by what it loops over', () => {
    expect(typeOf(ref('p'), bindElem(env, 'p', elemKindOf(ref('players'), env)))).toBe('player')
    expect(typeOf(ref('c'), bindElem(env, 'c', elemKindOf(ref('deck'), env)))).toBe('piece')
    expect(typeOf(ref('s'), bindElem(env, 's', 'place'))).toBe('space')
  })
  it('callWants gives every argument a type', () => {
    expect(callWants('min', 2, env)).toEqual(['number', 'number'])
    expect(callWants('somethingTheGameMade', 3, env)).toEqual(['any', 'any', 'any'])
  })
  it('a declared value types as what it holds', () => {
    expect(varType({ id: 'a', scope: 'shared', type: 'toggle' })).toBe('bool')
    expect(varType({ id: 'a', scope: 'shared', type: 'choice' })).toBe('text')
    expect(varType({ id: 'a', scope: 'shared', initial: 3 })).toBe('number')
    expect(varType({ id: 'a', scope: 'shared' })).toBe('any')
  })
})

describe('the short menus', () => {
  const def = examples.get('crazy-eights') as GameDefinition
  const play = def.actions.find(a => a.id === 'playCard')
  const env = envForAction(def, play as unknown as Parameters<typeof envForAction>[1])
  const labels = (w: SlotType): string[] => slotItems(env, w).map(i => i.label)

  it('a place slot in Crazy Eights offers the game\u2019s own places, not 84 entries', () => {
    const l = labels('place')
    expect(l).toEqual(expect.arrayContaining(['Draw pile', 'Discard pile', 'your hand']))
    expect(slotItems(env, 'place').filter(i => i.node !== undefined).length).toBeLessThanOrEqual(8)
    expect(levelRows(fromSlotItems(slotItems(env, 'place')), true).length).toBeLessThanOrEqual(LEVEL_MAX)
  })
  it('a number slot offers a number, by player count, and a few ways to work one out, after the game\u2019s own things', () => {
    const l = labels('number')
    expect(l).toEqual(expect.arrayContaining(['a number', 'by player count']))
    expect(l.indexOf('a number')).toBeGreaterThan(l.indexOf('the number of players'))
    expect(levelRows(fromSlotItems(slotItems(env, 'number')), true).length).toBeLessThanOrEqual(LEVEL_MAX)
  })
  it('names what each thing is: Picks, Players, Places, Values, then Type in and Work out; never "This rule", "The game" or "More"', () => {
    const groups = (w: SlotType): string[] => [...new Set(slotItems(env, w).map(i => i.group))]
    for (const w of ['any', 'number', 'piece', 'place', 'player', 'text'] as SlotType[]) for (const g of groups(w)) expect(['This rule', 'The game', 'More', 'Other']).not.toContain(g)
    expect(groups('any')[0]).toBe('Picks')
    const places = slotItems(env, 'place').filter(i => i.group === 'Places')
    expect(places.map(i => i.label)).toContain('Draw pile')
    expect(places.find(i => i.label === 'Draw pile')?.detail).toMatch(/cards/)
    expect(slotItems(env, 'text').find(i => i.label === 'Suit to match')?.group).toBe('Values')
  })
  it('search finds a place by what starts in it', () => {
    const all = slotItems(env, 'place')
    expect(findRows(fromSlotItems(all), 'cards').map(r => r.node?.label)).toContain('Draw pile')
  })
  it('only offers things of the right type: a number slot has no word-valued value', () => {
    expect(labels('number')).not.toContain('Suit to match')
    expect(labels('text')).toContain('Suit to match')
  })
  it('the game\u2019s own things come first, named by their labels', () => {
    const l = labels('any')
    expect(l).toEqual(expect.arrayContaining(['Card', 'Card\u2019s rank']))
  })
  it('a piece slot offers the pick Card and the top-of-a-place way, with no list of every top piece', () => {
    const l = labels('piece')
    expect(l).toContain('Card')
    expect(l.some(x => x.startsWith('the top card of…'))).toBe(true)
    expect(slotItems(env, 'piece').filter(i => i.node !== undefined).length).toBeLessThanOrEqual(8)
    expect(levelRows(fromSlotItems(slotItems(env, 'piece')), true).length).toBeLessThanOrEqual(LEVEL_MAX)
  })

  it('tests depend on the subject: numbers have at least and at most, places have is empty', () => {
    expect(testOptions('number').map(t => t.label)).toEqual(expect.arrayContaining(['is at least', 'is at most']))
    expect(testOptions('text').map(t => t.label)).toEqual(['is', 'is not'])
    expect(testOptions('place').map(t => t.id)).toEqual(expect.arrayContaining(['empty', 'notEmpty']))
  })
  it('a leaf has a stable id', () => {
    expect(leafId(ref('deck'))).toBe(leafId(ref('deck')))
  })
})

describe('by player count', () => {
  const def = examples.get('crazy-eights') as GameDefinition
  const env = baseEnv(def)
  it('makes one row for each player count but the last, with the same number in each', () => {
    const n = makeByCount(env, 7)
    const bc = readByCount(n)
    expect(bc?.rows.map(r => r.count)).toEqual([2, 3, 4])
    expect(bc?.rows.every(r => r.value === 7)).toBe(true)
    expect(bc?.rest).toBe(7)
  })
  it('reads and writes back the same node', () => {
    const n = makeByCount(env, 5)
    const bc = readByCount(n)
    expect(bc && writeByCount(bc)).toEqual(n)
  })
  it('is a number, and a plain test is not by player count', () => {
    expect(typeOf(makeByCount(env, 1), env)).toBe('number')
    expect(readByCount({ op: 'cond', if: true, then: 1, else: 2 })).toBeNull()
    expect(readByCount(3)).toBeNull()
  })
})

describe('one table of ways to work something out', () => {
  const def = examples.get('crazy-eights') as GameDefinition
  const env = envForAction(def, def.actions.find(a => a.id === 'playCard') as unknown as Parameters<typeof envForAction>[1])
  it('every way is found by typing, and none is called Other', () => {
    const all = slotItems(env, 'number')
    expect(findRows(fromSlotItems(all), 'total').map(r => r.node?.label)).toContain('the total of\u2026')
    expect(findRows(fromSlotItems(all), 'divided').map(r => r.node?.label)).toContain('divided by')
    expect(all.some(i => i.label.startsWith('Other'))).toBe(false)
  })
  it('a list slot offers the ways to change a list', () => {
    const l = slotItems(env, 'list').map(i => i.label)
    expect(l).toEqual(expect.arrayContaining(['only those that\u2026', 'in the opposite order\u2026', 'the numbers from one to another', 'a list\u2026']))
  })
})

describe('the far side of "is" offers the same name', () => {
  const def = examples.get('crazy-eights') as GameDefinition
  const env = envForAction(def, def.actions.find(a => a.id === 'playCard') as unknown as Parameters<typeof envForAction>[1])
  const pick = env.params.find(p => /card/i.test(p.name))?.name ?? 'card'
  it('suits beside suits, never ranks', () => {
    const l = slotItems(env, 'text', { like: get(ref(pick), 'suit') }).filter(i => i.node !== undefined).map(i => JSON.stringify(i.node))
    expect(l.some(x => /"prop":"suit"/.test(x))).toBe(true)
    expect(l.some(x => /"prop":"rank"/.test(x))).toBe(false)
  })
  it('ranks beside ranks', () => {
    const l = slotItems(env, 'text', { like: get(ref(pick), 'rank') }).filter(i => i.node !== undefined).map(i => JSON.stringify(i.node))
    expect(l.some(x => /"prop":"rank"/.test(x))).toBe(true)
    expect(l.some(x => /"prop":"suit"/.test(x))).toBe(false)
  })
  it('offers the top of each pile first and never the piece itself', () => {
    const items = slotItems(env, 'text', { like: get(ref(pick), 'suit') })
    expect(items[0]).toMatchObject({ group: 'Same as' })
    expect(items[0].label).toMatch(/^the same as the top card of /)
    expect(items.some(i => i.node !== undefined && JSON.stringify(i.node) === JSON.stringify(get(ref(pick), 'suit')))).toBe(false)
  })
})

describe('the game\u2019s calculations, by name', () => {
  const base = examples.get('crazy-eights') as GameDefinition
  const def = { ...base, functions: [...(base.functions ?? []), { id: 'double', params: ['n'], body: 0 as Expr }] } as GameDefinition
  const env = baseEnv(def)
  it('a number slot offers a calculation under Calculations, with what it is worked out from', () => {
    const it = slotItems(env, 'number').find(i => i.group === 'Calculations' && i.label === 'Double')
    expect(it?.detail).toBe('of N')
    expect(reach(fromSlotItems(slotItems(env, 'number'))).entries).toBeGreaterThan(0)
  })
  it('is not offered to itself, and not where a piece or a place is wanted', () => {
    expect(slotItems({ ...env, selfCalc: 'double' }, 'number').some(i => i.label === 'Double')).toBe(false)
    expect(slotItems(env, 'piece').some(i => i.label === 'Double')).toBe(false)
  })
  it('an input of a calculation is shown by the name it was given', () => {
    const e = baseEnv(def, { inputVars: ['n'], numberVars: ['n'] })
    expect(slotItems(e, 'number').find(i => i.group === 'Inputs')?.label).toBe('n')
  })
})
