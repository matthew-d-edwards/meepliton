// Typed slots: every slot of every formula and step in the 18 example games has a type; reading a node into slots and writing each
// slot back gives the same node; and the short menus are short and offer only things of the right type.
// The rules of the examples are text in the game files; `__fixtures__/example-asts.json` holds what the server's parser makes of them
// (ids and notes left out), so these tests need no server.
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { loadExamples } from '../../../../../scripts/exampleGames'
import fixture from './__fixtures__/example-asts.json'
import { Arg, bin, call, cmd, get, isCall, lambda, lit, ref } from './ast'
import { Env, baseEnv, envForAction, envForRule, withNumber, withRemembered } from './env'
import {
  MENU_CAP, SLOT_TYPES, SlotType, afterStep, bindElem, callWants, childSlots, childWants, elemKindOf, leafId, makeByCount, matchItems, readByCount, slotItems, stmtSlots,
  testOptions, typeOf, varType, visibleItems, writeByCount,
} from './slotTypes'

const examples = loadExamples()
type Item = { game: string; where: string; kind: 'expr' | 'script'; key: string }
const items = (fixture as unknown as { items: Item[] }).items
const texts = (fixture as unknown as { texts: Record<string, Expr | Stmt[]> }).texts

/** The names a rule or action can see where this text sits. */
function envFor(def: GameDefinition, where: string): Env {
  const [head] = where.split('.')
  const [kind, id] = head.split(':')
  if (kind === 'action') { const a = def.actions.find(x => x.id === id); if (a) return envForAction(def, a as unknown as Parameters<typeof envForAction>[1]) }
  if (kind === 'rule') { const r = (def.rules ?? []).find(x => x.id === id); if (r) return envForRule(def, r) }
  if (kind === 'function') { const f = (def.functions ?? []).find(x => x.id === id); if (f) return baseEnv(def, { inputVars: f.params }) }
  if (kind === 'procedure') { const p = (def.procedures ?? []).find(x => x.id === id); if (p) return baseEnv(def, { inputVars: p.params, numberVars: [] }) }
  if (kind === 'prompt') return baseEnv(def, { inPrompt: true })
  return baseEnv(def)
}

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
  const shown = visibleItems(all)
  t.menus++
  t.widest = Math.max(t.widest, shown.length)
  expect(shown.length).toBeLessThanOrEqual(MENU_CAP)
  // What a search finds is also short, and every entry is found by its own words.
  expect(matchItems(all, 'e').length).toBeLessThanOrEqual(MENU_CAP)
  for (const i of all.slice(0, 3)) expect(matchItems(all, i.label).map(x => x.id)).toContain(i.id)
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

