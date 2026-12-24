// The one source of every dropdown: what is in reach of the object a ruleset sits on, and the slot options made from it.
// Nothing is guessed from names.
import { isBoard, places as allPlaces, toOf } from './boards'
import { call, get, isNode, lit, litOf, pathOf, ref, same, type Expr } from './ast'
import { a, kindIn, namedEvents, setParts } from './events'
import { isConditional, withCond } from './lineEdits'
import { ARITHMETIC, calc, calcOf, EMPTY, HOLE, NO_TESTS, isHole, otherwise, RELS, writeCalc, type Calc, type Cmp, type Cond, type Do, type How, type Line, type Rel, type Test, type Winners } from './lines'
import { kindName, namedRulesets, properties, ruleset, rulesetName, type Def, type NewThing, type Prop, type RulesetRef, type T } from './objects'
import { isPlayers, kindOfRoot, kindOfSet, onlyCurrentMoves, propFor, say, sayAt, sayKind, sayOne, sayOp, sayStep, sayWinners, spaceProps, spaceRoot, type At } from './words'

export type { At }

export interface Entry { path: Expr; words: string; type: T; values?: string[]; kind?: string; writable: boolean; group: string }

export function atFor(def: Def, at: RulesetRef): At {
  const { owner, trigger, event } = ruleset(def, at)
  return { owner, trigger, ref: at, ...(event ? { event } : {}) }
}

export function reach(def: Def, at: At): Entry[] {
  const out: Entry[] = []
  const add = (path: Expr, type: T, group: string, more: Partial<Entry> = {}) => out.push({ path, words: say(def, path, at), type, group, writable: false, ...more })
  const prop = (base: Expr, p: Prop, group: string) => add(get(base, p.id), p.type, group, { writable: !p.fixed && p.worked === undefined, ...(p.values ? { values: p.values } : {}) })
  /** A place and the values it has. */
  const place = (path: Expr, id: string) => {
    add(path, 'place', 'Places')
    if (!isBoard(def, id)) properties(def, { on: 'place', id }).forEach(p => prop(path, p, 'Places'))
  }
  const player = (root: string, group: string, writable = false) => {
    add(ref(root), 'player', group, { writable })
    properties(def, { on: 'player' }).forEach(p => prop(ref(root), p, group))
    def.zones.filter(z => z.scope === 'player').forEach(z => place(get(ref(root), z.id), z.id))
  }
  const piece = (root: string, group: string) => {
    const kind = kindOfRoot(def, at, root)
    add(ref(root), 'piece', group, { kind })
    properties(def, { on: 'piece', id: kind }).forEach(p => prop(ref(root), p, group))
    // Whose a piece is, where each player has their own and the name does not already say.
    if (root !== 'this' && root !== 'self' && def.components.find(c => c.id === kind)?.scope === 'player') add(get(ref(root), 'owner'), 'player', group)
  }
  /** A space of a board and what it has. */
  const space = (root: string, group: string) => {
    add(ref(root), 'place', group)
    spaceProps(def, spaceRoot(def, at, root)!).forEach(p => prop(ref(root), p, group))
  }
  const kindWord = (root: string) => kindName(def, kindOfRoot(def, at, root))

  const game = () => {
    properties(def, { on: 'game' }).forEach(p => add(ref(p.id), p.type, 'The game', { writable: p.worked === undefined, ...(p.values ? { values: p.values } : {}) }))
    allPlaces(def).filter(z => !z.each && !(at.trigger === 'worked' && at.owner.on === 'place' && at.owner.id === z.id)).forEach(z => place(ref(z.id), z.id))
  }

  // What the line is going through comes first: inside For each, "their Hand" is what is usually meant.
  if (at.loop) isPlayers(at.loop) ? player('each', 'Each player') : piece('each', `Each ${kindWord('each')}`)
  if (at.within) isPlayers(at.within) ? player('x', 'Player tested') : piece('x', `That ${kindWord('x')}`)
  if (at.trigger === 'worked') {
    // The object's own names; never the value being worked out, which cannot be found from itself.
    const own = at.owner
    if (own.on === 'player') player('player', 'This player')
    if (own.on === 'piece') {
      piece('self', `This ${kindWord('self')}`)
      const set = def.components.find(c => c.id === own.id)!
      add(call('placeOf', ref('self')), 'place', `This ${kindWord('self')}`)
      if (set.scope === 'player') add(call('owner', ref('self')), 'player', `This ${kindWord('self')}`)
    }
    if (own.on === 'place') {
      if (isBoard(def, own.id)) space('self', 'This space')
      else {
        add(ref('self'), 'place', 'This place')
        properties(def, own).forEach(p => prop(ref('self'), p, 'This place'))
      }
    }
    if (own.on !== 'player') player('current', 'Current player')
    game()
    const id = at.ref!.split('.')[2]!
    const self = own.on === 'player' ? `player.${id}` : own.on === 'game' ? id : `self.${id}`
    const same_ = (p: string[] | null) => p?.join('.') === self || (own.on === 'place' && p?.join('.') === `${own.id}.${id}`)
    return out.filter(e => !same_(pathOf(e.path)))
  }
  if (at.owner.on === 'piece' && at.trigger === 'method') {
    piece('this', `This ${kindWord('this')}`)
    add(call('owner', ref('this')), 'player', `This ${kindWord('this')}`)
  }
  // Any method may also pick a space of a board.
  if (at.trigger === 'method' && spaceRoot(def, at, 'target')) {
    space('target', 'The chosen space')
    if (fromBoard(def, at)) add(call('distance', call('spaceOf', ref('this')), ref('target')), 'number', 'The chosen space')
  }
  // What the event gives.
  const event = at.event
  switch (event?.name) {
    case 'arrive':
    case 'leave': {
      const [here, there] = event.name === 'arrive' ? ['to', 'from'] as const : ['from', 'to'] as const
      piece('piece', event.name === 'arrive' ? 'The piece that arrived' : 'The piece that left')
      add(ref(there), 'place', 'The move')
      if (isBoard(def, event.zone!)) space(here, 'This space')
      else add(ref(here), 'place', 'Places')
      if (def.zones.find(z => z.id === event.zone)?.scope === 'player') add(call('owner', ref(here)), 'player', 'This place')
      break
    }
    case 'moves':
      piece('piece', `This ${kindWord('piece')}`)
      add(ref('from'), 'place', 'The move')
      add(ref('to'), 'place', 'The move')
      break
    case 'changes':
      if (event.prop) for (const word of ['old', 'new']) add(ref(word), event.prop.type, 'The change', event.prop.values ? { values: event.prop.values } : {})
      if (event.on.on === 'player') player('player', 'This player', true)
      if (event.on.on === 'piece') piece('thing', `This ${kindWord('thing')}`)
      break
    // Nothing has happened yet, so there is no piece; the player trying to move it is known.
    case 'before': if (!onlyCurrentMoves(def)) player('me', 'The mover'); break
  }
  // `me` is nothing in setup and in rules, so there it is the current player.
  if (at.trigger === 'method') {
    player('me', 'Me')
    add(ref('current'), 'player', 'The game', { writable: true })
  } else player('current', 'Current player', true)
  game()
  return out
}

