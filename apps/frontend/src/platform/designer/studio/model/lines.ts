// A ruleset is a flat list of lines (object-model-plan, B). Pure: AST in, lines out, and back.
// The law: writeRuleset(readRuleset(ast)) equals ast. It holds by construction: a statement becomes a line only when
// writing that line gives the statement back; anything else is kept untouched as `raw`.
import type { ActionDef } from '../../../../engine/types'
import { bin, call, cmd, get, isNode, lambda, list, lit, litOf, not, path, pathOf, ref, same, type Arg, type Expr, type Stmt } from './ast'
import { isCheckGuard, setParts } from './events'
import type { Rule } from './objects'

export type Cmp = '==' | '!=' | '<' | '<=' | '>' | '>='
const CMP: string[] = ['==', '!=', '<', '<=', '>', '>=']

/** A set is `players`, a place, the pieces of one kind in a place, or every piece of a kind (`setParts`). */
export type Test =
  | { t: 'cmp'; left: Expr; op: Cmp; right: Expr }
  | { t: 'oneOf'; value: Expr; of: (number | string | boolean)[] }
  | { t: 'any'; not: boolean; set: Expr; where: Cond }
  | { t: 'count'; set: Expr; where: Cond; op: Cmp; right: Expr }
  /** Where a space is from a piece's space: a relation, or the steps painted around the piece (`"row,col"` differences). */
  | { t: 'near'; space: Expr; of: Expr; rel: Rel; offsets: string[] }

/** Never mixes and with or. */
export interface Cond { join: 'and' | 'or'; tests: Test[] }

export type Winners =
  | { who: 'player'; player: Expr }
  | { who: 'matching'; where: Cond }
  | { who: 'most' | 'fewest'; prop: string }
  | { who: 'nobody' }

export type Do =
  | { do: 'set'; target: Expr; how: 'to' | 'add' | 'subtract'; value: Expr }
  | { do: 'move'; what: Expr; top?: Expr; to: Expr; bottom?: boolean }
  | { do: 'shuffle'; place: Expr }
  | { do: 'end'; winners: Winners }
  | { do: 'run'; ruleset: string }
  | { do: 'raise'; event: string }
  /** End the turn: it passes once everything the ruleset caused has happened. */
  | { do: 'pass' }

export type Rel = 'side' | 'around' | 'line' | 'diagonal' | 'painted'
export const RELS: Rel[] = ['side', 'around', 'line', 'diagonal', 'painted']

export type Line =
  | { kind: 'do'; do: Do }
  | { kind: 'if'; cond: Cond; then: Do[]; stop?: boolean }
  | { kind: 'each'; each: Expr; lines: Line[] }
  | { kind: 'refuse'; cond: Cond; message: string }
  /** The spaces a method may pick: a condition alone. */
  | { kind: 'where'; cond: Cond }
  /** A worked-out value as one ready-made calculation. `cond` holds one "how many" test: what it goes through, and where. */
  | { kind: 'calc'; how: How; prop: string; cond: Cond; a: Expr; b: Expr }
  /** A worked-out value as "give back" lines: the first whose condition holds; the one with no test is "otherwise". */
  | { kind: 'give'; cond: Cond; value: Expr }
  /** Anything written some other way, shown as Advanced and written back as it is: a statement, a value, a test or, where
   *  it `refuses`, a requirement. */
  | { kind: 'raw'; code: unknown; refuses?: boolean }

export type How = 'value' | 'count' | 'total' | 'highest' | 'lowest' | '+' | '-' | '*'
export const ARITHMETIC: How[] = ['+', '-', '*']

export type Require = NonNullable<ActionDef['require']>[number]

/** Every command of the engine: a `do` of any other name runs a ruleset. */
export const COMMANDS = ['move', 'shuffle', 'goto', 'enter', 'leave', 'log', 'endGame', 'finishTurn', 'stop', 'reveal', 'create', 'destroy', 'run',
  'moveAmounts', 'addSpace', 'addLink', 'removeSpace', 'removeLink', 'startTimer', 'cancelTimer', 'prompt', 'hold', 'resume', 'cancel', 'endTurnNow']

