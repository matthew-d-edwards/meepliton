// A ruleset is a flat list of lines (object-model-plan, B). Pure: AST in, lines out, and back.
// The law: writeRuleset(readRuleset(ast)) equals ast. It holds by construction: a statement becomes a line only when
// writing that line gives the statement back; anything else is kept untouched as `raw`.
import type { ActionDef } from '../../../../engine/types'
import { bin, call, cmd, get, handed, holes, HOLE, isHole, isNode, lambda, lambdaBody, list, lit, litOf, not, path, pathOf, ref, same, viaPartner, type Arg, type Expr, type Stmt } from './ast'
import { FORM, formOf, isSet, tokens, type Form, type Takes } from './forms'
import { groupsIn, straightLink } from './boards'
import { anyonesOf } from './events'
import { isNamed } from './point'

export { HOLE, isHole, lambdaBody } from './ast'

export type Cmp = '==' | '!=' | '<' | '<=' | '>' | '>='
const CMP: string[] = ['==', '!=', '<', '<=', '>', '>=']

/** A set is `players`, a place, the pieces of one kind in a place, or every piece of a kind (`setParts`). `not`: the opposite. */
export type Test =
  | { t: 'cmp'; left: Expr; op: Cmp; right: Expr }
  | { t: 'oneOf'; value: Expr; of: (number | string | boolean)[]; not?: boolean }
  | { t: 'any'; not?: boolean; set: Expr; where: Cond }
  /** Where a space is: from another (`of`; `painted`: the steps around it, as `"row,col"` differences; `n` squares away), on an edge of the board, or forward or on the far edge for a player of
   *  that board. `line` and `diagonal` are any distance, or exactly `n`. */
  | { t: 'near'; space: Expr; of?: Expr; rel: Rel; offsets: string[]; ways?: Ways; n?: Expr; clear?: boolean; edge?: Edge; player?: Expr; board?: string; not?: boolean;
      /** `joined`: the test a link must pass to be gone along (`x` is the link); true for any link. */ through?: Expr | true }
  /** The player is shown the piece (by where it is, or because it was shown to them). */
  | { t: 'shown'; piece: Expr; player: Expr; not: boolean }
  /** The player could do something if it were their turn. */
  | { t: 'acts'; player: Expr; not?: boolean }
  /** Tests in brackets, joined the other way than those around them. */
  | { t: 'group'; join: Cond['join']; tests: Test[] }

/** Never mixes and with or, but inside brackets (`group`). */
export interface Cond { join: 'and' | 'or'; tests: Test[] }

export type Winners =
  | { who: 'player'; player: Expr }
  | { who: 'matching'; where: Cond }
  /** The team whose players' numbers add to the most; nobody when teams are level. */
  | { who: 'team'; prop: string }
  | { who: 'most' | 'fewest'; prop: string }
  | { who: 'except'; player: Expr }
  | { who: 'nobody' }

export type Do =
  | { do: 'set'; target: Expr; how: 'to' | 'add' | 'subtract'; value: Expr }
  | { do: 'move'; what: Expr; top?: Expr; to: Expr; bottom?: boolean }
  | { do: 'shuffle'; place: Expr }
  /** Out of the game for good: no longer anywhere, and no longer counted. */
  | { do: 'remove'; what: Expr; top?: Expr }
  /** `to`: the players (everyone), "nobody", or one player. */
  | { do: 'show'; what: Expr; top?: Expr; to: Expr }
  /** Go to a stage, by its id ('' while not chosen). */
  | { do: 'goto'; stage: string }
  | { do: 'end'; winners: Winners }
  /** A player is out of the game; the last one left wins. */
  | { do: 'lose'; player: Expr }
  | { do: 'run'; ruleset: string }
  | { do: 'raise'; event: string }
  /** End the turn: it passes once everything the ruleset caused has happened. `next`: who then goes ('usual': the next player). */
  | { do: 'pass'; next: Expr | 'usual' }
  /** Go through a set: `var` is what each one is called inside (`each`, `each2` in an inner one, …). */
  | { do: 'each'; var: string; each: Expr; lines: Line[] }
  /** An If among the outcomes of another line. */
  | { do: 'if'; lines: Line[] }
  /** A worked-out value only: what it is, when the line's condition holds. */
  | { do: 'give'; value: Expr }

