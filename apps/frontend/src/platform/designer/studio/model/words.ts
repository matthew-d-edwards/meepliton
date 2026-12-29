// The sentence for an expression or a line, built only from the designer's own labels.
import { askOf, handed, isHole, isNode, litOf, pathOf, same, viaPartner, type Expr } from './ast'
import { boardAt, boardNamed, boardOfSet, boardSet, hasForward, groupsIn, isBoard, isLinks, LINK_BUILTINS, shapeOf, places, SPACE_BUILTINS, startPlace, targetOf } from './boards'
import { anyonesOf, setParts, type EventInfo } from './events'
import { filtered, formOf, isSet } from './forms'
import type { Cmp, Winners } from './lines'
import { isRef, kindName, placeName, properties, ruleset, type Def, type ObjRef, type Prop } from './objects'
import { sayForm } from './reach'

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

export const isPlayers = (set: Expr | undefined): boolean => set !== undefined && pathOf(set)?.[0] === 'players'

/** Places gone through one after another: their ids, when the set is a list of places with no spaces. */
export const placeList = (def: Def, set: Expr): string[] | null => {
  if (!isNode(set) || set.op !== 'list') return null
  const ids = set.items.map(i => pathOf(i)?.join('.') ?? '')
  return ids.length && ids.every(id => def.zones.some(z => z.id === id)) ? ids : null
}

export const kindOfSet = (def: Def, set: Expr): string => setParts(filtered(set).base)?.kind ?? def.components[0]?.id ?? ''
/** A whole place gone through: everything in it. */
const wholePlace = (set: Expr): Expr | undefined => ((pathOf(set) && !isPlayers(set) && !askOf(pathOf(set)![0]!)) || (viaPartner(set) && isNode(set) && set.op === 'get') ? set : undefined)

/** What a name stands for, in one place: the kind of piece or the board it is, and how it is said alone and as an owner. */
export interface Named { is: 'player' | 'piece' | 'space' | 'other'; kind?: string; board?: string; /** Of that board, a link and not a space. */ link?: boolean; /** Of one place out of several: the first of them, for what they all have. */ zone?: string; word: string; whose: string }

/** The property of a board's spaces whose different values these are, and the board. */
export function grouped(def: Def, set: Expr): (Prop & { board: string }) | undefined {
  const by = groupsIn(set), board = by && boardNamed(def, by.board)
  const prop = board ? spaceProps(def, board).find(p => p.id === by!.prop) : undefined
  return prop && { ...prop, board: board! }
}
const sortOf = (def: Def, set: Expr): string => (grouped(def, set) ? JSON.stringify(set) : placeList(def, set) ? 'place' : boardSet(set) ? `${isLinks(set) ? '~' : ''}${boardSet(set)}` : isPlayers(set) ? 'player' : kindOfSet(def, set))