const STOP = cmd('stop')
const players = ref('players')
/** What can be gone through or asked about: the players, or the pieces of one kind. */
const isSet = (set: Arg) => same(set, players) || setParts(set) !== null

// ── empty slots ────────────────────────────────────────────────────────────

/** A slot nothing has been chosen for. A line that has one is kept by the editor and not written. */
export const HOLE: Expr = { op: 'ref', name: '?' }

export const isHole = (v: unknown): boolean => same(v, HOLE)

const holes = (v: unknown): boolean => isHole(v) || (typeof v === 'object' && v !== null && Object.values(v).some(holes))

/** Every slot of the test is filled, and of the tests inside it. */
const filled = (t: Test): boolean => !holes(t) && !(t.t === 'oneOf' && t.of.length === 0) && !(t.t === 'near' && t.rel === 'painted' && t.offsets.length === 0)
  && !((t.t === 'any' || t.t === 'count') && !t.where.tests.every(filled))
export const tested = (c: Cond): boolean => c.tests.every(filled)
const kept = (c: Cond): Cond => ({ ...c, tests: c.tests.filter(filled) })
const done = (d: Do): boolean => !holes(d) && !(d.do === 'run' && !d.ruleset) && !(d.do === 'raise' && !d.event)

/**
 * What of a line goes into the definition; null while nothing of it can. A For each keeps the lines inside that can, a "to"
 * and a calculation their finished tests; every other line is written whole or not at all.
 */
function writable(l: Line): Line | null {
  switch (l.kind) {
    case 'raw': return l
    case 'where': return { ...l, cond: kept(l.cond) }
    case 'each': {
      const lines = written(l.lines)
      return !holes(l.each) && lines.length ? { ...l, lines } : null
    }
    case 'calc': {
      const t = countOf(l)
      const has = l.how === 'value' ? !holes(l.a) : ARITHMETIC.includes(l.how) ? !holes(l.a) && !holes(l.b) : !holes(t.set) && (l.how === 'count' || l.prop !== '')
      return has ? { ...l, cond: { ...l.cond, tests: [{ ...t, where: kept(t.where) }] } } : null
    }
    case 'give': return tested(l.cond) && !holes(l.value) ? l : null
    case 'do': return done(l.do) ? l : null
    case 'refuse': return tested(l.cond) && l.message !== '' ? l : null
    case 'if': return tested(l.cond) && (l.then.length > 0 || !!l.stop) && l.then.every(done) ? l : null
  }
}

/** The one answer to "is this line finished": all of it goes into the definition as it stands. */
export const unfinished = (l: Line): boolean => !same(writable(l), l)

export const isRefuse = (l: Line) => l.kind === 'refuse' || (l.kind === 'raw' && !!l.refuses)

/** The lines that go into the definition; Refuse lines first, where a method has them. */
export const written = (lines: Line[]): Line[] => lines.map(writable).filter((l): l is Line => l !== null)
  .sort((a, b) => Number(isRefuse(b)) - Number(isRefuse(a)))

/** What a calculation goes through. */
export const countOf = (l: Extract<Line, { kind: 'calc' }>) => l.cond.tests[0] as Extract<Test, { t: 'count' }>
export const calc = (how: How, a: Expr = HOLE, b: Expr = HOLE, set: Expr = HOLE, where: Cond = { join: 'and', tests: [] }, prop = ''): Extract<Line, { kind: 'calc' }> =>
  ({ kind: 'calc', how, prop, a, b, cond: { join: 'and', tests: [{ t: 'count', set, where, op: '>=', right: HOLE }] } })
export const otherwise = (l: Line): boolean => l.kind === 'give' && l.cond.tests.length === 0

// ── values ────────────────────────────────────────────────────────────────

