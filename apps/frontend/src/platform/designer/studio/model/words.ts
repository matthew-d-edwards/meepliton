// The sentence for an expression or a line, built only from the designer's own labels.
import { isNode, litOf, pathOf, type Expr } from './ast'
import { setParts, type EventInfo } from './events'
import { isHole, type Cmp, type Winners } from './lines'
import { kindName, properties, type Def, type ObjRef, type Prop } from './objects'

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

export const kindOfSet = (def: Def, set: Expr): string => setParts(set)?.kind ?? def.components[0]?.id ?? ''

/** The kind of piece a name stands for. */
export function kindOfRoot(def: Def, at: At, root: string): string {
  if (root === 'this' && at.owner.on === 'piece') return at.owner.id
  const set = root === 'each' ? at.loop : root === 'x' ? at.within : undefined
  return set ? kindOfSet(def, set) : (at.event?.kind ?? def.components[0]?.id ?? '')
}

const ofPieces = (at: At, root: string) => root === 'this' || root === 'piece' || root === 'thing' || (root === 'each' && !isPlayers(at.loop)) || (root === 'x' && at.within !== undefined && !isPlayers(at.within))

export function propFor(def: Def, at: At, root: string, id: string): Prop | undefined {
  return properties(def, ofPieces(at, root) ? { on: 'piece', id: kindOfRoot(def, at, root) } : { on: 'player' }).find(p => p.id === id)
}

const zoneLabel = (def: Def, id: string): string | undefined => {
  const z = def.zones.find(x => x.id === id)
  return z && (z.label ?? z.id)
}

export function say(def: Def, e: Expr, at: At): string {
  if (isHole(e)) return '…'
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

const WHOSE: Partial<Record<string, string>> = { me: 'my', current: "the current player's", player: "this player's", each: "that player's" }

function sayPath(def: Def, [root = '', ...rest]: string[], at: At): string {
  const last = rest[rest.length - 1]
  const event = at.event?.name
  if (root === 'old' || root === 'new') return `the ${root} value`
  if (root === 'to' || root === 'from') {
    if (root === (event === 'arrive' ? 'to' : event === 'leave' ? 'from' : '')) return 'this place'
    return root === 'from' ? 'where it came from' : 'where it went'
  }
  const kind = () => kindName(def, kindOfRoot(def, at, root))
  const players = root === 'me' || root === 'current' || root === 'player' || !ofPieces(at, root) && (root === 'each' || root === 'x')
  const piece = root === 'piece' && event === 'arrive' ? 'the piece that arrived' : root === 'piece' && event === 'leave' ? 'the piece that left'
    : root === 'each' ? `each ${kind()}` : root === 'x' ? `one ${kind()}` : `this ${kind()}`
  // Before a piece is put somewhere, the player moving it is named for what they are doing.
  const mover = root === 'me' && event === 'before'
  if (last === undefined) {
    if (root === 'me') return mover ? 'the mover' : 'me'
    if (root === 'current') return at.trigger === 'method' ? "the game's current player" : 'the current player'
    if (root === 'player') return 'this player'
    if (root === 'players') return 'player'
    if (['this', 'each', 'x', 'piece', 'thing'].includes(root)) return players ? (root === 'x' ? 'they' : 'that player') : piece
    const zone = zoneLabel(def, root)
    if (zone) return zone
    return `the game's ${properties(def, { on: 'game' }).find(v => v.id === root)?.name ?? root}`
  }
  const whose = !players
    ? (root === 'piece' && event === 'arrive' ? "the arrived piece's" : root === 'piece' && event === 'leave' ? "the leaving piece's" : `${piece}'s`)
    : mover ? "the mover's" : WHOSE[root] ?? 'their'
  const name = players ? (zoneLabel(def, last) ?? propFor(def, at, root, last)?.name) : propFor(def, at, root, last)?.name
  return `${whose} ${name ?? last}`
}

/** The word for what a test is about: a player, or a kind of piece, in a place or anywhere. */
export function sayOne(def: Def, set: Expr, at: At): string {
  if (isHole(set)) return '…'
  if (isPlayers(set)) return 'player'
  const place = setParts(set)?.place
  return `${kindName(def, kindOfSet(def, set))}${place ? ` in ${say(def, place, at)}` : ''}`
}

const SIGN: Record<Cmp, string> = { '==': '=', '!=': '≠', '<': '<', '<=': '≤', '>': '>', '>=': '≥' }

/** `=` for numbers, `is` for everything else. */
export function sayOp(op: Cmp, numeric: boolean): string {
  return numeric || (op !== '==' && op !== '!=') ? SIGN[op] : op === '==' ? 'is' : 'is not'
}

export function sayWinners(def: Def, w: Winners, at: At): string {
  if (w.who === 'nobody') return 'nobody wins'
  if (w.who === 'matching') return 'that player wins'
  if (w.who === 'player') {
    const root = pathOf(w.player)?.[0]
    return root === 'me' ? 'I win' : root === 'each' ? 'that player wins' : `${say(def, w.player, at)} wins`
  }
  return `the player with the ${w.who} ${properties(def, { on: 'player' }).find(v => v.id === w.prop)?.name ?? w.prop} wins`
}