/** Whether this method's piece stands on the board it picks a space of. */
function fromBoard(def: Def, at: At): boolean {
  const action = at.ref ? ruleset(def, at.ref).action : undefined
  const from = action?.params?.[0]?.from
  const board = toOf(action)
  return !!board && from !== undefined && isNode(from) && from.op === 'call' && pathOf(from.args[0]!)?.[0] === board
}

// ── slot options ───────────────────────────────────────────────────────────

/** A choice in a dropdown. `apply` puts it into test or outcome `i` of a line (none: a new line). */
export interface Option<A = unknown> { words: string; group?: string; ast: A; work?: boolean; apply(line?: Line, i?: number): Line }

const places = (entries: Entry[]) => entries.filter(e => e.type === 'place')
const root = (e: Entry) => pathOf(e.path)?.[0]
const isCurrent = (e: Expr) => pathOf(e)?.join('.') === 'current'

const condOf = (line?: Line): Cond | null => (isConditional(line) ? line.cond : null)

function editCond(line: Line | undefined, f: (c: Cond | null) => Cond): Line {
  if (isConditional(line)) return withCond(line, f(line.cond))
  return { kind: 'if', cond: f(null), then: [] }
}

/** Test `i` of the line's condition; inside "any / no / how many", the first test of that one. */
function editTest(line: Line | undefined, i: number, at: At, f: (t?: Test) => Test): Line {
  return editCond(line, c => {
    const tests = [...(c?.tests ?? [])]
    const t = tests[i]
    if (at.within && (t?.t === 'any' || t?.t === 'count')) tests[i] = { ...t, where: { ...t.where, tests: [f(t.where.tests[0] ?? EMPTY), ...t.where.tests.slice(1)] } }
    else tests[i] = f(t)
    return { join: c?.join ?? 'and', tests }
  })
}

/** Outcome `i` of a line; an index past the end adds one more. */
function editDo(line: Line | undefined, i: number, f: (d?: Do) => Do): Line {
  if (line?.kind !== 'if') return { kind: 'do', do: f(line?.kind === 'do' ? line.do : undefined) }
  const then = [...line.then]
  then[i] = f(then[i])
  return { ...line, then }
}

/** Whether a value already chosen still fits what is now on its left; an empty slot always does. */
function fits(def: Def, at: At, entry: Entry, value: Expr): boolean {
  const typed = entry.type === 'number' ? 'number' : entry.type === 'text' ? 'string' : null
  const chance = entry.type === 'number' && isNode(value) && value.op === 'call' && value.fn === 'random'
  return isHole(value) || chance || (entry.type === 'number' && !!calcOf(value)) || typeof litOf(value) === typed || rightsFor(def, at, entry, 'test').some(o => same(o.ast, value))
}

/** The new thing to test, keeping the other slots of the old test wherever they still fit. */
function keeping(def: Def, at: At, old: Test | undefined, next: Test): Test {
  if (!old) return next
  if (next.t !== 'cmp' || old.t === 'any' || old.t === 'near') return next
  const entry = entryFor(def, at, next.left)
  if (old.t === 'oneOf') return entry.type === 'list' && old.of.every(v => entry.values?.includes(String(v))) ? { ...old, value: next.left } : next
  return { ...next, op: operatorsFor(entry.type, at, isDistance(next.left)).some(o => o.ast === old.op) ? old.op : next.op, right: fits(def, at, entry, old.right) ? old.right : HOLE }
}

/** Puts values into slots of outcome `i`, or of test `i`; the other slots stay. */
const intoDo = (patch: object): Option['apply'] => (line, i = 0) => editDo(line, i, d => ({ ...d, ...patch }) as Do)
const intoTest = (at: At, patch: object): Option['apply'] => (line, i = 0) => editTest(line, i, at, t => ({ ...t, ...patch }) as Test)

const testOption = (def: Def, words: string, group: string, at: At, test: Test): Option<Test> =>
  ({ words, group, ast: test, apply: (line, i = 0) => editTest(line, i, at, old => keeping(def, at, old, test)) })
const doOption = (words: string, make: (old?: Do) => Do, group?: string): Option<Do> => ({ words, group, ast: make(), apply: (line, i = 0) => editDo(line, i, make) })

/** The verbs a line, or (with `line`) one more outcome of it, can start with. Its slots start empty. */
export function verbs(at: At, line?: Line): Option<string>[] {
  const make = (words: string, apply: Option['apply']): Option<string> => ({ words, ast: words, apply })
  const test: Cond = { join: 'and', tests: [EMPTY] }
  // Before a piece is put somewhere, the only thing to do is refuse it.
  if (at.event?.name === 'before') return [make('If…', () => ({ kind: 'refuse', cond: test, message: '' }))]
  return [
    ...(line ? [] : [make('If…', () => ({ kind: 'if', cond: test, then: [] }))]),
    // A line of its own: it goes above the other lines of the method.
    ...(line || at.loop || at.trigger !== 'method' ? [] : [make('Refuse… (checked first)', () => ({ kind: 'refuse', cond: test, message: '' }))]),
    ...VERBS.map(([words, d]) => make(words, (l, i = 0) => editDo(l, i, () => d))),
    ...(line || at.loop ? [] : [make('For each', () => ({ kind: 'each', each: HOLE, lines: [] }))]),
  ]
}

const set = (how: 'to' | 'add' | 'subtract'): Do => ({ do: 'set', target: HOLE, how, value: HOLE })
/** Each verb, with its slots empty. `doParts` says what the slots are. */
const VERBS: [string, Do][] = [
  ['Set', set('to')], ['Add', set('add')], ['Subtract', set('subtract')], ['Move', { do: 'move', what: HOLE, to: HOLE }],
  ['Shuffle', { do: 'shuffle', place: HOLE }], ['Run', { do: 'run', ruleset: '' }], ['Raise', { do: 'raise', event: '' }],
  ['End the turn', { do: 'pass' }], ['End the game', { do: 'end', winners: { who: 'player', player: HOLE } }],
]
const HOW_WORDS = { to: 'Set', add: 'Add', subtract: 'Subtract' } as const