/** A literal, a path of at most two steps, or a built-in read of a path. */
export function isValue(e: Arg): e is Expr {
  if (litOf(e) !== undefined) return true
  const p = pathOf(e)
  if (p) return p.length <= 3
  if (!isNode(e) || e.op !== 'call') return false
  if (e.fn === 'random') return e.args.length === 2 && e.args.every(a => typeof litOf(a as Expr) === 'number')
  // The steps from a piece's space to another.
  if (e.fn === 'distance') return e.args.length === 2 && spaceOfPiece(e.args[0] as Expr) && pathOf(e.args[1]!) !== null
  if (e.args.length !== 1) return false
  return (['count', 'first', 'last', 'next', 'prev', 'owner'].includes(e.fn) && isPlace(e.args[0] as Expr)) || isPlace(e)
}

const spaceOfPiece = (e: Expr) => isNode(e) && e.op === 'call' && e.fn === 'spaceOf' && pathOf(e.args[0]!) !== null

/** A place named by a path, or where a piece is (its space, its place). */
export const isPlace = (e: Arg): boolean => pathOf(e) !== null || (isNode(e) && e.op === 'call' && (e.fn === 'spaceOf' || e.fn === 'placeOf') && pathOf(e.args[0]!) !== null)

// ── where a space is from a piece ─────────────────────────────────────────

function writeNear(t: Extract<Test, { t: 'near' }>): Expr {
  const d = (prop: string) => bin('-', get(t.space, prop), get(t.of, prop))
  const [row, col] = [d('row'), d('col')]
  const [up, over] = [call('abs', row), call('abs', col)]
  switch (t.rel) {
    case 'side': return bin('==', bin('+', up, over), 1)
    case 'around': return bin('==', call('max', up, over), 1)
    case 'line': return bin('!=', bin('==', row, 0), bin('==', col, 0))
    // Equal and not nothing, as one comparison.
    case 'diagonal': return bin('==', call('min', up, over), call('max', 1, call('max', up, over)))
    case 'painted': return call('contains', list(...t.offsets.map(lit)), bin('+', bin('+', call('str', row), lit(',')), call('str', col)))
  }
}

/** The space and the piece's space of the first row difference in an expression. */
function rowsIn(e: unknown): { space: Expr; of: Expr } | null {
  if (typeof e !== 'object' || e === null) return null
  const n = e as { op?: string; operator?: string; left?: Expr; right?: Expr }
  if (n.op === 'binary' && n.operator === '-' && isNode(n.left!) && n.left.op === 'get' && n.left.prop === 'row' && isNode(n.right!) && n.right.op === 'get')
    return { space: n.left.target, of: n.right.target }
  for (const v of Object.values(e)) {
    const found = rowsIn(v)
    if (found) return found
  }
  return null
}

function parseNear(e: Expr): Test | null {
  const rows = rowsIn(e)
  if (!rows || !pathOf(rows.space) || !spaceOfPiece(rows.of)) return null
  const painted = isNode(e) && e.op === 'call' && e.fn === 'contains' && isNode(e.args[0]!) && (e.args[0] as { op: string }).op === 'list'
  const offsets = painted ? (e as unknown as { args: [{ items: Expr[] }] }).args[0].items.map(x => String(litOf(x))) : []
  for (const rel of RELS) {
    const t: Test = { t: 'near', ...rows, rel, offsets }
    if (same(writeNear(t as Extract<Test, { t: 'near' }>), e)) return t
  }
  return null
}

// ── conditions ────────────────────────────────────────────────────────────

export function writeTest(t: Test): Expr {
  if (t.t === 'near') return writeNear(t)
  if (t.t === 'cmp') return bin(t.op, t.left, t.right)
  if (t.t === 'oneOf') return call('contains', list(...t.of.map(lit)), t.value)
  if (t.t === 'count') return bin(t.op, call('count', t.set, lambda('x', writeCond(t.where))), t.right)
  const any = call('any', t.set, lambda('x', writeCond(t.where)))
  return t.not ? not(any) : any
}

export function writeCond(c: Cond): Expr {
  return c.tests.length ? c.tests.map(writeTest).reduce((a, b) => bin(c.join === 'and' ? '&&' : '||', a, b)) : true
}

