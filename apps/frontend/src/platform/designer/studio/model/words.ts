// The sentence for an expression or a line, built only from the designer's own labels.
import { isNode, litOf, pathOf, same, type Expr } from './ast'
import { kindsIn, namedEvents, setParts, type EventInfo } from './events'
import { HOLE, type Cmp, type Cond, type Do, type Line, type Test, type Winners } from './lines'
import { kindName, pieceProps, rulesetName, vars, type Def, type ObjRef, type Prop } from './objects'

/** Where a ruleset sits, and what its names stand for. */
export interface At {
  owner: ObjRef
  trigger: 'method' | 'event' | 'ruleset'
  /** What the event this ruleset is run by gives. */
  event?: EventInfo
  /** Inside For each: the set gone through. */
  loop?: Expr
  /** Inside "any / no / how many": the set tested. */
  within?: Expr
  /** The ruleset being edited. */
  ref?: string
}

export const isPlayers = (set: Expr | undefined): boolean => set !== undefined && pathOf(set)?.[0] === 'players'

/** The place a set or a place value is in; `to` and `from` are the event's own place. */
export function zoneOf(at: At, place: Expr): string {
  const id = pathOf(place)?.slice(-1)[0] ?? ''
  return id === 'to' || id === 'from' ? (at.event?.zone ?? '') : id
}

export function kindOfSet(def: Def, at: At, set: Expr): string {
  const parts = setParts(set)
  return parts?.kind ?? (parts?.place ? kindsIn(def, zoneOf(at, parts.place))[0] : undefined) ?? def.components[0]?.id ?? ''
}

/** The kind of piece a name stands for. */
export function kindOfRoot(def: Def, at: At, root: string): string {
  if (root === 'this' && at.owner.on === 'piece') return at.owner.id
  const set = root === 'each' ? at.loop : root === 'x' ? at.within : undefined
  return set ? kindOfSet(def, at, set) : (at.event?.kind ?? def.components[0]?.id ?? '')
}

const ofPieces = (at: At, root: string) => root === 'this' || root === 'piece' || root === 'thing' || (root === 'each' && !isPlayers(at.loop)) || (root === 'x' && at.within !== undefined && !isPlayers(at.within))

export function propFor(def: Def, at: At, root: string, id: string): Prop | undefined {
  return (ofPieces(at, root) ? pieceProps(def, kindOfRoot(def, at, root)) : vars(def, 'player')).find(p => p.id === id)
}

const zoneLabel = (def: Def, id: string): string | undefined => {
  const z = def.zones.find(x => x.id === id)
  return z && (z.label ?? z.id)
}

export function say(def: Def, e: Expr, at: At): string {
  if (same(e, HOLE)) return '…'
  const value = litOf(e)
  if (value !== undefined) return typeof value === 'string' ? `“${value}”` : typeof value === 'boolean' ? (value ? 'yes' : 'no') : value === null ? 'nothing' : String(value)
  const p = pathOf(e)
  if (p) return sayPath(def, p, at)
  if (!isNode(e) || e.op !== 'call') return 'Advanced'
  if (setParts(e)) return sayOne(def, e, at)
  const of = say(def, e.args[0] as Expr, at)
  switch (e.fn) {
    case 'count': return `${of}'s count`
    case 'last': return `the top of ${of}`
    case 'first': return `the bottom of ${of}`
    case 'next': return 'the next player'
    case 'prev': return 'the previous player'
    case 'owner': return `${of}'s owner`
    default: return 'Advanced'
  }
}

function sayPath(def: Def, [root = '', ...rest]: string[], at: At): string {
  const last = rest[rest.length - 1]
  const event = at.event?.name
  if (root === 'old' || root === 'new') return `the ${root} value`
  if (root === 'to' || root === 'from') {
    if (root === (event === 'arrive' ? 'to' : event === 'leave' ? 'from' : '')) return 'this place'
    return root === 'from' ? 'where it came from' : 'where it went'
  }
  const kind = () => kindName(def, kindOfRoot(def, at, root))
  const players = root === 'me' || root === 'current' || root === 'player' || (root === 'each' && isPlayers(at.loop)) || (root === 'x' && isPlayers(at.within))
  const piece = root === 'piece' && event === 'arrive' ? 'the piece that arrived' : root === 'piece' && event === 'leave' ? 'the piece that left'
    : root === 'each' ? `each ${kind()}` : root === 'x' ? `one ${kind()}` : `this ${kind()}`
  // Before a piece is put somewhere, the player moving it is named for what they are doing.
  const mover = root === 'me' && event === 'before'
  if (last === undefined) {
    if (root === 'me') return mover ? 'the mover' : 'me'
    if (root === 'current') return at.trigger === 'method' ? "the game's current player" : event === 'turn' ? 'the player whose turn it is' : 'the current player'
    if (root === 'player') return 'this player'
    if (root === 'players') return 'player'
    if (['this', 'each', 'x', 'piece', 'thing'].includes(root)) return players ? (root === 'x' ? 'they' : 'that player') : piece
    const zone = zoneLabel(def, root)
    if (zone) return zone
    return `the game's ${vars(def, 'shared').find(v => v.id === root)?.name ?? root}`
  }
  const whose = !players
    ? (root === 'piece' && event === 'arrive' ? "the arrived piece's" : root === 'piece' && event === 'leave' ? "the leaving piece's" : `${piece}'s`)
    : mover ? "the mover's" : root === 'me' ? 'my' : root === 'current' ? "the current player's" : root === 'player' ? "this player's" : root === 'each' ? "that player's" : 'their'
  const name = players ? (zoneLabel(def, last) ?? propFor(def, at, root, last)?.name) : propFor(def, at, root, last)?.name
  return `${whose} ${name ?? last}`
}

