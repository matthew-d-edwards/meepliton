// The one table of value forms. A form is a way to say a value that has no name of its own: "the top Card in Draw pile",
// "the number of Gems on Field", "the next player after me". What a dropdown offers, the sentence, reading a stored rule and
// whether it is finished all come from a form's row; its slots take any value of their kind, so forms nest.
import { bin, call, get, HOLE, isHole, isNode, lambda, lambdaBody, lit, litOf, path, pathOf, ref, same, type Arg, type Expr } from './ast'
import { boardOfSet, isAlong, isLinks, straightLink } from './boards'
import { anyonesOf, kindIn, setParts } from './events'
import { isNamed } from './point'

export type Args = Record<string, Expr>
/** What a slot takes: a value of a type, a set, a way to go, a property of a set's members, or the test each must pass. */
export type Takes = 'number' | 'text' | 'yesno' | 'list' | 'player' | 'piece' | 'place' | 'set' | 'way' | 'prop' | 'cond' | 'any'
export interface SlotSpec { name: string; takes: Takes; label: string }

export interface Form {
  id: string
  gives: Exclude<Takes, 'prop' | 'cond'>
  /** Its choice in a dropdown ('' when it is offered some other way) and the heading it is under. */
  menu: string
  group: string
  slots: SlotSpec[]
  /** `[…]` is the part it is chosen by, which may hold one slot said with it; `{name}` is a slot. */
  words: string
  write(a: Args): Expr
  read(e: Expr): Args | null
}

const x = (body: Expr): Arg => lambda('x', body)
const players = ref('players')
const args = (e: Arg, name: string, n: number): Expr[] | null => (isNode(e) && e.op === 'call' && e.fn === name && e.args.length === n ? (e.args as Expr[]) : null)
/** `x => x.prop` for a property chosen, or not yet. */
const each = (prop: Expr, of = 'x'): Expr => (isHole(prop) ? HOLE : path(of, String(litOf(prop))))
const propIn = (l: Arg | undefined, of = 'x'): Expr | null => {
  const b = lambdaBody(l)
  const p = b === undefined ? null : pathOf(b)
  return b !== undefined && isHole(b) ? HOLE : p?.length === 2 && p[0] === of ? lit(p[1]!) : null
}

/** A set and the test each of it must pass (`filter(set, x => test)`), when it has one. */
export function filtered(set: Expr): { base: Expr; where?: Expr } {
  const a = setParts(set) ? null : args(set, 'filter', 2)
  const test = a && (a[1] as unknown as { param?: string }).param === 'x' ? lambdaBody(a[1]) : undefined
  return test === undefined ? { base: set } : { base: a![0]!, where: test }
}
export const withWhere = (base: Expr, where?: Expr): Expr => (where === undefined ? base : call('filter', base, x(where)))

/** What can be gone through or asked about: the players, pieces of a kind, a board's spaces, or any of those narrowed. */
export const isSet = (e: Arg): boolean => same(e, players) || setParts(e) !== null || formOf(e as Expr)?.form.gives === 'set'

const S = (name: string, takes: Takes, label: string): SlotSpec => ({ name, takes, label })
const SET = S('set', 'set', 'Which')
const PROP = S('prop', 'prop', 'Property')