const lambdaBody = (a: Arg | undefined): Expr | undefined => (a !== undefined && isNode(a) && a.op === 'lambda' ? a.body : undefined)

/** The condition of a lambda: `true` asks nothing. */
const parseWhere = (body: Expr | undefined): Cond | null => (body === undefined ? null : body === true ? { join: 'and', tests: [] } : parseCond(body))

function parseTest(e: Expr): Test | null {
  if (!isNode(e)) return null
  const near = parseNear(e)
  if (near) return near
  if (e.op === 'unary' && e.operator === '!') {
    const t = parseTest(e.operand)
    return t?.t === 'any' && !t.not ? { ...t, not: true } : null
  }
  if (e.op === 'call' && e.fn === 'contains') {
    const [of, value] = e.args
    if (!of || !value || !isNode(of) || of.op !== 'list' || !isValue(value)) return null
    const values = of.items.map(litOf)
    return values.every(v => v !== undefined && v !== null) ? { t: 'oneOf', value, of: values as (number | string | boolean)[] } : null
  }
  if (e.op === 'call' && e.fn === 'any') {
    const [set, l] = e.args
    const where = parseWhere(lambdaBody(l))
    return where && set && isSet(set) ? { t: 'any', not: false, set: set as Expr, where } : null
  }
  if (e.op !== 'binary' || !CMP.includes(e.operator) || !isValue(e.right)) return null
  const { left, right } = e
  const op = e.operator as Cmp
  if (isNode(left) && left.op === 'call' && left.fn === 'count' && left.args.length === 2) {
    const [set, l] = left.args as Arg[]
    const where = parseWhere(lambdaBody(l))
    return where && set && isSet(set) ? { t: 'count', set: set as Expr, where, op, right } : null
  }
  return isValue(left) ? { t: 'cmp', left, op, right } : null
}

function parseCond(e: Expr): Cond | null {
  const joined = isNode(e) && e.op === 'binary' && (e.operator === '&&' || e.operator === '||') ? e.operator : null
  const parts: Expr[] = []
  let rest = e
  // A relation written with `&&` of its own would be one test.
  while (joined && isNode(rest) && rest.op === 'binary' && rest.operator === joined && !parseNear(rest)) {
    parts.unshift(rest.right)
    rest = rest.left
  }
  const tests = [rest, ...parts].map(parseTest)
  return tests.every(t => t !== null) ? { join: joined === '||' ? 'or' : 'and', tests: tests as Test[] } : null
}

// ── statements ────────────────────────────────────────────────────────────

function writeWinners(w: Winners): Expr {
  if (w.who === 'nobody') return list()
  if (w.who === 'player') return list(w.player)
  if (w.who === 'matching') return call('filter', players, lambda('x', writeCond(w.where)))
  const prop = path('x', w.prop)
  return call('filter', players, lambda('x', bin('==', prop, call(w.who === 'most' ? 'max' : 'min', call('map', players, lambda('x', prop))))))
}

function parseWinners(e: Expr): Winners | null {
  if (!isNode(e)) return null
  if (e.op === 'list') {
    const [player] = e.items
    if (e.items.length === 0) return { who: 'nobody' }
    return player !== undefined && pathOf(player) ? { who: 'player', player } : null
  }
  if (e.op !== 'call' || e.fn !== 'filter') return null
  const body = lambdaBody(e.args[1])
  if (body === undefined) return null
  if (isNode(body) && body.op === 'binary') {
    const prop = pathOf(body.left)?.[1]
    const right = body.right
    if (prop && isNode(right) && right.op === 'call' && (right.fn === 'max' || right.fn === 'min')) {
      const w: Winners = { who: right.fn === 'max' ? 'most' : 'fewest', prop }
      if (same(writeWinners(w), e)) return w
    }
  }
  const where = parseWhere(body)
  return where && { who: 'matching', where }
}