const equals = (e: Entry): Test => ({ t: 'cmp', left: e.path, op: '==', right: HOLE })
/** "me" or "this card" on its own is not something to test; of places, only where a moved piece was or went. */
const testable = (e: Entry) => (e.type === 'place' ? e.group === 'The move' : !['me', 'this', 'each', 'x', 'piece', 'thing', 'player', 'self'].includes(pathOf(e.path)?.join('.') ?? ''))

/** What can be gone through or asked about, besides the players. */
const pieceSets = (def: Def, at: At): { set: Expr; group: string }[] => [
  // The piece that arrived is on the space it arrived on, so of its kind there it is the others that are meant.
  ...places(reach(def, at)).flatMap(p => def.components.map(c => ({ group: 'Places',
    set: kindIn(p.path, c.id, at.event?.name === 'arrive' && at.event.kind === c.id && root(p) === 'to' && !!spaceRoot(def, at, 'to')) }))),
  ...def.components.map(c => ({ set: call('pieces', lit(c.id)), group: 'Every piece of a kind' })),
]

export const REL_WORDS: Record<Rel, string> = {
  side: 'next to (4 sides)', around: 'next to (8 around)', line: 'in a straight line from', diagonal: 'diagonal from', painted: 'a painted step from',
}

export function relations(at: At): Option<Rel>[] {
  return RELS.map(rel => ({ words: REL_WORDS[rel], ast: rel, apply: (line, i = 0) => editTest(line, i, at, t => ({ ...(t as Extract<Test, { t: 'near' }>), rel })) }))
}

/** A square painted, or unpainted, around the piece. */
export function step(at: At, offset: string): Option<string> {
  return { words: offset, ast: offset, apply: (line, i = 0) => editTest(line, i, at, t => {
    const near = t as Extract<Test, { t: 'near' }>
    return { ...near, offsets: near.offsets.includes(offset) ? near.offsets.filter(o => o !== offset) : [...near.offsets, offset] }
  }) }
}

/** What an If can be about. With `at.within` set: what "any / no / how many" can test. */
export function conditionLefts(def: Def, at: At): Option<Test>[] {
  const entries = reach(def, at)
  if (at.within) {
    return entries.filter(e => root(e) === 'x' && testable(e)).map(e => testOption(def, e.words, e.group, at, equals(e)))
  }
  const simple = entries.filter(testable).map(e => testOption(def, e.words, e.group, at, equals(e)))
  // What a space has that no property says: where it is from the moving piece.
  const near = fromBoard(def, at) ? [testOption(def, 'where the chosen space is', 'The chosen space', at,
    { t: 'near', rel: 'side', space: ref('target'), of: call('spaceOf', ref('this')), offsets: [] })] : []
  // Of the move's own two places only "this place" is counted, and only where it has no name of its own (one per player).
  const here = def.zones.find(z => z.id === at.event?.zone)?.scope === 'player' ? (at.event?.name === 'leave' ? 'from' : 'to') : ''
  // A place holding one kind is counted as the set of that kind; any other also as all its pieces.
  const whole = places(entries).filter(p => (!['to', 'from'].includes(root(p)!) || root(p) === here) && !soleSet(def, at, p.path)).map(p => {
    const left = call('count', p.path)
    return testOption(def, say(def, left, at), 'Places', at, { t: 'cmp', left, op: '==', right: HOLE })
  })
  // The set comes first; "any", "no" or "how many" of it is chosen beside it.
  const ofSets = sets(def, at).map(({ set, group }): Option<Test> => ({ words: setWords(def, at, set, group, true), group, ast: { t: 'any', not: false, set, where: NO_TESTS },
    apply: (line, i = 0) => editTest(line, i, at, old => {
      const was = old && asSet(def, at, old)
      return was ? asStored(def, at, { ...was, set, where: same(was.set, set) ? was.where : NO_TESTS }) : { t: 'any', not: false, set, where: NO_TESTS }
    }) }))
  // A chosen space with nothing on it, said outright. Last, so a stored test is still shown by its set.
  const spot = spaceRoot(def, at, 'target') ? ref('target') : null
  const bare = !spot ? [] : [
    ...(def.components.length > 1 ? [testOption(def, 'the chosen space has no pieces', 'The chosen space', at, { t: 'cmp', left: call('count', spot), op: '==', right: 0 })] : []),
    ...def.components.map(c => testOption(def, `the chosen space has no ${kindName(def, c.id)}`, 'The chosen space', at, { t: 'any', not: true, set: kindIn(spot, c.id), where: NO_TESTS })),
  ]
  return [...simple, ...near, ...ofSets, ...whole, ...bare]
}

/** What "any", "how many", a calculation and For each can go through. */
const sets = (def: Def, at: At) => [{ set: ref('players'), group: 'Players' }, ...pieceSets(def, at)]
const setWords = (def: Def, at: At, set: Expr, group: string, many = false) => `${sayOne(def, set, at, many)}${group === 'Every piece of a kind' ? ' anywhere' : ''}`

/** The one kind of piece a place holds, as a set. */
function soleSet(def: Def, at: At, place: Expr): Expr | undefined {
  const held = pieceSets(def, at).filter(x => x.group === 'Places' && same(setParts(x.set)!.place, place))
  return held.length === 1 ? held[0]!.set : undefined
}

type SetTest = Extract<Test, { t: 'any' | 'count' }>

/** The test as one about a set; how many a one-kind place holds is stored as the place's plain count. */
function asSet(def: Def, at: At, t: Test): SetTest | null {
  if (t.t === 'any' || t.t === 'count') return t
  if (t.t !== 'cmp' || !isNode(t.left) || t.left.op !== 'call' || t.left.fn !== 'count' || t.left.args.length !== 1) return null
  const set = soleSet(def, at, t.left.args[0] as Expr)
  return set ? { t: 'count', set, where: NO_TESTS, op: t.op, right: t.right } : null
}

function asStored(def: Def, at: At, t: SetTest): Test {
  const place = setParts(t.set)?.place
  return t.t === 'count' && !t.where.tests.length && place && same(soleSet(def, at, place), t.set)
    ? { t: 'cmp', left: call('count', place), op: t.op, right: t.right } : t
}

