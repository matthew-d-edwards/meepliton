// The one source of every dropdown: what is in reach of the object a ruleset sits on, and the slot options made from it.
// Nothing is guessed from names.
import { call, get, lit, litOf, pathOf, ref, same, type Expr } from './ast'
import { eventInfo, kindIn, kindsIn, namedEvents } from './events'
import { withCond } from './lineEdits'
import { HOLE, type Cmp, type Cond, type Do, type Line, type Test, type Winners } from './lines'
import { kindName, kindOf, namedRulesets, pieceProps, vars, type Def, type Prop, type RulesetRef, type T } from './objects'
import { isPlayers, kindOfRoot, say, sayOne, sayOp, zoneOf, type At } from './words'

export type { At }

export interface Entry { path: Expr; words: string; type: T; values?: string[]; kind?: string; writable: boolean; group: string }

export function atFor(def: Def, at: RulesetRef): At {
  const action = def.actions.find(a => `actions.${a.id}` === at)
  if (action) {
    const kind = kindOf(def, action)
    return { owner: kind ? { on: 'piece', id: kind } : { on: 'game' }, trigger: 'method', ref: at }
  }
  const event = eventInfo(def, at)
  if (event) return { owner: event.on, trigger: event.name === 'happens' ? 'ruleset' : 'event', event, ref: at }
  return { owner: { on: 'game' }, trigger: at === 'setup' ? 'event' : 'ruleset', ref: at }
}