/** A call of one function whose arguments are its slots, in order. */
const calls = (fn: string, ...names: string[]): Pick<Form, 'read' | 'write'> => ({
  write: a => call(fn, ...names.map(n => a[n]!)),
  read: e => { const got = args(e, fn, names.length); return got && Object.fromEntries(names.map((n, i) => [n, got[i]!])) },
})
/** Of the numbers of a set, 0 when it is empty. */
const ofAll = (fn: 'max' | 'min', inner: (set: Expr, prop: Expr) => Expr = (_, p) => each(p)): Pick<Form, 'read' | 'write'> => ({
  write: ({ set, prop }) => ({ op: 'cond', if: bin('==', call('count', set!), 0), then: 0, else: call(fn, call('map', set!, x(inner(set!, prop!)))) }),
  read: e => {
    const most = isNode(e) && e.op === 'cond' ? args(e.else, fn, 1) : null
    const map = most && args(most[0]!, 'map', 2)
    if (!map) return null
    const b = lambdaBody(map[1])
    const inside = b !== undefined && isNode(b) && b.op === 'call' ? lambdaBody(b.args[1]) : undefined
    const prop = propIn(map[1]) ?? (inside !== undefined && isNode(inside) && inside.op === 'binary' ? propIn(lambda('x', inside.right)) : inside !== undefined && isHole(inside) ? HOLE : null)
    return prop ? { set: map[0]!, prop } : null
  },
})
/** The one of a set with the most or least of a property; `only`: nothing when two are level. */
const best = (fn: 'maxBy' | 'minBy', only: boolean): Pick<Form, 'read' | 'write'> => {
  const one = ({ set, prop }: Args) => call(fn, set!, x(each(prop!)))
  if (!only) return { write: one, read: e => { const a = args(e, fn, 2); const prop = a && propIn(a[1]); return a && prop ? { set: a[0]!, prop } : null } }
  const level = ({ set, prop }: Args) => call('count', set!, x(isHole(prop!) ? HOLE : bin('==', each(prop!), call(fn === 'maxBy' ? 'max' : 'min', call('map', set!, x(each(prop!)))))))
  return {
    write: a => ({ op: 'cond', if: bin('==', level(a), 1), then: one(a), else: null }),
    read: e => { const a = isNode(e) && e.op === 'cond' ? args(e.then, fn, 2) : null; const prop = a && propIn(a[1]); return a && prop ? { set: a[0]!, prop } : null },
  }
}
/** Among the players (all of them, or those that pass `where`), or among the pieces of a set. */
const amongPlayers = ({ read, write }: Pick<Form, 'read' | 'write'>, are: boolean): Pick<Form, 'read' | 'write'> => ({
  write: a => write({ ...a, set: !are ? a['set']! : a['where'] === undefined || a['where'] === true ? players : withWhere(players, a['where']) }),
  read: e => {
    const a = read(e)
    if (!a) return null
    const { base, where } = filtered(a['set']!)
    if (same(base, players) !== are) return null
    return are ? { prop: a['prop']!, where: where ?? true } : a
  },
})
/** Who played the one of a set with the most or least of a property. */
const whoPlayed = ({ read, write }: Pick<Form, 'read' | 'write'>): Pick<Form, 'read' | 'write'> => ({
  write: a => call('mover', write(a)),
  read: e => { const a = args(e, 'mover', 1); return a && read(a[0]!) },
})
const turn = (fn: 'next' | 'prev'): Pick<Form, 'read' | 'write'> => ({
  write: ({ player, where }) => (where === true ? call(fn, player!) : call(fn, player!, x(where!))),
  read: e => {
    const [one, two] = [args(e, fn, 1), args(e, fn, 2)]
    const b = two && lambdaBody(two[1])
    return one ? { player: one[0]!, where: true } : two && b !== undefined && b !== null ? { player: two[0]!, where: b } : null
  },
})
const arithmetic = (operator: string): Pick<Form, 'read' | 'write'> => ({
  write: ({ a, b }) => bin(operator, a!, b!),
  read: e => (isNode(e) && e.op === 'binary' && e.operator === operator ? { a: e.left, b: e.right } : null),
})
/** `ahead_<board>(player)`: each board says which way is forward for each seat. */
const facing = (word: 'ahead' | 'behind'): Pick<Form, 'read' | 'write'> => ({
  write: ({ board, player }) => call(`${word}_${String(litOf(board!))}`, player!),
  read: e => {
    const m = isNode(e) && e.op === 'call' && e.args.length === 1 ? new RegExp(`^${word}_(.+)$`).exec(e.fn) : null
    return m ? { board: lit(m[1]!), player: (e as { args: Expr[] }).args[0]! } : null
  },
})

/** So many spaces from one, a way: along a drawn board's links that is a function of its own. */
const stepping: Pick<Form, 'read' | 'write'> = {
  write: ({ from, way, n }) => call(isAlong(litOf(way!)) ? 'spaceAlong' : 'spaceStep', from!, way!, n!),
  read: e => {
    const got = args(e, 'spaceStep', 3) ?? args(e, 'spaceAlong', 3)
    return got && { from: got[0]!, way: got[1]!, n: got[2]! }
  },
}
const HIGH = ['highest', 'lowest'] as const
const row = (id: string, gives: Form['gives'], group: string, menu: string, words: string, slots: SlotSpec[], io: Pick<Form, 'read' | 'write'>): Form => ({ id, gives, group, menu, words, slots, ...io })
const A = S('a', 'number', 'First number')
const B = S('b', 'number', 'Second number')
const PLAYER = S('player', 'player', 'Which player')
const PIECE = S('piece', 'piece', 'Which piece')