/** The entry for a test's left side; a count is a number. */
export function entryFor(def: Def, at: At, e: Expr): Entry {
  return reach(def, at).find(x => same(x.path, e)) ?? { path: e, words: say(def, e, at), type: 'number', group: '', writable: false }
}

/** How far away a space is: said in steps along the sides. */
const isDistance = (e: Expr) => isNode(e) && e.op === 'call' && e.fn === 'distance'
const FAR: Partial<Record<Cmp, string>> = { '==': 'exactly', '<=': 'at most' }

export function operatorsFor(type: T, at: At, far = false): Option<Cmp | 'oneOf'>[] {
  const ops: Cmp[] = far ? ['==', '<='] : type === 'number' ? ['==', '!=', '<', '<=', '>', '>='] : ['==', '!=']
  const out: Option<Cmp | 'oneOf'>[] = ops.map(op => ({
    words: far ? FAR[op]! : sayOp(op, type === 'number'), ast: op,
    // Coming from "is one of", the first value ticked is kept.
    apply: (line, i = 0) => editTest(line, i, at, t => (t?.t === 'oneOf' ? { t: 'cmp', left: t.value, op, right: t.of.length ? lit(t.of[0]!) : HOLE } : ({ ...t, op }) as Test)),
  }))
  if (type === 'list') out.push({
    words: 'is one of', ast: 'oneOf',
    apply: (line, i = 0) => editTest(line, i, at, t =>
      t?.t === 'cmp' ? { t: 'oneOf', value: t.left, of: [litOf(t.right)].filter(v => typeof v === 'string') } : t!),
  })
  return out
}

/** A typed-in value, for the right side of a test or the value of a Set. */
export function literal(at: At, value: number | string | boolean, into: 'test' | 'set', words = String(value)): Option<Expr> {
  const v = lit(value)
  if (into === 'set') return { words, ast: v, apply: intoDo({ value: v }) }
  return {
    words, ast: v,
    // "is one of" takes several: choosing a value adds or removes it.
    apply: (line, i = 0) => editTest(line, i, at, t => (t?.t === 'oneOf'
      ? { ...t, of: t.of.includes(value) ? t.of.filter(x => x !== value) : [...t.of, value] }
      : ({ ...t, right: v }) as Test)),
  }
}

/** A number made by chance when the line runs. */
export function random(from: number, to: number): Option<Expr> {
  const v = call('random', from, Math.max(from, to))
  return { words: 'a random number…', ast: v, apply: intoDo({ value: v }) }
}

/** The values of a list, yes and no, and everything of the same type. Numbers and text are also typed in: `literal`. */
export function rightsFor(def: Def, at: At, entry: Entry, into: 'test' | 'set'): Option<Expr>[] {
  const fixed = entry.type === 'list' ? (entry.values ?? []).map(v => literal(at, v, into))
    : entry.type === 'yesno' ? [literal(at, true, into, 'yes'), literal(at, false, into, 'no')] : []
  const other = (words: string, path: Expr, group: string): Option<Expr> =>
    ({ words, group, ast: path, apply: into === 'set' ? intoDo({ value: path }) : intoTest(at, { right: path }) })
  // Lists go together when one holds all the other's words; a value set must fit what it is set on.
  const within = (a: string[] = [], b: string[] = []) => a.every(v => b.includes(v))
  const peers = reach(def, at).filter(e => e.type === entry.type && !same(e.path, entry.path) &&
    (e.type !== 'list' || within(e.values, entry.values) || (into === 'test' && within(entry.values, e.values))))
  const turns = entry.type !== 'player' ? [] : (['next', 'prev'] as const).map(fn => other(say(def, call(fn, ref('current')), at), call(fn, ref('current')), 'The game'))
  // What is asked of a filtered piece is asked plainly.
  const work = entry.type === 'number' && !at.within ? (Object.keys(HOW) as How[]).map(h => ({ ...other(HOW[h][0], writeCalc(calc(h)), HOW[h][1]), work: true })) : []
  // The same object's properties come first.
  const near = (e: Entry) => Number(same(pathOf(e.path)?.slice(0, -1), pathOf(entry.path)?.slice(0, -1)))
  return [...fixed, ...turns, ...peers.sort((a, b) => near(b) - near(a)).map(e => other(e.words, e.path, e.group)), ...work]
}

/** What Set (any property) or Add and Subtract (numbers) can change. */
export function setTargets(def: Def, at: At, how: 'to' | 'add' | 'subtract' = 'to'): (Option<Do> & { entry: Entry })[] {
  return reach(def, at).filter(e => e.writable && (how === 'to' || e.type === 'number')).map(e => ({
    ...doOption(e.words, old => {
      const was = old?.do === 'set' ? old : undefined
      return { do: 'set', target: e.path, how: was?.how ?? how, value: was && fits(def, at, e, was.value) ? was.value : HOLE }
    }, isCurrent(e.path) ? 'The game' : e.group),
    entry: e,
  }))
}

export function setHows(entry: Entry): Option<'to' | 'add' | 'subtract'>[] {
  const hows = entry.type === 'number' ? (['to', 'add', 'subtract'] as const) : (['to'] as const)
  return hows.map(how => ({ words: HOW_WORDS[how], ast: how, apply: intoDo({ how }) }))
}

/** Pieces go into piles, rows and spaces; a board as a whole is only asked about. */
const movable = (def: Def, entries: Entry[]) => places(entries).filter(p => !(pathOf(p.path)?.length === 1 && isBoard(def, root(p)!)))

export function moveWhats(def: Def, at: At): Option<Do>[] {
  const entries = reach(def, at)
  const move = (words: string, group: string, what: Expr, top?: number): Option<Do> => doOption(words, old => {
    const { top: had, ...rest }: Extract<Do, { do: 'move' }> = old?.do === 'move' ? old : { do: 'move', what: HOLE, to: HOLE }
    return { ...rest, what, ...(top === undefined ? {} : { top: had ?? top }) }
  }, group)
  return [
    ...entries.filter(e => e.type === 'piece' && ['this', 'each', 'piece', 'thing'].includes(root(e)!)).map(e => move(e.words, e.group, e.path)),
    ...movable(def, entries).map(p => move(`the top of ${p.words}`, 'The top of', p.path, 1)),
    ...movable(def, entries).map(p => move(`everything in ${p.words}`, 'Everything in', p.path)),
  ]
}

