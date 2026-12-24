// Pieces you can point to, and spaces related to other spaces. A pointed piece is a built-in read of a set (the top, the
// bottom, the most of a property); a related space is a call of a rule function of the game's own, written here once.
import { bin, call, get, isNode, lambda, list, lit, not, path, pathOf, ref, same, type Arg, type Expr } from './ast'
import { boards } from './boards'
import { isFull } from './lines'
import { setParts } from './events'
import type { Def } from './objects'

// ── directions ───────────────────────────────────────────────────────────

export const WAYS: Record<string, [row: number, col: number]> = {
  up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1],
  'up and left': [-1, -1], 'up and right': [-1, 1], 'down and left': [1, -1], 'down and right': [1, 1],
}
/** A step's row or column; a negative one is written as taken from nothing. */
const num = (n: number): Expr => (n < 0 ? bin('-', 0, -n) : n)
export const way = (name: string): Expr => { const [r, c] = WAYS[name]!; return list(num(r), num(c)) }
export const wayName = (e: Expr): string | undefined => Object.keys(WAYS).find(n => same(way(n), e))

/** Forward, or back, for a player: each board says which way that is for each seat. */
export const ahead = (board: string, player: Expr): Expr => call(`ahead_${board}`, player)
export const behind = (board: string, player: Expr): Expr => call(`behind_${board}`, player)

/** `forward` or `back` of a way that depends on a player. */
export function relativeWay(e: Arg): { back: boolean; board: string; player: Expr } | null {
  if (!isNode(e) || e.op !== 'call' || e.args.length !== 1) return null
  const m = /^(ahead|behind)_(.+)$/.exec(e.fn)
  return m ? { back: m[1] === 'behind', board: m[2]!, player: e.args[0] as Expr } : null
}

// ── spaces and pieces ────────────────────────────────────────────────────

export const between = (a: Expr, b: Expr): Expr => call('spaceBetween', a, b)
export const stepped = (space: Expr, to: Expr, n: Expr): Expr => call('spaceStep', space, to, n)

const fnOf = (e: Arg): string => (isNode(e) && e.op === 'call' ? e.fn : '')
const args = (e: Arg): Expr[] => (isNode(e) && e.op === 'call' ? (e.args as Expr[]) : [])

/** The set a pointed piece is found in: a kind of piece in a place, or every piece of a kind. */
export const pointedSet = (e: Arg): Expr | undefined =>
  (['first', 'last', 'maxBy', 'minBy'].includes(fnOf(e)) && setParts(args(e)[0]!) ? args(e)[0] : undefined)

/** A piece: one the ruleset is given (a name), or one pointed to. */
export const isPiece = (e: Arg): boolean => {
  if (pathOf(e)?.length === 1) return true
  if (!pointedSet(e)) return false
  return fnOf(e) === 'first' || fnOf(e) === 'last' ? args(e).length === 1 : args(e).length === 2
}

const playersOnly = (e: Arg) => pathOf(e)?.join('.') === 'players'

/** `the player with the most ⟨property⟩`; the first in seat order of those level. */
export const playerWith = (who: 'most' | 'fewest', prop: string): Expr => call(who === 'most' ? 'maxBy' : 'minBy', ref('players'), lambda('x', path('x', prop)))
export function rankOf(e: Arg): { who: 'most' | 'fewest'; prop: string } | null {
  if (!['maxBy', 'minBy'].includes(fnOf(e)) || !playersOnly(args(e)[0]!)) return null
  const body = args(e)[1] as unknown as { body?: Expr }
  const prop = pathOf(body.body ?? null)?.[1]
  return prop ? { who: fnOf(e) === 'maxBy' ? 'most' : 'fewest', prop } : null
}
/** The player after or before another, by itself or the first who passes a test. */
export const isTurn = (e: Arg): boolean => (fnOf(e) === 'next' || fnOf(e) === 'prev')
  && (args(e).length === 1 || (args(e).length === 2 && (args(e)[1] as unknown as { op?: string }).op === 'lambda'))

/** A player: named by a path, a piece's owner, one chosen by a number of theirs, or the one before or after another. */
export function isPlayer(e: Arg): boolean {
  if (pathOf(e) !== null || rankOf(e)) return true
  if (isTurn(e)) return isPlayer(args(e)[0]!)
  return fnOf(e) === 'owner' && args(e).length === 1 && isPiece(args(e)[0]!) || readOff(e)?.prop === 'owner'
}

