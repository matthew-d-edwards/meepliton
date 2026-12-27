// Directions, and spaces related to other spaces: each relation is a call of a rule function of the game's own, written
// here once and kept in the definition only while something calls it.
import { bin, call, get, isNode, lambda, list, lit, litOf, not, pathOf, ref, same, viaPartner, type Arg, type Expr } from './ast'
import { boards, hasForward, shapeOf, WAYS, type Shape } from './boards'
import type { Def } from './objects'

/** A direction is a value: the kind of the links that lead that way. */
export const wayName = (e: Expr, shape: Shape = 'square'): string | undefined => Object.keys(WAYS[shape]).find(n => WAYS[shape][n] === litOf(e))

/** How far one space is from another: along the sides of a grid, by the numbers on a map's links, else link by link. */
export const stepsFn = (shape: Shape): string => (shape === 'square' ? 'gridSteps' : shape === 'map' ? 'travel' : 'distance')
export const stepsFrom = (shape: Shape, a: Expr, b: Expr): Expr => call(stepsFn(shape), a, b)
export const isDistance = (e: Arg): boolean => isNode(e) && e.op === 'call' && ['gridSteps', 'travel', 'distance'].includes(e.fn)

/** A name of the ruleset's own, or where such a piece stands: said in one go, and always there. */
export const isNamed = (e: Expr): boolean => pathOf(e) !== null || viaPartner(e) || (isNode(e) && e.op === 'call' && e.fn === 'spaceOf' && pathOf(e.args[0]!) !== null)

// ── the rule functions, kept in the definition only while something calls them ─────

const [a, b, s, to, n, p, x, d, ways, clear] = ['a', 'b', 's', 'to', 'n', 'p', 'x', 'd', 'ways', 'clear'].map(ref) as [Expr, Expr, Expr, Expr, Expr, Expr, Expr, Expr, Expr, Expr]
const at = (e: Expr, i: Expr) => call('at', e, i)
const has = (e: Expr, v: Expr) => call('contains', e, v)
const any = (of: Expr, name: string, body: Expr) => call('any', of, lambda(name, body))
const both = bin('&&', bin('!=', a, null), bin('!=', b, null))
const either = (test: Expr, then: Expr, other: Expr): Expr => ({ op: 'cond', if: test, then, else: other })
const and = (...all: Expr[]) => all.reduce((x, y) => bin('&&', x, y))
const directions = call('directions', get(b, 'board'))
/** No space lies any of these ways from a: it is on that edge. */
const off = (ways: Expr) => call('all', ways, lambda('d', bin('==', call('go', a, d), null)))
/** The spaces in a straight line from b, one direction. */
const ray = (dir: Expr) => call('ray', b, dir)
const turned = (by: number) => call('turn', get(b, 'board'), to, by < 0 ? bin('-', 0, -by) : by)
const before = call('indexOf', ray(d), a)

/** The spaces passed going along the links from `s`, onwards (`to` is 'out') or back. */
const end = (first: boolean) => at(call('ends', ref('l')), either(bin('==', to, lit('out')), first ? 0 : 1, first ? 1 : 0))
const along = call('ray', s, lambda('x', call('first', call('map', call('filter', call('linksAt', x), lambda('l', bin('==', end(true), x))), lambda('l', end(false))))))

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
  onEdge: { params: ['a', 'ways'], body: either(bin('==', a, null), false, off(ways)) },
  // A corner is on the top or bottom edge and on the left or right one.
  isCorner: {
    params: ['a', 'top', 'bottom'],
    body: either(bin('==', a, null), false, and(bin('||', off(ref('top')), off(ref('bottom'))), bin('||', off(list(lit('w'))), off(list(lit('e')))))),
  },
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
  // Along the links as they were drawn, first space to second, stopping where the path does.
  spaceAlong: {
    params: ['s', 'to', 'n'],
    body: either(bin('==', s, null), null, either(bin('||', bin('<', n, 1), bin('==', call('count', along), 0)), s,
      at(along, either(bin('<', n, call('count', along)), bin('-', n, 1), bin('-', call('count', along), 1))))),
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
  return { id: `ahead_${board}`, params: ['p'], body: either(bin('==', p, null), null, at(list(...names.map(w => lit(WAYS[shape][w]!))), bin('%', get(p, 'seat'), names.length))) }
}
/** `of`: the board as it is named for the player asked about (their own, where each has one). */
const behindFn = (board: string, of: Expr): Fn => ({
  id: `behind_${board}`, params: ['p'],
  body: either(bin('==', p, null), null, call('turn', of, call(`ahead_${board}`, p), bin('/', call('count', call('directions', of)), 2))),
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
  // What the editor keeps for itself (lines still to finish) calls nothing yet.
  const used = called({ ...rest, builder: undefined }, new Set())
  const made: Fn[] = []
  for (const board of boards(def).filter(x => hasForward(shapeOf(x)))) {
    const back = used.has(`behind_${board.id}`)
    if (back || used.has(`ahead_${board.id}`) || functions.some(f => f.id === `ahead_${board.id}`)) made.push(aheadFn(board.id, shapeOf(board), forwards(def, board.id)))
    if (back) made.push(behindFn(board.id, board.scope === 'player' ? get(p, board.id) : ref(board.id)))
  }
  for (const [id, f] of Object.entries(HELPERS)) if (used.has(id)) made.push({ id, ...f })
  return same(made, functions) ? def : { ...def, functions: made }
}

export const HELPER_NAMES = Object.keys(HELPERS)