/** How many to take from the top, for a move that takes from the top. */
export function moveCount(n: number): Option<number> {
  return { words: String(n), ast: n, apply: intoDo({ top: n }) }
}

export function moveWheres(def: Def, at: At): Option<Expr>[] {
  // Going through the players, the current player's own places would give one player everything.
  const theirs = movable(def, reach(def, at)).filter(p => !(isPlayers(at.loop) && ['me', 'current'].includes(root(p)!) && pathOf(p.path)!.length > 1))
  return [false, true].flatMap(bottom => theirs.filter(p => !bottom || !spaceRoot(def, at, root(p)!)).map(p => ({
    words: bottom ? `the bottom of ${p.words}` : p.words, group: bottom ? 'The bottom of' : 'Places', ast: p.path,
    apply: intoDo({ to: p.path, bottom: bottom || undefined }),
  })))
}

export function shufflePlaces(def: Def, at: At): Option<Do>[] {
  return movable(def, reach(def, at)).filter(p => !spaceRoot(def, at, root(p)!)).map(p => doOption(p.words, () => ({ do: 'shuffle', place: p.path })))
}

export function runTargets(def: Def, at: At): Option<Do>[] {
  return namedRulesets(def).filter(r => r.ref !== at.ref).map(r => doOption(r.name, () => ({ do: 'run', ruleset: r.ref.slice('procedures.'.length) })))
}

export function raiseTargets(def: Def): Option<Do>[] {
  return namedEvents(def).map(e => doOption(e.name, () => ({ do: 'raise', event: e.id })))
}

export function endWinners(def: Def, at: At, line?: Line): Option<Do>[] {
  const end = (words: string, winners: Winners, group: string) => doOption(words, () => ({ do: 'end', winners }), group)
  const test = condOf(line)?.tests.find(t => t.t === 'any' && !t.not && isPlayers(t.set)) as Extract<Test, { t: 'any' }> | undefined
  const who = at.trigger === 'method' ? ref('me') : ref('current')
  return [
    ...(at.event?.name === 'changes' && at.event.on.on === 'player' ? [end('this player', { who: 'player', player: ref('player') }, 'One player')] : []),
    end(say(def, who, at), { who: 'player', player: who }, 'One player'),
    // Going through the players, "that player" is the one the loop is on.
    ...(isPlayers(at.loop) ? [end('that player', { who: 'player', player: ref('each') }, 'One player')]
      : test ? [end('that player', { who: 'matching', where: test.where }, 'One player')] : []),
    ...properties(def, { on: 'player' }).filter(p => p.type === 'number').flatMap(p =>
      (['most', 'fewest'] as const).map(who => end(`the player with the ${who} ${p.name}`, { who, prop: p.id }, p.name))),
    end('nobody', { who: 'nobody' }, 'Nobody'),
  ]
}

export function forEachSets(def: Def, at: At): Option<Expr>[] {
  const outer: At = { ...at, loop: undefined }
  return sets(def, outer).map(({ set, group }) => ({
    words: `each ${sayOne(def, set, at)}`, group, ast: set,
    apply: line => ({ kind: 'each', each: set, lines: line?.kind === 'each' ? line.lines : [] }),
  }))
}

export const refuseWith = (message: string): Option<string> => ({ words: message, ast: message, apply: line => ({ ...(line as Extract<Line, { kind: 'refuse' }>), message }) })

// ── the slot table: everything a line can hold. Its row in the editor and its sentence are both read from here ──

/**
 * A word of the line, or a slot. `said` is its text in the sentence; a `hidden` part is said but not shown yet.
 * A slot is a dropdown, a value (which a number or text can be typed into), how many, or several ticked values.
 */
export type Part = string | ({ said: string; hidden?: boolean } & (
  | { word: string }
  | { slot: 'pick'; label: string; options: (def: Def) => Option[]; is: (ast: unknown, words: string) => boolean; shown?: string; news?: News[] }
  | { slot: 'value'; label: string; value: Expr; typed?: 'number' | 'text'; options: () => Option<Expr>[]; type: (v: number | string) => Option<Expr>; chance?: (from: number, to: number) => Option<Expr> }
  | { slot: 'count'; value: number; type: (n: number) => Option<number> }
  | { slot: 'values'; values: string[]; chosen: unknown[]; tick: (v: string) => Option<Expr> }
  | { slot: 'grid'; rows: number; cols: number; chosen: string[]; tick: (offset: string) => Option<string>; piece: string }
  | { slot: 'button'; label: string; text: string; option: Option }
))
export type News = NewThing | { kind: 'player' | 'game'; numberOnly: true }

/** Said in the sentence, and shown once the slot before it is chosen. */
const hide = (p: Part): Part => (typeof p === 'string' ? p : { ...p, hidden: true })

const said = (parts: Part[]) => parts.map(p => (typeof p === 'string' ? p : p.said)).filter(Boolean).join(' ')

/** A dropdown; while nothing is chosen it shows what it is for. */
const pick = (label: string, text: string, options: (def: Def) => Option[], is: (ast: unknown, words: string) => boolean,
  { filled = true, news, shown = text }: { filled?: boolean; news?: News[]; shown?: string } = {}): Part =>
  ({ slot: 'pick', label, said: text, options, is, shown: filled ? shown : undefined, news })

/** Each calculation's words and the heading it is under. */
const HOW: Record<How, [words: string, group: string]> = {
  count: ['the number of', 'Count'], total: ['the total of', 'Total'], highest: ['the highest', 'Highest or lowest'], lowest: ['the lowest', 'Highest or lowest'],
  '+': ['+', 'Two values'], '-': ['−', 'Two values'], '*': ['×', 'Two values'],
}

/** The right side of a test, the value of a Set or what is given back: one slot, or the parts of a number worked out. */
function value(def: Def, at: At, entry: Entry, v: Expr, into: 'test' | 'set', plain = false): Part[] {
  const work = plain ? null : calcOf(v)
  if (work) return calcParts({ def, at }, work, entry, into)
  const typed = entry.type === 'number' || entry.type === 'text' ? entry.type : undefined
  return [{ slot: 'value', label: into === 'test' ? 'Compared with' : 'Value', said: say(def, v, at), value: v, typed, options: () => rightsFor(def, at, entry, into).filter(o => !plain || !o.work), type: n => literal(at, n, into),
    // Chance is for what happens, not for what is asked.
    ...(into === 'set' && typed === 'number' && at.trigger !== 'worked' ? { chance: random } : {}) }]
}

