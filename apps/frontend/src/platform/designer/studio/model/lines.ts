// A ruleset is a flat list of lines (object-model-plan, B). Pure: AST in, lines out, and back.
// The law: writeRuleset(readRuleset(ast)) equals ast. It holds by construction: a statement becomes a line only when
// writing that line gives the statement back; anything else is kept untouched as `raw`.
import type { ActionDef } from '../../../../engine/types'
import { bin, call, cmd, get, isNode, lambda, list, lit, litOf, not, path, pathOf, ref, same, type Arg, type Expr, type Stmt } from './ast'
import { isCheckGuard, setParts } from './events'
import { ahead, isPiece, isPlace, isPlayer, maybeNothing, readOff, relativeWay, way } from './point'
import type { Rule } from './objects'

export type Cmp = '==' | '!=' | '<' | '<=' | '>' | '>='
const CMP: string[] = ['==', '!=', '<', '<=', '>', '>=']

/** A set is `players`, a place, the pieces of one kind in a place, or every piece of a kind (`setParts`). */
export type Test =
  | { t: 'cmp'; left: Expr; op: Cmp; right: Expr }
  | { t: 'oneOf'; value: Expr; of: (number | string | boolean)[] }
  | { t: 'any'; not: boolean; set: Expr; where: Cond }
  | { t: 'count'; set: Expr; where: Cond; op: Cmp; right: Expr }
  /** Where a space is: from another (`of`; `painted`: the steps around it, as `"row,col"` differences; `n` squares away),
   *  on an edge of the board, or forward or on the far edge for a player of that board. `line` and `diagonal` are any
   *  distance, or exactly `n`. */
  | { t: 'near'; space: Expr; of?: Expr; rel: Rel; offsets: string[]; n?: number; player?: Expr; board?: string }
  /** The player could do nothing if it were their turn. */
  | { t: 'stuck'; player: Expr }
  /** Any one of these, among tests that must all hold. */
  | { t: 'either'; tests: Test[] }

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
  /** A worked-out value only: what it is, when the line's condition holds. */
  | { do: 'give'; value: Expr }

export type Rel = 'side' | 'around' | 'line' | 'diagonal' | 'painted' | 'forward' | 'clear' | 'top' | 'bottom' | 'left' | 'right' | 'far'

export type Line =
  | { kind: 'do'; do: Do }
  /** `else`: it runs only when the If lines right above did not ("Otherwise", with no test, or "Otherwise if"). */
  | { kind: 'if'; cond: Cond; then: Do[]; stop?: boolean; else?: boolean }
  | { kind: 'each'; each: Expr; lines: Line[] }
  | { kind: 'refuse'; cond: Cond; message: string }
  /** The spaces a method may pick: a condition alone. */
  | { kind: 'where'; cond: Cond }
  /** Anything written some other way, shown as Advanced and written back as it is: a statement, a value, a test or, where
   *  it `refuses`, a requirement. */
  | { kind: 'raw'; code: unknown; refuses?: boolean }

/** A number worked out from others; a value like any other. `prop` is '' while a total's property is not chosen. */
export interface Calc { how: How; prop: string; set: Expr; where: Cond; a: Expr; b: Expr }
export type How = 'count' | 'total' | 'highest' | 'lowest' | '+' | '-' | '*'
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
  && !((t.t === 'any' || t.t === 'count') && !t.where.tests.every(filled)) && !(t.t === 'either' && !t.tests.every(filled))
export const tested = (c: Cond): boolean => c.tests.every(filled)
const kept = (c: Cond): Cond => ({ ...c, tests: c.tests.filter(filled) })
const done = (d: Do): boolean => !holes(d) && !(d.do === 'run' && !d.ruleset) && !(d.do === 'raise' && !d.event)
  && (!('value' in d) || (calcOf(d.value)?.where.tests.every(filled) ?? true))

/**
 * What of a line goes into the definition; null while nothing of it can. A For each keeps the lines inside that can and a
 * "to" its finished tests; every other line is written whole or not at all.
 */
