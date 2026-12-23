// The named shapes the editor, the summaries and the menus share: one table of patterns, one reader and one writer for each.
// A pattern is a fixed shape made only of existing engine words (docs/ui-plans/value-builder-design.md section 0). `read` finds its
// blanks in a rule tree (ignoring ids and a lambda's parameter name) or says no; `write` builds the tree; `say` is the sentence, in order,
// with each blank in its place. The editor draws any row with `PatternSlot` (Formula.tsx); `words.ts` reads the same row, so they cannot disagree.
// Also here: the Move… presets (deal, draw, the top of a pile), which are steps rather than values.
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { AND_HOOK, Arg, bin, call, cmd, get, hasOneOf, isBin, isCall, isGet, isLambda, isLit, isObj, isRef, isSomething, keyOf, lambda, lit, readHasOneOf, ref } from './ast'
import { type Env, freshName } from './env'
import { itemsOf, pickClass } from './picks'
import type { SlotType } from './slotTypes'

/** The blanks of a pattern by name. A test blank would hold a lambda; none of today's rows has one. */
export type Blanks = Record<string, Arg>
export interface Blank {
  key: string
  /** value: a formula slot; list: a list slot; player: a player menu; board: a board menu; dir: the board's directions as chips; dirs: several of them, as ticks; test: a condition line. */
  as: 'value' | 'list' | 'player' | 'board' | 'dir' | 'dirs' | 'test'
  want?: SlotType
}
type Said = string | { blank: string; /** Text attached to the blank, as the possessive of a player. */ after?: string }
export interface Pattern {
  id: string
  /** What the pattern gives (typeOf). */
  gives: SlotType
  /** The sentence, in order: words and blanks. For a value pattern the first word is the kind menu's own words. */
  say: (b: Blanks) => Said[]
  blanks: Blank[]
  write: (b: Blanks, env: Env) => Expr
  read: (n: unknown) => Blanks | null
  start: (env: Env, cur: Expr) => Blanks
  /** A way to work something out, offered in slot menus. Tests have none: they come from the "Add condition" menu. */
  menu?: { words: string; wants: SlotType[]; core?: SlotType[] }
}