/** Where a space is from another, the same on every shape of board; `painted` is a grid's own. */
export type Rel = 'next' | 'line' | 'ahead' | 'painted' | 'edge' | 'corner' | 'joined'
/** On a square grid: along the sides or across the corners; any way when not said. */
export type Ways = 'straight' | 'diagonal'
export type Edge = 'top' | 'bottom' | 'left' | 'right' | 'far'

export type Line =
  | { kind: 'do'; do: Do }
  /** `else`: it runs only when the If lines right above did not ("Otherwise", with no test, or "Otherwise if"). */
  | { kind: 'if'; cond: Cond; then: Do[]; stop?: boolean; else?: boolean }
  | { kind: 'refuse'; cond: Cond; message: string }
  /** The spaces a method may pick: a condition alone. */
  | { kind: 'where'; cond: Cond }
  /** Anything written some other way, shown as Advanced and written back as it is: a statement, a value, a test or, where it `refuses`, a requirement. */
  | { kind: 'raw'; code: unknown; refuses?: boolean }

export type Require = NonNullable<ActionDef['require']>[number]

/** Every command of the engine: a `do` of any other name runs a ruleset. */
export const COMMANDS = ['move', 'shuffle', 'goto', 'enter', 'leave', 'log', 'endGame', 'eliminate', 'finishTurn', 'stop', 'reveal', 'create', 'destroy', 'run',
  'moveAmounts', 'addSpace', 'addLink', 'removeSpace', 'removeLink', 'startTimer', 'cancelTimer', 'prompt', 'hold', 'resume', 'cancel', 'endTurnNow']

const STOP = cmd('stop')
const players = ref('players')
// ── empty slots ────────────────────────────────────────────────────────────

/** Every slot of the test is filled, and of the tests inside it. */
const filled = (t: Test): boolean => !holes(t) && !(t.t === 'oneOf' && t.of.length === 0) && !(t.t === 'near' && (t.rel === 'painted' && t.offsets.length === 0 || t.rel === 'edge' && !t.edge))
  && !(t.t === 'any' && (t.not === undefined || !t.where.tests.every(filled))) && !(t.t === 'group' && !t.tests.every(filled))
export const tested = (c: Cond): boolean => c.tests.every(filled)
const kept = (c: Cond): Cond => ({ ...c, tests: c.tests.filter(filled) })
const done = (d: Do): boolean => !holes(d) && !(d.do === 'run' && !d.ruleset) && !(d.do === 'raise' && !d.event) && !(d.do === 'goto' && !d.stage)

/** A For each keeps the lines inside that can be written; an If among outcomes too; anything else is all or nothing. */
function writableDo(d: Do): Do | null {
  if (d.do !== 'each' && d.do !== 'if') return done(d) ? d : null
  const lines = written(d.lines)
  return lines.length && !(d.do === 'each' && holes(d.each)) ? { ...d, lines } : null
}