/** The part with every choice in it passed through `f`. */
function through(p: Part, f: <A>(o: Option<A>) => Option<A>): Part {
  if (typeof p === 'string' || !('slot' in p)) return p
  switch (p.slot) {
    case 'pick': return { ...p, options: d => p.options(d).map(f) }
    case 'value': { const { chance } = p; return { ...p, options: () => p.options().map(f), type: (n: string | number) => f(p.type(n)), ...(chance ? { chance: (a: number, b: number) => f(chance(a, b)) } : {}) } }
    case 'count': return { ...p, type: (n: number) => f(p.type(n)) }
    case 'values': return { ...p, tick: v => f(p.tick(v)) }
    case 'grid': return { ...p, tick: o => f(p.tick(o)) }
    case 'button': return { ...p, option: f(p.option) }
  }
}

/** Where the line is; `line` is needed only by what follows a test of it (the winners). */
interface Ctx { def: Def; at: At; line?: Line }

/** What a test is about, however it is compared: the "what is tested" choice it came from. */
const about = (t: Test) => (t.t === 'cmp' ? t.left : t.t === 'oneOf' ? t.value : t.t === 'near' ? 'near' : t.set)

const left = ({ def, at }: Ctx, t: Test, text: string): Part => pick('What is tested', text, d => conditionLefts(d, at),
  ast => same(about(ast as Test), about(t)), { filled: !(t.t === 'cmp' && isHole(t.left)), news: ['player', 'game'], shown: t.t === 'cmp' ? say(def, t.left, at) : 'Advanced' })

/** The operator and what it compares with. */
function compare({ def, at }: Ctx, entry: Entry, op: Cmp, right: Expr, numbers: boolean): Part[] {
  const far = isDistance(entry.path)
  return [pick('Compare', (far && FAR[op]) || sayOp(op, numbers), () => operatorsFor(entry.type, at, far), ast => ast === op, { shown: 'Compare' }), ...value(def, at, entry, right, 'test')]
}

// ── numbers worked out ─────────────────────────────────────────────────────

/** The number properties a calculation can go through, by kind of piece; a worked-out value is not found from itself. */
const numbers = (def: Def, at: At) => def.components.flatMap(c => properties(def, { on: 'piece', id: c.id })
  .filter(p => p.type === 'number' && !(at.owner.on === 'piece' && at.owner.id === c.id && p.id === at.ref?.split('.')[2])).map(p => ({ kind: c.id, p })))

/** Each of its choices puts the whole new value into the slot it stands in. */
function calcParts(c: Ctx, work: Calc, entry: Entry, into: 'test' | 'set'): Part[] {
  const { def, at } = c
  const { how, set } = work
  const put = (v: Expr): Option['apply'] => (into === 'set' ? intoDo({ value: v }) : intoTest(at, { right: v }))
  const to = <A>(words: string, ast: A, next: Partial<Calc>, more: Partial<Option<A>> = {}): Option<A> => ({ words, ast, apply: put(writeCalc({ ...work, ...next })), ...more })
  const arithmetic = ARITHMETIC.includes(how)
  const hows = (): Option<How | 'value'>[] => [
    { words: 'a value', ast: 'value', apply: put(HOLE) },
    ...(Object.keys(HOW) as How[]).map(h => ({ words: HOW[h][0], group: HOW[h][1], ast: h, apply: put(writeCalc(ARITHMETIC.includes(h)
      ? calc(h, arithmetic ? work : {}) : calc(h, arithmetic ? {} : { set, where: work.where, prop: h === 'count' ? '' : work.prop }))) })),
  ]
  const which = pick('Calculation', HOW[how][0], hows, ast => ast === how)
  if (arithmetic) {
    const side = (key: 'a' | 'b') => value(def, at, { ...entry, type: 'number' }, work[key], 'set', true)
      .map(p => through(p, o => ({ ...o, apply: put(writeCalc({ ...work, [key]: o.ast as Expr })) })))
    return [...side('a'), which, ...side('b')]
  }
  const all = numbers(def, at)
  const chosen = all.find(x => x.p.id === work.prop && (isHole(set) || x.kind === kindOfSet(def, set)))
  const holds = (s: Expr) => how === 'count' || !work.prop || (!isPlayers(s) && all.some(x => x.p.id === work.prop && x.kind === kindOfSet(def, s)))
  const property: Part[] = how === 'count' ? [] : [
    pick('Property', chosen ? chosen.p.name : '…', () => all.map(x => {
      // A set of another kind is chosen again.
      const fits = isHole(set) || kindOfSet(def, set) === x.kind
      return to(def.components.length > 1 ? `${kindName(def, x.kind)} ${x.p.name}` : x.p.name, `${x.kind}.${x.p.id}`, { prop: x.p.id, ...(fits ? {} : { set: HOLE, where: NO_TESTS }) })
    }), ast => ast === `${chosen?.kind}.${work.prop}`, { filled: !!chosen, shown: 'property' }),
    'of',
  ]
  const words = isHole(set) ? '…' : sayOne(def, set, at, true)
  const counted: SetTest = { t: 'count', set, where: work.where, op: '>=', right: HOLE }
  const over = (): Option<Expr>[] => sets(def, at).filter(o => holds(o.set)).map(o => ({ words: setWords(def, at, o.set, o.group), group: o.group, ast: o.set,
    apply: put(writeCalc({ ...work, set: o.set, where: same(o.set, set) ? work.where : NO_TESTS })) }))
  // The filter is edited as the one test of a line of its own, and put back into the value.
  const own: Line = { kind: 'where', cond: { join: 'and', tests: [counted] } }
  const filter = (isHole(set) ? [] : whereParts(c, counted, true)).map(p => through(p, o => ({ ...o, apply: (line, i) => {
    const made = (o.apply(own, 0) as Extract<Line, { kind: 'where' }>).cond.tests[0] as typeof counted
    return put(writeCalc({ ...work, where: made.where }))(line, i)
  } })))
  return [which, ...property, pick('Which', words, over, ast => same(ast, set), { filled: !isHole(set), shown: words }), ...filter]
}

/**
 * The filter of what a test or a calculation goes through, put to each: "+ where" until there is one. `short` names only
 * the property ("where Colour is Red").
 */