/** The word for what a test is about: a player, or a kind of piece, in a place or anywhere. */
export function sayOne(def: Def, set: Expr, at: At): string {
  if (same(set, HOLE)) return '…'
  if (isPlayers(set)) return 'player'
  const place = setParts(set)?.place
  return `${kindName(def, kindOfSet(def, at, set))}${place ? ` in ${say(def, place, at)}` : ''}`
}

const SIGN: Record<Cmp, string> = { '==': '=', '!=': '≠', '<': '<', '<=': '≤', '>': '>', '>=': '≥' }

/** `=` for numbers, `is` for everything else. */
export function sayOp(op: Cmp, numeric: boolean): string {
  return numeric || (op !== '==' && op !== '!=') ? SIGN[op] : op === '==' ? 'is' : 'is not'
}

function numeric(def: Def, left: Expr, right: Expr, at: At): boolean {
  if (typeof right === 'number' || (isNode(left) && left.op === 'call' && left.fn === 'count')) return true
  const p = pathOf(left)
  if (p?.[0] === 'old' || p?.[0] === 'new') return at.event?.prop?.type === 'number'
  if (!p || p.length < 2) return vars(def, 'shared').some(v => v.id === p?.[0] && v.type === 'number')
  return propFor(def, at, p[0]!, p[p.length - 1]!)?.type === 'number'
}

function sayTest(def: Def, t: Test, at: At): string {
  if (t.t === 'cmp') return `${say(def, t.left, at)} ${sayOp(t.op, numeric(def, t.left, t.right, at))} ${say(def, t.right, at)}`
  if (t.t === 'oneOf') return `${say(def, t.value, at)} is one of ${t.of.map(v => say(def, typeof v === 'string' ? { op: 'lit', value: v } : v, at)).join(', ')}`
  const inner: At = { ...at, within: t.set }
  const one = sayOne(def, t.set, at)
  if (t.t === 'count') return `the number of ${one} where ${sayCond(def, t.where, inner)} ${sayOp(t.op, true)} ${say(def, t.right, at)}`
  const some = t.not ? 'no' : 'any'
  const [only, more] = t.where.tests
  const p = only?.t === 'cmp' ? pathOf(only.left) : null
  if (only?.t === 'cmp' && !more && p?.[0] === 'x' && p.length === 2)
    return `${some} ${one}'s ${propFor(def, inner, 'x', p[1]!)?.name ?? p[1]} ${sayOp(only.op, numeric(def, only.left, only.right, inner))} ${say(def, only.right, inner)}`
  return `${some} ${one} where ${sayCond(def, t.where, inner)}`
}

export const sayCond = (def: Def, c: Cond, at: At): string => c.tests.map(t => sayTest(def, t, at)).join(` ${c.join} `)

function sayWinners(def: Def, w: Winners, at: At): string {
  if (w.who === 'nobody') return 'nobody wins'
  if (w.who === 'matching') return 'that player wins'
  if (w.who === 'player') {
    const root = pathOf(w.player)?.[0]
    return root === 'me' ? 'I win' : root === 'each' ? 'that player wins' : `${say(def, w.player, at)} wins`
  }
  return `the player with the ${w.who} ${vars(def, 'player').find(v => v.id === w.prop)?.name ?? w.prop} wins`
}

export function sayDo(def: Def, d: Do, at: At): string {
  switch (d.do) {
    case 'set': {
      const target = pathOf(d.target)?.join('.') === 'current' ? "the game's current player" : say(def, d.target, at)
      const value = say(def, d.value, at)
      return d.how === 'add' ? `Add ${value} to ${target}` : d.how === 'subtract' ? `Subtract ${value} from ${target}` : `Set ${target} to ${value}`
    }
    case 'move': {
      const from = say(def, d.what, at)
      const whole = pathOf(d.what) && zoneLabel(def, pathOf(d.what)!.slice(-1)[0]!) !== undefined
      const what = d.top !== undefined ? (d.top === 1 ? `the top of ${from}` : typeof d.top === 'number' ? `the top ${d.top} of ${from}` : `${say(def, d.top, at)} from the top of ${from}`) : whole ? `everything in ${from}` : from
      return `Move ${what} to ${d.bottom ? 'the bottom of ' : ''}${say(def, d.to, at)}`
    }
    case 'shuffle': return `Shuffle ${say(def, d.place, at)}`
    case 'end': return `End the game, ${sayWinners(def, d.winners, at)}`
    case 'run': return d.ruleset ? `Run “${rulesetName(def, `procedures.${d.ruleset}`)}”` : 'Run …'
    case 'pass': return 'End the turn'
    case 'raise': return d.event ? `Raise “${namedEvents(def).find(e => e.id === d.event)?.name ?? d.event}”` : 'Raise …'
  }
}

export function lineWords(def: Def, line: Line, at: At): string {
  switch (line.kind) {
    case 'do': return sayDo(def, line.do, at)
    case 'if': {
      const then = [...line.then.map(d => sayDo(def, d, at)), ...(line.stop ? ['Stop'] : [])]
      return `If ${sayCond(def, line.cond, at)} → ${then.join('. ')}`
    }
    case 'refuse': return `If ${sayCond(def, line.cond, at)} → Refuse “${line.message}”`
    case 'each': {
      const inner: At = { ...at, loop: line.each }
      return `For each ${sayOne(def, line.each, at)} → ${line.lines.map(l => lineWords(def, l, inner)).join('. ')}`
    }
    default: return 'Advanced'
  }
}