export const FORMS: Form[] = [
  // ── sets: said by `sayOne`, offered whole ──
  row('in', 'set', 'Places', '', '', [S('place', 'place', 'Where')], {
    write: ({ kind, place, others }) => kindIn(place!, String(litOf(kind!)), others === true),
    read: e => { const p = setParts(e); return p?.place ? { kind: lit(p.kind), place: p.place, ...(p.others ? { others: true } : {}) } : null },
  }),
  row('every', 'set', 'Pieces', '', '', [], calls('pieces', 'kind')),
  row('spaces', 'set', 'Places', '', '', [], {
    write: ({ board, links }) => call(links === true ? 'links' : 'spaces', board!),
    read: e => { const board = boardOfSet(e); return board === undefined ? null : { board, ...(isLinks(e) ? { links: true } : {}) } },
  }),
  row('where', 'set', '', '', '', [SET, S('where', 'cond', 'Filter')], {
    write: ({ set, where }) => withWhere(set!, where),
    read: e => { const { base, where } = filtered(e); return where === undefined || !isSet(base) ? null : { set: base, where } },
  }),
  // ── numbers ──
  row('count', 'number', 'Calculations', 'the number of', '[the number of] {set}', [SET], {
    write: ({ set }) => { const { base, where } = filtered(set!); return where === undefined ? call('count', base) : call('count', base, x(where)) },
    read: e => { const [one, two] = [args(e, 'count', 1), args(e, 'count', 2)]; const b = two && lambdaBody(two[1]); return one ? { set: one[0]! } : two && b !== undefined ? { set: withWhere(two[0]!, b) } : null },
  }),
  row('total', 'number', 'Calculations', 'the total of', '[the total] {prop} of {set}', [PROP, SET], {
    write: ({ set, prop }) => call('sum', set!, x(each(prop!))),
    read: e => { const a = args(e, 'sum', 2); const prop = a && propIn(a[1]); return a && prop ? { set: a[0]!, prop } : null },
  }),
  ...HIGH.map((w, i) => row(w, 'number', 'Calculations', `the ${w}`, `[the ${w}] {prop} of {set}`, [PROP, SET], ofAll(i ? 'min' : 'max'))),
  row('same', 'number', 'Calculations', 'the most with the same…', '[the most] {set} with the same {prop}', [SET, PROP],
    ofAll('max', (set, p) => call('count', set, lambda('y', isHole(p) ? HOLE : bin('==', each(p, 'y'), each(p)))))),
  ...([['+', '+'], ['-', '−'], ['*', '×']] as const).map(([op, sign]) => row(op, 'number', 'Calculations', sign, `{a} [${sign}] {b}`, [A, B], arithmetic(op))),
  // Spaces that pass the filter and are joined by links are one group: an area held, a network of towns.
  row('group', 'number', 'Places', 'the biggest group of', '[the biggest group of] {set}', [SET], {
    // `ways` (a square board's): only squares side by side are joined, not those touching at a corner.
    write: ({ set, ways }) => { const { base, where } = filtered(set!); const found = call('groups', base, x(where ?? true), ...(ways ? [lambda('l', straightLink('l'))] : [])); return { op: 'cond', if: bin('==', call('count', found), 0), then: 0, else: call('max', call('map', found, lambda('g', call('count', ref('g'))))) } },
    read: e => {
      const most = isNode(e) && e.op === 'cond' ? args(e.else, 'max', 1) : null
      const sizes = most && args(most[0]!, 'map', 2)
      const [two, three] = sizes ? [args(sizes[0]!, 'groups', 2), args(sizes[0]!, 'groups', 3)] : [null, null]
      const found = two ?? (three && same(three[2], lambda('l', straightLink('l'))) ? three : null)
      const b = found && lambdaBody(found[1])
      return found && b !== undefined ? { set: b === true ? found[0]! : withWhere(found[0]!, b), ...(found === three ? { ways: lit('straight') } : {}) } : null
    },
  }),
  // Links that pass the filter, end to end, none gone along twice: a road, a wall, a run of pipes.
  row('chain', 'number', 'Places', 'the longest chain of', '[the longest chain of] {set}', [SET], {
    write: ({ set }) => call('longestTrail', set!, lambda('l', 1)),
    read: e => { const a = args(e, 'longestTrail', 2); return a ? { set: a[0]! } : null },
  }),
  row('random', 'number', 'Calculations', 'a random roll from … to …', '[a random number from] {a} to {b}', [A, B], calls('random', 'a', 'b')),
  row('steps', 'number', 'Places', 'the steps between…', '[the steps from] {a} to {b}', [S('a', 'place', 'From'), S('b', 'place', 'To')], {
    write: ({ fn, a, b }) => call(String(litOf(fn!)), a!, b!),
    read: e => (isNode(e) && e.op === 'call' && ['gridSteps', 'travel', 'distance'].includes(e.fn) && e.args.length === 2 ? { fn: lit(e.fn), a: e.args[0] as Expr, b: e.args[1] as Expr } : null),
  }),
  // ── players ──
  ...(['most', 'fewest'] as const).flatMap((w, i) => [false, true].map(only =>
    row(only ? `only-${w}` : w, 'player', 'Players', '', `[the ${only ? 'only' : 'first'} player with the ${w === 'fewest' ? 'least' : w} {prop}] {where}`, [PROP, S('where', 'cond', 'Filter')], amongPlayers(best(i ? 'minBy' : 'maxBy', only), true)))),
  // Of the pieces in a set, whose are the most: nobody when players are level.
  row('only-owner', 'player', 'Players', 'the only player with the most…', '[the only player with the most] {set}', [SET], {
    write: ({ set }) => {
      const owned = call('count', set!, lambda('c', bin('==', get(ref('c'), 'owner'), ref('x'))))
      const level = call('count', players, x(bin('==', owned, call('max', call('map', players, x(owned))))))
      return { op: 'cond', if: bin('==', level, 1), then: call('maxBy', players, x(owned)), else: null }
    },
    read: e => {
      const by = isNode(e) && e.op === 'cond' ? args(e.then, 'maxBy', 2) : null
      const b = by && lambdaBody(by[1])
      const of = b === undefined || b === null ? null : args(b, 'count', 2)
      return of ? { set: of[0]! } : null
    },
  }),
  row('next', 'player', 'Players', 'the next player after…', '[the next player after] {player} {where}', [PLAYER, S('where', 'cond', 'Filter')], turn('next')),
  row('prev', 'player', 'Players', 'the previous player before…', '[the previous player before] {player} {where}', [PLAYER, S('where', 'cond', 'Filter')], turn('prev')),
  row('partner', 'player', 'Players', 'a player’s partner…', "{player}['s partner]", [PLAYER], {
    write: ({ player }) => call('first', call('teammates', player!)),
    read: e => { const a = args(e, 'first', 1); const of = a && args(a[0]!, 'teammates', 1); return of ? { player: of[0]! } : null },
  }),
  ...HIGH.map((w, i) => row(`who-${w}`, 'player', 'Pieces', `who played the ${w}…`, `[who played the ${w}] {prop} {set}`, [PROP, SET], whoPlayed(amongPlayers(best(i ? 'minBy' : 'maxBy', true), false)))),
  row('owner', 'player', 'Pieces', '', "{of}['s owner]", [S('of', 'piece', 'Which piece')], calls('owner', 'of')),
  row('mover', 'player', 'Pieces', '', '[who played] {of}', [S('of', 'piece', 'Which piece')], calls('mover', 'of')),
  // ── pieces ──
  row('top', 'piece', 'Pieces', 'the top one in…', '[the top] {set}', [SET], calls('last', 'set')),
  row('bottom', 'piece', 'Pieces', 'the bottom one in…', '[the bottom] {set}', [SET], calls('first', 'set')),
  ...HIGH.flatMap((w, i) => [false, true].map(only =>
    row(only ? `only-${w}` : `one-${w}`, 'piece', 'Pieces', `the ${only ? 'only ' : ''}one with the ${w}…`, `the ${only ? 'only ' : ''}{set} [with the ${w}] {prop}`, [SET, PROP], amongPlayers(best(i ? 'minBy' : 'maxBy', only), false)))),
  // ── places ──
  row('spaceOf', 'place', 'Places', 'a piece’s space…', "{piece}['s space]", [PIECE], calls('spaceOf', 'piece')),
  row('left', 'place', '', '', '[the space] {piece} left', [PIECE], calls('spaceBefore', 'piece')),
  row('placeOf', 'place', 'Places', 'a piece’s place…', "{piece}['s place]", [PIECE], calls('placeOf', 'piece')),
  row('between', 'place', 'Places', 'the space between…', '[the space between] {a} and {b}', [S('a', 'place', 'Between'), S('b', 'place', 'And')], calls('spaceBetween', 'a', 'b')),
  row('step', 'place', 'Places', 'the space … steps from…', '[the space] {n} {way} from {from}', [S('n', 'number', 'How far'), S('way', 'way', 'Which way'), S('from', 'place', 'From')], stepping),
  row('forward', 'way', '', 'forward', '[forward] for {player}', [S('player', 'player', 'For which player')], facing('ahead')),
  row('back', 'way', '', 'back', '[back] for {player}', [S('player', 'player', 'For which player')], facing('behind')),
  // ── a property of something that has no name of its own ──
  row('prop', 'any', '', '', '[{prop}] of {of}', [S('of', 'any', 'Whose'), PROP], {
    write: ({ of, prop }) => get(of!, String(litOf(prop!))),
    // A name and what it has is a path, not a form; while whose it is stays to be chosen, it is the form.
    read: e => (isNode(e) && e.op === 'get' && (!pathOf(e) || isHole(e.target)) ? { of: e.target, prop: lit(e.prop) } : null),
  }),
]

