// A ruleset is a flat list of lines (object-model-plan, B). Pure: AST in, lines out, and back.
// The law: writeRuleset(readRuleset(ast)) equals ast. It holds by construction: a statement becomes a line only when
// writing that line gives the statement back; anything else is kept untouched as `raw`.
import type { ActionDef } from '../../../../engine/types'
import { bin, call, cmd, isNode, lambda, list, lit, litOf, not, path, pathOf, ref, same, type Arg, type Expr, type Stmt } from './ast'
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

export type Line =
  | { kind: 'do'; do: Do }
  | { kind: 'if'; cond: Cond; then: Do[]; stop?: boolean }
  | { kind: 'each'; each: Expr; lines: Line[] }
  | { kind: 'refuse'; cond: Cond; message: string }
  | { kind: 'raw'; stmt: Stmt }
  | { kind: 'rawRefuse'; require: Require }

export type Require = NonNullable<ActionDef['require']>[number]

/** Every command of the engine: a `do` of any other name runs a ruleset. */
export const COMMANDS = ['move', 'shuffle', 'goto', 'enter', 'leave', 'log', 'endGame', 'finishTurn', 'stop', 'reveal', 'create', 'destroy', 'run',
  'moveAmounts', 'addSpace', 'addLink', 'removeSpace', 'removeLink', 'startTimer', 'cancelTimer', 'prompt', 'hold', 'resume', 'cancel', 'endTurnNow']

const STOP = cmd('stop')
const players = ref('players')

// ── empty slots ────────────────────────────────────────────────────────────

/** A slot nothing has been chosen for. A line that has one is kept by the editor and not written. */
export const HOLE: Expr = { op: 'ref', name: '?' }

export const isHole = (v: unknown): boolean => same(v, HOLE)

const holes = (v: unknown): boolean => isHole(v) || (typeof v === 'object' && v !== null && Object.values(v).some(holes))

/** Every slot of every test is filled. */
export const tested = (c: Cond): boolean => !holes(c) && !c.tests.some(t => t.t === 'oneOf' && t.of.length === 0)

/** Every slot of the line itself is filled (for a For each: and at least one line inside is). */
export function ready(l: Line): boolean {
  if (l.kind === 'raw' || l.kind === 'rawRefuse') return true
  if (l.kind === 'each') return !holes(l.each) && l.lines.some(ready)
  if (l.kind === 'do') return !holes(l.do) && !(l.do.do === 'run' && !l.do.ruleset) && !(l.do.do === 'raise' && !l.do.event)
  if (!tested(l.cond)) return false
  if (l.kind === 'refuse') return l.message !== ''
  return (l.then.length > 0 || !!l.stop) && l.then.every(d => ready({ kind: 'do', do: d }))
}

export const isRefuse = (l: Line) => l.kind === 'refuse' || l.kind === 'rawRefuse'

/** The lines that go into the definition; Refuse lines first, where a method has them. */
export const written = (lines: Line[]): Line[] => lines.filter(ready)
  .sort((a, b) => Number(isRefuse(b)) - Number(isRefuse(a)))
  .map(l => (l.kind === 'each' ? { ...l, lines: written(l.lines) } : l))

export const unfinished = (l: Line): boolean => !ready(l) || (l.kind === 'each' && l.lines.some(unfinished))

// ── values ────────────────────────────────────────────────────────────────

/** A literal, a path of at most two steps, or a built-in read of a path. */
export function isValue(e: Arg): e is Expr {
  if (litOf(e) !== undefined) return true
  const p = pathOf(e)
  if (p) return p.length <= 3
  if (!isNode(e) || e.op !== 'call' || e.args.length !== 1) return false
  return ['count', 'first', 'last', 'next', 'prev', 'owner'].includes(e.fn) && pathOf(e.args[0]!) !== null
}

// ── conditions ────────────────────────────────────────────────────────────

export function writeTest(t: Test): Expr {
  if (t.t === 'cmp') return bin(t.op, t.left, t.right)
  if (t.t === 'oneOf') return call('contains', list(...t.of.map(lit)), t.value)
  if (t.t === 'count') return bin(t.op, call('count', t.set, lambda('x', writeCond(t.where))), t.right)
  const any = call('any', t.set, lambda('x', writeCond(t.where)))
  return t.not ? not(any) : any
}