function writable(l: Line): Line | null {
  switch (l.kind) {
    case 'raw': return l
    case 'where': return { ...l, cond: kept(l.cond) }
    case 'each': {
      const lines = written(l.lines)
      return !holes(l.each) && lines.length ? { ...l, lines } : null
    }
    case 'do': return done(l.do) ? l : null
    case 'refuse': return tested(l.cond) && l.message !== '' ? l : null
    case 'if': return tested(l.cond) && (l.then.length > 0 || !!l.stop) && l.then.every(done) ? l : null
  }
}

/** The one answer to "is this line finished": all of it goes into the definition as it stands. */
export const unfinished = (l: Line): boolean => !same(writable(l), l)

export const isElse = (l: Line | undefined): boolean => l?.kind === 'if' && !!l.else

/** What of each line goes into the definition, in place; an "Otherwise" goes only after an If that does. */
export function writables(lines: Line[]): (Line | null)[] {
  let headed = false
  return lines.map(l => {
    const w = writable(l)
    if (!isElse(l)) headed = w?.kind === 'if'
    return isElse(l) && !headed ? null : w
  })
}

export const isRefuse = (l: Line) => l.kind === 'refuse' || (l.kind === 'raw' && !!l.refuses)

/** The lines that go into the definition; Refuse lines first, where a method has them. */
export const written = (lines: Line[]): Line[] => writables(lines).filter((l): l is Line => l !== null)
  .sort((a, b) => Number(isRefuse(b)) - Number(isRefuse(a)))

/** "Otherwise": what happens, or what a worked-out value is, when no If above holds. */
export const otherwise = (l: Line): boolean => l.kind === 'if' && (!!l.else || l.then[0]?.do === 'give') && l.cond.tests.length === 0

// ── values ────────────────────────────────────────────────────────────────

/** A literal, a path of at most two steps, a piece or a space pointed to, or a built-in read of one: no working of its own. */
export function isValue(e: Arg): e is Expr {
  if (litOf(e) !== undefined) return true
  const p = pathOf(e)
  if (p) return p.length <= 3
  if (readOff(e) || isPlace(e) || isPiece(e) || isPlayer(e)) return true
  if (!isNode(e) || e.op !== 'call') return false
  if (e.fn === 'random') return e.args.length === 2 && e.args.every(a => typeof litOf(a as Expr) === 'number')
  // The steps from a piece's space to another.
  if (e.fn === 'distance') return e.args.length === 2 && isPlace(e.args[0] as Expr) && isPlace(e.args[1] as Expr)
  return e.args.length === 1 && ['count', 'first', 'last', 'owner'].includes(e.fn) && isPlace(e.args[0] as Expr)
}

/** What a value slot can hold: a plain value, or one worked out. */
const isFull = (e: Expr): boolean => calcOf(e) !== null || isValue(e)

// ── where a space is from another ─────────────────────────────────────────

type Near = Extract<Test, { t: 'near' }>
const EDGES = ['top', 'bottom', 'left', 'right'] as const
const EDGE_WAY = { top: 'up', bottom: 'down', left: 'left', right: 'right' } as const

function writeNear(t: Near): Expr {
  const [a, b] = [t.space, t.of!]
  switch (t.rel) {
    case 'forward': return call('isForward', a, b, ahead(t.board!, t.player!))
    case 'clear': return call('isClear', a, b)
    case 'far': return call('onEdge', a, ahead(t.board!, t.player!))
    case 'top': case 'bottom': case 'left': case 'right': return call('onEdge', a, way(EDGE_WAY[t.rel]))
  }
  const d = (prop: string) => bin('-', get(a, prop), get(b, prop))
  const [row, col] = [d('row'), d('col')]
  const [up, over] = [call('abs', row), call('abs', col)]
  const test = (): Expr => {
    switch (t.rel) {
      case 'side': return bin('==', bin('+', up, over), 1)
      case 'around': return bin('==', call('max', up, over), t.n ?? 1)
      case 'line': return t.n ? bin('&&', bin('==', call('min', up, over), 0), bin('==', call('max', up, over), t.n))
        : bin('!=', bin('==', row, 0), bin('==', col, 0))
      // Equal and not nothing, as one comparison.
      case 'diagonal': return t.n ? bin('&&', bin('==', up, t.n), bin('==', over, t.n))
        : bin('==', call('min', up, over), call('max', 1, call('max', up, over)))
      default: return call('contains', list(...t.offsets.map(lit)), bin('+', bin('+', call('str', row), lit(',')), call('str', col)))
    }
  }
  // A space that may not be there is asked about only when it is.
  return [a, b].filter(maybeNothing).reduceRight<Expr>((rest, e) => bin('&&', bin('!=', e, null), rest), test())
}