export const FORM: Record<string, Form> = Object.fromEntries(FORMS.map(f => [f.id, f]))

/** The form an expression is, with what stands in its slots. */
export function formOf(e: Expr): { form: Form; args: Args } | null {
  if (!isNode(e) || (e.op !== 'call' && e.op !== 'cond' && e.op !== 'binary' && e.op !== 'get')) return null
  for (const form of FORMS) {
    const got = form.read(e)
    if (got && same(form.write(got), e)) return { form, args: got }
  }
  return null
}

/** A word of a form, its head (what it is chosen by; `prop`: it ends with the name of a property) or a slot. */
export type Token = { word: string } | { head: string; prop?: boolean } | { slot: string }
export function tokens(words: string): Token[] {
  return [...words.matchAll(/\[([^\]{]*)(\{prop\})?\]|\{(\w+)\}|([^[{]+)/g)].flatMap((m): Token[] =>
    (m[3] ? [{ slot: m[3] }] : m[4] !== undefined ? (m[4].trim() ? [{ word: m[4].trim() }] : []) : [{ head: m[1]!, ...(m[2] ? { prop: true } : {}) }]))
}

/** The top or bottom piece of a place that has a name: one choice of its own. */
export const isEnd = ({ form, args }: { form: Form; args: Args }): boolean => {
  const set = form.id === 'top' || form.id === 'bottom' ? setParts(args['set']!) : null
  return !!set?.place && !set.others && isNamed(set.place)
}

/** Said in one go: every slot holds a name of the ruleset's own, or it is one end of a named place. */
export const isFlat = (f: { form: Form; args: Args }): boolean => isEnd(f) || f.form.slots.every(s => (s.takes === 'cond' && f.form.menu === '' ? f.args[s.name] === true
    : ['piece', 'player', 'any', 'prop'].includes(s.takes) && !isHole(f.args[s.name]) && (isNamed(f.args[s.name]!) || litOf(f.args[s.name]!) !== undefined)))

/** Two choices of one dropdown are the same choice when their forms are; what stands in the slots is chosen beside it. */
export function shape(e: unknown): unknown {
  const f = formOf(e as Expr)
  // The pieces in a place that has a name are a choice of their own; in a space found from another, the space is chosen beside it.
  // Likewise the number of pieces in one: "in my Hand" and "in the Bag" are two choices.
  if (!f || isFlat(f) || (f.form.id === 'in' && (isNamed(f.args['place']!) || anyonesOf(f.args['place']!) !== undefined)) || (f.form.id === 'count' && pathOf(f.args['set']!) !== null)) return e
  const named = tokens(f.form.words).some(t => 'head' in t && t.prop)
  const under = f.args['of'] === undefined ? undefined : formOf(f.args['of'])
  return [f.form.id, ...Object.entries(f.args).filter(([k]) => !f.form.slots.some(s => s.name === k) || (named && k === 'prop')).map(([, v]) => v),
    ...(under ? [under.args['set'] === undefined ? under.form.gives : setParts(filtered(under.args['set']).base)?.kind] : []),
    // Each way of finding the space the pieces are on is a choice of its own.
    ...(f.args['place'] === undefined ? [] : [formOf(f.args['place'])?.form.id])]
}

/** A form chosen again keeps what was already chosen for the slots it shares with the old one. */
export function keep(old: Expr | undefined, next: Expr): Expr {
  const [was, now] = [old === undefined ? null : formOf(old), formOf(next)]
  if (!was || !now) return next
  const args = { ...now.args }
  for (const s of now.form.slots) {
    const [o, n] = [was.args[s.name], now.args[s.name]!]
    // Which piece was chosen stays chosen, whatever is now asked about it.
    if (o !== undefined && was.form.slots.find(x => x.name === s.name)?.takes === s.takes) args[s.name] = s.takes === 'piece' || isHole(n) ? o : keep(o, n)
  }
  return now.form.write(args)
}