export function writeCond(c: Cond): Expr {
  return c.tests.map(writeTest).reduce((a, b) => bin(c.join === 'and' ? '&&' : '||', a, b))
}

const lambdaBody = (a: Arg | undefined): Expr | undefined => (a !== undefined && isNode(a) && a.op === 'lambda' ? a.body : undefined)

function parseTest(e: Expr): Test | null {
  if (!isNode(e)) return null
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
    const body = lambdaBody(l)
    const where = body === undefined ? null : parseCond(body)
    return where && set && !(isNode(set) && set.op === 'lambda') && setParts(set) ? { t: 'any', not: false, set, where } : null
  }
  if (e.op !== 'binary' || !CMP.includes(e.operator) || !isValue(e.right)) return null
  const { left, right } = e
  const op = e.operator as Cmp
  if (isNode(left) && left.op === 'call' && left.fn === 'count' && left.args.length === 2) {
    const [set, l] = left.args as Arg[]
    const body = lambdaBody(l)
    const where = body === undefined ? null : parseCond(body)
    return where && set && !(isNode(set) && set.op === 'lambda') && setParts(set) ? { t: 'count', set, where, op, right } : null
  }
  return isValue(left) ? { t: 'cmp', left, op, right } : null
}

function parseCond(e: Expr): Cond | null {
  const joined = isNode(e) && e.op === 'binary' && (e.operator === '&&' || e.operator === '||') ? e.operator : null
  const parts: Expr[] = []
  let rest = e
  while (joined && isNode(rest) && rest.op === 'binary' && rest.operator === joined) {
    parts.unshift(rest.right)
    rest = rest.left
  }
  const tests = [rest, ...parts].map(parseTest)
  return tests.every(t => t !== null) ? { join: joined === '||' ? 'or' : 'and', tests: tests as Test[] } : null
}

/** null when the expression is not of the restricted shape. */
export function readCond(e: Expr): Cond | null {
  const c = parseCond(e)
  return c && same(writeCond(c), e) ? c : null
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
  const where = parseCond(body)
  return where && { who: 'matching', where }
}

const writeEnd = (winners: Winners): Stmt[] => [cmd('endGame', writeWinners(winners)), STOP]

/** Ending the game also leaves the ruleset, so nothing below can name another winner: it is two statements. */
export function writeDo(d: Do): Stmt[] {
  switch (d.do) {
    case 'set': return [{ op: 'assign', target: d.target, value: d.how === 'to' ? d.value : bin(d.how === 'add' ? '+' : '-', d.target, d.value) }]
    case 'move': return [cmd('move', d.top === undefined ? d.what : call('take', call('reverse', d.what), d.top), d.to, ...(d.bottom ? [lit('bottom')] : []))]
    case 'shuffle': return [cmd('shuffle', d.place)]
    case 'end': return writeEnd(d.winners)
    case 'run': return [cmd(d.ruleset)]
    case 'raise': return [cmd(d.event)]
    case 'pass': return [cmd('finishTurn')]
  }
}

const endOf = (s: Stmt): Do | null => {
  const winners = s.op === 'do' && s.fn === 'endGame' && s.args[0] !== undefined ? parseWinners(s.args[0]) : null
  return winners && same(writeEnd(winners)[0], s) ? { do: 'end', winners } : null
}

/** The statements, with those of one ending kept together. */
function group(stmts: Stmt[]): Stmt[][] {
  const out: Stmt[][] = []
  for (let i = 0; i < stmts.length; i++) out.push(endOf(stmts[i]!) && same(stmts[i + 1], STOP) ? [stmts[i]!, stmts[++i]!] : [stmts[i]!])
  return out
}

function parseDo([s, stop]: Stmt[]): Do | null {
  if (!s) return null
  if (stop) return endOf(s)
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
  if (COMMANDS.includes(s.fn) || s.args.length > 0) return null
  // A named event's id starts `event_`, which no name the designer types can make.
  return s.fn.startsWith('event_') ? { do: 'raise', event: s.fn } : { do: 'run', ruleset: s.fn }
}

/** Stop is written once: ending the game has already left. */
const stops = (l: Extract<Line, { kind: 'if' }>) => l.stop && l.then[l.then.length - 1]?.do !== 'end'