/** The space and the other space of the first row difference in an expression. */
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

/** Past the "is it there" guards. */
function unguarded(e: Expr): Expr {
  return isNode(e) && e.op === 'binary' && e.operator === '&&' && isNode(e.left) && e.left.op === 'binary' && e.left.operator === '!=' && e.left.right === null
    ? unguarded(e.right) : e
}

/** The relation an expression may be; `writeNear` has the last word. */
function guessNear(e: Expr): Near[] {
  const near = (rel: Rel, space: Expr, more: Partial<Near> = {}): Near => ({ t: 'near', rel, space, offsets: [], ...more })
  if (isNode(e) && e.op === 'call') {
    const [a, b, c] = e.args as Expr[]
    if (e.fn === 'isClear') return [near('clear', a!, { of: b })]
    const w = relativeWay((e.fn === 'isForward' ? c : b) ?? null)
    const theirs = w && { player: w.player, board: w.board }
    if (e.fn === 'isForward') return theirs ? [near('forward', a!, { of: b, ...theirs })] : []
    if (e.fn === 'onEdge') return theirs ? [near('far', a!, theirs)] : EDGES.map(rel => near(rel, a!))
  }
  const core = unguarded(e)
  const rows = rowsIn(core)
  if (!rows || !isPlace(rows.space) || !isPlace(rows.of)) return []
  const painted = isNode(core) && core.op === 'call' && core.fn === 'contains' && isNode(core.args[0]!) && (core.args[0] as { op: string }).op === 'list'
  const offsets = painted ? (core as unknown as { args: [{ items: Expr[] }] }).args[0].items.map(x => String(litOf(x))) : []
  // The distance of "exactly N away": the number on the right of its second comparison.
  const second = isNode(core) && core.op === 'binary' && core.operator === '&&' && isNode(core.right) && core.right.op === 'binary' ? litOf(core.right.right) : undefined
  return (['side', 'around', 'line', 'diagonal', 'painted'] as const).flatMap(rel => [near(rel, rows.space, { of: rows.of, offsets }),
    ...((rel === 'line' || rel === 'diagonal') && typeof second === 'number' ? [near(rel, rows.space, { of: rows.of, offsets, n: second })] : []),
    // A ring further out than the next one.
    ...(rel === 'around' && isNode(core) && core.op === 'binary' && typeof litOf(core.right) === 'number' && litOf(core.right) !== 1 ? [near(rel, rows.space, { of: rows.of, offsets, n: litOf(core.right) as number })] : [])])
}

const parseNear = (e: Expr): Test | null => guessNear(e).find(t => same(writeNear(t), e)) ?? null

// ── conditions ────────────────────────────────────────────────────────────

export function writeTest(t: Test): Expr {
  if (t.t === 'near') return writeNear(t)
  if (t.t === 'stuck') return not(call('canAct', t.player))
  if (t.t === 'either') return t.tests.map(writeTest).reduce((a, b) => bin('||', a, b))
  if (t.t === 'cmp') return bin(t.op, t.left, t.right)
  if (t.t === 'oneOf') return call('contains', list(...t.of.map(lit)), t.value)
  if (t.t === 'count') return bin(t.op, call('count', t.set, lambda('x', writeCond(t.where))), t.right)
  const any = call('any', t.set, lambda('x', writeCond(t.where)))
  return t.not ? not(any) : any
}

export function writeCond(c: Cond): Expr {
  return c.tests.length ? c.tests.map(writeTest).reduce((a, b) => bin(c.join === 'and' ? '&&' : '||', a, b)) : true
}

export const lambdaBody = (a: Arg | undefined): Expr | undefined => (a !== undefined && isNode(a) && a.op === 'lambda' ? a.body : undefined)

