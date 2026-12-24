// The sentence for an expression or a line, built only from the designer's own labels.
import { askOf, isNode, litOf, pathOf, type Expr } from './ast'
import { boardAt, boardSet, hasForward, isBoard, shapeOf, places, SPACE_BUILTINS, toOf } from './boards'
import { setParts, type EventInfo } from './events'
import { isHole, type Cmp, type Winners } from './lines'
import { isDistance, isPiece, pointedSet, rankOf, readOff, relativeWay, wayName } from './point'
import { isRef, kindName, placeName, properties, type Def, type ObjRef, type Prop } from './objects'

/** Where a ruleset sits, and what its names stand for. */
export interface At {
  owner: ObjRef
  /** 'worked': how a worked-out value is found; its names are the object's own (`player`, `self`). */
  trigger: 'method' | 'event' | 'ruleset' | 'worked'
  /** What the event this ruleset is run by gives. */
  event?: EventInfo
  /** Inside For each: the sets gone through, the outermost first. */
  loops?: Expr[]
  /** Inside "any / no / how many": the set tested. */
  within?: Expr
  /** The ruleset being edited. */
  ref?: string
}

/** What each one is called inside the `i`th For each, and which For each a name is of. */
export const loopVar = (i: number): string => (i ? `each${i + 1}` : 'each')
export const loopOf = (at: At, root: string): Expr | undefined => at.loops?.find((_, i) => loopVar(i) === root)

export const isPlayers = (set: Expr | undefined): boolean => set !== undefined && pathOf(set)?.[0] === 'players'

export const kindOfSet = (def: Def, set: Expr): string => setParts(set)?.kind ?? def.components[0]?.id ?? ''

/** What a name stands for, in one place: the kind of piece or the board it is, and how it is said alone and as an owner. */
export interface Named { is: 'player' | 'piece' | 'space' | 'other'; kind?: string; board?: string; word: string; whose: string }

const sortOf = (def: Def, set: Expr): string => boardSet(set) ?? (isPlayers(set) ? 'player' : kindOfSet(def, set))

export function named(def: Def, at: At, root: string): Named {
  const player = (word: string, whose = `${word}'s`): Named => ({ is: 'player', word, whose })
  const piece = (kind: string, word?: (name: string) => string, whose?: string): Named => {
    const said = (word ?? (name => `this ${name}`))(kindName(def, kind))
    return { is: 'piece', kind, word: said, whose: whose ?? `${said}'s` }
  }
  const space = (board: string, word: string, whose = `${word}'s`): Named => ({ is: 'space', board, word, whose })
  const other = (word: string): Named => ({ is: 'other', word, whose: `${word}'s` })
  const event = at.event?.name
  const zone = at.event?.zone
  const given = at.event?.kind ?? def.components[0]?.id ?? ''
  const ask = askOf(root)
  if (ask) {
    const nth = ['', 'second ', 'third ', 'fourth ', 'fifth ', 'sixth '][ask.n - 1]
    if (ask.sort === 'player') return player(`the ${nth}chosen player`)
    if (ask.sort === 'number') return other(`the ${nth}chosen number`)
    if (ask.sort === 'choice') return other(`the chosen ${def.actions.flatMap(a => (at.ref?.split('.')[1] === a.id ? a.params ?? [] : [])).find(p => p.name === root)?.label ?? 'one'}`)
    if (ask.sort === 'piece') return piece(ask.kind!, name => `the ${nth}chosen ${name}`)
    // In its own filter it is each piece that could be chosen; elsewhere all that were.
    return at.ref?.startsWith('where.') && at.ref.endsWith(`.${root}`) ? piece(ask.kind!, name => `the ${name}`)
      : other(`the ${nth}chosen ${kindName(def, ask.kind!)}s`)
  }
  const loop = loopOf(at, root)
  if (loop) {
    // An inner one of the same sort as an outer one is the second.
    const nth = at.loops!.slice(0, at.loops!.indexOf(loop)).some(x => sortOf(def, x) === sortOf(def, loop)) ? 'second ' : ''
    const board = boardSet(loop)
    return board ? space(board, `each ${nth}space`) : isPlayers(loop) ? player(`each ${nth}player`) : piece(kindOfSet(def, loop), name => `each ${nth}${name}`)
  }
  switch (root) {
    case 'me': return player('the player who did this', 'my')
    case 'actor': return player('the player who did this', "that player's")
    case 'current': return player('the current player')
    case 'player': return player('this player')
    case 'players': return player('player')
    case 'x': {
      const board = boardSet(at.within)
      if (board) return space(board, 'it', 'its')
      return isPlayers(at.within) ? player('they', 'their') : piece(at.within ? kindOfSet(def, at.within) : given, () => 'it', 'its')
    }
    case 'this': case 'thing': return piece(root === 'this' && at.owner.on === 'piece' ? at.owner.id : given)
    case 'piece': return event === 'arrive' ? piece(given, () => 'the piece that arrived', "the arrived piece's")
      : event === 'leave' ? piece(given, () => 'the piece that left', "the leaving piece's") : piece(given)
    case 'self': {
      if (at.owner.on === 'piece') return piece(at.owner.id)
      if (at.owner.on !== 'place') break
      return isBoard(def, at.owner.id) ? space(at.owner.id, 'this space') : other(`this ${placeName(def, at.owner.id)}`)
    }
    case 'target': {
      const board = toOf(def.actions.find(a => `actions.${a.id}` === at.ref || `where.${a.id}` === at.ref))
      return board ? space(board, 'the chosen space') : other('the chosen space')
    }
    case 'old': case 'new': return other(`the ${root} value`)
    case 'to': case 'from': {
      const here = root === (event === 'leave' ? 'from' : 'to')
      if (zone && isBoard(def, zone)) return space(zone, here ? 'this space' : root === 'from' ? 'the space it came from' : 'the space it went to')
      return other(here && (event === 'arrive' || event === 'leave') ? 'this place' : root === 'from' ? 'where it came from' : 'where it went')
    }
  }
  if (places(def).some(z => z.id === root)) return other(placeName(def, root))
  const own = properties(def, { on: 'game' }).find(v => v.id === root)
  const words = `the game's ${own?.name ?? root}`
  // A remembered player or piece is spoken of as one.
  return own?.type === 'player' ? player(words) : own?.type === 'piece' ? piece(own.of!, () => words) : other(words)
}