const isMe = (e: unknown): boolean => isRef(e, 'me')
const isNum = (e: unknown): e is number => typeof e === 'number'
const sameKey = (a: unknown, b: unknown): boolean => keyOf(a) === keyOf(b)
const KNOWN_DIRS = new Set(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw', 'next', 'prev'])
const isListNode = (n: unknown): n is { op: 'list'; items: Expr[] } => isObj(n) && (n as { op: string }).op === 'list' && Array.isArray((n as { items?: unknown }).items)
/** A node that can only be a list (a list written out, a few calls that give lists). */
const looksListy = (n: unknown): boolean => isListNode(n) || readPattern(n)?.pattern.gives.startsWith('list') === true || (isCall(n) && ['filter', 'map', 'take', 'drop', 'reverse', 'ray', 'linked', 'spaces', 'flatten', 'range', 'directions', 'sortBy', 'distinct'].includes(n.fn))
const lam = (a: Arg | undefined): a is Extract<Arg, { op: 'lambda' }> => a !== undefined && isLambda(a)

/** The directions a board's links lead, in the order a designer expects (grid: up, down, left, right, then the diagonals). */
export function directionsOfBoard(def: GameDefinition, id?: string): string[] {
  const boards = (def.boards ?? []).filter(b => id === undefined || b.id === id)
  const out: string[] = []
  for (const b of boards) {
    const g = b.generate
    const ds = b.directions ?? (g?.kind === 'grid' ? ['n', 's', 'w', 'e', ...(g.diagonals ? ['nw', 'ne', 'sw', 'se'] : [])] : g?.kind === 'hex' ? ['ne', 'e', 'se', 'sw', 'w', 'nw'] : g?.kind === 'track' ? ['next', 'prev'] : [])
    for (const d of ds) if (!out.includes(d)) out.push(d)
  }
  return out
}
const DIR_WORDS: Record<string, string> = { n: 'up', s: 'down', w: 'left', e: 'right', nw: 'up-left', ne: 'up-right', sw: 'down-left', se: 'down-right' }
/** A direction as the designer reads it: a grid's n s w e are up, down, left, right. */
export const directionWord = (d: string): string => DIR_WORDS[d] ?? d.replace(/[_-]+/g, ' ')

/** The words a pattern's kind menu shows once it is chosen: the sentence's first words, else the menu's own wording. */
export function leadWords(p: Pattern, blanks: Blanks): string {
  const first = p.say(blanks)[0]
  return typeof first === 'string' ? first : p.menu?.words.replace(/\u2026$/, '') ?? 'a list'
}

/** `map(dirs, d => take(ray(from, d), n))`: the first `n` spaces along each direction. */
const rays = (dirs: Expr, from: Expr, n: Expr, d: string): Expr => call('map', dirs, lambda(d, call('take', call('ray', from, ref(d)), n)))
function readRays(node: unknown): { dirs: Expr; from: Expr; n: Expr } | null {
  if (!isCall(node, 'map') || node.args.length !== 2 || !lam(node.args[1])) return null
  const t = node.args[1].body
  if (!isCall(t, 'take') || t.args.length !== 2 || !isCall(t.args[0], 'ray') || t.args[0].args.length !== 2 || !isRef(t.args[0].args[1], node.args[1].param)) return null
  return { dirs: node.args[0] as Expr, from: t.args[0].args[0] as Expr, n: t.args[1] as Expr }
}

/** A first space to start from: one the rule can name, else the first space of the first board. */
function someSpace(env: Env): Expr {
  const p = env.params.find(x => pickClass(x) === 'one' && !x.numeric && itemsOf(x.from, env.def) === 'space')
  if (p) return ref(p.name)
  if (env.placeVars?.[0]) return ref(env.placeVars[0])
  const b = (env.def.boards ?? [])[0]
  return b ? call('space', ref(b.id), 0, 0) : 0
}
const someBoard = (env: Env): Expr => ref((env.def.boards ?? [])[0]?.id ?? 'board')
const somePlayer = (env: Env): Expr => (env.playerVars[0] !== undefined && env.noMe ? ref(env.playerVars[0]) : ref(env.noMe ? 'current' : 'me'))

/** Set by objectMenu.ts (which imports this file): the first test a new "if" starts with. */
export const HOOKS: { defaultCondition?: (env: Env) => Expr } = {}

export const PATTERNS: Pattern[] = [
  // ── Tests ──────────────────────────────────────────────────────────────────
  {
    id: 'hasOneOf', gives: 'bool',
    say: b => [{ blank: 'space' }, 'has one of', ...(isMe(b.who) ? ['yours'] : [{ blank: 'who', after: '\u2019s' }])],
    blanks: [{ key: 'space', as: 'value', want: 'space' }, { key: 'who', as: 'player' }],
    write: b => hasOneOf(b.space as Expr, b.who as Expr),
    read: n => { const r = readHasOneOf(n); return r ? { space: r.space, who: r.who } : null },
    start: env => ({ space: someSpace(env), who: somePlayer(env) }),
  },
  {
    // `any(spaces(B), s => has one of P(s) && any(directions(B), d => count(take(ray(s, d), N - 1), x => has one of P(x)) == N - 1))`
    id: 'line', gives: 'bool',
    say: () => [{ blank: 'who' }, 'has', { blank: 'n' }, 'in a row on', { blank: 'board' }],
    blanks: [{ key: 'who', as: 'player' }, { key: 'n', as: 'value', want: 'number' }, { key: 'board', as: 'board' }],
    write: (b, env) => {
      const n = b.n as Expr
      const less: Expr = isNum(n) ? n - 1 : bin('-', n, 1)
      const s = freshName(env, 's'); const d = freshName(env, 'd'); const x = freshName(env, 'x')
      const mine = (v: string): Expr => hasOneOf(ref(v), b.who as Expr)
      const run = bin('==', call('count', call('take', call('ray', ref(s), ref(d)), less), lambda(x, mine(x))), less)
      return call('any', call('spaces', b.board as Expr), lambda(s, bin('&&', mine(s), call('any', call('directions', b.board as Expr), lambda(d, run)))))
    },
    read: node => {
      if (!isCall(node, 'any') || node.args.length !== 2 || !isCall(node.args[0], 'spaces') || node.args[0].args.length !== 1 || !lam(node.args[1])) return null
      const board = node.args[0].args[0] as Expr
      const ls = node.args[1]
      if (!isBin(ls.body, '&&')) return null
      const first = readHasOneOf(ls.body.left)
      if (!first || !isRef(first.space, ls.param)) return null
      const inner = ls.body.right
      if (!isCall(inner, 'any') || inner.args.length !== 2 || !isCall(inner.args[0], 'directions') || !sameKey(inner.args[0].args[0], board) || !lam(inner.args[1])) return null
      const ld = inner.args[1]
      if (!isBin(ld.body, '==') || !isCall(ld.body.left, 'count') || ld.body.left.args.length !== 2) return null
      const [takeCall, lx] = ld.body.left.args
      if (!isCall(takeCall, 'take') || takeCall.args.length !== 2 || !lam(lx)) return null
      const ray = takeCall.args[0]
      if (!isCall(ray, 'ray') || ray.args.length !== 2 || !isRef(ray.args[0], ls.param) || !isRef(ray.args[1], ld.param)) return null
      const less = takeCall.args[1] as Expr
      if (!sameKey(less, ld.body.right)) return null
      const each = readHasOneOf(lx.body)
      if (!each || !isRef(each.space, lx.param) || !sameKey(each.who, first.who)) return null
      const n = isNum(less) ? less + 1 : isBin(less, '-') && less.right === 1 ? less.left : null
      return n === null ? null : { who: first.who, n, board }
    },
    start: env => ({ who: somePlayer(env), n: 3, board: someBoard(env) }),
  },
  {
    // `any(players, p => <line>)`: the same test about whichever player, the way a game-end rule asks it.
    id: 'anyLine', gives: 'bool',
    say: () => ['someone gets', { blank: 'n' }, 'in a row on', { blank: 'board' }],
    blanks: [{ key: 'n', as: 'value', want: 'number' }, { key: 'board', as: 'board' }],
    write: (b, env) => { const p = freshName(env, 'p'); return call('any', ref('players'), lambda(p, LINE.write({ who: ref(p), n: b.n, board: b.board }, env))) },
    read: node => {
      if (!isCall(node, 'any') || node.args.length !== 2 || !isRef(node.args[0], 'players') || !lam(node.args[1])) return null
      const r = LINE.read(node.args[1].body)
      return r && isRef(r.who, node.args[1].param) ? { n: r.n, board: r.board } : null
    },
    start: env => ({ n: 3, board: someBoard(env) }),
  },
  {
    // `filter(players, p => <line>)`: the winners of an "In a line" ending. It has no blanks of its own: the rule's condition holds the number and the board
    // (endRules.syncLineRule keeps the two the same), so the sentence just says "whoever has the line".
    id: 'lineWinners', gives: 'list:player',
    say: () => ['whoever has the line'],
    blanks: [],
    write: (b, env) => { const p = freshName(env, 'p'); return call('filter', ref('players'), lambda(p, LINE.write({ who: ref(p), n: b.n, board: b.board }, env))) },
    read: node => {
      if (!isCall(node, 'filter') || node.args.length !== 2 || !isRef(node.args[0], 'players') || !lam(node.args[1])) return null
      const r = LINE.read(node.args[1].body)
      return r && isRef(r.who, node.args[1].param) ? { n: r.n, board: r.board } : null
    },
    start: env => ({ n: 3, board: someBoard(env) }),
  },
  {
    id: 'full', gives: 'bool',
    say: () => [{ blank: 'board' }, 'is full'],
    blanks: [{ key: 'board', as: 'board' }],
    write: (b, env) => { const s = freshName(env, 's'); return call('all', call('spaces', b.board as Expr), lambda(s, isSomething(ref(s)))) },
    read: node => {
      if (!isCall(node, 'all') || node.args.length !== 2 || !isCall(node.args[0], 'spaces') || node.args[0].args.length !== 1 || !lam(node.args[1])) return null
      const l = node.args[1]
      return isBin(l.body, '>') && isCall(l.body.left, 'count') && l.body.left.args.length === 1 && isRef(l.body.left.args[0], l.param) && l.body.right === 0 ? { board: node.args[0].args[0] } : null
    },
    start: env => ({ board: someBoard(env) }),
  },
  // ── Values ─────────────────────────────────────────────────────────────────
  {
    id: 'go', gives: 'space',
    say: () => ['the space reached from', { blank: 'from' }, 'going', { blank: 'dir' }],
    blanks: [{ key: 'from', as: 'value', want: 'space' }, { key: 'dir', as: 'dir' }],
    write: b => call('go', b.from as Expr, b.dir as Expr),
    read: n => (isCall(n, 'go') && n.args.length === 2 && !lam(n.args[0]) && !lam(n.args[1]) ? { from: n.args[0], dir: n.args[1] } : null),
    start: env => ({ from: someSpace(env), dir: lit(directionsOfBoard(env.def)[0] ?? 'n') }),
    menu: { words: 'the space reached from\u2026', wants: ['space', 'any'], core: ['space'] },
  },
  {
    id: 'ray', gives: 'list:space',
    // A direction is "going down"; a list of directions the game works out is "in each of" them.
    say: b => ['the spaces in a line from', { blank: 'from' }, isCall(b.dir) ? 'in each of' : 'going', { blank: 'dir' }],
    blanks: [{ key: 'from', as: 'value', want: 'space' }, { key: 'dir', as: 'dir' }],
    write: b => call('ray', b.from as Expr, b.dir as Expr),
    read: n => (isCall(n, 'ray') && n.args.length === 2 && !lam(n.args[0]) && !lam(n.args[1]) ? { from: n.args[0], dir: n.args[1] } : null),
    start: env => ({ from: someSpace(env), dir: lit(directionsOfBoard(env.def).includes('s') ? 's' : directionsOfBoard(env.def)[0] ?? 's') }),
    menu: { words: 'the spaces in a line from\u2026', wants: ['list', 'list:space', 'any'], core: ['list', 'list:space'] },
  },
  {
    // `filter(flatten(spaces(B)), p => p.owner == P)`: the pieces a player has on a board.
    id: 'piecesOn', gives: 'list:piece',
    // Your own are "your pieces on Board"; another player's are chosen as a player's, "Their pieces on Board".
    say: b => (isMe(b.who) ? ['your pieces on', { blank: 'board' }] : [{ blank: 'who', after: '\u2019s' }, 'pieces on', { blank: 'board' }]),
    blanks: [{ key: 'who', as: 'player' }, { key: 'board', as: 'board' }],
    write: (b, env) => { const p = freshName(env, 'p'); return call('filter', call('flatten', call('spaces', b.board as Expr)), lambda(p, bin('==', get(ref(p), 'owner'), b.who as Expr))) },
    read: n => {
      if (!isCall(n, 'filter') || n.args.length !== 2 || !isCall(n.args[0], 'flatten') || !isCall(n.args[0].args[0], 'spaces') || !lam(n.args[1])) return null
      const l = n.args[1]
      if (!isBin(l.body, '==') || !isGet(l.body.left) || l.body.left.prop !== 'owner' || !isRef(l.body.left.target, l.param)) return null
      return { who: l.body.right as Arg, board: n.args[0].args[0].args[0] }
    },
    start: env => ({ who: somePlayer(env), board: someBoard(env) }),
    menu: { words: 'the pieces of a player on a board\u2026', wants: ['list', 'list:piece', 'any'], core: ['list', 'list:piece'] },
  },

  {
    // `sum(map(piecesOn(P, B), p => spaceOf(p).index + 1))`: the number of the space a player's piece is on (1 for the first), 0 with none on the board.
    id: 'whereYouAre', gives: 'number',
    say: b => [isMe(b.who) ? 'the space your piece is on in' : 'the space their piece is on in', { blank: 'board' }],
    blanks: [{ key: 'who', as: 'player' }, { key: 'board', as: 'board' }],
    write: (b, env) => { const p = freshName(env, 'p'); return call('sum', call('map', writePattern('piecesOn', b, env), lambda(p, bin('+', get(call('spaceOf', ref(p)), 'index'), 1)))) },
    read: n => {
      if (!isCall(n, 'sum') || n.args.length !== 1 || !isCall(n.args[0], 'map') || n.args[0].args.length !== 2 || !lam(n.args[0].args[1])) return null
      const l = n.args[0].args[1]
      if (!isBin(l.body, '+') || l.body.right !== 1 || !isGet(l.body.left) || l.body.left.prop !== 'index' || !isCall(l.body.left.target, 'spaceOf') || !isRef(l.body.left.target.args[0], l.param)) return null
      const on = PATTERN_BY_ID.get('piecesOn')?.read(n.args[0].args[0])
      return on ? { who: on.who, board: on.board } : null
    },
    start: env => ({ who: somePlayer(env), board: someBoard(env) }),
  },
  {
    // `count(spaces(B)) - (the space your piece is on)`: how many spaces are left to the end of a track.
    id: 'spacesLeft', gives: 'number',
    say: b => ['the spaces left to the end of', { blank: 'board' }, ...(isMe(b.who) ? [] : ['for', { blank: 'who' }])],
    blanks: [{ key: 'board', as: 'board' }, { key: 'who', as: 'player' }],
    write: (b, env) => bin('-', call('count', call('spaces', b.board as Expr)), writePattern('whereYouAre', b, env)),
    read: n => {
      if (!isBin(n, '-') || !isCall(n.left, 'count') || !isCall(n.left.args[0], 'spaces')) return null
      const w = PATTERN_BY_ID.get('whereYouAre')?.read(n.right)
      return w && sameKey(w.board, n.left.args[0].args[0]) ? { board: w.board, who: w.who } : null
    },
    start: env => ({ who: somePlayer(env), board: someBoard(env) }),
  },
  {
    // `["nw", "ne"]`: some of the board's directions, ticked on chips.
    id: 'theseDirs', gives: 'list',
    say: () => ['these directions:', { blank: 'dirs' }],
    blanks: [{ key: 'dirs', as: 'dirs' }],
    write: b => b.dirs as Expr,
    read: n => (isListNode(n) && n.items.length > 0 && n.items.every(i => isLit(i) && KNOWN_DIRS.has(i.value)) ? { dirs: n as Expr } : null),
    start: env => ({ dirs: { op: 'list', items: (directionsOfBoard(env.def).filter(d => d.length === 2).slice(0, 2).length === 2 ? directionsOfBoard(env.def).filter(d => d.length === 2).slice(0, 2) : directionsOfBoard(env.def).slice(0, 2)).map(lit) } as Expr }),
    menu: { words: 'these directions\u2026', wants: ['list', 'list:piece', 'list:space', 'list:player', 'any'], core: ['list'] },
  },
  {
    // `map(filter(map(D, d => take(ray(S, d), N)), r => count(r) == N), r => last(r))`: the space N steps along each of the directions, where there is one.
    id: 'spacesFrom', gives: 'list:space',
    say: b => ['the spaces', { blank: 'n' }, b.n === 1 ? 'step away, going' : 'steps away, going', { blank: 'dirs' }, 'from', { blank: 'from' }],
    blanks: [{ key: 'n', as: 'value', want: 'number' }, { key: 'from', as: 'value', want: 'space' }, { key: 'dirs', as: 'list' }],
    write: (b, env) => {
      const r = freshName(env, 'r')
      const along = rays(b.dirs as Expr, b.from as Expr, b.n as Expr, freshName(env, 'd'))
      return call('map', call('filter', along, lambda(r, bin('==', call('count', ref(r)), b.n as Expr))), lambda(r, call('last', ref(r))))
    },
    read: node => {
      if (!isCall(node, 'map') || node.args.length !== 2 || !lam(node.args[1]) || !isCall(node.args[1].body, 'last')) return null
      const f = node.args[0]
      if (!isCall(f, 'filter') || f.args.length !== 2 || !lam(f.args[1])) return null
      const along = readRays(f.args[0])
      if (!along) return null
      const test = f.args[1].body
      if (!isBin(test, '==') || !isCall(test.left, 'count') || !isRef(test.left.args[0], f.args[1].param) || !sameKey(test.right, along.n)) return null
      return { n: along.n, from: along.from, dirs: along.dirs }
    },
    start: env => ({ n: 1, from: someSpace(env), dirs: { op: 'list', items: directionsOfBoard(env.def).slice(0, 4).map(lit) } as Expr }),
    menu: { words: 'the spaces some steps away\u2026', wants: ['list', 'list:piece', 'list:space', 'any'], core: ['list', 'list:space'] },
  },
  {
    // The piece in the middle of two spaces in a line, two steps apart: on the first space of the ray from one that ends on the other.
    id: 'between', gives: 'piece',
    say: () => ['the piece between', { blank: 'from' }, 'and', { blank: 'to' }],
    blanks: [{ key: 'from', as: 'value', want: 'space' }, { key: 'to', as: 'value', want: 'space' }],
    write: (b, env) => {
      const r = freshName(env, 'r')
      const hit = call('filter', rays(call('directions', get(b.from as Expr, 'board')), b.from as Expr, 2, freshName(env, 'd')), lambda(r, bin('&&', bin('==', call('count', ref(r)), 2), bin('==', call('last', ref(r)), b.to as Expr))))
      return call('last', call('first', call('first', hit)))
    },
    read: node => {
      if (!isCall(node, 'last') || node.args.length !== 1 || !isCall(node.args[0], 'first') || node.args[0].args.length !== 1 || !isCall(node.args[0].args[0], 'first') || node.args[0].args[0].args.length !== 1) return null
      const hit = node.args[0].args[0].args[0]
      if (!isCall(hit, 'filter') || hit.args.length !== 2 || !lam(hit.args[1])) return null
      const along = readRays(hit.args[0])
      if (!along || along.n !== 2 || !isCall(along.dirs, 'directions')) return null
      const test = hit.args[1].body
      if (!isBin(test, '&&') || !isBin(test.right, '==') || !isCall(test.right.left, 'last')) return null
      return { from: along.from, to: test.right.right }
    },
    start: env => ({ from: someSpace(env), to: someSpace(env) }),
    menu: { words: 'the piece between two spaces\u2026', wants: ['piece', 'any'], core: ['piece'] },
  },
  {
    // A piece of somebody else lies on the space between two spaces in a line: `between(A, B) != null && between(A, B).owner != who`.
    id: 'foeBetween', gives: 'bool',
    say: () => ['a piece not belonging to', { blank: 'who' }, 'lies between', { blank: 'from' }, 'and', { blank: 'to' }],
    blanks: [{ key: 'who', as: 'player' }, { key: 'from', as: 'value', want: 'space' }, { key: 'to', as: 'value', want: 'space' }],
    write: (b, env) => {
      const mid = (PATTERN_BY_ID.get('between') as Pattern).write({ from: b.from, to: b.to }, env)
      return bin('&&', bin('!=', mid, null), bin('!=', get(mid, 'owner'), b.who as Expr))
    },
    read: n => {
      if (!isBin(n, '&&') || !isBin(n.left, '!=') || n.left.right !== null || !isBin(n.right, '!=') || !isGet(n.right.left) || n.right.left.prop !== 'owner') return null
      const mid = readPattern(n.left.left)
      if (!mid || mid.pattern.id !== 'between' || keyOf(n.left.left) !== keyOf(n.right.left.target)) return null
      return { who: n.right.right, from: mid.blanks.from, to: mid.blanks.to }
    },
    start: env => { const pv = env.pieceVars[0]; return { who: pv !== undefined && env.selfCalc !== undefined ? get(ref(pv), 'owner') : somePlayer(env), from: pv !== undefined && env.selfCalc !== undefined ? call('spaceOf', ref(pv)) : someSpace(env), to: someSpace(env) } },
  },
  {
    // The row of the space a piece is on, counted from the top of the board from 1: `spaceOf(piece).row == 0` is row 1.
    id: 'onRow', gives: 'bool',
    say: () => [{ blank: 'piece' }, 'is on row', { blank: 'row' }],
    blanks: [{ key: 'piece', as: 'value', want: 'piece' }, { key: 'row', as: 'value', want: 'number' }],
    write: b => bin('==', get(call('spaceOf', b.piece as Expr), 'row'), isNum(b.row) ? b.row - 1 : bin('-', b.row as Expr, 1)),
    read: n => {
      if (!isBin(n, '==') || !isGet(n.left) || n.left.prop !== 'row' || !isCall(n.left.target, 'spaceOf') || n.left.target.args.length !== 1) return null
      const row = isNum(n.right) ? n.right + 1 : isBin(n.right, '-') && n.right.right === 1 ? n.right.left : null
      return row === null ? null : { piece: n.left.target.args[0] as Expr, row }
    },
    start: env => ({ piece: ref(env.pieceVars[env.pieceVars.length - 1] ?? 'piece'), row: 1 }),
  },
  {
    // `cond(T, A, B)` for lists: one list when something is so, another when it is not.
    id: 'listIf', gives: 'list',
    say: () => ['if', { blank: 'test' }, 'then', { blank: 'yes' }, 'otherwise', { blank: 'no' }],
    blanks: [{ key: 'test', as: 'test' }, { key: 'yes', as: 'list' }, { key: 'no', as: 'list' }],
    write: b => ({ op: 'cond', if: b.test as Expr, then: b.yes as Expr, else: b.no as Expr }),
    read: n => {
      if (!isObj(n) || n.op !== 'cond') return null
      const c = n as unknown as { if: Expr; then: Expr; else: Expr }
      return looksListy(c.then) && looksListy(c.else) ? { test: c.if, yes: c.then, no: c.else } : null
    },
    start: env => ({ test: HOOKS.defaultCondition ? HOOKS.defaultCondition(env) : bin('==', 1, 1), yes: { op: 'list', items: directionsOfBoard(env.def).slice(0, 2).map(lit) } as Expr, no: { op: 'list', items: directionsOfBoard(env.def).slice(0, 2).map(lit) } as Expr }),
    menu: { words: 'depends on something\u2026', wants: ['list', 'list:space', 'list:piece', 'list:player', 'any'], core: ['list'] },
  },
  {
    id: 'directions', gives: 'list',
    say: () => ['every direction of', { blank: 'board' }],
    blanks: [{ key: 'board', as: 'board' }],
    write: b => call('directions', b.board as Expr),
    read: n => (isCall(n, 'directions') && n.args.length === 1 && !lam(n.args[0]) ? { board: n.args[0] } : null),
    start: env => ({ board: someBoard(env) }),
    menu: { words: 'every direction of\u2026', wants: ['list', 'any'] },
  },
]
const LINE = PATTERNS.find(p => p.id === 'line') as Pattern
export const PATTERN_BY_ID = new Map(PATTERNS.map(p => [p.id, p]))

/** The row that reads this node, with its blanks; the first match wins. */
let readingWhole = false
AND_HOOK.whole = e => { if (readingWhole) return false; readingWhole = true; try { return readPattern(e)?.pattern.gives === 'bool' } finally { readingWhole = false } }
export function readPattern(n: unknown): { pattern: Pattern; blanks: Blanks } | null {
  if (typeof n !== 'object' || n === null) return null
  for (const p of PATTERNS) { const blanks = p.read(n); if (blanks) return { pattern: p, blanks } }
  return null
}
export const writePattern = (id: string, blanks: Blanks, env: Env): Expr => (PATTERN_BY_ID.get(id) as Pattern).write(blanks, env)
/** The node a row starts as when it is chosen from a menu. */
export const startPattern = (id: string, env: Env, cur: Expr): Expr => { const p = PATTERN_BY_ID.get(id) as Pattern; return p.write(p.start(env, cur), env) }

// ── The Move… presets ───────────────────────────────────────────────────────

/** Move the top `n` of a pile (its last ones) to a place: `move(take(reverse(from), n), to)`. */
export const dealFromTop = (from: Expr, to: Expr, n: Expr): Stmt => cmd('move', call('take', call('reverse', from), n), to)
/** The pile and the count of `move(take(reverse(pile), n), ...)`, the top `n` of a pile. */
export function readTop(n: unknown): { from: Expr; n: Expr } | null {
  if (!isCall(n, 'take') || n.args.length !== 2 || !isCall(n.args[0], 'reverse') || n.args[0].args.length !== 1) return null
  return { from: n.args[0].args[0] as Expr, n: n.args[1] as Expr }
}

/** A deal: the top `n` of a pile to a place, `hand` being the place (to each player's own copy of it, or `shared`, the one place), face `down` or up. */
export interface Deal { v: string; pile: Expr; hand: string; n: Expr; shared?: boolean; down?: boolean }
export interface Draw { who: Expr; hand: string; pile: Expr; n: Expr }

const playerZone = (def: GameDefinition, id: string): boolean => def.zones.some(z => z.id === id && z.scope === 'player')

const isWord = (e: unknown, w: string): boolean => e === w || (isLit(e) && e.value === w)
/** Moving what is dealt one piece at a time and hiding each: how a card goes down. */
const faceDownMove = (pile: Expr, n: Expr, to: Expr): Stmt => ({ op: 'foreach', var: 'c', in: call('take', call('reverse', pile), n), do: [cmd('move', ref('c'), to), cmd('reveal', ref('c'), lit('nobody'))] })

/**
 * "Deal n from a pile to a place": the top n of a pile moved to each player's own place (a loop over the players) or to one shared place,
 * face up (a plain move) or face down (each piece moved and then hidden from everyone).
 */
export function readDealTo(s: Stmt, def: GameDefinition, /** Read among the start steps, where moving a pile's top to a shared place is a deal too: its verb never changes with its selects. */ atStart = false): Deal | null {
  const one = (m: Stmt, who: string | null): Deal | null => {
    let down = false
    let top: { from: Expr; n: Expr } | null = null
    let to: Expr | undefined
    if (m.op === 'do' && m.fn === 'move' && m.args.length === 2) { top = readTop(m.args[0]); to = m.args[1] }
    else if (m.op === 'foreach' && m.var === 'c' && isCall(m.in, 'take') && m.do.length === 2) {
      const [mv, rv] = m.do
      top = readTop(m.in)
      if (mv.op === 'do' && mv.fn === 'move' && mv.args.length === 2 && isRef(mv.args[0], 'c') && rv.op === 'do' && rv.fn === 'reveal' && rv.args.length === 2 && isRef(rv.args[0], 'c') && isWord(rv.args[1], 'nobody')) { to = mv.args[1]; down = true }
    }
    if (!top || !to) return null
    // In a rule, a plain move to one place stays a plain move; turned face down (or among the start steps) it is a deal.
    if (who === null && !down && !atStart) return null
    if (who === null) return isRef(to) && def.zones.some(z => z.id === (to as { name: string }).name) ? { v: 'p', pile: top.from, hand: (to as { name: string }).name, n: top.n, shared: true, ...(down ? { down } : {}) } : null
    if (!isGet(to) || !isRef(to.target, who) || !playerZone(def, to.prop)) return null
    if (keyOf([top.from, top.n]).includes(`"name":${JSON.stringify(who)}`)) return null
    return { v: who, pile: top.from, hand: to.prop, n: top.n, ...(down ? { down } : {}) }
  }
  if (s.op === 'foreach' && isRef(s.in, 'players') && s.do.length === 1) return one(s.do[0], s.var)
  return one(s, null)
}
/** A deal to each player's own place, face up: what the set-up of a game with hands is made of. */
export const readDeal = (s: Stmt, def: GameDefinition): Deal | null => { const d = s.op === 'foreach' ? readDealTo(s, def) : null; return d && !d.shared && !d.down ? d : null }
/** How many a new "Deal" deals: the number last typed in one, else 1 (never a number nobody chose). */
let lastDealN = 1
export const nextDealN = (): number => lastDealN
export function writeDeal(d: Deal): Stmt {
  if (typeof d.n === 'number' && d.n >= 1) lastDealN = d.n
  const target = d.shared ? ref(d.hand) : get(ref(d.v), d.hand)
  const move = d.down ? faceDownMove(d.pile, d.n, target) : dealFromTop(d.pile, target, d.n)
  return d.shared ? move : { op: 'foreach', var: d.v, in: ref('players'), do: [move] }
}

/** "Set up Board as painted": a loop over spaces written out as text, whose one step puts something on `space(board, item)`. What the Board painter writes. */
export function readPainted(s: Stmt): { board: Expr; spaces: number; from: Expr } | null {
  if (s.op !== 'foreach' || !isListNode(s.in) || s.in.items.length === 0 || !s.in.items.every(i => isLit(i) && typeof i.value === 'string') || s.do.length !== 1) return null
  const m = s.do[0]
  const to = m.op === 'do' && m.fn === 'move' && m.args.length === 2 ? m.args[1] : null
  return isCall(to) && to.fn === 'space' && to.args.length === 2 && isRef(to.args[1], s.var) ? { board: to.args[0] as Expr, spaces: s.in.items.length, from: (m as Extract<Stmt, { op: 'do' }>).args[0] as Expr } : null
}

/** "Each player gets n pieces on a board": `foreach who in players` around a painted step that takes each player's own pieces. */
export function readEachPainted(s: Stmt): { board: Expr; spaces: string[]; hand: string; /** All of them go, not one for each space. */ all: boolean } | null {
  if (s.op !== 'foreach' || !isRef(s.in, 'players') || s.do.length !== 1) return null
  const inner = s.do[0]
  const p = readPainted(inner)
  if (!p || inner.op !== 'foreach') return null
  const from = p.from
  const all = !isCall(from, 'last')
  const own = isCall(from, 'last') ? from.args[0] : from
  if (!isGet(own) || !isRef(own.target, s.var)) return null
  return { board: p.board, spaces: (inner.in as { items: { value: string }[] }).items.map(i => i.value), hand: own.prop, all }
}

const isWho = (e: unknown): boolean => isRef(e, 'me') || isRef(e, 'current') || ((isCall(e, 'next') || isCall(e, 'prev')) && e.args.length === 1 && isRef(e.args[0], 'me'))

/** "You draw n from a pile": the top n of a pile moved to a player's own place. */
export function readDraw(args: Expr[], def: GameDefinition): Draw | null {
  if (args.length !== 2) return null
  const top = readTop(args[0])
  const to = args[1]
  if (!top || !isGet(to) || !isWho(to.target) || !playerZone(def, to.prop)) return null
  return { who: to.target, hand: to.prop, pile: top.from, n: top.n }
}
export const writeDraw = (d: Draw): Stmt => dealFromTop(d.pile, get(d.who, d.hand), d.n)

/** "Move a piece n spaces along a track, stopping at the end": `move(p, space(B, str(min(spaceOf(p).index + n, count(spaces(B)) - 1))))`. */
export interface Track { piece: Expr; n: Expr; board: Expr }
export const writeTrack = (t: Track): Stmt => cmd('move', t.piece, call('space', t.board, call('str', call('min', bin('+', get(call('spaceOf', t.piece), 'index'), t.n), bin('-', call('count', call('spaces', t.board)), 1)))))

/** Reads `move(p, space(B, str(min(spaceOf(p).index + n, count(spaces(B)) - 1))))` back into its blanks, or null. */
export function readTrack(args: unknown[]): Track | null {
  if (args.length !== 2) return null
  const piece = args[0] as Expr
  const to = args[1]
  if (!isCall(to, 'space') || to.args.length !== 2) return null
  const board = to.args[0] as Expr
  const idx = to.args[1]
  if (!isCall(idx, 'str') || idx.args.length !== 1) return null
  const m = idx.args[0]
  if (!isCall(m, 'min') || m.args.length !== 2) return null
  const sum = m.args[0]
  if (!isBin(sum, '+') || keyOf(sum.left) !== keyOf(get(call('spaceOf', piece), 'index'))) return null
  const last = m.args[1]
  if (!isBin(last, '-') || last.right !== 1 || !isCall(last.left, 'count') || keyOf(last.left.args[0]) !== keyOf(call('spaces', board))) return null
  return { piece, n: sum.right as Expr, board }
}

/** `foreach c in place { reveal(c, "place") }`: every piece of a place turned face up (as its place shows it). */
export function readFaceUp(s: Stmt): Expr | null {
  const r = s.op === 'foreach' && s.do.length === 1 ? s.do[0] : null
  return s.op === 'foreach' && r && r.op === 'do' && r.fn === 'reveal' && r.args.length === 2 && isRef(r.args[0], s.var) && isWord(r.args[1], 'place') ? s.in : null
}
export const faceUpStep = (place: Expr): Stmt => ({ op: 'foreach', var: 'c', in: place, do: [cmd('reveal', ref('c'), lit('place'))] })