/** The condition of a lambda: `true` asks nothing. */
export const parseWhere = (body: Expr | undefined): Cond | null => (body === undefined ? null : body === true ? { join: 'and', tests: [] } : parseCond(body))

function parseTest(e: Expr): Test | null {
  if (!isNode(e)) return null
  const near = parseNear(e)
  if (near) return near
  if (e.op === 'unary' && e.operator === '!') {
    const o = e.operand
    if (isNode(o) && o.op === 'call' && o.fn === 'canAct') return isValue(o.args[0]!) ? { t: 'stuck', player: o.args[0] as Expr } : null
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
  if (e.op === 'binary' && e.operator === '||') {
    const any = parseCond(e)
    return any && any.join === 'or' && any.tests.length > 1 ? { t: 'either', tests: any.tests } : null
  }
  if (e.op !== 'binary' || !CMP.includes(e.operator) || !isFull(e.right)) return null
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
    return player !== undefined && isPlayer(player) ? { who: 'player', player } : null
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
    case 'give': throw new Error('Only a worked-out value gives one back.')
  }
}

function parseDo(s: Stmt): Do | null {
  if (s.op === 'assign') {
    const { target, value } = s
    if (!pathOf(target) && !readOff(target)) return null
    if (isNode(value) && value.op === 'binary' && (value.operator === '+' || value.operator === '-') && same(value.left, target) && isFull(value.right))
      return { do: 'set', target, how: value.operator === '+' ? 'add' : 'subtract', value: value.right }
    return isFull(value) ? { do: 'set', target, how: 'to', value } : null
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

/** The lines as statements; an "Otherwise" line is the `else` of the If above it. */
export function writeRuleset(lines: Line[]): Stmt[] {
  const out: Stmt[] = []
  let open: Extract<Stmt, { op: 'if' }> | undefined
  for (const l of lines) {
    const made = writeLine(l)
    const [first] = made
    const next = first?.op === 'if' ? first : undefined
    if (open && l.kind === 'if' && l.else) {
      open.else = l.cond.tests.length ? made : next!.then
      open = l.cond.tests.length ? next : undefined
    } else {
      out.push(...made)
      open = l.kind === 'if' ? next : undefined
    }
  }
  return out
}

/** An If and what follows its `else`: one line each. */
function parseIf(s: Extract<Stmt, { op: 'if' }>): Line[] | null {
  const branch = (cond: Cond, body: Stmt[]): Extract<Line, { kind: 'if' }> | null => {
    const stop = same(body[body.length - 1], STOP)
    const then = (stop ? body.slice(0, -1) : body).map(parseDo)
    return then.every(d => d !== null) ? { kind: 'if', cond, then: then as Do[], ...(stop ? { stop } : {}) } : null
  }
  const cond = parseCond(s.cond)
  const head = cond && branch(cond, s.then)
  if (!head || !s.else) return head ? [head] : null
  // An `else` with nothing in it is no line.
  if (!s.else.length) return null
  const [first] = s.else
  if (s.else.length === 1 && first?.op === 'if') {
    const rest = parseIf(first)
    return rest && [head, { ...(rest[0] as Extract<Line, { kind: 'if' }>), else: true }, ...rest.slice(1)]
  }
  const last = branch(NO_TESTS, s.else)
  return last && [head, { ...last, else: true }]
}

function parseLines(s: Stmt, inEach: boolean): Line[] | null {
  if (s.op === 'if') return parseIf(s)
  if (s.op === 'foreach')
    return !inEach && isSet(s.in) ? [{ kind: 'each', each: s.in, lines: s.do.flatMap(x => readStmt(x, true)) }] : null
  const d = parseDo(s)
  return d && [{ kind: 'do', do: d }]
}

function readStmt(stmt: Stmt, inEach: boolean): Line[] {
  const lines = parseLines(stmt, inEach)
  return lines && same(writeRuleset(lines), [stmt]) ? lines : [{ kind: 'raw', code: stmt }]
}

export const readRuleset = (stmts: Stmt[]): Line[] => stmts.flatMap(s => readStmt(s, false))

// ── calculations ───────────────────────────────────────────────────────────

export function writeCalc(c: Calc): Expr {
  if (ARITHMETIC.includes(c.how)) return bin(c.how, c.a, c.b)
  const { set, where } = c
  if (c.how === 'count') return call('count', set, ...(where.tests.length ? [lambda('x', writeCond(where))] : []))
  const kept = where.tests.length ? call('filter', set, lambda('x', writeCond(where))) : set
  const each = lambda('x', c.prop ? path('x', c.prop) : HOLE)
  if (c.how === 'total') return call('sum', kept, each)
  // The highest and lowest of nothing are 0.
  return { op: 'cond', if: bin('==', call('count', kept), 0), then: 0, else: call(c.how === 'highest' ? 'max' : 'min', call('map', kept, each)) }
}

export const NO_TESTS: Cond = { join: 'and', tests: [] }
/** A test with nothing chosen yet. */
export const EMPTY: Test = { t: 'cmp', left: HOLE, op: '==', right: HOLE }
export const calc = (how: How, more: Partial<Calc> = {}): Calc => ({ how, prop: '', set: HOLE, where: NO_TESTS, a: HOLE, b: HOLE, ...more })

/** The calculation an expression may be; `writeCalc` has the last word. */
function guessCalc(e: Expr): Calc | null {
  if (!isNode(e)) return null
  if (e.op === 'binary') return ARITHMETIC.includes(e.operator as How) && isValue(e.left) && isValue(e.right) ? calc(e.operator as How, { a: e.left, b: e.right }) : null
  /** A set, or one not chosen yet. */
  const over = (set: Arg | undefined) => set !== undefined && (isHole(set) || isSet(set))
  const through = (how: How, kept: Arg | undefined, each: Arg | undefined) => {
    const filter = kept !== undefined && !isSet(kept) && isNode(kept) && kept.op === 'call' && kept.fn === 'filter' ? kept : undefined
    const set = (filter ? filter.args[0] : kept) as Expr | undefined
    const where = filter ? parseWhere(lambdaBody(filter.args[1])) : NO_TESTS
    const body = each === undefined ? undefined : lambdaBody(each)
    const prop = isHole(body) ? '' : pathOf(body ?? null)?.[1]
    return over(set) && where && prop !== undefined ? calc(how, { set: set!, where, prop }) : null
  }
  if (e.op === 'call' && e.fn === 'count') {
    const [set, l] = e.args as Arg[]
    const where = l === undefined ? NO_TESTS : parseWhere(lambdaBody(l))
    // Of a whole place, how many it holds.
    return (over(set) || (!where?.tests.length && set !== undefined && pathOf(set as Expr))) && where ? calc('count', { set: set as Expr, where }) : null
  }
  if (e.op === 'call' && e.fn === 'sum') return through('total', e.args[0] as Arg, e.args[1] as Arg)
  const most = e.op === 'cond' && isNode(e.else) && e.else.op === 'call' ? e.else : undefined
  if (!most || (most.fn !== 'max' && most.fn !== 'min')) return null
  const map = most.args[0] as Expr
  return isNode(map) && map.op === 'call' && map.fn === 'map' ? through(most.fn === 'max' ? 'highest' : 'lowest', map.args[0] as Arg, map.args[1] as Arg) : null
}

export function calcOf(e: Expr): Calc | null {
  const c = guessCalc(e)
  return c && same(writeCalc(c), e) ? c : null
}

// ── worked-out values: one expression (a `compute`), as Ifs that give it back ──

/** `fallback` is what is given when nothing is finished (and the "otherwise" of an unfinished one). */
export function writeWorked(lines: Line[], fallback: Expr): Expr {
  const made = written(lines)
  if (made[0]?.kind === 'raw') return made[0].code as Expr
  const gives = made.flatMap(l => (l.kind === 'if' && l.then[0]?.do === 'give' ? [{ cond: l.cond, value: l.then[0].value }] : []))
  const last = gives.find(g => !g.cond.tests.length)?.value ?? fallback
  return gives.filter(g => g.cond.tests.length).reduceRight<Expr>((rest, g) => ({ op: 'cond', if: writeCond(g.cond), then: g.value, else: rest }), last)
}

const give = (cond: Cond, value: Expr): Line => ({ kind: 'if', cond, then: [{ do: 'give', value }] })

export function readWorked(e: Expr): Line[] {
  const lines: Line[] = []
  let rest = e
  while (isNode(rest) && rest.op === 'cond' && !calcOf(rest)) {
    const cond = parseCond(rest.if)
    if (!cond || !isFull(rest.then)) break
    lines.push(give(cond, rest.then))
    rest = rest.else
  }
  // Anything else is shown as Advanced and written back as it is.
  return isFull(rest) ? [...lines, give(NO_TESTS, rest)] : [{ kind: 'raw', code: e }]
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

/**
 * Where the method's own piece stood when it was chosen. What a method does is worked out from there, so the order of its
 * lines does not matter: the square between is the same before and after the piece has moved.
 */
const START = 'thisStart'
const STOOD = call('spaceOf', ref('this'))
const startOf: Stmt = { op: 'var', name: START, value: STOOD }

/** Every `from` in a tree put as `to`. */
function swap(v: unknown, from: Expr, to: Expr): unknown {
  if (same(v, from)) return to
  if (Array.isArray(v)) return v.map(x => swap(x, from, to))
  return typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, from, to)])) : v
}

