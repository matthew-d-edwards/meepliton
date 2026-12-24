// Pieces you can point to, and spaces related to other spaces. A pointed piece is a built-in read of a set (the top, the
// bottom, the most of a property); a related space is a call of a rule function of the game's own, written here once.
import { bin, call, get, isNode, lambda, list, lit, litOf, not, path, pathOf, ref, same, type Arg, type Expr } from './ast'
import { boards, hasForward, shapeOf, WAYS, type Shape } from './boards'
import { isFull } from './lines'
import { setParts } from './events'
import type { Def } from './objects'

// ── directions ───────────────────────────────────────────────────────────

/** A direction is a value: the kind of the links that lead that way. */
export const way = (kind: string): Expr => lit(kind)
export const wayName = (e: Expr, shape: Shape = 'square'): string | undefined => Object.keys(WAYS[shape]).find(n => WAYS[shape][n] === litOf(e))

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
/** How far one space is from another: along the sides of a grid, by the numbers on a map's links, else link by link. */
export const stepsFrom = (shape: Shape, a: Expr, b: Expr): Expr => call(shape === 'square' ? 'gridSteps' : shape === 'map' ? 'travel' : 'distance', a, b)
export const isDistance = (e: Arg): boolean => ['gridSteps', 'travel', 'distance'].includes(fnOf(e))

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
    case 'spaceStep': return args(e).length === 3 && isPlace(a!) && ((wayName(b!) !== undefined || wayName(b!, 'hex') !== undefined || wayName(b!, 'ring') !== undefined) || relativeWay(b!) !== null) && isFull(c!)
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

const [a, b, s, to, n, p, x, d, ways, clear] = ['a', 'b', 's', 'to', 'n', 'p', 'x', 'd', 'ways', 'clear'].map(ref) as [Expr, Expr, Expr, Expr, Expr, Expr, Expr, Expr, Expr, Expr]
const at = (e: Expr, i: Expr) => call('at', e, i)
const has = (e: Expr, v: Expr) => call('contains', e, v)
const any = (of: Expr, name: string, body: Expr) => call('any', of, lambda(name, body))
const both = bin('&&', bin('!=', a, null), bin('!=', b, null))
const either = (test: Expr, then: Expr, other: Expr): Expr => ({ op: 'cond', if: test, then, else: other })
const and = (...all: Expr[]) => all.reduce((x, y) => bin('&&', x, y))
const directions = call('directions', get(b, 'board'))
/** The spaces in a straight line from b, one direction. */
const ray = (dir: Expr) => call('ray', b, dir)
const turned = (by: number) => call('turn', get(b, 'board'), to, by < 0 ? bin('-', 0, -by) : by)
const before = call('indexOf', ray(d), a)

const HELPERS: Record<string, { params: string[]; body: Expr }> = {
  isNext: { params: ['a', 'b'], body: either(both, has(call('linked', b), a), false) },
  // In a line from b: one of these ways, exactly n along (0: any distance), with nothing on the way when `clear`.
  isLine: {
    params: ['a', 'b', 'ways', 'n', 'clear'],
    body: either(both, any(ways, 'd', and(has(ray(d), a), bin('||', bin('==', n, 0), bin('==', before, bin('-', n, 1))),
      bin('||', not(clear), call('all', call('take', ray(d), before), lambda('s', bin('==', call('count', s), 0)))))), false),
  },
  // Ahead: on the line forward, or on the lines a turn to either side of it.
  isAhead: {
    params: ['a', 'b', 'to'],
    body: either(both, bin('||', has(ray(to), a), and(bin('>', call('count', directions), 2),
      bin('||', has(ray(turned(-1)), a), has(ray(turned(1)), a)))), false),
  },
  onEdge: { params: ['a', 'ways'], body: either(bin('==', a, null), false, call('all', ways, lambda('d', bin('==', call('go', a, d), null)))) },
  // The space in the middle of two that are two apart in a line.
  spaceBetween: {
    params: ['a', 'b'],
    body: either(both, call('first', call('map', call('filter', call('directions', get(a, 'board')),
      lambda('d', and(bin('>', call('count', call('ray', a, d)), 1), bin('==', at(call('ray', a, d), 1), b)))), lambda('d', at(call('ray', a, d), 0)))), null),
  },
  spaceStep: {
    params: ['s', 'to', 'n'],
    body: either(bin('==', s, null), null, either(bin('==', n, 0), s,
      either(bin('&&', bin('>', n, 0), bin('>=', call('count', call('ray', s, to)), n)), at(call('ray', s, to), bin('-', n, 1)), null))),
  },
  // A link with no cost is closed, so only the sides are walked.
  gridSteps: {
    params: ['a', 'b'],
    body: call('distance', a, b, lambda('x', either(has(list(lit('n'), lit('e'), lit('s'), lit('w')), get(x, 'kind')), 1, null))),
  },
  travel: { params: ['a', 'b'], body: call('distance', a, b, lambda('x', get(x, 'cost'))) },
}

// ── which way is forward ─────────────────────────────────────────────────

type Fn = NonNullable<Def['functions']>[number]

/** The way each seat calls forward on a board: up and down in turn (on a hex board, up and right, then down and left) until the designer says. */
export function forwards(def: Def, board: string): string[] {
  const body = def.functions?.find(f => f.id === `ahead_${board}`)?.body as unknown
  const seats = isNode(body) && body.op === 'cond' && isNode(body.else) && body.else.op === 'call' ? body.else.args[0] : undefined
  const shape = shapeOf(boards(def).find(x => x.id === board))
  const had = seats !== undefined && isNode(seats) && seats.op === 'list' ? seats.items.map(x => wayName(x, shape)) : []
  const usual = shape === 'hex' ? ['up and right', 'down and left'] : ['up', 'down']
  return Array.from({ length: Math.max(2, def.meta.maxPlayers, had.length) }, (_, i) => had[i] ?? usual[i % 2]!)
}

function aheadFn(board: string, shape: Shape, names: string[]): Fn {
  return { id: `ahead_${board}`, params: ['p'], body: either(bin('==', p, null), null, at(list(...names.map(w => way(WAYS[shape][w]!))), bin('%', get(p, 'seat'), names.length))) }
}
const behindFn = (board: string): Fn => ({
  id: `behind_${board}`, params: ['p'],
  body: either(bin('==', p, null), null, call('turn', ref(board), ahead(board, p), bin('/', call('count', call('directions', ref(board))), 2))),
})

export function setForward(def: Def, board: string, seat: number, to: string): Def {
  const ways = forwards(def, board).map((w, i) => (i === seat ? to : w))
  const others = (def.functions ?? []).filter(f => f.id !== `ahead_${board}`)
  return { ...def, functions: [aheadFn(board, shapeOf(boards(def).find(x => x.id === board)), ways), ...others] }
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
  for (const board of boards(def).filter(x => hasForward(shapeOf(x)))) {
    const back = used.has(`behind_${board.id}`)
    if (back || used.has(`ahead_${board.id}`) || functions.some(f => f.id === `ahead_${board.id}`)) made.push(aheadFn(board.id, shapeOf(board), forwards(def, board.id)))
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