export function named(def: Def, at: At, root: string): Named {
  const player = (word: string, whose = `${word}'s`): Named => ({ is: 'player', word, whose })
  const piece = (kind: string, word?: (name: string) => string, whose?: string): Named => {
    const said = (word ?? (name => `this ${name}`))(kindName(def, kind))
    return { is: 'piece', kind, word: said, whose: whose ?? `${said}'s` }
  }
  const space = (board: string, word: string, whose = `${word}'s`, link = false): Named => ({ is: 'space', board, word: link ? word.replace('space', 'link') : word, whose: link ? whose.replace('space', 'link') : whose, ...(link ? { link } : {}) })
  const other = (word: string): Named => ({ is: 'other', word, whose: `${word}'s` })
  const event = at.event?.name
  const zone = at.event?.zone
  const given = at.event?.kind ?? def.components[0]?.id ?? ''
  const ask = askOf(root)
  // Two pieces of one kind chosen by one method are the first and the second.
  const picks = (def.actions.find(a => a.id === at.ref?.split('.')[1])?.params ?? []).filter(p => (p.name === 'this' ? kindName(def, at.owner.on === 'piece' ? at.owner.id : '') : askOf(p.name)?.sort === 'piece' && kindName(def, askOf(p.name)!.kind!)) === p.label)
  const mine = picks.find(p => p.name === root)
  const twins = picks.filter(p => p.label === mine?.label)
  if (mine && twins.length > 1) return piece(ask?.kind ?? (at.owner.on === 'piece' ? at.owner.id : given), name => `the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][twins.indexOf(mine)]} ${name}`)
  if (ask) {
    const nth = ['', 'second ', 'third ', 'fourth ', 'fifth ', 'sixth '][ask.n - 1]
    if (ask.sort === 'player') return player(`the ${nth}chosen player`)
    if (ask.sort === 'number') return other(`the ${nth}chosen number`)
    if (ask.sort === 'place') {
      const from = def.actions.find(a => a.id === at.ref?.split('.')[1])?.params?.find(p => p.name === root)?.from
      return { ...other(`the ${nth}chosen place`), zone: placeList(def, from as Expr)?.[0] }
    }
    if (ask.sort === 'choice') return other(`the chosen ${def.actions.flatMap(a => (at.ref?.split('.')[1] === a.id ? a.params ?? [] : [])).find(p => p.name === root)?.label ?? 'one'}`)
    if (ask.sort === 'piece') return piece(ask.kind!, name => `the ${nth}chosen ${name}`)
    // In its own filter it is each piece that could be chosen; elsewhere all that were.
    return at.ref?.startsWith('where.') && at.ref.endsWith(`.${root}`) ? piece(ask.kind!, name => `the ${name}`)
      : other(`the ${nth}chosen ${kindName(def, ask.kind!)}s`)
  }
  const loop = at.loops?.find((_, i) => loopVar(i) === root)
  /** The one gone through or tested: "they" or "it", unless another of its sort is in reach to be told apart from. */
  const gone = (set: Expr): Named => {
    const alike = (x: Expr) => sortOf(def, x) === sortOf(def, set)
    const inner = set === at.within
    const loops = at.loops ?? []
    const only = inner || [...loops, ...(at.within ? [at.within] : [])].filter(alike).length < 2
    // An inner one of the same sort as an outer one is the second.
    const nth = !only && loops.slice(0, loops.indexOf(set)).some(alike) ? 'second ' : ''
    const list = listOf(def, set) ?? grouped(def, set)
    if (list) return other(`that ${nth}${list.name}`)
    const held = placeList(def, set)
    if (held) return { ...other(only ? 'that place' : `each ${nth}place`), zone: held[0] }
    const board = boardSet(set)
    // Of a filter's own it is "it"; what a For each is on is named, as "that row" is.
    const word = inner ? 'it' : undefined
    if (board) return only ? space(board, word ?? 'that space', word && 'its', isLinks(set)) : space(board, `each ${nth}space`, undefined, isLinks(set))
    if (isPlayers(set)) return only ? player('that player', 'their') : player(`each ${nth}player`)
    const kind = kindOfSet(def, set)
    return only ? piece(kind, name => word ?? `that ${name}`, word && 'its') : piece(kind, name => `each ${nth}${name}`)
  }
  if (loop) return gone(loop)
  switch (root) {
    case 'me': case 'actor': return player('me', 'my')
    case 'current': return player('the current player')
    case 'player': return player('this player')
    case 'players': return player('player')
    case 'x': return at.within ? gone(at.within) : piece(given, () => 'it', 'its')
    case 'this': case 'thing': return piece(root === 'this' && at.owner.on === 'piece' ? at.owner.id : given)
    case 'piece': return event === 'arrive' ? piece(given, () => 'the piece that arrived', "the arrived piece's")
      : event === 'leave' ? piece(given, () => 'the piece that left', "the leaving piece's") : piece(given)
    case 'self': {
      if (at.owner.on === 'piece') return piece(at.owner.id)
      if (at.owner.on !== 'place') break
      return isBoard(def, at.owner.id) ? space(at.owner.id, 'this space') : other(`this ${placeName(def, at.owner.id)}`)
    }
    case 'target': {
      const picks = targetOf(def.actions.find(a => `actions.${a.id}` === at.ref || `where.${a.id}` === at.ref))
      return picks ? space(picks.board, 'the chosen space', undefined, picks.links) : other('the chosen space')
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
  const { is, kind, board, link } = heldAt(def, at, parts.slice(0, -1))
  const of: ObjRef | null = is === 'player' ? { on: 'player' } : is === 'piece' ? { on: 'piece', id: kind! } : null
  return (board ? spaceProps(def, board, link) : of ? properties(def, of) : []).find(p => p.id === parts.at(-1) && isRef(p.type))
}

/** What stands at a path: a name of the ruleset's own, or what a remembering property holds. */
export function heldAt(def: Def, at: At, parts: string[]): Pick<Named, 'is' | 'kind' | 'board' | 'link' | 'zone'> {
  if (parts.length === 1) return named(def, at, parts[0]!)
  const p = remembered(def, at, parts)
  return p?.type === 'player' ? { is: 'player' } : p?.type === 'piece' ? { is: 'piece', kind: p.of } : { is: 'other' }
}

export const kindOfRoot = (def: Def, at: At, root: string): string => named(def, at, root).kind ?? at.event?.kind ?? def.components[0]?.id ?? ''

/** What a value is: a player, a piece of some kind, or a space of some board. */
export function whatIs(def: Def, at: At, e: Expr): Pick<Named, 'is' | 'kind' | 'board' | 'link' | 'zone'> {
  // The only thing left to choose that has properties is a player's ("a player's Score").
  if (isHole(e)) return { is: 'player' }
  const p = pathOf(e)
  if (p) return heldAt(def, at, p)
  const f = formOf(e)
  const space = (board: string | undefined) => ({ is: 'space' as const, board: board ?? def.boards?.[0]?.id })
  if (!f) return { is: 'other' }
  switch (f.form.id) {
    case 'prop': {
      const p = propsOf(def, at, f.args['of']!).find(x => x.id === litOf(f.args['prop']!))
      return litOf(f.args['prop']!) === 'owner' || p?.type === 'player' ? { is: 'player' } : p?.type === 'piece' ? { is: 'piece', kind: p.of } : { is: 'other' }
    }
    case 'spaceOf': case 'left': {
      // Where a piece stands: the board its kind starts on, else the first there is.
      const taken = pathOf(f.args['piece']!)?.length === 1 ? standsOn(def, at, pathOf(f.args['piece']!)![0]!) : undefined
      const start = def.components.find(c => c.id === kindOfPiece(def, at, f.args['piece']!))
      return space(taken ?? (start && isBoard(def, startPlace(start)) ? startPlace(start) : undefined))
    }
    case 'between': case 'step': return space(whatIs(def, at, f.args['a'] ?? f.args['from']!).board)
  }
  return f.form.gives === 'piece' ? { is: 'piece', kind: kindOfSet(def, f.args['set']!) } : f.form.gives === 'player' ? { is: 'player' } : { is: 'other' }
}

/** The board this method's piece stands on, when it is taken from one. */
export function fromBoard(def: Def, at: At): string | undefined {
  const action = at.ref ? ruleset(def, at.ref).action : undefined
  const from = action?.params?.[0]?.from
  if (action?.params?.[0]?.name !== 'this' || from === undefined) return undefined
  const has = (e: Expr): string | undefined => boardNamed(def, e) ?? (isNode(e) && e.op === 'call' ? e.args.map(a => has(a as Expr)).find(Boolean) : undefined)
  return has(from)
}

/** The board a piece with a name stands on: the one a method takes it from, or its set is on, or its kind starts on. */
export function standsOn(def: Def, at: At, root: string): string | undefined {
  if (root === 'this') return fromBoard(def, at)
  const set = root === 'x' ? at.within : /^each\d?$/.test(root) ? at.loops?.[Number(root.slice(4) || 1) - 1] : undefined
  const place = set === undefined ? undefined : setParts(filtered(set).base)?.place
  if (place !== undefined && !isHole(place)) return boardNamed(def, place)
  const kind = def.components.find(c => c.id === named(def, at, root).kind)
  return kind && isBoard(def, startPlace(kind)) ? startPlace(kind) : undefined
}

export const kindOfPiece = (def: Def, at: At, e: Expr): string => whatIs(def, at, e).kind ?? kindOfRoot(def, at, pathOf(e)?.[0] ?? '')

/** The board a space is on, or a whole board is; undefined for what is neither. */
export function boardOf(def: Def, at: At, e: Expr): string | undefined {
  const p = pathOf(e)
  return boardNamed(def, e) ?? (p && p.length > 1 ? undefined : whatIs(def, at, e).board)
}

/** A space: the chosen one, this one, a piece's, or one related to another; not a whole board. */
export const isSpace = (def: Def, at: At, e: Expr): boolean => { const is = whatIs(def, at, e); return pathOf(e)?.length !== 2 && !!is.board && !is.link }

/** What a player, a piece or a space has. */
export function propsOf(def: Def, at: At, of: Expr): Prop[] {
  const { is, kind, board, link, zone } = whatIs(def, at, of)
  return zone ? properties(def, { on: 'place', id: zone }) : board ? spaceProps(def, board, link) : is === 'piece' ? properties(def, { on: 'piece', id: kind! }) : is === 'player' ? properties(def, { on: 'player' }) : []
}

/** A value of a piece or a space, by name. */
export const propName = (def: Def, at: At, of: Expr, id: string): string =>
  propsOf(def, at, of).find(p => p.id === id)?.name ?? (def.zones.some(z => z.id === id) ? placeName(def, id) : id)

/** "my", "their": how a name of the ruleset's own says what is its, when that is not just the name and 's. */
export function whoseOf(def: Def, at: At, e: Expr): string | null {
  const p = pathOf(e)
  if (p?.length !== 1) return null
  const { word, whose } = named(def, at, p[0]!)
  return whose && whose !== `${word}'s` ? whose : null
}

/** The board a name is a space of: the chosen space, or a side of a move onto or off the board. */
export const spaceRoot = (def: Def, at: At, root: string): string | undefined => named(def, at, root).board

/** What each space of a board has, or (`link`) each of its links. */
export const spaceProps = (def: Def, board: string, link = false): Prop[] => [
  ...(link ? LINK_BUILTINS : hasForward(shapeOf(boardAt(def, board))) ? SPACE_BUILTINS : []),
  ...properties(def, { on: 'place', id: board }).filter(p => !!p.link === link),
]

export function propFor(def: Def, at: At, root: string, id: string): Prop | undefined {
  const { is, kind, board, link, zone } = named(def, at, root)
  if (zone) return properties(def, { on: 'place', id: zone }).find(p => p.id === id)
  if (board) return spaceProps(def, board, link).find(p => p.id === id)
  if (root === 'self' && at.owner.on === 'place') return properties(def, at.owner).find(p => p.id === id)
  return properties(def, is === 'piece' ? { on: 'piece', id: kind! } : { on: 'player' }).find(p => p.id === id)
}

export function say(def: Def, e: Expr, at: At): string {
  if (isHole(e)) return '…'
  const value = litOf(e)
  // A list with nothing chosen yet.
  if (value === '') return 'nothing'
  if (value !== undefined) return typeof value === 'string' ? `“${value}”` : typeof value === 'boolean' ? (value ? 'yes' : 'no') : value === null ? 'nothing' : String(value)
  const many = handed(e)
  if (many) return `${many.own ? 'its owner’s' : 'each player’s'} ${placeName(def, many.zone)}`
  const p = pathOf(e)
  if (p && !(isNode(e) && e.op === 'get' && isHole(e.target))) return sayPath(def, p, at)
  const theirs = anyonesOf(e)
  if (theirs !== undefined) return `anyone’s ${placeName(def, theirs)}`
  return isSet(e) ? sayOne(def, e, at) : sayForm(def, at, e) ?? 'Advanced'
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
    return `${sayPath(def, before, at)}'s ${places(def).some(z => z.id === last) ? placeName(def, last) : found.find(p => p.id === last)?.name ?? last}`
  }
  const name = is === 'player' && places(def).some(z => z.id === last) ? placeName(def, last) : propFor(def, at, root, last)?.name
  return `${whose} ${name ?? last}`
}

/** The word for what a test is about: a player, or a kind of piece, in a place or anywhere. */
export function sayOne(def: Def, set: Expr, at: At, many = false, into = 'in'): string {
  return isHole(set) ? '…' : [sayKind(def, set, many), sayAt(def, set, at, into)].filter(Boolean).join(' ')
}

/** The list property whose words these are: what "For each Kind" goes through. */
export function listOf(def: Def, set: Expr): Prop | undefined {
  if (!isNode(set) || set.op !== 'list') return undefined
  const words = set.items.map(i => litOf(i))
  return lists(def).find(p => same(p.values, words as string[]))
}
export const lists = (def: Def): Prop[] => [{ on: 'game' }, { on: 'player' }, ...def.components.map(c => ({ on: 'piece', id: c.id }))]
  .flatMap(on => properties(def, on as ObjRef)).filter(p => p.type === 'list' && !!p.values?.length)

export function sayKind(def: Def, set: Expr, many = false): string {
  const list = listOf(def, set)
  if (list) return list.name
  const by = grouped(def, set)
  if (by) return `${by.name} of ${placeName(def, by.board)}`
  const held = placeList(def, set)
  if (held) return `place of ${held.map(id => placeName(def, id)).join(', ')}`
  const name = boardSet(set) ? (isLinks(set) ? 'link' : 'space') : isPlayers(set) ? 'player' : wholePlace(set) && def.components.length !== 1 ? 'piece' : kindName(def, kindOfSet(def, set))
  const chosen = askOf(pathOf(set)?.[0] ?? '') ? 'chosen ' : ''
  return `${chosen}${setParts(set)?.others ? 'other ' : ''}${many ? plural(name) : name}`
}

/** Where a set's pieces are: on a board and its squares, in everything else; nothing for every piece of a kind. */
export function sayAt(def: Def, set: Expr, at: At, into = 'in'): string {
  const board = boardOfSet(set)
  if (board) return `on ${say(def, board, at)}`
  const parts = setParts(filtered(set).base)
  if (parts?.beside !== undefined) {
    const on = boardOf(def, at, parts.beside)
    const square = on !== undefined && shapeOf(boardAt(def, on)) === 'square'
    return `next to ${square ? (parts.straight ? '(edges) ' : '(edges and corners) ') : ''}${say(def, parts.beside, at)}`
  }
  if (parts?.group) return `in ${say(def, parts.group, at)}`
  const place = parts?.place ?? wholePlace(set)
  if (!place) return ''
  return `${boardOf(def, at, place) ? 'on' : into} ${say(def, place, at)}`
}

/** "2 up", "1 down 1 left": a painted step in words. */
export function sayStep(offset: string): string {
  const [row = 0, col = 0] = offset.split(',').map(Number)
  return [row && `${Math.abs(row)} ${row < 0 ? 'up' : 'down'}`, col && `${Math.abs(col)} ${col < 0 ? 'left' : 'right'}`].filter(Boolean).join(' ') || 'here'
}

/** One word for the same test of a number, a word or a thing. */
export const sayOp = (op: Cmp): string => ({ '==': 'is', '!=': 'is not', '<': '<', '<=': '≤', '>': '>', '>=': '≥' })[op]

/** "Cards"; a name that already ends like a plural, or would need more than an s, is left as it is ("Fish"). */
export const plural = (name: string): string => (/(s|sh|ch|x)$/i.test(name) ? name : `${name}s`)

/** "the top Card of Deck", "the top 3 Cards of Deck": the one way the top of a place is said. */
export function sayTop(def: Def, n: number, of: string): string {
  const kind = def.components.length === 1 ? kindName(def, def.components[0]!.id) : ''
  return `the top ${n > 1 ? `${n} ` : ''}${kind && `${n > 1 ? plural(kind) : kind} `}of ${of}`
}

/** "me" where it does the doing. */
export const asSubject = (words: string): string => (words === 'me' ? 'I' : words)

export function sayWinners(def: Def, w: Winners, at: At): string {
  if (w.who === 'nobody') return 'nobody wins'
  if (w.who === 'matching') return 'that player wins'
  if (w.who === 'except') return `everyone except ${say(def, w.player, at)} wins`
  if (w.who === 'player') return `${asSubject(say(def, w.player, at))}${say(def, w.player, at) === 'me' ? ' win' : ' wins'}`
  const name = properties(def, { on: 'player' }).find(v => v.id === w.prop)?.name ?? w.prop
  return w.who === 'team' ? `the team with the most ${name} wins (tie: nobody)` : `whoever has the ${w.who === 'fewest' ? 'least' : w.who} ${name} (ties share) wins`
}