function whereParts(c: Ctx, t: SetTest, short: boolean): Part[] {
  const { def, at } = c
  const inner: At = { ...at, within: t.set }
  const [first, ...more] = t.where.tests
  const filter = (text: string, label: string, tests: Test[]): Part => ({ slot: 'button', said: '', text, label,
    option: { words: text, ast: tests, apply: (line, i = 0) => editTest(line, i, at, old => asStored(def, at, { ...asSet(def, at, old!)!, where: { join: 'and', tests } })) } })
  if (!first) return [filter('+ where', 'Add where', [EMPTY])]
  const rest = testParts({ ...c, at: inner }, first)
  const own = first.t === 'cmp' ? pathOf(first.left) : first.t === 'oneOf' ? pathOf(first.value) : null
  if (short && own?.[0] === 'x' && own.length === 2) rest[0] = { ...(rest[0] as Exclude<Part, string>), said: propFor(def, inner, 'x', own[1]!)?.name ?? own[1]! }
  return [{ said: short && t.t === 'any' ? '' : 'where', word: 'where' }, ...rest, filter('− where', 'Remove where', []),
    ...(more.length ? [{ said: `${t.where.join} ${more.map(m => said(testParts({ ...c, at: inner }, m))).join(` ${t.where.join} `)}`, word: `${t.where.join} more (Advanced)` }] : [])]
}

/**
 * "any", "no" or "how many", then the set, then, when one is added, the filter each is put to. Without one it reads "no Gem
 * is on Field"; with one, `short` says "any Item's Cost > 1".
 */
function ofSet(c: Ctx, t: SetTest, word: string, short: boolean): Part[] {
  const { def, at } = c
  const [first] = t.where.tests
  const one = sayOne(def, t.set, at, t.t === 'count' && !first)
  // With nothing asked of them, the sentence says where the pieces are: "a Pawn is on the chosen space".
  const bare = !first && !isPlayers(t.set)
  const name = bare ? sayKind(def, t.set, t.t === 'count') : ''
  const spot = bare ? sayAt(def, t.set, at) : ''
  const stated = !bare ? one : t.t === 'count' ? one : `${t.not ? name : a(name)} is ${spot || 'anywhere'}`
  const count = t.t === 'count' ? compare(c, entryFor(def, at, call('count', t.set)), t.op, t.right, true) : []
  const many = (words: string, make: (old: SetTest) => SetTest): Option<string> => ({ words, ast: words,
    apply: (line, i = 0) => editTest(line, i, at, old => asStored(def, at, make(asSet(def, at, old!)!))) })
  const how = pick('Any, no or how many', word, () => [
    ...(['any', 'no'] as const).map(w => many(w, old => ({ t: 'any', not: w === 'no', set: old.set, where: old.where }))),
    many('how many', old => (old.t === 'count' ? old : { t: 'count', set: old.set, where: old.where, op: '==', right: HOLE })),
  ], ast => ast === (t.t === 'count' ? 'how many' : t.not ? 'no' : 'any'))
  // "a Pawn is …" needs no word before it.
  if (bare && t.t === 'any' && !t.not) (how as { said: string }).said = ''
  return [how, left(c, t, short ? `${one}'s` : stated), ...whereParts(c, t, short), ...count]
}

const TESTS: { [K in Test['t']]: (c: Ctx, t: Extract<Test, { t: K }>) => Part[] } = {
  near: ({ def, at }, t) => {
    const kind = kindName(def, kindOfRoot(def, at, 'this'))
    const board = def.boards?.find(b => b.id === spaceRoot(def, at, 'target'))
    const parts: Part[] = [
      pick('What is tested', `${say(def, t.space, at)} is`, d => conditionLefts(d, at), ast => (ast as Test).t === 'near', { shown: 'where the chosen space is' }),
      pick('Where it is', REL_WORDS[t.rel], () => relations(at), ast => ast === t.rel),
      `this ${kind}`,
    ]
    if (t.rel !== 'painted') return parts
    const spelled = t.offsets.map(sayStep).join(', ')
    return [...parts, { slot: 'grid', said: spelled ? `(${spelled})` : '(…)', rows: board?.generate.rows ?? 1, cols: board?.generate.cols ?? 1,
      chosen: t.offsets, tick: o => step(at, o), piece: kind }]
  },
  cmp: (c, t) => {
    const counted = asSet(c.def, c.at, t)
    if (counted) return ofSet(c, counted, 'the number of', false)
    const far = isDistance(t.left)
    const subject = far ? `${say(c.def, (t.left as { args: Expr[] }).args[1]!, c.at)} is` : say(c.def, t.left, c.at)
    const parts = [left(c, t, subject), ...compare(c, entryFor(c.def, c.at, t.left), t.op, t.right, numeric(c.def, t.left, t.right, c.at)),
      ...(far ? [{ said: 'steps away', word: `steps from this ${kindName(c.def, kindOfRoot(c.def, c.at, 'this'))}` }] : [])]
    // The operator always stands between the two sides; the right side opens once the left is chosen.
    return isHole(t.left) ? [parts[0]!, parts[1]!, ...parts.slice(2).map(hide)] : parts
  },
  oneOf: (c, t) => {
    const entry = entryFor(c.def, c.at, t.value)
    return [
      left(c, t, say(c.def, t.value, c.at)),
      pick('Compare', `is one of ${t.of.map(v => say(c.def, lit(v), c.at)).join(', ')}`, () => operatorsFor(entry.type, c.at), ast => ast === 'oneOf', { shown: 'Compare' }),
      { slot: 'values', said: '', values: entry.values ?? [], chosen: t.of, tick: v => literal(c.at, v, 'test') },
    ]
  },
  any: (c, t) => {
    const [only, more] = t.where.tests
    const p = only?.t === 'cmp' ? pathOf(only.left) : null
    return ofSet(c, t, t.not ? 'no' : 'any', !more && p?.[0] === 'x' && p.length === 2)
  },
  count: (c, t) => ofSet(c, t, 'the number of', false),
}

export const testParts = (c: Ctx, t: Test): Part[] => (TESTS[t.t] as (c: Ctx, t: Test) => Part[])(c, t)

/** A condition as one sentence; a distance and a straight line to the same space are said as one. */
function sayCond(def: Def, c: Cond, at: At): string {
  const far = c.join === 'and' ? c.tests.findIndex(t => t.t === 'cmp' && isDistance(t.left)) : -1
  const straight = far < 0 ? -1 : c.tests.findIndex(t => t.t === 'near' && t.rel === 'line')
  return c.tests.flatMap((t, i) => (i === straight ? [] : [said(testParts({ def, at }, t)) + (i === far && straight >= 0 ? ' (straight)' : '')])).join(` ${c.join} `)
}