export function readMethod(action: ActionDef): Line[] {
  const [first, ...rest] = statements(action.effect)
  const body = same(first, startOf) ? swap(rest, ref(START), STOOD) as Stmt[] : action.effect
  return [...(action.require ?? []).map(readRefuse), ...readScript(body)]
}

export function writeMethod(action: ActionDef, lines: Line[]): ActionDef {
  const n = lines.findIndex(l => !isRefuse(l))
  const top = n < 0 ? lines : lines.slice(0, n)
  const require = top.map(l => (l.kind === 'refuse' ? writeRefuse(l.cond, l.message) : (l as { code: Require }).code))
  const body = writeRuleset(lines.slice(top.length))
  const from = swap(body, STOOD, ref(START)) as Stmt[]
  return { ...action, ...(require.length || action.require ? { require } : {}), effect: same(from, body) ? body : [startOf, ...from] }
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

// ── the spaces a method may pick: the `target` parameter's list ─────────────

/** "anywhere diagonal from" and "N away any way from" the same space are exactly "N away diagonally". */
function tidy(c: Cond): Cond {
  if (c.join !== 'and') return c
  const near = c.tests.filter((t): t is Near => t.t === 'near')
  for (const diagonal of near.filter(t => t.rel === 'diagonal' && !t.n)) {
    const ring = near.find(t => t.rel === 'around' && same(t.space, diagonal.space) && same(t.of, diagonal.of))
    if (ring) return { ...c, tests: c.tests.flatMap(t => (t === ring ? [] : [t === diagonal ? { ...diagonal, n: ring.n ?? 1 } : t])) }
  }
  return c
}

/** What a parameter picks from and, when narrowed, the test each must pass (a lambda named as the parameter). */
export function whereOf(from: Expr, name: string): { base: Expr; test?: Expr } {
  const [base, l] = isNode(from) && from.op === 'call' && from.fn === 'filter' ? (from.args as Arg[]) : []
  return base !== undefined && l !== undefined && isNode(l) && l.op === 'lambda' && l.param === name ? { base: base as Expr, test: l.body } : { base: from }
}

export function readWhere(action: ActionDef, name = 'target'): Line[] {
  const from = action.params?.find(p => p.name === name)?.from
  const test = from === undefined ? undefined : whereOf(from, name).test
  if (test === undefined) return []
  const cond = parseWhere(test)
  return cond ? [{ kind: 'where', cond: tidy(cond) }] : [{ kind: 'raw', code: test }]
}

/** `base` is everything picked from: every space of the board, every player, every such piece in the place. */
export function writeWhere(action: ActionDef, lines: Line[], base: Expr, name = 'target'): ActionDef {
  const [line] = lines
  const test = line?.kind === 'where' ? writeCond(line.cond) : line?.kind === 'raw' ? line.code as Expr : true
  const from = test === true ? base : call('filter', base, lambda(name, test))
  return { ...action, params: action.params!.map(p => (p.name === name ? { ...p, from } : p)) }
}