export function reach(def: Def, at: At): Entry[] {
  const out: Entry[] = []
  const add = (path: Expr, type: T, group: string, more: Partial<Entry> = {}) => out.push({ path, words: say(def, path, at), type, group, writable: false, ...more })
  const prop = (base: Expr, p: Prop, group: string) => add(get(base, p.id), p.type, group, { writable: !p.fixed, ...(p.values ? { values: p.values } : {}) })
  const player = (root: string, group: string, writable = false) => {
    add(ref(root), 'player', group, { writable })
    vars(def, 'player').forEach(p => prop(ref(root), p, group))
    def.zones.filter(z => z.scope === 'player').forEach(z => add(get(ref(root), z.id), 'place', 'Places'))
  }
  const piece = (root: string, group: string) => {
    const kind = kindOfRoot(def, at, root)
    add(ref(root), 'piece', group, { kind })
    pieceProps(def, kind).forEach(p => prop(ref(root), p, group))
  }
  const kindWord = (root: string) => kindName(def, kindOfRoot(def, at, root))

  // What the line is going through comes first: inside For each, "their Hand" is what is usually meant.
  if (at.loop) isPlayers(at.loop) ? player('each', 'That player') : piece('each', `Each ${kindWord('each')}`)
  if (at.within) isPlayers(at.within) ? player('x', 'Player tested') : piece('x', `That ${kindWord('x')}`)
  if (at.owner.on === 'piece' && at.trigger === 'method') {
    piece('this', `This ${kindWord('this')}`)
    add(call('owner', ref('this')), 'player', `This ${kindWord('this')}`)
  }
  // What the event gives.
  const event = at.event
  switch (event?.name) {
    case 'arrive':
    case 'leave': {
      const [here, there] = event.name === 'arrive' ? ['to', 'from'] as const : ['from', 'to'] as const
      piece('piece', event.name === 'arrive' ? 'The piece that arrived' : 'The piece that left')
      add(ref(there), 'place', 'The move')
      add(ref(here), 'place', 'Places')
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
    case 'before': player('me', 'The mover'); break
  }
  // `me` is nothing in setup and in rules, so there it is the current player.
  if (at.trigger === 'method') {
    player('me', 'Me')
    add(ref('current'), 'player', 'The game', { writable: true })
  } else player('current', event?.name === 'turn' ? 'Player whose turn it is' : 'Current player', true)
  vars(def, 'shared').forEach(p => add(ref(p.id), p.type, 'The game', { writable: true, ...(p.values ? { values: p.values } : {}) }))
  def.zones.filter(z => z.scope === 'shared').forEach(z => add(ref(z.id), 'place', 'Places'))
  return out
}

// ── slot options ───────────────────────────────────────────────────────────

/** A choice in a dropdown. `apply` puts it into test or outcome `i` of a line (none: a new line). */
export interface Option<A = unknown> { words: string; group?: string; ast: A; apply(line?: Line, i?: number): Line }

const places = (entries: Entry[]) => entries.filter(e => e.type === 'place')
const root = (e: Entry) => pathOf(e.path)?.[0]
const isCurrent = (e: Expr) => pathOf(e)?.join('.') === 'current'

const condOf = (line?: Line): Cond | null => (line?.kind === 'if' || line?.kind === 'refuse' ? line.cond : null)

function editCond(line: Line | undefined, f: (c: Cond | null) => Cond): Line {
  if (line?.kind === 'if' || line?.kind === 'refuse') return withCond(line, f(line.cond))
  return { kind: 'if', cond: f(null), then: [] }
}

/** Test `i` of the line's condition; inside "any / no / how many", the first test of that one. */
function editTest(line: Line | undefined, i: number, at: At, f: (t?: Test) => Test): Line {
  return editCond(line, c => {
    const tests = [...(c?.tests ?? [])]
    const t = tests[i]
    if (at.within && (t?.t === 'any' || t?.t === 'count')) tests[i] = { ...t, where: { ...t.where, tests: [f(t.where.tests[0]), ...t.where.tests.slice(1)] } }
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
  return same(value, HOLE) || typeof litOf(value) === typed || rightsFor(def, at, entry, 'test').some(o => same(o.ast, value))
}

/** The new thing to test, keeping the other slots of the old test wherever they still fit. */
function keeping(def: Def, at: At, old: Test | undefined, next: Test): Test {
  if (!old) return next
  if (next.t === 'any' || next.t === 'count') {
    if (old.t !== 'any' && old.t !== 'count') return next
    // "any", "no" or "how many" chosen again keeps what it is asked of.
    if (same(next.set, HOLE)) next = { ...next, set: old.set }
    if (!same(old.set, next.set)) return next
    return next.t === 'count' && old.t === 'count' ? { ...old, set: next.set } : { ...next, where: old.where }
  }
  if (next.t !== 'cmp' || old.t === 'any') return next
  const entry = entryFor(def, at, next.left)
  if (old.t === 'oneOf') return entry.type === 'list' && old.of.every(v => entry.values?.includes(String(v))) ? { ...old, value: next.left } : next
  return { ...next, op: operatorsFor(entry.type, at).some(o => o.ast === old.op) ? old.op : next.op, right: fits(def, at, entry, old.right) ? old.right : HOLE }
}

const testOption = (def: Def, words: string, group: string, at: At, test: Test): Option<Test> =>
  ({ words, group, ast: test, apply: (line, i = 0) => editTest(line, i, at, old => keeping(def, at, old, test)) })
const doOption = (words: string, make: (old?: Do) => Do, group?: string): Option<Do> => ({ words, group, ast: make(), apply: (line, i = 0) => editDo(line, i, make) })

const EMPTY: Test = { t: 'cmp', left: HOLE, op: '==', right: HOLE }

/** The verbs a line, or (with `line`) one more outcome of it, can start with. Its slots start empty. */
export function verbs(at: At, line?: Line, refusable?: boolean): Option<string>[] {
  const make = (words: string, apply: Option['apply']): Option<string> => ({ words, ast: words, apply })
  const does = (words: string, d: Do) => make(words, (l, i = 0) => editDo(l, i, () => d))
  const test: Cond = { join: 'and', tests: [EMPTY] }
  // Before a piece is put somewhere, the only thing to do is refuse it.
  if (at.event?.name === 'before') return [make('If…', () => ({ kind: 'refuse', cond: test, message: '' }))]
  const set = (how: 'to' | 'add' | 'subtract'): Do => ({ do: 'set', target: HOLE, how, value: HOLE })
  return [
    ...(line ? [] : [make('If…', () => ({ kind: 'if', cond: test, then: [] }))]),
    // A line of its own: it goes above the other lines of the method.
    ...(line || at.loop || at.trigger !== 'method' ? [] : [make('Refuse', () => ({ kind: 'refuse', cond: test, message: '' }))]),
    does('Set', set('to')),
    does('Add', set('add')),
    does('Subtract', set('subtract')),
    does('Move', { do: 'move', what: HOLE, to: HOLE }),
    does('Shuffle', { do: 'shuffle', place: HOLE }),
    does('Run', { do: 'run', ruleset: '' }),
    does('Raise', { do: 'raise', event: '' }),
    does('End the turn', { do: 'pass' }),
    does('End the game', { do: 'end', winners: { who: 'player', player: HOLE } }),
    ...(line || at.loop ? [] : [make('For each', () => ({ kind: 'each', each: HOLE, lines: [] }))]),
    ...(refusable ? [make('Refuse', l => ({ kind: 'refuse', cond: condOf(l)!, message: '' }))] : []),
  ]
}

/** Refuse is for the top lines of a method: an If with no outcome yet, with only Refuse lines above it. */
export function canRefuse(at: At, lines: Line[], index: number): boolean {
  const line = lines[index]
  return line?.kind === 'if' && line.then.length === 0 && at.trigger === 'method' && !at.loop &&
    lines.slice(0, index).every(l => l.kind === 'refuse' || l.kind === 'rawRefuse')
}

const equals = (e: Entry): Test => ({ t: 'cmp', left: e.path, op: '==', right: HOLE })
/** "me" or "this card" on its own is not something to test; of places, only where a moved piece was or went. */
const testable = (e: Entry) => (e.type === 'place' ? e.group === 'The move' : !['me', 'this', 'each', 'x', 'piece', 'thing', 'player'].includes(pathOf(e.path)?.join('.') ?? ''))

/** The pieces in a place, split by kind where more than one kind can be there. */
function setsIn(def: Def, at: At, place: Expr): Expr[] {
  const can = kindsIn(def, zoneOf(at, place))
  if (def.components.length < 2 || can.length === 1) return [place]
  return (can.length ? can : def.components.map(c => c.id)).map(k => kindIn(place, k))
}

/** What can be gone through or asked about, besides the players. */
const pieceSets = (def: Def, at: At): { set: Expr; group: string }[] => [
  ...places(reach(def, at)).flatMap(p => setsIn(def, at, p.path)).map(set => ({ set, group: 'Places' })),
  ...def.components.map(c => ({ set: call('pieces', lit(c.id)), group: 'Every piece of a kind' })),
]

/** What an If can be about. With `at.within` set: what "any / no / how many" can test. */
export function conditionLefts(def: Def, at: At): Option<Test>[] {
  const entries = reach(def, at)
  if (at.within) return entries.filter(e => root(e) === 'x' && testable(e)).map(e => testOption(def, e.words, e.group, at, equals(e)))
  const simple = entries.filter(testable).map(e => testOption(def, e.words, e.group, at, equals(e)))
  // Of the move's own two places only "this place" is counted, and only where it has no name of its own (one per player).
  const here = def.zones.find(z => z.id === at.event?.zone)?.scope === 'player' ? (at.event?.name === 'leave' ? 'from' : 'to') : ''
  const counts = places(entries).filter(p => !['to', 'from'].includes(root(p)!) || root(p) === here).map(p => {
    const left = call('count', p.path)
    return testOption(def, say(def, left, at), 'Places', at, { t: 'cmp', left, op: '==', right: HOLE })
  })
  // One entry each; what it is asked of is picked next (`testSets`).
  const where: Cond = { join: 'and', tests: [EMPTY] }
  const sets = ([
    ['any …', { t: 'any', not: false, set: HOLE, where }],
    ['no …', { t: 'any', not: true, set: HOLE, where }],
    ['how many …', { t: 'count', set: HOLE, where, op: '>=', right: HOLE }],
  ] satisfies [string, Test][]).map(([words, test]) => testOption(def, words, 'Any, none, how many', at, test))
  return [...simple, ...counts, ...sets]
}

/** What "any", "no" or "how many" can be asked of. */
export function testSets(def: Def, at: At, test: Extract<Test, { t: 'any' | 'count' }>): Option<Test>[] {
  return [{ set: ref('players'), group: 'Players' }, ...pieceSets(def, at)].map(({ set, group }) =>
    testOption(def, `${sayOne(def, set, at)}${group === 'Every piece of a kind' ? ' anywhere' : ''}`, group, at, { ...test, set }))
}

/** The entry for a test's left side; a count is a number. */
export function entryFor(def: Def, at: At, e: Expr): Entry {
  return reach(def, at).find(x => same(x.path, e)) ?? { path: e, words: say(def, e, at), type: 'number', group: '', writable: false }
}

export function operatorsFor(type: T, at: At): Option<Cmp | 'oneOf'>[] {
  const ops: Cmp[] = type === 'number' ? ['==', '!=', '<', '<=', '>', '>='] : ['==', '!=']
  const out: Option<Cmp | 'oneOf'>[] = ops.map(op => ({
    words: sayOp(op, type === 'number'), ast: op,
    apply: (line, i = 0) => editTest(line, i, at, t => {
      if (t?.t === 'oneOf') return { t: 'cmp', left: t.value, op, right: t.of.length ? lit(t.of[0]!) : HOLE }
      if (t?.t === 'cmp' || t?.t === 'count') return { ...t, op }
      throw new Error('This test has no operator.')
    }),
  }))
  if (type === 'list') out.push({
    words: 'is one of', ast: 'oneOf',
    apply: (line, i = 0) => editTest(line, i, at, t =>
      t?.t === 'cmp' ? { t: 'oneOf', value: t.left, of: same(t.right, HOLE) ? [] : [(t.right as { value: string }).value] } : t!),
  })
  return out
}

/** A typed-in value, for the right side of a test or the value of a Set. */
export function literal(at: At, value: number | string | boolean, into: 'test' | 'set', words = String(value)): Option<Expr> {
  const v = lit(value)
  return {
    words, ast: v,
    apply: (line, i = 0) => into === 'set'
      ? editDo(line, i, d => ({ ...(d as Extract<Do, { do: 'set' }>), value: v }))
      : editTest(line, i, at, t => {
        // "is one of" takes several: choosing a value adds or removes it.
        if (t?.t === 'oneOf') return { ...t, of: t.of.includes(value) ? t.of.filter(x => x !== value) : [...t.of, value] }
        return { ...(t as Extract<Test, { t: 'cmp' }>), right: v }
      }),
  }
}

/** The values of a list, yes and no, and everything of the same type. Numbers and text are also typed in: `literal`. */
export function rightsFor(def: Def, at: At, entry: Entry, into: 'test' | 'set'): Option<Expr>[] {
  const fixed = entry.type === 'list' ? (entry.values ?? []).map(v => literal(at, v, into))
    : entry.type === 'yesno' ? [literal(at, true, into, 'yes'), literal(at, false, into, 'no')] : []
  const other = (words: string, path: Expr, group: string): Option<Expr> => ({
    words, group, ast: path,
    apply: (line, i = 0) => into === 'set'
      ? editDo(line, i, d => ({ ...(d as Extract<Do, { do: 'set' }>), value: path }))
      : editTest(line, i, at, t => ({ ...(t as Extract<Test, { t: 'cmp' }>), right: path })),
  })
  // Lists go together when one holds all the other's words; a value set must fit what it is set on.
  const within = (a: string[] = [], b: string[] = []) => a.every(v => b.includes(v))
  const peers = reach(def, at).filter(e => e.type === entry.type && !same(e.path, entry.path) &&
    (e.type !== 'list' || within(e.values, entry.values) || (into === 'test' && within(entry.values, e.values))))
  const turns = entry.type !== 'player' ? [] : (['next', 'prev'] as const).map(fn => other(say(def, call(fn, ref('current')), at), call(fn, ref('current')), 'The game'))
  return [...fixed, ...turns, ...peers.map(e => other(e.words, e.path, e.group))]
}

/** What Set (any property) or Add and Subtract (numbers) can change. */
export function setTargets(def: Def, at: At, how: 'to' | 'add' | 'subtract' = 'to'): (Option<Do> & { entry: Entry })[] {
  return reach(def, at).filter(e => e.writable && (how === 'to' || e.type === 'number')).map(e => ({
    ...doOption(isCurrent(e.path) ? "the game's current player" : e.words, old => {
      const was = old?.do === 'set' ? old : undefined
      return { do: 'set', target: e.path, how: was?.how ?? how, value: was && fits(def, at, e, was.value) ? was.value : HOLE }
    }, isCurrent(e.path) ? 'The game' : e.group),
    entry: e,
  }))
}

export function setHows(entry: Entry): Option<'to' | 'add' | 'subtract'>[] {
  const hows = entry.type === 'number' ? (['to', 'add', 'subtract'] as const) : (['to'] as const)
  return hows.map(how => ({ words: how === 'to' ? 'Set' : how === 'add' ? 'Add' : 'Subtract', ast: how, apply: (line, i = 0) => editDo(line, i, d => ({ ...(d as Extract<Do, { do: 'set' }>), how })) }))
}

export function moveWhats(def: Def, at: At): Option<Do>[] {
  const entries = reach(def, at)
  const move = (words: string, group: string, what: Expr, top?: number): Option<Do> => doOption(words, old => {
    const { top: had, ...rest }: Extract<Do, { do: 'move' }> = old?.do === 'move' ? old : { do: 'move', what: HOLE, to: HOLE }
    return { ...rest, what, ...(top === undefined ? {} : { top: had ?? top }) }
  }, group)
  return [
    ...entries.filter(e => e.type === 'piece' && ['this', 'each', 'piece', 'thing'].includes(root(e)!)).map(e => move(e.words, e.group, e.path)),
    ...places(entries).map(p => move(`the top of ${p.words}`, 'The top of', p.path, 1)),
    ...places(entries).map(p => move(`everything in ${p.words}`, 'Everything in', p.path)),
  ]
}

/** How many to take from the top, for a move that takes from the top. */
export function moveCount(n: number): Option<number> {
  return { words: String(n), ast: n, apply: (line, i = 0) => editDo(line, i, d => ({ ...(d as Extract<Do, { do: 'move' }>), top: n })) }
}

export function moveWheres(def: Def, at: At): Option<Expr>[] {
  // Going through the players, the current player's own places would give one player everything.
  const theirs = places(reach(def, at)).filter(p => !(isPlayers(at.loop) && ['me', 'current'].includes(root(p)!) && pathOf(p.path)!.length > 1))
  return [false, true].flatMap(bottom => theirs.map(p => ({
    words: bottom ? `the bottom of ${p.words}` : p.words, group: bottom ? 'The bottom of' : 'Places', ast: p.path,
    apply: (line?: Line, i = 0) => editDo(line, i, d => {
      const { bottom: _was, ...move } = d as Extract<Do, { do: 'move' }>
      return { ...move, to: p.path, ...(bottom ? { bottom } : {}) }
    }),
  })))
}

export function shufflePlaces(def: Def, at: At): Option<Do>[] {
  return places(reach(def, at)).map(p => doOption(p.words, () => ({ do: 'shuffle', place: p.path })))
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
    ...vars(def, 'player').filter(p => p.type === 'number').flatMap(p =>
      (['most', 'fewest'] as const).map(who => end(`the player with the ${who} ${p.name}`, { who, prop: p.id }, p.name))),
    end('nobody', { who: 'nobody' }, 'Nobody'),
  ]
}

export function forEachSets(def: Def, at: At): Option<Expr>[] {
  const outer: At = { ...at, loop: undefined }
  return [{ set: ref('players'), group: 'Players' }, ...pieceSets(def, outer)].map(({ set, group }) => ({
    words: sayOne(def, set, at), group, ast: set,
    apply: line => ({ kind: 'each', each: set, lines: line?.kind === 'each' ? line.lines : [] }),
  }))
}

export const refuseWith = (message: string): Option<string> => ({ words: message, ast: message, apply: line => ({ ...(line as Extract<Line, { kind: 'refuse' }>), message }) })