function numeric(def: Def, leftSide: Expr, right: Expr, at: At): boolean {
  if (typeof right === 'number' || (isNode(leftSide) && leftSide.op === 'call' && leftSide.fn === 'count')) return true
  const p = pathOf(leftSide)
  if (p?.[0] === 'old' || p?.[0] === 'new') return at.event?.prop?.type === 'number'
  if (!p || p.length < 2) return properties(def, { on: 'game' }).some(v => v.id === p?.[0] && v.type === 'number')
  return propFor(def, at, p[0]!, p[p.length - 1]!)?.type === 'number'
}

const DOS: { [K in Do['do']]: (c: Ctx, d: Extract<Do, { do: K }>) => Part[] } = {
  pass: () => ['End the turn'],
  give: ({ def, at }, d) => {
    // Its type is the worked-out property's.
    const own = properties(def, at.owner).find(p => p.id === at.ref!.split('.')[2])!
    return value(def, at, { path: HOLE, words: '', type: own.type, group: '', writable: false, ...(own.values ? { values: own.values } : {}) }, d.value, 'set')
  },
  set: ({ def, at }, d) => {
    const empty = isHole(d.target)
    const entry = empty ? undefined : entryFor(def, at, d.target)
    const target = pick('What changes', say(def, d.target, at), n => setTargets(n, at, d.how),
      ast => same((ast as typeof d).target, d.target), { filled: !empty, news: d.how === 'to' ? ['player', 'game'] : [{ kind: 'player', numberOnly: true }, { kind: 'game', numberOnly: true }] })
    // Only a number can be added to, so only it has the choice of verb.
    const verb: Part = empty || entry!.type === 'number'
      ? pick('How it changes', HOW_WORDS[d.how], n => setHows({ ...entryFor(n, at, d.target), type: 'number' }), ast => ast === d.how)
      : HOW_WORDS[d.how]
    const to: Part[] = entry ? value(def, at, entry, d.value, 'set') : [{ said: say(def, d.value, at), word: '…' }]
    return d.how === 'to' ? [verb, target, 'to', ...to] : [verb, ...to, d.how === 'add' ? 'to' : 'from', target]
  },
  move: ({ def, at }, d) => {
    const from = say(def, d.what, at)
    const whole = pathOf(d.what) !== null && (allPlaces(def).some(z => z.id === pathOf(d.what)!.at(-1)) || !!spaceRoot(def, at, pathOf(d.what)![0]!))
    const what = d.top === 1 ? `the top of ${from}` : typeof d.top === 'number' ? `the top ${d.top} of ${from}`
      : d.top !== undefined ? `${say(def, d.top, at)} from the top of ${from}` : whole ? `everything in ${from}` : from
    return [
      'Move',
      pick('What moves', what, n => moveWhats(n, at), ast => { const o = ast as typeof d; return same(o.what, d.what) && (o.top !== undefined) === (d.top !== undefined) },
        { filled: !isHole(d.what), news: ['place'], shown: from }),
      ...(typeof d.top === 'number' ? [{ slot: 'count' as const, said: '', value: d.top, type: moveCount }] : []),
      'to',
      pick('Where it goes', `${d.bottom ? 'the bottom of ' : ''}${say(def, d.to, at)}`, n => moveWheres(n, at),
        (ast, words) => same(ast, d.to) && words.startsWith('the bottom of ') === !!d.bottom, { filled: !isHole(d.to), news: ['place'], shown: say(def, d.to, at) }),
    ]
  },
  shuffle: ({ def, at }, d) => ['Shuffle', pick('Place', say(def, d.place, at), n => shufflePlaces(n, at), ast => same(ast, d), { filled: !isHole(d.place), news: ['place'] })],
  run: ({ def, at }, d) => ['Run', pick('Ruleset', d.ruleset ? `“${rulesetName(def, `procedures.${d.ruleset}`)}”` : '…', n => runTargets(n, at), ast => same(ast, d),
    { filled: !!d.ruleset, news: ['ruleset'], shown: d.ruleset })],
  raise: ({ def }, d) => ['Raise', pick('Event', d.event ? `“${namedEvents(def).find(e => e.id === d.event)?.name ?? d.event}”` : '…', raiseTargets, ast => same(ast, d),
    { filled: !!d.event, news: ['event'], shown: d.event })],
  end: ({ def, at, line }, d) => [{ said: 'End the game,', word: 'End the game, winner' },
    pick('Winner', sayWinners(def, d.winners, at), n => endWinners(n, at, line), ast => same(ast, d),
      { filled: !(d.winners.who === 'player' && isHole(d.winners.player)), news: [{ kind: 'player', numberOnly: true }], shown: 'players who match' })],
}

export const doParts = (c: Ctx, d: Do): Part[] => (DOS[d.do] as (c: Ctx, d: Do) => Part[])(c, d)

export function eachParts(def: Def, at: At, set: Expr): Part[] {
  const text = `each ${sayOne(def, set, at)}`
  return ['For', pick('Each', text, d => forEachSets(d, at), ast => same(ast, set), { filled: !isHole(set), news: ['place'] })]
}

/** `alone`: the only line of a worked-out value, which is then just what it is. */
export function lineWords(def: Def, line: Line, at: At, alone = false): string {
  const sayDo = (d: Do) => said(doParts({ def, at }, d))
  const gives = line.kind === 'if' && line.then[0]?.do === 'give' ? sayDo(line.then[0]) : null
  if (gives !== null) return otherwise(line) ? `${alone ? '' : 'Otherwise → give back '}${gives}` : `If ${sayCond(def, (line as Extract<Line, { kind: 'if' }>).cond, at)} → give back ${gives}`
  switch (line.kind) {
    case 'where': return line.cond.tests.length ? `A space where ${sayCond(def, line.cond, at)}` : 'Any space'
    case 'do': return sayDo(line.do)
    case 'if': return `If ${sayCond(def, line.cond, at)} → ${[...line.then.map(sayDo), ...(line.stop ? ['Stop'] : [])].join('. ')}`
    case 'refuse': return `If ${sayCond(def, line.cond, at)} → Refuse “${line.message}”`
    case 'each': {
      const inner: At = { ...at, loop: line.each }
      return `${said(eachParts(def, at, line.each))} → ${line.lines.map(l => lineWords(def, l, inner)).join('. ')}`
    }
    default: return 'Advanced'
  }
}