export function writeDo(d: Do): Stmt {
  switch (d.do) {
    case 'set': return { op: 'assign', target: d.target, value: d.how === 'to' ? d.value : bin(d.how === 'add' ? '+' : '-', d.target, d.value) }
    case 'move': return cmd('move', d.top === undefined ? d.what : call('take', call('reverse', d.what), d.top), d.to, ...(d.bottom ? [lit('bottom')] : []))
    case 'shuffle': return cmd('shuffle', d.place)
    case 'end': return cmd('endGame', writeWinners(d.winners))
    case 'run': return cmd(d.ruleset)
    case 'raise': return cmd(d.event)
    case 'pass': return cmd('finishTurn')
  }
}

function parseDo(s: Stmt): Do | null {
  if (s.op === 'assign') {
    const { target, value } = s
    if (!pathOf(target)) return null
    if (isNode(value) && value.op === 'binary' && (value.operator === '+' || value.operator === '-') && same(value.left, target) && isValue(value.right))
      return { do: 'set', target, how: value.operator === '+' ? 'add' : 'subtract', value: value.right }
    return isValue(value) ? { do: 'set', target, how: 'to', value } : null
  }
  if (s.op !== 'do') return null
  const [a, b, c] = s.args
  if (s.fn === 'move') {
    if (a === undefined || b === undefined || !isValue(b)) return null
    const end = c !== undefined && litOf(c) === 'bottom' ? { bottom: true } : {}
    if (isNode(a) && a.op === 'call' && a.fn === 'take') {
      const [from, top] = a.args as Expr[]
      const what = from !== undefined && isNode(from) && from.op === 'call' && from.fn === 'reverse' ? (from.args[0] as Expr) : undefined
      return what !== undefined && top !== undefined && pathOf(what) && isValue(top) ? { do: 'move', what, top, to: b, ...end } : null
    }
    return isValue(a) ? { do: 'move', what: a, to: b, ...end } : null
  }
  if (s.fn === 'shuffle') return a !== undefined && isValue(a) ? { do: 'shuffle', place: a } : null
  if (s.fn === 'finishTurn' && s.args.length === 0) return { do: 'pass' }
  if (s.fn === 'endGame') {
    const winners = a === undefined ? null : parseWinners(a)
    return winners && { do: 'end', winners }
  }
  if (COMMANDS.includes(s.fn) || s.args.length > 0) return null
  // A named event's id starts `event_`, which no name the designer types can make.
  return s.fn.startsWith('event_') ? { do: 'raise', event: s.fn } : { do: 'run', ruleset: s.fn }
}

export function writeLine(l: Line): Stmt[] {
  switch (l.kind) {
    case 'do': return [writeDo(l.do)]
    case 'if': return [{ op: 'if', cond: writeCond(l.cond), then: [...l.then.map(writeDo), ...(l.stop ? [STOP] : [])] }]
    case 'each': return [{ op: 'foreach', var: 'each', in: l.each, do: writeRuleset(l.lines) }]
    case 'raw': return [l.code as Stmt]
    default: throw new Error('A Refuse line belongs at the top of a method.')
  }
}

export const writeRuleset = (lines: Line[]): Stmt[] => lines.flatMap(writeLine)

function parseLine(s: Stmt, inEach: boolean): Line | null {
  if (s.op === 'if') {
    const cond = parseCond(s.cond)
    const stop = same(s.then[s.then.length - 1], STOP)
    const then = (stop ? s.then.slice(0, -1) : s.then).map(parseDo)
    return cond && then.every(d => d !== null) ? { kind: 'if', cond, then: then as Do[], ...(stop ? { stop } : {}) } : null
  }
  if (s.op === 'foreach')
    return !inEach && isSet(s.in) ? { kind: 'each', each: s.in, lines: s.do.map(x => readLine(x, true)) } : null
  const d = parseDo(s)
  return d && { kind: 'do', do: d }
}

function readLine(stmt: Stmt, inEach: boolean): Line {
  const line = parseLine(stmt, inEach)
  return line && same(writeLine(line), [stmt]) ? line : { kind: 'raw', code: stmt }
}