/** What of a line goes into the definition; null while nothing of it can. A "to" keeps its finished tests; every other line is written whole or not at all, but for what is nested in it. */
function writable(l: Line): Line | null {
  switch (l.kind) {
    case 'raw': return l
    case 'where': return { ...l, cond: kept(l.cond) }
    case 'do': { const made = writableDo(l.do); return made && { ...l, do: made } }
    case 'refuse': return tested(l.cond) && l.message !== '' ? l : null
    case 'if': {
      const then = l.then.map(writableDo)
      return tested(l.cond) && (then.length > 0 || !!l.stop) && then.every(d => d !== null) ? { ...l, then: then as Do[] } : null
    }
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

/** A form written with a sign between its two sides: one is not put inside another, where the sentence could be read two ways. */
export const infix = (f: Form | undefined): boolean => { const first = f && tokens(f.words)[0]; return !!first && 'slot' in first && f!.gives === 'number' }

function fits(takes: Takes, v: Expr, form: Form): boolean {
  switch (takes) {
    case 'cond': return v === true || parseCond(v) !== null
    case 'prop': return typeof litOf(v) === 'string' || pathOf(v) !== null
    case 'way': return typeof litOf(v) === 'string' || isValue(v)
    case 'set': return pathOf(v) !== null || viaPartner(v) || (isSet(v) && (formOf(v) === null || isValue(v)))
    default: return isValue(v) && !(infix(form) && infix(formOf(v)?.form))
  }
}

/** What a slot can hold: a literal, a name and what it has, or a form whose every slot holds a value. */
export function isValue(e: Arg): e is Expr {
  if (litOf(e) !== undefined) return true
  const p = pathOf(e)
  if (p) return p.length <= 3
  if (anyonesOf(e) !== undefined) return true
  const f = isNode(e) && e.op !== 'lambda' ? formOf(e) : null
  return !!f && f.form.slots.every(s => fits(s.takes, f.args[s.name]!, f.form))
}

// ── where a space is from another ─────────────────────────────────────────

type Near = Extract<Test, { t: 'near' }>
const list4 = (...kinds: string[]) => list(...kinds.map(lit))
const WAY_LISTS: Record<Ways, Expr> = { straight: list4('n', 'e', 's', 'w'), diagonal: list4('ne', 'se', 'sw', 'nw') }
/** The directions that lead off each edge: a grid's, then a hex board's where they differ. */
const EDGE_WAYS: Record<Exclude<Edge, 'far'>, Expr[]> = {
  top: [list4('n'), list4('ne', 'nw')], bottom: [list4('s'), list4('se', 'sw')], left: [list4('w')], right: [list4('e')],
}
const ahead = (t: Near): Expr => FORM['forward']!.write({ board: lit(t.board!), player: t.player! })
const edgeWays = (t: Near): Expr => (t.edge === 'far' ? list(ahead(t)) : EDGE_WAYS[t.edge!].at(t.board === 'hex' ? -1 : 0)!)

function writeNear(t: Near): Expr {
  const [a, b] = [t.space, t.of!]
  switch (t.rel) {
    case 'edge': return call('onEdge', a, t.edge ? edgeWays(t) : HOLE)
    case 'corner': return call('isCorner', a, ...(['top', 'bottom'] as const).map(e => EDGE_WAYS[e].at(t.board === 'hex' ? -1 : 0)!))
    case 'joined': {
      const through = t.through ?? true
      const link = t.ways !== 'straight' ? through : through === true ? straightLink('x') : bin('&&', straightLink('x'), through)
      return call('contains', call('reachable', b, lambda('x', link)), a)
    }
    case 'ahead': return call('isAhead', a, b, ahead(t))
    case 'next': return t.ways ? call('isLine', a, b, WAY_LISTS[t.ways], 1, false) : call('isNext', a, b)
    case 'line': return call('isLine', a, b, t.ways ? WAY_LISTS[t.ways] : call('directions', get(b, 'board')), t.n ?? 0, !!t.clear)
  }
  const d = (prop: string) => bin('-', get(a, prop), get(b, prop))
  const test = call('contains', list(...t.offsets.map(lit)), bin('+', bin('+', call('str', d('row')), lit(',')), call('str', d('col'))))
  // A space that may not be there is asked about only when it is.
  return [a, b].filter(e => !isNamed(e)).reduceRight<Expr>((rest, e) => bin('&&', bin('!=', e, null), rest), test)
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
  const waysOf = (x: Expr) => (Object.keys(WAY_LISTS) as Ways[]).find(w => same(WAY_LISTS[w], x))
  if (isNode(e) && e.op === 'call') {
    const [a, b, c, d, clear] = e.args as Expr[]
    if (e.fn === 'isNext') return [near('next', a!, { of: b })]
    const from = e.fn === 'contains' && isNode(a!) && a!.op === 'call' && a!.fn === 'reachable' && a!.args.length === 2 ? a!.args : null
    const through = from && lambdaBody(from[1])
    if (from && through !== undefined) {
      const both = isNode(through) && through.op === 'binary' && through.operator === '&&' && same(through.left, straightLink('x'))
      const straight = both || same(through, straightLink('x'))
      return [near('joined', b!, { of: from[0] as Expr, through: (both ? (through as { right: Expr }).right : straight ? true : through) as Expr | true, ...(straight ? { ways: 'straight' as const } : {}) })]
    }
    if (e.fn === 'isLine') {
      const ways = waysOf(c!)
      const between = litOf(clear!) === true
      return [ways && litOf(d!) === 1 && !between ? near('next', a!, { of: b, ways })
        : near('line', a!, { of: b, ...(ways ? { ways } : {}), ...(litOf(d!) === 0 ? {} : { n: d! }), ...(between ? { clear: true } : {}) })]
    }
    const theirs = (w: Expr | undefined) => { const r = w === undefined ? null : FORM['forward']!.read(w); return r && { player: r['player']!, board: String(litOf(r['board']!)) } }
    if (e.fn === 'isAhead') return theirs(c) ? [near('ahead', a!, { of: b, ...theirs(c) })] : []
    if (e.fn === 'isCorner') return [near('corner', a!), near('corner', a!, { board: 'hex' })]
    if (e.fn === 'onEdge') {
      if (isHole(b!)) return [near('edge', a!)]
      const listed = isNode(b!) && b!.op === 'list' ? theirs(b!.items[0]) : null
      return listed ? [near('edge', a!, { edge: 'far', ...listed })]
        : (Object.keys(EDGE_WAYS) as Exclude<Edge, 'far'>[]).flatMap(edge => [near('edge', a!, { edge }), near('edge', a!, { edge, board: 'hex' })])
    }
  }
  const core = unguarded(e)
  const rows = rowsIn(core)
  if (!rows || !isValue(rows.space) || !isValue(rows.of)) return []
  const painted = isNode(core) && core.op === 'call' && core.fn === 'contains' && isNode(core.args[0]!) && (core.args[0] as { op: string }).op === 'list'
  return painted ? [near('painted', rows.space, { of: rows.of, offsets: (core as unknown as { args: [{ items: Expr[] }] }).args[0].items.map(x => String(litOf(x))) })] : []
}

const parseNear = (e: Expr): Test | null => guessNear(e).find(t => same(writeNear(t), e)) ?? null

// ── conditions ────────────────────────────────────────────────────────────

/** The test as it is asked; the opposite of it is `!` around that. */
function writeYes(t: Exclude<Test, { t: 'cmp' | 'group' }>): Expr {
  switch (t.t) {
    case 'near': return writeNear(t)
    case 'acts': return call('canAct', t.player)
    case 'oneOf': return call('contains', list(...t.of.map(lit)), t.value)
    // Of everybody: face up is shown to all, face down to none.
    case 'shown': return same(t.player, players) ? call(t.not ? 'any' : 'all', players, lambda('x', call('canSee', ref('x'), t.piece))) : call('canSee', t.player, t.piece)
    case 'any': return call('any', t.set, lambda('x', writeCond(t.where)))
  }
}

export function writeTest(t: Test): Expr {
  if (t.t === 'group') return writeCond(t)
  if (t.t === 'cmp') return bin(t.op, t.left, t.right)
  const yes = writeYes(t)
  return t.t === 'any' && t.not === undefined ? bin('==', yes, HOLE) : t.not ? not(yes) : yes
}

export function writeCond(c: Cond): Expr {
  return c.tests.length ? c.tests.map(writeTest).reduce((a, b) => bin(c.join === 'and' ? '&&' : '||', a, b)) : true
}

/** The condition of a lambda: `true` asks nothing. */
export const parseWhere = (body: Expr | undefined): Cond | null => (body === undefined ? null : body === true ? { join: 'and', tests: [] } : parseCond(body))

/** The test an expression asks, whichever way round `writeTest` has the last word on. */
function guessYes(e: Expr): Test | null {
  if (!isNode(e) || e.op !== 'call') return null
  const near = parseNear(e)
  if (near) return near
  const [a, b] = e.args
  if (e.fn === 'canAct') return isValue(a!) ? { t: 'acts', player: a } : null
  if (e.fn === 'canSee') return a !== undefined && b !== undefined && isValue(a) && isValue(b) ? { t: 'shown', player: a, piece: b, not: false } : null
  if (e.fn === 'contains') {
    const values = isNode(a!) && a.op === 'list' && b !== undefined && isValue(b) ? a.items.map(litOf) : [null]
    return values.every(v => v !== undefined && v !== null) ? { t: 'oneOf', value: b as Expr, of: values as (number | string | boolean)[] } : null
  }
  if (e.fn !== 'any' && e.fn !== 'all') return null
  const body = lambdaBody(b)
  if (same(a, players) && body !== undefined && isNode(body) && body.op === 'call' && body.fn === 'canSee' && same(body.args[0], ref('x'))) return { t: 'shown', player: players, piece: body.args[1] as Expr, not: e.fn === 'any' }
  const where = e.fn === 'any' ? parseWhere(body) : null
  return where && isSet(a!) ? { t: 'any', not: false, set: a as Expr, where } : null
}

export function parseTest(e: Expr): Test | null {
  if (!isNode(e)) return null
  if (e.op === 'unary' && e.operator === '!') {
    const t = guessYes(e.operand)
    const opposite = t && { ...t, not: true } as Test
    return opposite && same(writeTest(opposite), e) ? opposite : null
  }
  const yes = e.op === 'binary' ? parseNear(e) : guessYes(e)
  if (yes) return same(writeTest(yes), e) ? yes : null
  if (e.op !== 'binary') return null
  if (e.operator === '&&' || e.operator === '||') {
    const all = parseCond(e)
    return all && all.tests.length > 1 ? { t: 'group', ...all } : null
  }
  // "There is a" or "there is no", not chosen yet.
  const open = e.operator === '==' && isHole(e.right) ? guessYes(e.left) : null
  if (open?.t === 'any') return { t: 'any', set: open.set, where: open.where }
  return CMP.includes(e.operator) && isValue(e.right) && isValue(e.left) ? { t: 'cmp', left: e.left, op: e.operator as Cmp, right: e.right } : null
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
  if (w.who === 'except') return call('filter', players, lambda('x', bin('!=', ref('x'), w.player)))
  if (w.who === 'matching') return call('filter', players, lambda('x', writeCond(w.where)))
  const prop = path('x', w.prop)
  if (w.who === 'team') {
    const total = bin('+', prop, call('sum', call('teammates', ref('x')), lambda('y', path('y', w.prop))))
    const best = call('filter', players, lambda('x', bin('==', total, call('max', call('map', players, lambda('x', total))))))
    return { op: 'cond', if: bin('==', call('count', best), bin('+', 1, call('count', call('teammates', call('first', best))))), then: best, else: list() }
  }
  return call('filter', players, lambda('x', bin('==', prop, call(w.who === 'most' ? 'max' : 'min', call('map', players, lambda('x', prop))))))
}

function parseWinners(e: Expr): Winners | null {
  if (!isNode(e)) return null
  if (e.op === 'list') {
    const [player] = e.items
    if (e.items.length === 0) return { who: 'nobody' }
    return player !== undefined && isValue(player) ? { who: 'player', player } : null
  }
  if (e.op === 'cond') {
    const by = lambdaBody((e.then as { args?: Expr[] }).args?.[1])
    const prop = by !== undefined && isNode(by) && by.op === 'binary' && isNode(by.left) && by.left.op === 'binary' ? pathOf(by.left.left)?.[1] : undefined
    return prop && same(writeWinners({ who: 'team', prop }), e) ? { who: 'team', prop } : null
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
  if (isNode(body) && body.op === 'binary' && body.operator === '!=' && isValue(body.right)) {
    const w: Winners = { who: 'except', player: body.right }
    if (same(writeWinners(w), e)) return w
  }
  const where = parseWhere(body)
  return where && { who: 'matching', where }
}

/** What a move or a show is about: the thing, or so many from the top of it. */
const taken = (d: { what: Expr; top?: Expr }): Expr => (d.top === undefined ? d.what : call('take', call('reverse', d.what), d.top))

function parseTaken(a: Arg | undefined): { what: Expr; top?: Expr } | null {
  if (a === undefined) return null
  if (isNode(a) && a.op === 'call' && a.fn === 'take') {
    const [from, top] = a.args as Expr[]
    const what = from !== undefined && isNode(from) && from.op === 'call' && from.fn === 'reverse' ? (from.args[0] as Expr) : undefined
    return what !== undefined && top !== undefined && pathOf(what) && isValue(top) ? { what, top } : null
  }
  return isValue(a) ? { what: a } : null
}

/** The one a Move of many is moving: a name no For each the designer adds can have. */
const MOVED = 'movedEach'
function writeMany(d: Extract<Do, { do: 'move' }>, { own, zone }: NonNullable<ReturnType<typeof handed>>): Stmt {
  const one = ref(MOVED)
  const to = get(own ? get(one, 'owner') : one, zone)
  return { op: 'foreach', var: MOVED, in: own ? taken(d) : players, do: [writeDo({ ...d, what: own ? one : d.what, top: own ? undefined : d.top, to })] }
}
function parseMany(s: Extract<Stmt, { op: 'foreach' }>): Do | null {
  const d = s.do.length === 1 ? parseDo(s.do[0]!) : null
  const to = d?.do === 'move' && isNode(d.to) && d.to.op === 'get' ? d.to : null
  if (d?.do !== 'move' || !to) return null
  if (same(s.in, players)) return { ...d, to: ref(`?each.${to.prop}`) }
  const moved = same(d.what, ref(MOVED)) && d.top === undefined ? parseTaken(s.in as Arg) : null
  return moved && { do: 'move', ...moved, to: ref(`?own.${to.prop}`), ...(d.bottom ? { bottom: true } : {}) }
}

export function writeDo(d: Do): Stmt {
  switch (d.do) {
    case 'each': return { op: 'foreach', var: d.var, in: d.each, do: writeRuleset(d.lines) }
    case 'if': return writeRuleset(d.lines)[0]!
    case 'set': return { op: 'assign', target: d.target, value: d.how === 'to' ? d.value : bin(d.how === 'add' ? '+' : '-', d.target, d.value) }
    case 'move': {
      const many = handed(d.to)
      return many ? writeMany(d, many) : cmd('move', taken(d), d.to, ...(d.bottom ? [lit('bottom')] : []))
    }
    case 'show': return cmd('reveal', taken(d), d.to)
    case 'remove': return cmd('destroy', taken(d))
    case 'goto': return cmd('goto', lit(d.stage))
    case 'shuffle': return cmd('shuffle', d.place)
    case 'end': return cmd('endGame', writeWinners(d.winners))
    case 'lose': return cmd('eliminate', d.player)
    case 'run': return cmd(d.ruleset)
    case 'raise': return cmd(d.event)
    case 'pass': return d.next === 'usual' ? cmd('finishTurn') : { op: 'assign', target: ref('current'), value: d.next }
    case 'give': throw new Error('Only a worked-out value gives one back.')
  }
}

function parseDo(s: Stmt): Do | null {
  if (s.op === 'assign') {
    const { target, value } = s
    if (same(target, ref('current'))) return isValue(value) ? { do: 'pass', next: value } : null
    if (!pathOf(target) && formOf(target)?.form.id !== 'prop') return null
    if (isNode(value) && value.op === 'binary' && (value.operator === '+' || value.operator === '-') && same(value.left, target) && isValue(value.right))
      return { do: 'set', target, how: value.operator === '+' ? 'add' : 'subtract', value: value.right }
    return isValue(value) ? { do: 'set', target, how: 'to', value } : null
  }
  if (s.op === 'foreach' && s.var === MOVED) return parseMany(s)
  if (s.op === 'foreach') return (isSet(s.in) || groupsIn(s.in) || pathOf(s.in) !== null || (isNode(s.in) && s.in.op === 'list')) && /^each\d?$/.test(s.var) ? { do: 'each', var: s.var, each: s.in, lines: s.do.flatMap(readStmt) } : null
  if (s.op === 'if') { const lines = parseIf(s); return lines && { do: 'if', lines } }
  if (s.op !== 'do') return null
  const [a, b, c] = s.args
  if (s.fn === 'move') {
    const moved = parseTaken(a)
    if (!moved || b === undefined || !isValue(b)) return null
    return { do: 'move', ...moved, to: b, ...(c !== undefined && litOf(c) === 'bottom' ? { bottom: true } : {}) }
  }
  if (s.fn === 'reveal') {
    const shown = parseTaken(a)
    return shown && b !== undefined && isValue(b) ? { do: 'show', ...shown, to: b } : null
  }
  if (s.fn === 'destroy') {
    const gone = parseTaken(a)
    return gone && s.args.length === 1 ? { do: 'remove', ...gone } : null
  }
  if (s.fn === 'goto') {
    const stage = a === undefined ? undefined : litOf(a)
    return typeof stage === 'string' && s.args.length === 1 ? { do: 'goto', stage } : null
  }
  if (s.fn === 'shuffle') return a !== undefined && isValue(a) ? { do: 'shuffle', place: a } : null
  if (s.fn === 'finishTurn' && s.args.length === 0) return { do: 'pass', next: 'usual' }
  if (s.fn === 'eliminate') return a !== undefined && isValue(a) && s.args.length === 1 ? { do: 'lose', player: a } : null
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

function parseLines(s: Stmt): Line[] | null {
  if (s.op === 'if') return parseIf(s)
  const d = parseDo(s)
  return d && [{ kind: 'do', do: d }]
}

function readStmt(stmt: Stmt): Line[] {
  const lines = parseLines(stmt)
  return lines && same(writeRuleset(lines), [stmt]) ? lines : [{ kind: 'raw', code: stmt }]
}

export const readRuleset = (stmts: Stmt[]): Line[] => stmts.flatMap(readStmt)

export const NO_TESTS: Cond = { join: 'and', tests: [] }
/** A test with nothing chosen yet. */
export const EMPTY: Test = { t: 'cmp', left: HOLE, op: '==', right: HOLE }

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
  const whole = (v: Expr): boolean => isValue(v)
  while (isNode(rest) && rest.op === 'cond' && !whole(rest)) {
    const cond = parseCond(rest.if)
    if (!cond || !whole(rest.then)) break
    lines.push(give(cond, rest.then))
    rest = rest.else
  }
  // Anything else is shown as Advanced and written back as it is.
  return whole(rest) ? [...lines, give(NO_TESTS, rest)] : [{ kind: 'raw', code: e }]
}

// ── methods: Refuse lines are the action's `require` ───────────────────────

/** The pieces chosen together must all have the same value of a property: an option of the ask, not a line. */
export const shareRule = (name: string, prop: string, words: string): Require => ({
  when: call('all', ref(name), lambda('x', bin('==', get(ref('x'), prop), get(call('first', ref(name)), prop)))),
  message: `They must share the same ${words}`,
})
export function shareOf(r: Require): { name: string; prop: string } | null {
  const [set, test] = ((r.when as { args?: unknown[] }).args ?? []) as [{ name?: string }?, { body?: { left?: { prop?: string } } }?]
  const prop = test?.body?.left?.prop
  return set?.name && prop && same(shareRule(set.name, prop, '').when, r.when) ? { name: set.name, prop } : null
}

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

/** Where the method's own piece stood when it was chosen. What a method does is worked out from there, so the order of its lines does not matter: the square between is the same before and after
 *  the piece has moved. */
const START = 'thisStart'
const STOOD = call('spaceOf', ref('this'))
const startOf: Stmt = { op: 'var', name: START, value: STOOD }
/** Where a relation is taken from stays where the piece stood; what is read off its space is read off where it is now. */
const FROM_START = ['spaceBetween', 'spaceStep', 'spaceAlong', 'isNext', 'isLine', 'isAhead', 'onEdge', 'isCorner', 'distance', 'gridSteps', 'travel']
function fromStart(v: unknown, related = false): unknown {
  if (related && same(v, STOOD)) return ref(START)
  if (Array.isArray(v)) return v.map(x => fromStart(x, related))
  if (typeof v !== 'object' || v === null) return v
  const call_ = v as { op?: string; fn?: string }
  const under = call_.op === 'call' && FROM_START.includes(call_.fn!)
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromStart(x, k === 'args' && under)]))
}