/** What a path ends at, when it is a remembered property: its values are its own. */
function remembered(def: Def, at: At, parts: string[]): Prop | undefined {
  if (parts.length < 2) return properties(def, { on: 'game' }).find(p => p.id === parts[0] && isRef(p.type))
  const { is, kind } = heldAt(def, at, parts.slice(0, -1))
  const of: ObjRef | null = is === 'player' ? { on: 'player' } : is === 'piece' ? { on: 'piece', id: kind! } : null
  return of ? properties(def, of).find(p => p.id === parts.at(-1) && isRef(p.type)) : undefined
}

/** What stands at a path: a name of the ruleset's own, or what a remembering property holds. */
export function heldAt(def: Def, at: At, parts: string[]): Pick<Named, 'is' | 'kind'> {
  if (parts.length === 1) return named(def, at, parts[0]!)
  const p = remembered(def, at, parts)
  return p?.type === 'player' ? { is: 'player' } : p?.type === 'piece' ? { is: 'piece', kind: p.of } : { is: 'other' }
}

export const kindOfRoot = (def: Def, at: At, root: string): string => named(def, at, root).kind ?? at.event?.kind ?? def.components[0]?.id ?? ''

/** The kind of a piece, given or pointed to. */
export function kindOfPiece(def: Def, at: At, e: Expr): string {
  const set = pointedSet(e)
  return set ? setParts(set)!.kind : heldAt(def, at, pathOf(e) ?? ['']).kind ?? kindOfRoot(def, at, pathOf(e)?.[0] ?? '')
}

/** The board a space is on; undefined for what is not a space. */
export function boardOf(def: Def, at: At, e: Expr): string | undefined {
  const p = pathOf(e)
  if (p) return p.length === 1 ? (isBoard(def, p[0]!) ? p[0] : spaceRoot(def, at, p[0]!)) : undefined
  if (!isNode(e) || e.op !== 'call') return undefined
  const [a] = e.args as Expr[]
  if (e.fn === 'spaceOf') {
    // Where a piece stands: the board its kind starts on, else the first there is.
    const kind = kindOfPiece(def, at, a!)
    const start = def.components.find(c => c.id === kind)?.zone.split('@')[0]
    return start !== undefined && isBoard(def, start) ? start : def.boards?.[0]?.id
  }
  // Unfilled parts still make it a space.
  return e.fn === 'spaceBetween' || e.fn === 'spaceStep' ? boardOf(def, at, a!) ?? def.boards?.[0]?.id : undefined
}

