// The sentence for an expression or a line, built only from the designer's own labels.
import { isNode, litOf, pathOf, type Expr } from './ast'
import { isBoard, places, SPACE_BUILTINS, toOf } from './boards'
import { setParts, type EventInfo } from './events'
import { isHole, type Cmp, type Winners } from './lines'
import { kindName, placeName, properties, type Def, type ObjRef, type Prop } from './objects'

/** Where a ruleset sits, and what its names stand for. */
export interface At {
  owner: ObjRef
  /** 'worked': how a worked-out value is found; its names are the object's own (`player`, `self`). */
  trigger: 'method' | 'event' | 'ruleset' | 'worked'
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
  if ((root === 'this' || root === 'self') && at.owner.on === 'piece') return at.owner.id
  const set = root === 'each' ? at.loop : root === 'x' ? at.within : undefined
  return set ? kindOfSet(def, set) : (at.event?.kind ?? def.components[0]?.id ?? '')
}

const ofPieces = (at: At, root: string) => root === 'this' || (root === 'self' && at.owner.on === 'piece') || root === 'piece' || root === 'thing' || (root === 'each' && !isPlayers(at.loop)) || (root === 'x' && at.within !== undefined && !isPlayers(at.within))

/** The board a name is a space of: the chosen space, or a side of a move onto or off the board. */
export function spaceRoot(def: Def, at: At, root: string): string | undefined {
  if (root === 'self') return at.owner.on === 'place' && isBoard(def, at.owner.id) ? at.owner.id : undefined
  if (root === 'target') return toOf(def.actions.find(a => `actions.${a.id}` === at.ref || `where.${a.id}` === at.ref)) || undefined
  const zone = at.event?.zone
  return (root === 'to' || root === 'from') && zone && isBoard(def, zone) ? zone : undefined
}

export const spaceProps = (def: Def, board: string): Prop[] => [...SPACE_BUILTINS, ...properties(def, { on: 'place', id: board })]

export function propFor(def: Def, at: At, root: string, id: string): Prop | undefined {
  const board = spaceRoot(def, at, root)
  if (board) return spaceProps(def, board).find(p => p.id === id)
  if (root === 'self' && at.owner.on === 'place') return properties(def, at.owner).find(p => p.id === id)
  return properties(def, ofPieces(at, root) ? { on: 'piece', id: kindOfRoot(def, at, root) } : { on: 'player' }).find(p => p.id === id)
}

export function say(def: Def, e: Expr, at: At): string {
  if (isHole(e)) return '…'
  const value = litOf(e)
  if (value !== undefined) return typeof value === 'string' ? `“${value}”` : typeof value === 'boolean' ? (value ? 'yes' : 'no') : value === null ? 'nothing' : String(value)
  const p = pathOf(e)
  if (p) return sayPath(def, p, at)
  if (!isNode(e) || e.op !== 'call') return 'Advanced'
  if (setParts(e)) return sayOne(def, e, at)
  if (e.fn === 'random') return `a random number from ${litOf(e.args[0] as Expr)} to ${litOf(e.args[1] as Expr)}`
  if (e.fn === 'distance') return `the distance from this ${kindName(def, kindOfRoot(def, at, 'this'))} to ${say(def, e.args[1] as Expr, at)}`
  const of = say(def, e.args[0] as Expr, at)
  switch (e.fn) {
    case 'count': return `${of}'s count`
    case 'last': return `the top of ${of}`
    case 'first': return `the bottom of ${of}`
    case 'next': return 'the next player'
    case 'prev': return 'the previous player'
    case 'owner': return `${of}'s owner`
    case 'spaceOf': return `${of}'s space`
    case 'placeOf': return `${of}'s place`
    default: return 'Advanced'
  }
}

const WHOSE: Partial<Record<string, string>> = { me: 'my', current: "the current player's", player: "this player's", each: "that player's" }