/** A place: named by a path, where a piece is, or a space related to another. */
export function isPlace(e: Arg): boolean {
  if (pathOf(e) !== null) return true
  const [a, b, c] = args(e)
  switch (fnOf(e)) {
    case 'spaceOf': case 'placeOf': return args(e).length === 1 && isPiece(a!)
    case 'spaceBetween': return args(e).length === 2 && isPlace(a!) && isPlace(b!)
    case 'spaceStep': return args(e).length === 3 && isPlace(a!) && (wayName(b!) !== undefined || relativeWay(b!) !== null) && isFull(c!)
    default: return false
  }
}

/** Whether a space may be no space at all, so what is worked out from it is asked only when it is there. */
export const maybeNothing = (e: Expr): boolean => pathOf(e) === null && !(fnOf(e) === 'spaceOf' && pathOf(args(e)[0]!) !== null)

/** What something is read off: a pointed piece's property or owner, or a related space's property. */
export function readOff(e: Arg): { of: Expr; prop: string } | null {
  if (!isNode(e) || pathOf(e)) return null
  if (e.op === 'get') return isPiece(e.target) || isPlace(e.target) ? { of: e.target, prop: e.prop } : null
  return fnOf(e) === 'owner' && args(e).length === 1 && pathOf(args(e)[0]!) === null && isPiece(args(e)[0]!) ? { of: args(e)[0]!, prop: 'owner' } : null
}

// ── the rule functions, kept in the definition only while something calls them ─────

const [a, b, s, to, n, p, x] = ['a', 'b', 's', 'to', 'n', 'p', 'x'].map(ref) as [Expr, Expr, Expr, Expr, Expr, Expr, Expr]
const row = (e: Expr) => get(e, 'row')
const col = (e: Expr) => get(e, 'col')
const at = (e: Expr, i: Expr) => call('at', e, i)
const dr = bin('-', row(b), row(a))
const dc = bin('-', col(b), col(a))
const spaceAt = (of: Expr, r: Expr, c: Expr) => call('space', get(of, 'board'), r, c)
const both = bin('&&', bin('!=', a, null), bin('!=', b, null))
const either = (test: Expr, then: Expr, other: Expr): Expr => ({ op: 'cond', if: test, then, else: other })
const toward = (d: Expr) => call('max', num(-1), call('min', 1, d))
/** In a straight or diagonal line. */
const lined = bin('||', bin('||', bin('==', dr, 0), bin('==', dc, 0)), bin('==', call('abs', dr), call('abs', dc)))

const HELPERS: Record<string, { params: string[]; body: Expr }> = {
  // Only spaces exactly two apart in a straight or diagonal line have one between them.
  spaceBetween: {
    params: ['a', 'b'],
    body: either(both,
      either(bin('&&', bin('==', call('max', call('abs', dr), call('abs', dc)), 2), bin('!=', call('min', call('abs', dr), call('abs', dc)), 1)),
        spaceAt(a, bin('/', bin('+', row(a), row(b)), 2), bin('/', bin('+', col(a), col(b)), 2)), null),
      null),
  },
  spaceStep: {
    params: ['s', 'to', 'n'],
    body: either(bin('==', s, null), null, spaceAt(s, bin('+', row(s), bin('*', at(to, 0), n)), bin('+', col(s), bin('*', at(to, 1), n)))),
  },
  isForward: {
    params: ['a', 'b', 'to'],
    body: either(both, bin('>', bin('+', bin('*', bin('-', row(a), row(b)), at(to, 0)), bin('*', bin('-', col(a), col(b)), at(to, 1))), 0), false),
  },
  onEdge: {
    params: ['s', 'to'],
    body: either(bin('==', s, null), false, bin('==', spaceAt(s, bin('+', row(s), at(to, 0)), bin('+', col(s), at(to, 1))), null)),
  },
  // Nothing stands on the spaces strictly between two in a line.
  isClear: {
    params: ['a', 'b'],
    body: either(bin('&&', bin('&&', both, bin('!=', a, b)), lined),
      not(call('any',
        call('ray', a, lambda('x', either(bin('==', x, b), null, spaceAt(x, bin('+', row(x), toward(dr)), bin('+', col(x), toward(dc)))))),
        lambda('s', bin('&&', bin('!=', s, b), bin('>', call('count', s), 0))))),
      false),
  },
}

// ── which way is forward ─────────────────────────────────────────────────