/** Every `from` in a tree put as `to`. */
function swap(v: unknown, from: Expr, to: Expr): unknown {
  if (same(v, from)) return to
  if (Array.isArray(v)) return v.map(x => swap(x, from, to))
  return typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, from, to)])) : v
}

export function readMethod(action: ActionDef): Line[] {
  const [first, ...rest] = statements(action.effect)
  const body = same(first, startOf) ? swap(rest, ref(START), STOOD) as Stmt[] : action.effect
  return [...(action.require ?? []).filter(r => !shareOf(r)).map(readRefuse), ...readScript(body)]
}

export function writeMethod(action: ActionDef, lines: Line[]): ActionDef {
  const n = lines.findIndex(l => !isRefuse(l))
  const top = n < 0 ? lines : lines.slice(0, n)
  const require = [...(action.require ?? []).filter(shareOf), ...top.map(l => (l.kind === 'refuse' ? writeRefuse(l.cond, l.message) : (l as { code: Require }).code))]
  const body = writeRuleset(lines.slice(top.length))
  const from = fromStart(body) as Stmt[]
  return { ...action, ...(require.length || action.require ? { require } : {}), effect: same(from, body) ? body : [startOf, ...from] }
}

// ── the spaces a method may pick: the `target` parameter's list ─────────────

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
  return cond ? [{ kind: 'where', cond: (cond) }] : [{ kind: 'raw', code: test }]
}

/** `base` is everything picked from: every space of the board, every player, every such piece in the place. */
export function writeWhere(action: ActionDef, lines: Line[], base: Expr, name = 'target'): ActionDef {
  const [line] = lines
  const test = line?.kind === 'where' ? writeCond(line.cond) : line?.kind === 'raw' ? line.code as Expr : true
  const from = test === true ? base : call('filter', base, lambda(name, test))
  return { ...action, params: action.params!.map(p => (p.name === name ? { ...p, from } : p)) }
}
