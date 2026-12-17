// Plain-words reading of any rule, for the parts the editable sentences do not cover yet. It never fails: whatever the node
// is, there is a way to say it. The words are read-only; changing them goes through "Edit as blocks or text".
import type { Expr, Lambda, Stmt } from '../../../../engine/types'
import { Arg, isLambda } from './ast'
import { Env, describe, userCall, varLabel, zoneLabel } from './env'

type Node = Exclude<Expr, string | number | boolean | null>

const q = (s: string): string => `\u201C${s}\u201D`
const isNode = (n: unknown): n is Node => typeof n === 'object' && n !== null && 'op' in (n as object)

/** True when a saying must be wrapped to sit inside another saying. */
const compound = (e: Arg): boolean => isNode(e) && (e.op === 'binary' || e.op === 'cond')

const OPS: Record<string, string> = {
  '+': 'plus', '-': 'minus', '*': 'times', '/': 'divided by', '%': 'the remainder after dividing by',
  '==': 'is', '!=': 'is not', '<': 'is less than', '<=': 'is at most', '>': 'is more than', '>=': 'is at least', '&&': 'and', '||': 'or',
}

/** Names a local (a loop name, a rolled number) or a user's own word. */
function refWords(name: string, env: Env): string {
  const d = describe({ op: 'ref', name }, env)
  if (d) return d
  switch (name) {
    case 'players': return 'all players'
    case 'option': return 'the options'
    case 'self': return 'this piece'
    default: return name
  }
}

export function isTextish(e: Arg): boolean {
  if (!isNode(e)) return typeof e === 'string'
  if (e.op === 'lit') return true
  if (e.op === 'call') return e.fn === 'str' || e.fn === 'join' || e.fn === 'upper' || e.fn === 'lower'
  if (e.op === 'binary' && e.operator === '+') return isTextish(e.left) || isTextish(e.right)
  return false
}

function plusChain(e: Arg): Arg[] {
  return isNode(e) && e.op === 'binary' && e.operator === '+' ? [...plusChain(e.left), ...plusChain(e.right)] : [e]
}

function lam(a: Arg | undefined): Lambda | null { return a !== undefined && isLambda(a) ? a : null }

/** One expression in plain words. Always returns something. */
export function sayExpr(e: Arg | undefined, env: Env): string {
  if (e === undefined) return 'something'
  if (typeof e === 'number') return String(e)
  if (typeof e === 'boolean') return e ? 'yes' : 'no'
  if (e === null) return 'nothing'
  if (typeof e === 'string') return e
  const w = (x: Arg | undefined): string => (x !== undefined && compound(x) && !isLambda(x) ? `(${sayExpr(x, env)})` : sayExpr(x, env))
  const s = (x: Arg | undefined): string => sayExpr(x, env)
  if (isLambda(e)) return s(e.body)
  if (e.op === 'ref' && env.numberVars.includes(e.name)) return e.name
  const known = describe(e, env)
  if (known) return known
  switch (e.op) {
    case 'lit': return q(e.value)
    case 'ref': return refWords(e.name, env)
    case 'get': {
      const t = e.target
      const prop = env.def.vars.some(v => v.id === e.prop) ? varLabel(env.def, e.prop) : env.def.zones.some(z => z.id === e.prop) ? zoneLabel(env.def, e.prop) : e.prop
      if (isNode(t) && t.op === 'ref') {
        if (t.name === 'me') return `your ${prop}`
        if (t.name === 'current') return `the current player\u2019s ${prop}`
        return `${refWords(t.name, env)}\u2019s ${prop}`
      }
      return `the ${prop} of ${w(t)}`
    }
    case 'unary': {
      if (e.operator !== '!') return `minus ${w(e.operand)}`
      const o = e.operand
      if (isNode(o) && o.op === 'call' && o.fn === 'isEmpty' && o.args.length === 1) return `${sayExpr(o.args[0], env)} is not empty`
      if (isNode(o) && o.op === 'call' && userCall(o, env)) return `${s(o)} is not true`
      return `not ${w(o)}`
    }
    case 'binary': {
      if (e.operator === '+' && isTextish(e)) return `the text ${plusChain(e).map(x => (isNode(x) && x.op === 'lit' ? q(x.value) : s(x))).join(', then ')}`
      if (e.operator === '&&' || e.operator === '||') return `${s(e.left)} ${OPS[e.operator]} ${s(e.right)}`
      return `${w(e.left)} ${OPS[e.operator] ?? e.operator} ${w(e.right)}`
    }
    case 'cond': return `${w(e.then)} if ${s(e.if)}, otherwise ${w(e.else)}`
    case 'list': return e.items.length === 0 ? 'an empty list' : `the list ${e.items.map(s).join(', ')}`
    case 'call': return sayCall(e.fn, e.args, env)
  }
}