export const readRuleset = (stmts: Stmt[]): Line[] => stmts.map(s => readLine(s, false))

// ── worked-out values: one expression (a `compute`) ────────────────────────

function writeCalc(l: Extract<Line, { kind: 'calc' }>): Expr {
  if (l.how === 'value') return l.a
  if (ARITHMETIC.includes(l.how)) return bin(l.how, l.a, l.b)
  const { set, where } = countOf(l)
  if (l.how === 'count') return call('count', set, ...(where.tests.length ? [lambda('x', writeCond(where))] : []))
  const kept = where.tests.length ? call('filter', set, lambda('x', writeCond(where))) : set
  const each = lambda('x', path('x', l.prop))
  if (l.how === 'total') return call('sum', kept, each)
  // The highest and lowest of nothing are 0.
  return { op: 'cond', if: bin('==', call('count', kept), 0), then: 0, else: call(l.how === 'highest' ? 'max' : 'min', call('map', kept, each)) }
}

/** The calculation an expression may be; `writeCalc` has the last word. */
function guessCalc(e: Expr): Extract<Line, { kind: 'calc' }> | null {
  if ((isValue as (x: Expr) => boolean)(e)) return calc('value', e)
  if (!isNode(e)) return null
  if (e.op === 'binary') return ARITHMETIC.includes(e.operator as How) && isValue(e.left) && isValue(e.right) ? calc(e.operator as How, e.left, e.right) : null
  const through = (how: How, kept: Arg | undefined, each: Arg | undefined) => {
    const filter = kept !== undefined && !isSet(kept) && isNode(kept) && kept.op === 'call' && kept.fn === 'filter' ? kept : undefined
    const set = (filter ? filter.args[0] : kept) as Expr | undefined
    const where = filter ? parseWhere(lambdaBody(filter.args[1])) : { join: 'and' as const, tests: [] }
    const prop = each === undefined ? '' : pathOf(lambdaBody(each) ?? null)?.[1]
    return set !== undefined && where && prop !== undefined && isSet(set) ? calc(how, HOLE, HOLE, set, where, prop) : null
  }
  if (e.op === 'call' && e.fn === 'count') {
    const [set, l] = e.args as Arg[]
    const where = l === undefined ? { join: 'and' as const, tests: [] } : parseWhere(lambdaBody(l))
    return set !== undefined && where && isSet(set) ? calc('count', HOLE, HOLE, set as Expr, where) : null
  }
  if (e.op === 'call' && e.fn === 'sum') return through('total', e.args[0] as Arg, e.args[1] as Arg)
  const most = e.op === 'cond' && isNode(e.else) && e.else.op === 'call' ? e.else : undefined
  if (!most || (most.fn !== 'max' && most.fn !== 'min')) return null
  const map = most.args[0] as Expr
  return isNode(map) && map.op === 'call' && map.fn === 'map' ? through(most.fn === 'max' ? 'highest' : 'lowest', map.args[0] as Arg, map.args[1] as Arg) : null
}

const readCalc = (e: Expr) => { const l = guessCalc(e); return l && same(writeCalc(l), e) ? l : null }

/** `fallback` is what is given when nothing is finished (and the "otherwise" of an unfinished one). */
export function writeWorked(lines: Line[], fallback: Expr): Expr {
  const made = written(lines)
  const [only] = made
  if (only?.kind === 'calc') return writeCalc(only)
  if (only?.kind === 'raw') return only.code as Expr
  const gives = made.filter((l): l is Extract<Line, { kind: 'give' }> => l.kind === 'give')
  const last = gives.find(otherwise)?.value ?? fallback
  return gives.filter(l => !otherwise(l)).reduceRight<Expr>((rest, l) => ({ op: 'cond', if: writeCond(l.cond), then: l.value, else: rest }), last)
}