describe('slot types over the 18 example games', () => {
  const tally: Tally = { slots: 0, byType: new Map(), unknown: 0, menus: 0, widest: 0, checked: new Set() }
  it('has the rules of all 18 games', () => {
    expect(new Set(items.map(i => i.game)).size).toBe(18)
    expect(items.length).toBeGreaterThan(400)
  })
  it.each([...new Set(items.map(i => i.game))])('%s: every slot has a type, reads and writes back the same, and has a short menu', game => {
    const def = examples.get(game)
    expect(def).toBeDefined()
    for (const it of items.filter(x => x.game === game)) {
      const node = texts[it.key]
      const env = envFor(def as GameDefinition, it.where)
      if (it.kind === 'expr') {
        expect(typeof node === 'object' || typeof node !== 'undefined').toBe(true)
        checkExpr(node as Expr, env, tally)
      } else {
        checkSteps(node as Stmt[], env, tally)
      }
    }
  })
  it('every slot got a type, and none is left unknown', () => {
    expect(tally.slots).toBeGreaterThan(2000)
    expect(tally.unknown).toBe(0)
    for (const t of tally.byType.keys()) expect(SLOT_TYPES).toContain(t)
    // The kinds of slot the examples use, so the counts are not all "any".
    for (const t of ['number', 'bool', 'piece', 'place', 'player', 'list', 'text', 'any'] as SlotType[]) expect(tally.byType.get(t) ?? 0).toBeGreaterThan(0)
    expect(tally.widest).toBeLessThanOrEqual(MENU_CAP)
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
    ['isEmpty', n('isEmpty', ref('deck')), 'bool', ['list']], ['contains', n('contains', ref('players'), ref('me')), 'bool', ['list', 'any']],
    ['containsText', n('containsText', lit('a'), lit('b')), 'bool', ['text', 'text']], ['startsWith', n('startsWith', lit('a'), lit('b')), 'bool', ['text', 'text']],
    ['next', n('next', ref('me')), 'player', ['player']], ['prev', n('prev', ref('me')), 'player', ['player']], ['owner', n('owner', c), 'player', ['piece']],
    ['abs', n('abs', 1), 'number', ['number']], ['seatColor', n('seatColor', ref('me')), 'text', ['player']], ['zoneOf', n('zoneOf', c), 'place', ['piece']],
    ['spaceOf', n('spaceOf', c), 'space', ['piece']], ['row of a space', get(ref('s'), 'row'), 'number', ['any']], ['column of a space', get(ref('s'), 'col'), 'number', ['any']],
    ['rows', n('rows', ref('b')), 'number', ['board']], ['cols', n('cols', ref('b')), 'number', ['board']], ['length', n('length', ref('players')), 'number', ['list']],
    ['opponents', n('opponents', ref('me')), 'list:player', ['player']], ['teammates', n('teammates', ref('me')), 'list:player', ['player']],
    ['around', n('around', ref('s')), 'list:space', ['space']], ['allOn', n('allOn', ref('s')), 'list:piece', ['space']], ['linksAt', n('linksAt', ref('s')), 'list:space', ['space']],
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
    ['move', cmd('move', c, ref('discard')), ['piece', 'place']], ['move to the bottom', cmd('move', c, ref('discard'), lit('bottom')), ['piece', 'place', 'text']],
    ['moveTop', cmd('moveTop', ref('deck'), ref('discard'), 1), ['place', 'place', 'number']], ['moveAll', cmd('moveAll', ref('deck'), ref('discard')), ['place', 'place']],
    ['hide', cmd('hide', c), ['piece']], ['unhide', cmd('unhide', c), ['piece']], ['shuffle', cmd('shuffle', ref('deck')), ['place']], ['destroy', cmd('destroy', c), ['piece']],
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
    expect(l.length).toBeLessThanOrEqual(8)
  })
  it('a number slot offers a number, by player count, and a few ways to work one out first', () => {
    const l = labels('number')
    expect(l.slice(0, 2)).toEqual(['a number', 'by player count'])
    expect(visibleItems(slotItems(env, 'number')).length).toBeLessThanOrEqual(MENU_CAP)
  })
  it('only offers things of the right type: a number slot has no word-valued value', () => {
    expect(labels('number')).not.toContain('Suit to match')
    expect(labels('text')).toContain('Suit to match')
  })
  it('the game\u2019s own things come first, named by their labels', () => {
    const l = labels('any')
    expect(l).toEqual(expect.arrayContaining(['the chosen card', 'the chosen card\u2019s rank']))
  })
  it('a piece slot offers the chosen card and the top-of-a-place way, with no list of every top piece', () => {
    const l = labels('piece')
    expect(l).toContain('the chosen card')
    expect(l.some(x => x.startsWith('the top piece of…'))).toBe(true)
    expect(l.length).toBeLessThanOrEqual(8)
  })
  it('a menu longer than the cap shows the cap and finds the rest by typing', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `i${i}`, label: `thing ${i}`, group: 'The game', rank: i }))
    expect(visibleItems(many).length).toBe(MENU_CAP)
    expect(matchItems(many, 'thing 3').map(x => x.label)).toContain('thing 37')
    expect(matchItems(many, 'zzz')).toEqual([])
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