function sayCall(fn: string, args: Arg[], env: Env): string {
  const s = (i: number): string => sayExpr(args[i], env)
  const w = (i: number): string => (args[i] !== undefined && compound(args[i]) ? `(${s(i)})` : s(i))
  const l = lam(args[1])
  const p = l?.param ?? 'item'
  const body = l ? sayExpr(l.body, env) : ''
  const kind = (i: number): string => (args[i] === undefined ? '' : ` along ${s(i)} links`)
  switch (fn) {
    // lists
    case 'count': return `the number of ${w(0)}`
    case 'isEmpty': return `${w(0)} is empty`
    case 'first': return `the first of ${w(0)}`
    case 'last': return `the last of ${w(0)}`
    case 'at': return `the item at position ${w(1)} of ${w(0)}`
    case 'indexOf': return `the position of ${w(1)} in ${w(0)}`
    case 'contains': return `${w(0)} includes ${w(1)}`
    case 'concat': return `${w(0)} followed by ${w(1)}`
    case 'flatten': return `all of ${w(0)} joined into one list`
    case 'reverse': return `${w(0)} in the opposite order`
    case 'distinct': return `${w(0)} without repeats`
    case 'take': return `the first ${w(1)} of ${w(0)}`
    case 'drop': return `${w(0)} without its first ${w(1)}`
    case 'range': return `the numbers from ${w(0)} to ${w(1)}`
    case 'without': return `${w(0)} without ${w(1)}`
    case 'setAt': return `${w(0)} with position ${w(1)} replaced by ${w(2)}`
    case 'intersect': return `what ${w(0)} and ${w(1)} both have`
    case 'union': return `everything in ${w(0)} or ${w(1)}`
    case 'repeat': return `${w(0)} repeated ${w(1)} times`
    case 'sumOf': return `the total of ${w(0)}`
    case 'minOf': return `the smallest of ${w(0)}`
    case 'maxOf': return `the largest of ${w(0)}`
    // queries
    case 'filter': return `the ${p} in ${w(0)} where ${body}`
    case 'map': return l ? `${body}, for each ${p} in ${w(0)}` : `${w(0)}, each as ${w(1)}`
    case 'countWhere': return `how many ${p} in ${w(0)} where ${body}`
    case 'any': return `some ${p} in ${w(0)} has: ${body}`
    case 'all': return `every ${p} in ${w(0)} has: ${body}`
    case 'sum': return `the total of (${body}) over each ${p} in ${w(0)}`
    case 'maxBy': return `the ${p} in ${w(0)} with the biggest (${body})`
    case 'minBy': return `the ${p} in ${w(0)} with the smallest (${body})`
    case 'sortBy': return `${w(0)} sorted by (${body}) for each ${p}, smallest first`
    // zones and pieces
    case 'top': return `the top piece of ${w(0)}`
    case 'bottom': return `the bottom piece of ${w(0)}`
    case 'on': return `the place on top of ${w(0)}`
    case 'holder': return `the piece ${w(0)} sits on`
    case 'allOn': return `every piece on ${w(0)}`
    case 'zoneOf': return `the place ${w(0)} is in`
    case 'owner': return `the player whose place ${w(0)} is in`
    case 'holderPlayer': return `the player holding ${w(0)}`
    case 'ask': return `${w(1)} of ${w(0)}${args.length > 2 ? ` (given ${args.slice(2).map((_, i) => s(i + 2)).join(', ')})` : ''}`
    case 'modified': return `${w(1)} after the ${w(0)} changes${args[2] !== undefined ? ` that apply to ${w(2)}` : ''}`
    // boards
    case 'spaces': return `every space of ${w(0)}`
    case 'links': return `every link of ${w(0)}`
    case 'space': return args.length >= 3 ? `the space in row ${w(1)}, column ${w(2)} of ${w(0)}` : `the space ${w(1)} of ${w(0)}`
    case 'cell': return `the space in row ${w(1)}, column ${w(2)} of ${w(0)}`
    case 'link': return `the link ${w(1)} of ${w(0)}`
    case 'linked': case 'neighbors': return `the spaces next to ${w(0)}${kind(1)}`
    case 'go': return `the space reached from ${w(0)}${kind(1)}`
    case 'ray': return `the spaces in a line from ${w(0)}${kind(1)}`
    case 'linksAt': return `the links touching ${w(0)}`
    case 'ends': return `the two spaces ${w(0)} joins`
    case 'linksBetween': return `the links between ${w(0)} and ${w(1)}`
    case 'distance': return `the fewest steps from ${w(0)} to ${w(1)}`
    case 'reachable': return l ? `the spaces reachable from ${w(0)} over links where ${body}` : `the spaces reachable from ${w(0)}`
    case 'spread': return l ? `the spaces around ${w(0)} that grow outward while ${body}` : `the spaces around ${w(0)}`
    case 'groups': return l ? `${w(0)} split into connected groups where ${body}` : `${w(0)} split into connected groups`
    case 'pathCost': return `the cheapest route cost from ${w(0)} to ${w(1)}${l ? `, where each step costs ${body}` : ''}`
    case 'longestTrail': return `the longest unbroken trail through ${w(0)}${l ? `, counting ${body} for each link` : ''}`
    case 'spaceOf': return `the space ${w(0)} is on`
    case 'row': return `the row of ${w(0)}`
    case 'col': return `the column of ${w(0)}`
    case 'rows': return `the number of rows of ${w(0)}`
    case 'cols': return `the number of columns of ${w(0)}`
    case 'step': return `the space ${w(1)} rows and ${w(2)} columns from ${w(0)}`
    case 'line': return `the spaces from ${w(0)} onward, ${w(1)} rows and ${w(2)} columns at a time`
    case 'around': return `the spaces all around ${w(0)}`
    // players
    case 'next': return `the player after ${w(0)}`
    case 'prev': return `the player before ${w(0)}`
    case 'seatColor': return `the seat colour of ${w(0)}`
    case 'opponents': return `the opponents of ${w(0)}`
    case 'teammates': return `the teammates of ${w(0)}`
    // text, maths, maps, clocks, chance
    case 'length': return `the length of ${w(0)}`
    case 'lower': return `${w(0)} in lower case`
    case 'upper': return `${w(0)} in capitals`
    case 'letters': return `the letters of ${w(0)}`
    case 'join': return `${w(0)} written out with ${w(1)} between`
    case 'startsWith': return `${w(0)} starts with ${w(1)}`
    case 'endsWith': return `${w(0)} ends with ${w(1)}`
    case 'containsText': return `${w(0)} has ${w(1)} in it`
    case 'min': return `the smaller of ${w(0)} and ${w(1)}`
    case 'max': return `the larger of ${w(0)} and ${w(1)}`
    case 'abs': return `${w(0)} without its sign`
    case 'str': return `${w(0)} as text`
    case 'put': return `${w(0)} with ${w(1)} set to ${w(2)}`
    case 'get': return `the value for ${w(1)} in ${w(0)}`
    case 'has': return `${w(0)} has an entry for ${w(1)}`
    case 'keys': return `the keys of ${w(0)}`
    case 'values': return `the values of ${w(0)}`
    case 'timeLeft': return `the seconds left on the ${w(0)} clock`
    case 'random': return `a random number from ${w(0)} to ${w(1)}`
  }
  // The game's own calculation.
  const who = args.length === 0 ? '' : ` for ${args.map((_, i) => s(i)).join(' and ')}`
  return `${fn}${who}`
}