export function readWorked(e: Expr): Line[] {
  const found = readCalc(e)
  if (found) return [found]
  const lines: Line[] = []
  let rest = e
  while (isNode(rest) && rest.op === 'cond' && !readCalc(rest)) {
    const cond = parseCond(rest.if)
    if (!cond || !isValue(rest.then)) break
    lines.push({ kind: 'give', cond, value: rest.then })
    rest = rest.else
  }
  if (lines.length && isValue(rest)) return [...lines, { kind: 'give', cond: { join: 'and', tests: [] }, value: rest }]
  // Anything else is shown as Advanced and written back as it is.
  return [{ kind: 'raw', code: e }]
}

// ── methods: Refuse lines are the action's `require` ───────────────────────

const writeRefuse = (cond: Cond, message: string): Require => ({ when: not(writeCond(cond)), message })

function readRefuse(r: Require): Line {
  const cond = isNode(r.when) && r.when.op === 'unary' && r.when.operator === '!' ? parseCond(r.when.operand) : null
  return cond && same(writeRefuse(cond, r.message), r) ? { kind: 'refuse', cond, message: r.message } : { kind: 'raw', code: r, refuses: true }
}

const statements = (script: ActionDef['effect']): Stmt[] => {
  if (Array.isArray(script)) return script
  if (script.trim() === '') return []
  throw new Error('This script is text; Studio reads rule trees.')
}
export const readScript = (script: ActionDef['effect'] | undefined): Line[] => readRuleset(statements(script ?? []))

export function readMethod(action: ActionDef): Line[] {
  return [...(action.require ?? []).map(readRefuse), ...readScript(action.effect)]
}

export function writeMethod(action: ActionDef, lines: Line[]): ActionDef {
  const n = lines.findIndex(l => !isRefuse(l))
  const top = n < 0 ? lines : lines.slice(0, n)
  const require = top.map(l => (l.kind === 'refuse' ? writeRefuse(l.cond, l.message) : (l as { code: Require }).code))
  return { ...action, ...(require.length || action.require ? { require } : {}), effect: writeRuleset(lines.slice(top.length)) }
}

// ── before a piece is put somewhere: Refuse lines are `check` rules ─────────

const checkWhen = (cond: Cond, guard: Expr): Expr => bin('&&', guard, writeCond(cond))

export function writeCheck(line: Line, guard: Expr): Omit<Rule, 'id'> {
  if (line.kind === 'refuse') return { on: 'check', if: checkWhen(line.cond, guard), deny: line.message }
  if (line.kind === 'raw' && line.refuses) return { on: 'check', if: (line.code as Require).when, deny: (line.code as Require).message }
  throw new Error('Before a piece is put somewhere, a line can only refuse.')
}

export function readCheck(rules: Rule[]): Line[] {
  return rules.map((r): Line => {
    const e = r.if!
    const cond = isNode(e) && e.op === 'binary' && e.operator === '&&' && isCheckGuard(e.left) ? parseCond(e.right) : null
    return cond && same(checkWhen(cond, (e as { left: Expr }).left), e)
      ? { kind: 'refuse', cond, message: r.deny! }
      : { kind: 'raw', code: { when: e, message: r.deny! }, refuses: true }
  })
}

// ── the spaces a method may pick: the second parameter's list ───────────────

export function readWhere(action: ActionDef): Line[] {
  const from = action.params?.[1]?.from
  if (from === undefined || !isNode(from) || from.op !== 'call' || from.fn !== 'filter') return []
  const cond = parseWhere(lambdaBody(from.args[1]))
  return cond ? [{ kind: 'where', cond }] : [{ kind: 'raw', code: lambdaBody(from.args[1]) }]
}

/** `spaces` is every space of the board picked from. */
export function writeWhere(action: ActionDef, lines: Line[], spaces: Expr): ActionDef {
  const [first, second] = action.params!
  const [line] = lines
  const test = line?.kind === 'where' ? writeCond(line.cond) : line?.kind === 'raw' ? line.code as Expr : true
  const from = test === true ? spaces : call('filter', spaces, lambda('target', test))
  return { ...action, params: [first!, { ...second!, from }] }
}