type Fn = NonNullable<Def['functions']>[number]

/** The way each seat calls forward on a board: up and down in turn until the designer says. */
export function forwards(def: Def, board: string): string[] {
  const body = def.functions?.find(f => f.id === `ahead_${board}`)?.body as unknown
  const seats = isNode(body) && body.op === 'cond' && isNode(body.else) && body.else.op === 'call' ? body.else.args[0] : undefined
  const had = seats !== undefined && isNode(seats) && seats.op === 'list' ? seats.items.map(wayName) : []
  return Array.from({ length: Math.max(2, def.meta.maxPlayers, had.length) }, (_, i) => had[i] ?? (i % 2 ? 'down' : 'up'))
}

function aheadFn(board: string, ways: string[]): Fn {
  return { id: `ahead_${board}`, params: ['p'], body: either(bin('==', p, null), list(0, 0), at(list(...ways.map(way)), bin('%', get(p, 'seat'), ways.length))) }
}
const behindFn = (board: string): Fn => {
  const flip = (i: number) => bin('-', 0, at(ahead(board, p), i))
  return { id: `behind_${board}`, params: ['p'], body: list(flip(0), flip(1)) }
}

export function setForward(def: Def, board: string, seat: number, to: string): Def {
  const ways = forwards(def, board).map((w, i) => (i === seat ? to : w))
  const others = (def.functions ?? []).filter(f => f.id !== `ahead_${board}`)
  return { ...def, functions: [aheadFn(board, ways), ...others] }
}

/** Every rule function called anywhere but in the functions themselves. */
function called(v: unknown, found: Set<string>): Set<string> {
  if (typeof v !== 'object' || v === null) return found
  const node = v as { op?: string; fn?: string }
  if (node.op === 'call' && node.fn) found.add(node.fn)
  Object.values(v).forEach(x => called(x, found))
  return found
}

/** The definition with exactly the functions it needs, and each board's forward where it was set or is used. */
export function withHelpers(def: Def): Def {
  const { functions = [], ...rest } = def
  const used = called(rest, new Set())
  const made: Fn[] = []
  for (const board of boards(def)) {
    const back = used.has(`behind_${board.id}`)
    if (back || used.has(`ahead_${board.id}`) || functions.some(f => f.id === `ahead_${board.id}`)) made.push(aheadFn(board.id, forwards(def, board.id)))
    if (back) made.push(behindFn(board.id))
  }
  for (const [id, f] of Object.entries(HELPERS)) if (used.has(id)) made.push({ id, ...f })
  return same(made, functions) ? def : { ...def, functions: made }
}

export const HELPER_NAMES = Object.keys(HELPERS)

/** `every ⟨kind⟩ anywhere`. */
export const everyPiece = (kind: string): Expr => call('pieces', lit(kind))

// ── the shape of a pointed value: what it is, whatever its places are ─────

/** A property or owner read off a piece or space that is pointed to (not one that has a name of its own). */
export function pointed(e: Arg): { of: Expr; prop: string } | null {
  const off = readOff(e)
  return off && !pathOf(off.of) && !(fnOf(off.of) === 'spaceOf' && pathOf(args(off.of)[0]!)) ? off : null
}

/** The same value read off another piece or space. */
export const reread = (e: Expr, of: Expr): Expr => ((e as { op: string }).op === 'get' ? { ...(e as object), target: of } as Expr : call('owner', of))

/** Two choices of one dropdown are the same choice when their shapes are: the places inside are chosen beside it. */
export function shape(e: Arg): unknown {
  const off = pointed(e)
  if (off) return ['read', off.prop, pointedSet(off.of) ? setParts(pointedSet(off.of)!)!.kind : 'space']
  const set = pointedSet(e)
  if (set) return [fnOf(e), setParts(set)!.kind]
  return ['spaceBetween', 'spaceStep', 'spaceOf'].includes(fnOf(e)) && !(fnOf(e) === 'spaceOf' && pathOf(args(e)[0]!)) ? fnOf(e) : e
}

/** Choosing another value of the same pointed piece keeps where it is pointed to. */
export function keepPoint(old: Expr | undefined, next: Expr): Expr {
  const [was, now] = [old === undefined ? null : pointed(old), pointed(next)]
  const kind = (x: Expr) => (pointedSet(x) ? setParts(pointedSet(x)!)!.kind : 'space')
  return was && now && kind(was.of) === kind(now.of) ? reread(next, was.of) : next
}