/** A condition in plain words (same as an expression; named for where it is used). */
export const sayCond = (e: Expr, env: Env): string => sayExpr(e, env)

/** A stage named by a text literal, by its label ("the Lay a tile stage"); anything else as it is. */
function stageWords(a: Arg | undefined, env: Env): string {
  const id = isNode(a) && a.op === 'lit' ? a.value : typeof a === 'string' ? a : null
  const ph = id === null ? undefined : env.def.phases.find(p => p.id === id)
  return ph ? `the ${q(ph.label || ph.id)} stage` : `the stage ${sayExpr(a, env)}`
}

/** One step in plain words. A step that holds other steps (if, for each) is said by its first line only. */
export function sayStep(s: Stmt, env: Env): string {
  const x = (e: Arg | undefined): string => sayExpr(e, env)
  switch (s.op) {
    case 'var': return `Work out ${s.name}: ${x(s.value)}`
    case 'assign': {
      const t = s.target
      const v = s.value
      if (isNode(t) && t.op === 'ref' && t.name === 'current') return `Pass the turn to ${x(v)}`
      if (isNode(v) && v.op === 'binary' && (v.operator === '+' || v.operator === '-') && JSON.stringify(v.left) === JSON.stringify(t)) {
        return v.operator === '+' ? `Add ${x(v.right)} to ${x(t)}` : `Take ${x(v.right)} away from ${x(t)}`
      }
      return `Set ${x(t)} to ${x(v)}`
    }
    case 'foreach': return `For each ${s.var} in ${x(s.in)}`
    case 'if': return `Only if ${x(s.cond)}`
    case 'do': {
      const a = s.args
      switch (s.fn) {
        case 'move': return `Move ${x(a[0])} to ${x(a[1])}`
        case 'moveToBottom': return `Move ${x(a[0])} to the bottom of ${x(a[1])}`
        case 'moveTop': return `Move the top ${x(a[2])} of ${x(a[0])} to ${x(a[1])}`
        case 'moveAll': return `Move everything from ${x(a[0])} to ${x(a[1])}`
        case 'reveal': return `Show ${x(a[0])} to ${x(a[1])}`
        case 'hide': return `Hide ${x(a[0])} from everyone`
        case 'unhide': return `Show ${x(a[0])} to everyone again`
        case 'create': return `Make ${a[2] === undefined ? 'one' : x(a[2])} new ${x(a[0])} in ${x(a[1])}`
        case 'destroy': return `Take ${x(a[0])} out of the game`
        case 'run': return `Run ${x(a[1])} on ${x(a[0])}${a.length > 2 ? ` (given ${a.slice(2).map(y => x(y)).join(', ')})` : ''}`
        case 'shuffle': return `Shuffle ${x(a[0])}`
        case 'goto': return `Go to ${stageWords(a[0], env)}`
        case 'enter': return `Start ${stageWords(a[0], env)} on top of this one`
        case 'prompt': return `Ask ${x(a[0])} the question ${x(a[1])}`
        case 'hold': return `Ask the player ${x(a[0])} first, and carry on only if they agree`
        case 'resume': return 'Go ahead with the move'
        case 'cancel': return 'Cancel the move'
        case 'leave': return 'End this stage and go back to the one before'
        case 'log': {
          const m = a[0]
          if (isNode(m) && m.op === 'binary' && m.operator === '+' && isTextish(m)) {
            const text = plusChain(m).map(p => (isNode(p) && p.op === 'lit' ? p.value : `{${x(p)}}`)).join('')
            return `Write ${q(text)} in the game log`
          }
          return `Write ${x(m)} in the game log`
        }
        case 'endGame': return `End the game; winners: ${x(a[0])}`
        case 'addSpace': return `Add the space ${x(a[1])} to ${x(a[0])}`
        case 'addLink': return `Join ${x(a[1])} to ${x(a[2])} on ${x(a[0])}`
        case 'removeSpace': return `Take ${x(a[0])} off its board`
        case 'removeLink': return `Take ${x(a[0])} off its board`
        case 'startTimer': return `Start the clock ${x(a[0])} for ${x(a[1])} seconds`
        case 'cancelTimer': return `Stop the clock ${x(a[0])}`
        default: return `Run the routine ${s.fn}${a.length > 0 ? ` with ${a.map(y => x(y)).join(' and ')}` : ''}`
      }
    }
  }
}

export const canSayStep = (): boolean => true
export const canSayCond = (): boolean => true

const lowerFirst = (t: string): string => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t)

/** The step that stands for a script in a one-line summary: the first that is not just "work out x". */
export function leadStep(steps: Stmt[]): Stmt | null {
  return steps.find(s => s.op !== 'var') ?? steps[0] ?? null
}

/** A step for a one-line summary: a loop or a test says what it does inside, so it reads as one sentence. */
export function sayStepBrief(s: Stmt, env: Env): string {
  if (s.op === 'if' || s.op === 'foreach') {
    const inner = leadStep(s.op === 'if' ? s.then : s.do)
    const head = s.op === 'if' ? `If ${sayExpr(s.cond, env)}` : `For each ${s.var} in ${sayExpr(s.in, env)}`
    return inner ? `${head}, ${lowerFirst(sayStepBrief(inner, env))}` : head
  }
  return sayStep(s, env)
}