export function writeLine(l: Line): Stmt[] {
  switch (l.kind) {
    case 'do': return writeDo(l.do)
    case 'if': return [{ op: 'if', cond: writeCond(l.cond), then: [...l.then.flatMap(writeDo), ...(stops(l) ? [STOP] : [])] }]
    case 'each': return [{ op: 'foreach', var: 'each', in: l.each, do: writeRuleset(l.lines) }]
    case 'raw': return [l.stmt]
    default: throw new Error('A Refuse line belongs at the top of a method.')
  }
}

export const writeRuleset = (lines: Line[]): Stmt[] => lines.flatMap(writeLine)

function parseLine(stmts: Stmt[], inEach: boolean): Line | null {
  const s = stmts[0]!
  if (s.op === 'if') {
    const cond = parseCond(s.cond)
    const groups = group(s.then)
    const stop = same(groups[groups.length - 1], [STOP])
    const then = (stop ? groups.slice(0, -1) : groups).map(parseDo)
    return cond && then.every(d => d !== null) ? { kind: 'if', cond, then: then as Do[], ...(stop ? { stop } : {}) } : null
  }
  if (s.op === 'foreach')
    return !inEach && setParts(s.in) ? { kind: 'each', each: s.in, lines: group(s.do).map(x => readLine(x, true)) } : null
  const d = parseDo(stmts)
  return d && { kind: 'do', do: d }
}

function readLine(stmts: Stmt[], inEach: boolean): Line {
  const line = parseLine(stmts, inEach)
  // Only an ending takes two statements, and it always reads back.
  return line && same(writeLine(line), stmts) ? line : { kind: 'raw', stmt: stmts[0]! }
}

export const readRuleset = (stmts: Stmt[]): Line[] => group(stmts).map(g => readLine(g, false))

// ── methods: Refuse lines are the action's `require` ───────────────────────

const writeRefuse = (cond: Cond, message: string): Require => ({ when: not(writeCond(cond)), message })

function readRefuse(r: Require): Line {
  const cond = isNode(r.when) && r.when.op === 'unary' && r.when.operator === '!' ? parseCond(r.when.operand) : null
  return cond && same(writeRefuse(cond, r.message), r) ? { kind: 'refuse', cond, message: r.message } : { kind: 'rawRefuse', require: r }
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
  const require = top.map(l => (l.kind === 'refuse' ? writeRefuse(l.cond, l.message) : (l as { require: Require }).require))
  return { ...action, ...(require.length || action.require ? { require } : {}), effect: writeRuleset(lines.slice(top.length)) }
}

// ── before a piece is put somewhere: Refuse lines are `check` rules ─────────

const checkWhen = (cond: Cond, guard: Expr): Expr => bin('&&', guard, writeCond(cond))

export function writeCheck(line: Line, guard: Expr): Omit<Rule, 'id'> {
  if (line.kind === 'refuse') return { on: 'check', if: checkWhen(line.cond, guard), deny: line.message }
  if (line.kind === 'rawRefuse') return { on: 'check', if: line.require.when, deny: line.require.message }
  throw new Error('Before a piece is put somewhere, a line can only refuse.')
}

export function readCheck(rules: Rule[]): Line[] {
  return rules.map((r): Line => {
    const e = r.if!
    const cond = isNode(e) && e.op === 'binary' && e.operator === '&&' && isCheckGuard(e.left) ? parseCond(e.right) : null
    return cond && same(checkWhen(cond, (e as { left: Expr }).left), e)
      ? { kind: 'refuse', cond, message: r.deny! }
      : { kind: 'rawRefuse', require: { when: e, message: r.deny! } }
  })
}

// ── give back: a chain of "if … give …", first match wins ──────────────────

export interface GiveBack { cases: { when: Cond; give: Expr }[]; otherwise: Expr }

export function writeGiveBack(g: GiveBack): Expr {
  return g.cases.reduceRight<Expr>((rest, c) => ({ op: 'cond', if: writeCond(c.when), then: c.give, else: rest }), g.otherwise)
}

export function readGiveBack(e: Expr): GiveBack | null {
  const cases: GiveBack['cases'] = []
  let rest = e
  while (isNode(rest) && rest.op === 'cond') {
    const when = parseCond(rest.if)
    if (!when || !isValue(rest.then)) return null
    cases.push({ when, give: rest.then })
    rest = rest.else
  }
  if (!isValue(rest)) return null
  const g = { cases, otherwise: rest }
  return same(writeGiveBack(g), e) ? g : null
}