/** A space: the chosen one, this one, a piece's, or one related to another; not a whole board. */
export function isSpace(def: Def, at: At, e: Expr): boolean {
  const p = pathOf(e)
  return !!boardOf(def, at, e) && !(p?.length === 1 && isBoard(def, p[0]!))
}

/** A value of a piece or a space, by name. */
export function propName(def: Def, at: At, of: Expr, id: string): string {
  if (id === 'owner') return 'owner'
  if (isPiece(of)) return properties(def, { on: 'piece', id: kindOfPiece(def, at, of) }).find(p => p.id === id)?.name ?? id
  const board = boardOf(def, at, of)
  return (board ? spaceProps(def, board).find(p => p.id === id)?.name : undefined) ?? id
}

/** The board a name is a space of: the chosen space, or a side of a move onto or off the board. */
export const spaceRoot = (def: Def, at: At, root: string): string | undefined => named(def, at, root).board

export const spaceProps = (def: Def, board: string): Prop[] =>
  [...(hasForward(shapeOf(boardAt(def, board))) ? SPACE_BUILTINS : []), ...properties(def, { on: 'place', id: board })]

export function propFor(def: Def, at: At, root: string, id: string): Prop | undefined {
  const { is, kind, board } = named(def, at, root)
  if (board) return spaceProps(def, board).find(p => p.id === id)
  if (root === 'self' && at.owner.on === 'place') return properties(def, at.owner).find(p => p.id === id)
  return properties(def, is === 'piece' ? { on: 'piece', id: kind! } : { on: 'player' }).find(p => p.id === id)
}

export function say(def: Def, e: Expr, at: At): string {
  if (isHole(e)) return '…'
  const value = litOf(e)
  // A list with nothing chosen yet.
  if (value === '') return '—'
  if (value !== undefined) return typeof value === 'string' ? `“${value}”` : typeof value === 'boolean' ? (value ? 'yes' : 'no') : value === null ? 'nothing' : String(value)
  const p = pathOf(e)
  if (p) return sayPath(def, p, at)
  const off = readOff(e)
  if (off) return `${say(def, off.of, at)}'s ${propName(def, at, off.of, off.prop)}`
  if (!isNode(e) || e.op !== 'call') return 'Advanced'
  if (setParts(e) || boardSet(e)) return sayOne(def, e, at)
  const rank = rankOf(e)
  if (rank) return `the first player with the ${rank.who} ${properties(def, { on: 'player' }).find(v => v.id === rank.prop)?.name ?? rank.prop}`
  if (pointedSet(e)) return sayPointed(def, at, e)
  if (e.fn === 'spaceBetween') return `the space between ${say(def, e.args[0] as Expr, at)} and ${say(def, e.args[1] as Expr, at)}`
  if (e.fn === 'spaceStep') {
    const [from, to, n] = e.args as Expr[]
    const theirs = relativeWay(to!)
    const which = theirs ? `${theirs.back ? 'back' : 'forward'} for ${say(def, theirs.player, at)} from` : `${wayName(to!, shapeOf(boardAt(def, boardOf(def, at, e.args[0] as Expr) ?? def.boards![0]!.id)))} from`
    return `the space ${say(def, n!, at)} ${which} ${say(def, from!, at)}`
  }
  if (e.fn === 'random') return `a random number from ${litOf(e.args[0] as Expr)} to ${litOf(e.args[1] as Expr)}`
  if (isDistance(e)) return `the distance from this ${kindName(def, kindOfRoot(def, at, 'this'))} to ${say(def, e.args[1] as Expr, at)}`
  const of = say(def, e.args[0] as Expr, at)
  switch (e.fn) {
    case 'count': {
      const only = def.components.length === 1 ? kindName(def, def.components[0]!.id) : 'piece'
      const place = pathOf(e.args[0] as Expr) ?? []
      return `the number of ${/s$/i.test(only) ? only : `${only}s`} ${place.length === 1 && (isBoard(def, place[0]!) || spaceRoot(def, at, place[0]!)) ? 'on' : 'in'} ${of}`
    }
    case 'last': return `the top of ${of}`
    case 'first': return `the bottom of ${of}`
    case 'next': return `the next player after ${of}`
    case 'prev': return `the previous player before ${of}`
    case 'owner': return `${of}'s owner`
    case 'spaceOf': return `${of}'s space`
    case 'placeOf': return `${of}'s place`
    default: return 'Advanced'
  }
}