function sayPath(def: Def, parts: string[], at: At): string {
  const [root = '', ...rest] = parts
  const last = rest[rest.length - 1]
  const own = at.owner.on === 'place' && !isBoard(def, at.owner.id) ? at.owner.id : undefined
  // A value of a place: "Pile's Top", "my Hand's Top".
  const holds = parts.length > 1 ? (parts.length === 2 && root === 'self' ? own : parts[parts.length - 2]) : undefined
  const place = holds !== undefined && def.zones.some(z => z.id === holds) ? properties(def, { on: 'place', id: holds }).find(p => p.id === last) : undefined
  if (place) return `${sayPath(def, parts.slice(0, -1), at)}'s ${place.name}`
  if (root === 'self' && at.owner.on === 'piece') return last === undefined ? `this ${kindName(def, at.owner.id)}` : `this ${kindName(def, at.owner.id)}'s ${propFor(def, at, root, last)?.name ?? last}`
  if (root === 'self' && own) return `this ${placeName(def, own)}`
  const event = at.event?.name
  if (root === 'old' || root === 'new') return `the ${root} value`
  const space = spaceRoot(def, at, root)
  const spaceWord = root === 'target' ? 'the chosen space' : root === 'self' ? 'this space'
    : root === (event === 'leave' ? 'from' : 'to') ? 'this space' : root === 'from' ? 'the space it came from' : 'the space it went to'
  if (space) return last === undefined ? spaceWord : `${spaceWord}'s ${propFor(def, at, root, last)?.name ?? last}`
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
    if (root === 'player') return at.trigger === 'worked' ? 'me' : 'this player'
    if (root === 'players') return 'player'
    if (['this', 'each', 'x', 'piece', 'thing'].includes(root)) return players ? (root === 'x' ? 'they' : 'that player') : piece
    if (places(def).some(z => z.id === root)) return placeName(def, root)
    return `the game's ${properties(def, { on: 'game' }).find(v => v.id === root)?.name ?? root}`
  }
  const whose = !players
    ? (root === 'piece' && event === 'arrive' ? "the arrived piece's" : root === 'piece' && event === 'leave' ? "the leaving piece's" : `${piece}'s`)
    : mover ? "the mover's" : root === 'player' && at.trigger === 'worked' ? 'my' : WHOSE[root] ?? 'their'
  const name = players && places(def).some(z => z.id === last) ? placeName(def, last) : propFor(def, at, root, last)?.name
  return `${whose} ${name ?? last}`
}

/** The word for what a test is about: a player, or a kind of piece, in a place or anywhere. */
export function sayOne(def: Def, set: Expr, at: At, many = false): string {
  return isHole(set) ? '…' : [sayKind(def, set, many), sayAt(def, set, at)].filter(Boolean).join(' ')
}

export function sayKind(def: Def, set: Expr, many = false): string {
  const name = isPlayers(set) ? 'player' : kindName(def, kindOfSet(def, set))
  return `${setParts(set)?.others ? 'other ' : ''}${many && !/s$/i.test(name) ? `${name}s` : name}`
}

/** Where a set's pieces are: on a board and its squares, in everything else; nothing for every piece of a kind. */
export function sayAt(def: Def, set: Expr, at: At): string {
  const place = setParts(set)?.place
  if (!place) return ''
  const [root = '', ...rest] = pathOf(place) ?? []
  return `${!rest.length && (isBoard(def, root) || spaceRoot(def, at, root)) ? 'on' : 'in'} ${say(def, place, at)}`
}

/** "2 up", "1 down 1 left": a painted step in words. */
export function sayStep(offset: string): string {
  const [row = 0, col = 0] = offset.split(',').map(Number)
  return [row && `${Math.abs(row)} ${row < 0 ? 'up' : 'down'}`, col && `${Math.abs(col)} ${col < 0 ? 'left' : 'right'}`].filter(Boolean).join(' ') || 'here'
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