function sayPath(def: Def, parts: string[], at: At): string {
  const [root = '', ...rest] = parts
  const last = rest[rest.length - 1]
  if (root === 'option' && last) return def.options?.find(o => o.id === last)?.label ?? last
  const own = at.owner.on === 'place' && !isBoard(def, at.owner.id) ? at.owner.id : undefined
  // A value of a place: "Pile's Top", "my Hand's Top".
  const holds = parts.length > 1 ? (parts.length === 2 && root === 'self' ? own : parts[parts.length - 2]) : undefined
  const place = holds !== undefined && def.zones.some(z => z.id === holds) ? properties(def, { on: 'place', id: holds }).find(p => p.id === last) : undefined
  if (place) return `${sayPath(def, parts.slice(0, -1), at)}'s ${place.name}`
  const { is, word, whose } = named(def, at, root)
  if (last === undefined) return word
  if (parts.length > 2) {
    const before = parts.slice(0, -1)
    const { is, kind } = heldAt(def, at, before)
    const found = is === 'piece' ? properties(def, { on: 'piece', id: kind! }) : is === 'player' ? properties(def, { on: 'player' }) : []
    return `${sayPath(def, before, at)}'s ${is === 'player' && places(def).some(z => z.id === last) ? placeName(def, last) : found.find(p => p.id === last)?.name ?? last}`
  }
  const name = is === 'player' && places(def).some(z => z.id === last) ? placeName(def, last) : propFor(def, at, root, last)?.name
  return `${whose} ${name ?? last}`
}

/** "the Stone on the chosen space", "the top Card of Deck", "the Stone on Mat with the highest Value". */
function sayPointed(def: Def, at: At, e: Expr): string {
  const set = pointedSet(e)!
  const { kind, place } = setParts(set)!
  const name = kindName(def, kind)
  const node = e as { fn: string; args: unknown[] }
  if (node.fn === 'first' || node.fn === 'last') {
    const on = place && boardOf(def, at, place) && !(pathOf(place)?.length === 1 && isBoard(def, pathOf(place)![0]!))
    if (place && on && node.fn === 'last') return `the ${name} on ${say(def, place, at)}`
    return `the ${node.fn === 'last' ? 'top' : 'bottom'} ${name} of ${place ? say(def, place, at) : 'every one'}`
  }
  const prop = pathOf((node.args[1] as { body: Expr }).body)?.[1]
  return `the ${name} ${sayAt(def, set, at) || 'anywhere'} with the ${node.fn === 'maxBy' ? 'highest' : 'lowest'} ${prop ? propName(def, at, e, prop) : '…'}`
}

/** The word for what a test is about: a player, or a kind of piece, in a place or anywhere. */
export function sayOne(def: Def, set: Expr, at: At, many = false): string {
  return isHole(set) ? '…' : [sayKind(def, set, many), sayAt(def, set, at)].filter(Boolean).join(' ')
}

export function sayKind(def: Def, set: Expr, many = false): string {
  const name = boardSet(set) ? 'space' : isPlayers(set) ? 'player' : kindName(def, kindOfSet(def, set))
  const chosen = askOf(pathOf(set)?.[0] ?? '') ? 'chosen ' : ''
  return `${chosen}${setParts(set)?.others ? 'other ' : ''}${many && !/s$/i.test(name) ? `${name}s` : name}`
}

/** Where a set's pieces are: on a board and its squares, in everything else; nothing for every piece of a kind. */
export function sayAt(def: Def, set: Expr, at: At): string {
  const board = boardSet(set)
  if (board) return `on ${placeName(def, board)}`
  const place = setParts(set)?.place
  if (!place) return ''
  return `${boardOf(def, at, place) ? 'on' : 'in'} ${say(def, place, at)}`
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
  if (w.who === 'player') return isPlayers(loopOf(at, pathOf(w.player)?.join('.') ?? '')) ? 'that player wins' : `${say(def, w.player, at)} wins`
  return `whoever has the ${w.who} ${properties(def, { on: 'player' }).find(v => v.id === w.prop)?.name ?? w.prop} (ties share) wins`
}
