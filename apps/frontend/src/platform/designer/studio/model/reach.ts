// The one source of every dropdown: what is in reach of the object a ruleset sits on, and the slot options made from it.
// Nothing is guessed from names.
import { boardAt, boards, boardSet, hasForward, isBoard, shapeOf, places as allPlaces, spacesOf, startPlace, WAYS, type Shape } from './boards'
import { askOf, call, get, isNode, lambda, lit, litOf, path, pathOf, ref, same, type Expr } from './ast'
import { a, kindIn, namedEvents, setParts } from './events'
import { behind, between, everyPiece, isDistance, isPiece, isPlace, isTurn, keepPoint, playerWith, pointed, pointedSet, rankOf, readOff, relativeWay, reread, shape, stepped, stepsFrom, way, ahead, wayName } from './point'
import { isConditional, withCond } from './lineEdits'
import { unfinished, ARITHMETIC, calc, calcOf, EMPTY, HOLE, NO_TESTS, isHole, lambdaBody, otherwise, parseWhere, writeCalc, writeCond, type Calc, type Cmp, type Cond, type Do, type How, type Line, type Edge, type Rel, type Ways, type Test, type Winners } from './lines'
import { isRef, kindName, namedRulesets, properties, ruleset, rulesetName, stageName, type Def, type NewThing, type Prop, type RulesetRef, type T } from './objects'
import { boardOf, heldAt, isPlayers, isSpace, kindOfPiece, kindOfRoot, kindOfSet, loopVar, propFor, propName, say, sayAt, sayKind, sayOne, sayOp, sayStep, sayWinners, spaceProps, spaceRoot, type At } from './words'

export type { At }

/** `deep`: read through something remembered. `empty`: a list that may hold nothing yet. */
export interface Entry { path: Expr; words: string; type: T; values?: string[]; kind?: string; writable: boolean; group: string; deep?: boolean; empty?: boolean; moved?: boolean }

export function atFor(def: Def, at: RulesetRef): At {
  const { owner, trigger, event } = ruleset(def, at)
  return { owner, trigger, ref: at, ...(event ? { event } : {}) }
}

export function reach(def: Def, at: At): Entry[] {
  const out: Entry[] = []
  let deep = false
  const add = (path: Expr, type: T, group: string, more: Partial<Entry> = {}) => out.push({ path, words: say(def, path, at), type, group, writable: false, ...(deep ? { deep } : {}), ...more })
  const listed = (p: Prop) => ({ ...(p.values ? { values: p.values } : {}), ...(p.empty ? { empty: true } : {}), ...(p.of ? { kind: p.of } : {}) })
  /** A property; what a remembering one holds is in reach through it, one step deep. */
  const prop = (base: Expr, p: Prop, group: string, through = true) => {
    const path = get(base, p.id)
    add(path, p.type, group, { writable: !p.fixed && p.worked === undefined, ...listed(p) })
    if (through) held(path, p, group)
  }
  const held = (path: Expr, p: Prop, group: string) => {
    const was = deep
    deep = true
    if (p.type === 'player') playerValuesOf(path, group, false)
    if (p.type === 'piece') properties(def, { on: 'piece', id: p.of! }).forEach(q => prop(path, q, group, false))
    deep = was
  }
  /** A place and the values it has. */
  const place = (path: Expr, id: string) => {
    add(path, 'place', 'Places')
    if (!isBoard(def, id)) properties(def, { on: 'place', id }).forEach(p => prop(path, p, 'Places'))
  }
  /** A player's properties and places. */
  const playerValuesOf = (base: Expr, group: string, through = true) => {
    properties(def, { on: 'player' }).forEach(p => prop(base, p, group, through))
    def.zones.filter(z => z.scope === 'player').forEach(z => place(get(base, z.id), z.id))
  }
  const player = (root: string, group: string) => {
    add(ref(root), 'player', group)
    playerValuesOf(ref(root), group)
  }
  const piece = (root: string, group: string) => {
    const kind = kindOfRoot(def, at, root)
    add(ref(root), 'piece', group, { kind })
    properties(def, { on: 'piece', id: kind }).forEach(p => prop(ref(root), p, group))
    // Whose a piece is, where the name does not already say: its owner, else the player whose place it is in.
    if (root !== 'this' && root !== 'self') {
      if (def.components.find(c => c.id === kind)?.scope === 'player') add(get(ref(root), 'owner'), 'player', group)
      else if (def.zones.some(z => z.scope === 'player')) add(call('owner', ref(root)), 'player', group)
    }
  }
  /** A space of a board and what it has. */
  const space = (root: string, group: string) => {
    add(ref(root), 'place', group)
    spaceProps(def, spaceRoot(def, at, root)!).forEach(p => prop(ref(root), p, group))
  }
  const kindWord = (root: string) => kindName(def, kindOfRoot(def, at, root))

  const game = () => {
    // What was chosen before play: read like any value, never changed.
    ;(def.options ?? []).forEach(o => add(get(ref('option'), o.id), o.kind === 'toggle' ? 'yesno' : o.kind === 'choice' ? 'list' : 'number', 'The game',
      o.choices ? { values: o.choices.map(c => c.value) } : {}))
    properties(def, { on: 'game' }).forEach(p => {
      add(ref(p.id), p.type, 'The game', { writable: p.worked === undefined, ...listed(p) })
      held(ref(p.id), p, 'The game')
    })
    allPlaces(def).filter(z => !z.each && !(at.trigger === 'worked' && at.owner.on === 'place' && at.owner.id === z.id)).forEach(z => place(ref(z.id), z.id))
    // A piece that is pointed to; which one is chosen beside it.
    def.components.forEach(c => {
      const of = call('last', kindIn(HOLE, c.id))
      const one = (path: Expr, p: { name: string; type: T; values?: string[] }, writable: boolean) => out.push({
        path, words: `${a(kindName(def, c.id))}'s ${p.name}`, type: p.type, group: 'Pieces', writable, kind: c.id, ...(p.values ? { values: p.values } : {}) })
      properties(def, { on: 'piece', id: c.id }).filter(p => !isRef(p.type)).forEach(p => one(get(of, p.id), p, !p.fixed && p.worked === undefined))
      if (c.scope === 'player') one(get(of, 'owner'), { name: 'owner', type: 'player' }, false)
      else if (def.zones.some(z => z.scope === 'player')) one(call('owner', of), { name: 'owner', type: 'player' }, false)
    })
  }

  // What the line is going through comes first: inside For each, "their Hand" is what is usually meant.
  const through = (root: string, set: Expr) => (boardSet(set) ? space(root, 'Spaces') : isPlayers(set) ? player(root, 'Players') : piece(root, 'Pieces'))
  ;(at.loops ?? []).map((set, i) => [loopVar(i), set] as const).reverse().forEach(([root, set]) => through(root, set))
  if (at.within) through('x', at.within)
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
    if (own.on !== 'player') player('current', 'Players')
    game()
    const id = at.ref!.split('.')[2]!
    const self = own.on === 'player' ? `player.${id}` : own.on === 'game' ? id : `self.${id}`
    const same_ = (p: string[] | null) => p?.join('.') === self || (own.on === 'place' && p?.join('.') === `${own.id}.${id}`)
    return out.filter(e => !same_(pathOf(e.path)))
  }
  if (at.owner.on === 'piece' && at.trigger === 'method') {
    piece('this', `This ${kindWord('this')}`)
    const stands = fromBoard(def, at)
    if (stands) spaceProps(def, stands).forEach(p => prop(here(), p, `This ${kindWord('this')}'s space`))
    add(def.components.find(c => c.id === kindOfRoot(def, at, 'this'))?.scope === 'player' ? get(ref('this'), 'owner') : call('owner', ref('this')), 'player', `This ${kindWord('this')}`)
  }
  // Any method may also pick a space of a board.
  if (at.trigger === 'method' && spaceRoot(def, at, 'target')) {
    space('target', 'The chosen space')
    if (fromBoard(def, at) === spaceRoot(def, at, 'target')) add(stepsFrom(shapeOf(boardAt(def, spaceRoot(def, at, 'target')!)), here(), ref('target')), 'number', 'The chosen space')
  }
  for (const x of asksIn(def, at)) {
    const sort = askOf(x.name)!.sort
    if (sort === 'number') add(ref(x.name), 'number', 'Chosen')
    else if (sort === 'player') player(x.name, 'Chosen')
    else if (sort === 'choice') add(ref(x.name), 'list', 'Chosen', { values: x.values })
    else if (sort === 'piece' || subject(at, x.name)) piece(x.name, 'Chosen')
  }
  // What the event gives.
  const event = at.event
  switch (event?.name) {
    case 'arrive':
    case 'leave': {
      const [here, there] = event.name === 'arrive' ? ['to', 'from'] as const : ['from', 'to'] as const
      piece('piece', 'Pieces')
      add(ref(there), 'place', 'Places', { moved: true })
      if (isBoard(def, event.zone!)) space(here, 'This space')
      else add(ref(here), 'place', 'Places')
      if (def.zones.find(z => z.id === event.zone)?.scope === 'player') add(call('owner', ref(here)), 'player', 'This place')
      break
    }
    case 'moves':
      piece('piece', `This ${kindWord('piece')}`)
      add(ref('from'), 'place', 'Places', { moved: true })
      add(ref('to'), 'place', 'Places', { moved: true })
      break
    case 'changes':
      if (event.prop) for (const word of ['old', 'new']) add(ref(word), event.prop.type, `This ${event.on.on === 'piece' ? kindName(def, event.on.id) : 'change'}`, event.prop.values ? { values: event.prop.values } : {})
      if (event.on.on === 'player') player('player', 'This player')
      if (event.on.on === 'piece') piece('thing', `This ${kindWord('thing')}`)
      break
  }
  // `me` is nothing in setup and in rules, so there it is the current player, and `actor` whoever's move set it off.
  if (at.trigger === 'method') {
    player('me', 'Players')
    add(ref('current'), 'player', 'The game')
  } else {
    player('current', 'Players')
    if (at.ref !== 'setup') player('actor', 'Players')
  }
  game()
  return out
}

/**
 * What the method asks the player for that is in reach: all of it in its lines, what was asked before in an ask's limits,
 * and in an ask's filter also the thing itself.
 */
function asksIn(def: Def, at: At): { name: string; values?: string[] }[] {
  if (at.trigger !== 'method' || !at.ref) return []
  const [section, id, name = 'target'] = at.ref.split('.')
  const params = def.actions.find(a => a.id === id)?.params ?? []
  const here = params.findIndex(p => p.name === name)
  const seen = section === 'where' ? params.slice(0, here + 1) : section === 'limit' ? params.slice(0, here) : params
  return seen.filter(p => askOf(p.name)).map(p => {
    const from = p.from as Expr | undefined
    return { name: p.name, ...(from !== undefined && isNode(from) && from.op === 'list' ? { values: from.items.map(x => String(litOf(x))) } : {}) }
  })
}

/** An ask's filter is about the thing asked for. */
const subject = (at: At, name: string) => !!at.ref?.startsWith('where.') && at.ref.endsWith(`.${name}`)

/** The sets of pieces the player chose several of. */
const chosenSets = (def: Def, at: At) => asksIn(def, at).filter(x => askOf(x.name)!.sort === 'several' && !subject(at, x.name)).map(x => ({ set: ref(x.name), group: 'Chosen' }))

/** The board this method's piece stands on, when it is taken from one. */
function fromBoard(def: Def, at: At): string | undefined {
  const action = at.ref ? ruleset(def, at.ref).action : undefined
  const from = action?.params?.[0]?.from
  if (action?.params?.[0]?.name !== 'this' || from === undefined) return undefined
  const has = (e: Expr): string | undefined => (pathOf(e)?.length === 1 && isBoard(def, pathOf(e)![0]!) ? pathOf(e)![0]
    : isNode(e) && e.op === 'call' ? e.args.map(a => has(a as Expr)).find(Boolean) : undefined)
  return has(from)
}

// ── slot options ───────────────────────────────────────────────────────────

/** A choice in a dropdown. `apply` puts it into test or outcome `i` of a line (none: a new line). */
export interface Option<A = unknown> { words: string; group?: string; deep?: boolean; ast: A; work?: boolean; apply(line?: Line, i?: number): Line }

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
  return isHole(value) || chance || (entry.type === 'number' && !!calcOf(value)) || typeof litOf(value) === typed || rightsFor(def, at, entry, 'test').some(o => same(shape(o.ast), shape(value)))
}

/** The new thing to test, keeping the other slots of the old test wherever they still fit. */
function keeping(def: Def, at: At, old: Test | undefined, next: Test): Test {
  if (!old) return next
  if (next.t !== 'cmp' || (old.t !== 'cmp' && old.t !== 'oneOf')) return next
  next = { ...next, left: keepPoint(old.t === 'cmp' ? old.left : old.value, next.left) }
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
export function verbs(at: At, line?: Line, staged = false): Option<string>[] {
  const make = (words: string, apply: Option['apply']): Option<string> => ({ words, ast: words, apply })
  const test: Cond = { join: 'and', tests: [EMPTY] }
  return [
    ...(line ? [] : [make('If…', () => ({ kind: 'if', cond: test, then: [] }))]),
    // A line of its own: it goes above the other lines of the method.
    ...(line || at.loops || at.trigger !== 'method' ? [] : [make('Refuse… (checked first)', () => ({ kind: 'refuse', cond: test, message: '' }))]),
    ...(line ? [make('If…', (l, i = 0) => editDo(l, i, () => ({ do: 'if', lines: [{ kind: 'if', cond: test, then: [] }] })))] : []),
    ...VERBS.filter(([, d]) => staged || d.do !== 'goto').map(([words, d]) => make(words, (l, i = 0) => editDo(l, i, () => d))),
    ...((at.loops?.length ?? 0) < 3 ? [make('For each', (l, i = 0) => editDo(l, i, () => ({ do: 'each', var: loopVar(at.loops?.length ?? 0), each: HOLE, lines: [] })))] : []),
  ]
}

const set = (how: 'to' | 'add' | 'subtract'): Do => ({ do: 'set', target: HOLE, how, value: HOLE })
/** Each verb, with its slots empty. `doParts` says what the slots are. */
const VERBS: [string, Do][] = [
  ['Set', set('to')], ['Add', set('add')], ['Subtract', set('subtract')], ['Move', { do: 'move', what: HOLE, to: HOLE }],
  ['Show', { do: 'show', what: HOLE, to: ref('players') }], ['Shuffle', { do: 'shuffle', place: HOLE }], ['Run', { do: 'run', ruleset: '' }], ['Raise', { do: 'raise', event: '' }],
  ['Go to stage', { do: 'goto', stage: '' }], ['End the turn', { do: 'pass' }], ['End the game', { do: 'end', winners: { who: 'player', player: HOLE } }],
]
const HOW_WORDS = { to: 'Set', add: 'Add', subtract: 'Subtract' } as const

const equals = (e: Entry): Test => ({ t: 'cmp', left: e.path, op: '==', right: HOLE })
/** "me" or "this card" on its own is not something to test; of places, only where a moved piece was or went. */
const testable = (e: Entry) => (e.type === 'place' ? e.moved || e.writable : !['me', 'this', 'each', 'x', 'piece', 'thing', 'player', 'self'].includes(pathOf(e.path)?.join('.') ?? ''))

/** What can be gone through or asked about, besides the players. */
const pieceSets = (def: Def, at: At): { set: Expr; group: string }[] => [
  ...chosenSets(def, at),
  // The piece that arrived is on the space it arrived on, so of its kind there it is the others that are meant.
  ...places(reach(def, at)).flatMap(p => def.components.map(c => ({ group: 'Places',
    set: kindIn(p.path, c.id, at.event?.name === 'arrive' && at.event.kind === c.id && root(p) === 'to' && !!spaceRoot(def, at, 'to')) }))),
  ...def.components.map(c => ({ set: call('pieces', lit(c.id)), group: 'Pieces' })),
]

// ── what is said of a space ────────────────────────────────────────────────

/** A test about one space: where it is, what stands on it or a property of it. */
interface Spot { space: Expr; rel: string }

export function spotOf(def: Def, at: At, t: Test): Spot | null {
  if (t.t === 'near') return { space: t.space, rel: t.rel }
  if (t.t !== 'cmp' || !isNode(t.left)) return null
  if (isDistance(t.left)) return { space: (t.left as unknown as { args: Expr[] }).args[1]!, rel: 'steps' }
  // A named space's property is listed by its name; one related to another is chosen part by part.
  const off = pointed(t.left)
  return off && isSpace(def, at, off.of) ? { space: off.of, rel: `prop:${off.prop}` } : null
}

/** The space the method's piece stands on. */
const here = (): Expr => call('spaceOf', ref('this'))

const actor = (at: At): Expr => ref(at.trigger === 'method' ? 'me' : 'current')

/** Whose forward is meant until the designer says. */
function someone(def: Def, at: At): Expr {
  const kind = at.event?.name === 'arrive' || at.event?.name === 'leave' ? def.components.find(c => c.id === at.event!.kind) : undefined
  return kind?.scope === 'player' ? get(ref('piece'), 'owner') : actor(at)
}

/** The test that says `rel` of this space, keeping what of the old test still applies. */
function spotTest(def: Def, at: At, space: Expr, rel: string, old?: Test): Test {
  const [what, id] = rel.split(':') as [string, string]
  const was = old?.t === 'near' ? old : undefined
  if (what === 'prop') return { t: 'cmp', left: get(space, id), op: '==', right: HOLE }
  if (what === 'steps') return { t: 'cmp', left: stepsFrom(shapeOf(boardAt(def, boardOf(def, at, space) ?? def.boards![0]!.id)), here(), space), op: '==', right: HOLE }
  const board = boardAt(def, boardOf(def, at, space) ?? def.boards![0]!.id)!
  const near: Extract<Test, { t: 'near' }> = { t: 'near', rel: rel as Rel, space, offsets: was?.offsets ?? [] }
  const theirs = () => ({ player: was?.player ?? someone(def, at), board: board.id })
  // Of the edges, the one a piece is making for comes first: it is what crowns or scores.
  if (rel === 'edge') return { ...near, edge: 'far', ...theirs() }
  return { ...near, of: was?.of ?? (fromBoard(def, at) && !same(space, here()) ? here() : HOLE), ...(rel === 'ahead' ? theirs() : {}) }
}

/** The relations, each with the shapes of board it says something on. */
const POSITION: [rel: string, words: string, on: Shape[]][] = [
  ['next', 'next to', ['square', 'hex', 'ring', 'map']], ['line', 'in a line from', ['square', 'hex', 'ring']],
  ['steps', 'a number of steps from', ['square', 'hex', 'ring', 'map']], ['ahead', 'ahead of', ['square', 'hex']],
  ['painted', 'a painted step from', ['square']], ['edge', 'on the edge', ['square', 'hex']],
]
const isPosition = (rel: string) => POSITION.some(([r]) => r === rel)

/** Everything that can be said of a space, in three short groups. */
export function relations(def: Def, at: At, t: Test): Option<string>[] {
  const spot = spotOf(def, at, t)!
  const make = (group: string) => ([rel, words]: [string, string]): Option<string> =>
    ({ words, group, ast: rel, apply: (line, i = 0) => editTest(line, i, at, old => spotTest(def, at, spot.space, rel, old)) })
  const board = boardOf(def, at, spot.space)
  const shape = shapeOf(boardAt(def, board ?? def.boards![0]!.id))
  return [
    ...POSITION.filter(([rel, , on]) => on.includes(shape) && (rel !== 'steps' || fromBoard(def, at))).map(([rel, words]) => make('Position')([rel, words])),
    ...(board ? spaceProps(def, board) : []).map(p => make('Property')([`prop:${p.id}`, `${p.name} …`])),
  ]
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
    // Of each one's own places, how many they hold.
    const counts = places(entries).filter(p => root(p) === 'x' && (pathOf(p.path)!.length > 1 || !!boardSet(at.within))).map(p => counted(def, at, p))
    return [...entries.filter(e => root(e) === 'x' && testable(e)).map(e => ({ ...testOption(def, e.words, e.group, at, equals(e)), deep: e.deep })), ...counts]
  }
  // The steps between two spaces are said with the other places a space can be.
  const simple = entries.filter(e => testable(e) && !isDistance(e.path)).map(e => ({ ...testOption(def, e.words, e.group, at, equals(e)), deep: e.deep }))
  // What a space has that no property says: where it is, and what stands on it.
  const near = namedSpaces(def, at).map(s => testOption(def, `where ${say(def, s.ast, at)} is`, 'Places', at, spotTest(def, at, s.ast, 'next')))
  // Only where nothing is being decided can it be asked whether a player has a move.
  const stuck = at.trigger === 'method' || at.trigger === 'worked' ? []
    : entries.filter(e => e.type === 'player' && !pointed(e.path))
      .map(e => testOption(def, `${e.words} can do nothing`, 'Players', at, { t: 'stuck', player: e.path }))
  // Of the move's own two places only "this place" is counted, and only where it has no name of its own (one per player).
  const moved = def.zones.find(z => z.id === at.event?.zone)?.scope === 'player' ? (at.event?.name === 'leave' ? 'from' : 'to') : ''
  // A place holding one kind is counted as the set of that kind; any other also as all its pieces.
  const whole = places(entries).filter(p => (!['to', 'from'].includes(root(p)!) || root(p) === moved) && !soleSet(def, at, p.path)).map(p => counted(def, at, p))
  // The set comes first; "any", "no" or "how many" of it is chosen beside it.
  const from = fromBoard(def, at) ? here() : HOLE
  const far = def.boards?.length ? def.components.map(c => ({ set: kindIn(between(from, spaceRoot(def, at, 'target') && from !== HOLE ? ref('target') : HOLE), c.id), group: 'Places' })) : []
  const ofSets = [...sets(def, at), ...far].map(({ set, group }): Option<Test> => ({ words: setWords(def, at, set, group, true), group, ast: { t: 'any', not: false, set, where: NO_TESTS },
    apply: (line, i = 0) => editTest(line, i, at, old => {
      const was = old && asSet(def, at, old)
      return was ? asStored(def, at, { ...was, set, where: same(was.set, set) ? was.where : NO_TESTS }) : { t: 'any', not: false, set, where: NO_TESTS }
    }) }))
  const shown = namedPieces(def, at).map(e => testOption(def, `${e.words} is shown to…`, e.group, at, { t: 'shown', piece: e.path, player: HOLE, not: false }))
  return [...simple, ...near, ...ofSets, ...whole, ...stuck, ...shown]
}

const counted = (def: Def, at: At, p: Entry): Option<Test> => {
  const left = call('count', p.path)
  return testOption(def, say(def, left, at), 'Places', at, { t: 'cmp', left, op: '==', right: HOLE })
}

// ── players, spaces and pieces that are chosen part by part ────────────────

/** One thing that can stand in a slot. Whoever offers it says how it is put there, in place of this `apply`. */
const choice = (words: string, group: string, ast: Expr, deep?: boolean): Option<Expr> => ({ words, group, ast, deep, apply: line => line! })

/** Every player that can be named: those in reach, then one chosen by a rule. */
function playerValues(def: Def, at: At): Option<Expr>[] {
  return [
    ...reach(def, at).filter(e => e.type === 'player').map(e => choice(e.words, e.group, e.path, e.deep)),
    ...properties(def, { on: 'player' }).filter(p => p.type === 'number').flatMap(p =>
      (['most', 'fewest'] as const).map(who => choice(`the first player with the ${who} ${p.name}`, 'Players', playerWith(who, p.id)))),
    choice('the next player after…', 'Players', call('next', ref('current'))),
    choice('the previous player before…', 'Players', call('prev', ref('current'))),
  ]
}

/** The pieces a ruleset is given by name, and the kind of each. */
const namedPieces = (def: Def, at: At): Entry[] => reach(def, at).filter(e => e.type === 'piece' && root(e) !== 'x')

/** The spaces that have a name: those the ruleset is given, and where its pieces stand. */
function namedSpaces(def: Def, at: At): Option<Expr>[] {
  const made = (ast: Expr) => choice(say(def, ast, at), 'Places', ast)
  const given = places(reach(def, at)).filter(p => isSpace(def, at, p.path)).map(p => made(p.path))
  const stands = (e: Entry) => (root(e) === 'this' ? !!fromBoard(def, at) : isBoard(def, startPlace(def.components.find(c => c.id === e.kind)!)))
  return [...given, ...namedPieces(def, at).filter(e => /^(this|each\d?|piece|thing|self)$/.test(root(e)!) && stands(e)).map(e => made(call('spaceOf', e.path)))]
}

/** A place a property remembers, which may be a space. */
const rememberedPlaces = (def: Def, at: At): Entry[] => places(reach(def, at)).filter(p => p.writable)

/** Every space: the named ones, then those found from another. */
function spaceValues(def: Def, at: At): Option<Expr>[] {
  if (!def.boards?.length) return []
  // Found from the moving piece and the chosen space, where there are those.
  const from = fromBoard(def, at) ? here() : HOLE
  const to = from !== HOLE && spaceRoot(def, at, 'target') ? ref('target') : HOLE
  return [...namedSpaces(def, at), ...rememberedPlaces(def, at).map(e => choice(e.words, 'Places', e.path)), ...(shapeOf(def.boards[0]) === 'map' ? [] : [choice('the space between…', 'Places', between(from, to)),
    choice('the space … steps from…', 'Places', stepped(from, way(Object.values(WAYS[shapeOf(def.boards[0])])[0]!), 1))]),
    ...def.components.filter(c => isBoard(def, startPlace(c))).map(c => choice(`${a(kindName(def, c.id))}'s space…`, 'Places', call('spaceOf', call('last', kindIn(HOLE, c.id)))))]
}

/** The places a pointed piece can be found in, or a piece sent to: the piles and rows, and the spaces. */
function placeValues(def: Def, at: At): Option<Expr>[] {
  const piles = movable(def, reach(def, at)).filter(p => !isSpace(def, at, p.path)).map(p => choice(p.words, 'Places', p.path))
  return [...piles, ...spaceValues(def, at)]
}

/** "the Stone on ⟨space⟩", for every space in reach: chosen in one go. */
function standing(def: Def, at: At, kind: string): Option<Expr>[] {
  // Not on "a Stone's space": that is the Stone it is found from.
  return spaceValues(def, at).filter(o => pathOf(o.ast) || !(isNode(o.ast) && o.ast.op === 'call' && o.ast.fn === 'spaceOf' && !pathOf(o.ast.args[0]!)))
    .map(o => choice(`the ${kindName(def, kind)} on ${o.words}`, 'Pieces', call('last', kindIn(o.ast, kind))))
}

/** The forms a pointed piece of one kind takes; the place stays as it is chosen. */
function pieceForms(def: Def, kind: string, place: Expr): Option<Expr>[] {
  const name = kindName(def, kind)
  const set = kindIn(place, kind)
  const numbered = properties(def, { on: 'piece', id: kind }).some(p => p.type === 'number')
  return [
    choice(`the top ${name} of…`, 'Pieces', call('last', set)),
    choice(`the bottom ${name} of…`, 'Pieces', call('first', set)),
    ...(numbered ? (['maxBy', 'minBy'] as const).map(fn => choice(`the ${name} with the ${fn === 'maxBy' ? 'highest' : 'lowest'}…`, 'Pieces', call(fn, set, lambda('x', HOLE)))) : []),
  ]
}

/** Every piece that can be pointed to: the one on each space in reach, and the forms of each kind (`e`: what stands there now). */
function pointable(def: Def, at: At, e: Expr = HOLE): Option<Expr>[] {
  const place = setParts(pointedSet(e) ?? HOLE)?.place ?? HOLE
  return def.components.flatMap(c => [...standing(def, at, c.id), ...pieceForms(def, c.id, place)])
}

/** Every piece that can stand here: the pointed ones and the named ones. */
function pieceChoices(def: Def, at: At, e: Expr): Option<Expr>[] {
  return [...pointable(def, at, e), ...namedPieces(def, at).map(x => choice(x.words, x.group, x.path))]
}

const spotPiece = (c: Ctx, e: Expr, put: Put, others?: Option[]): Part[] => spot(c, e, 'Which piece', () => pieceChoices(c.def, c.at, e), put, others)

/** Puts a new expression where the chosen one stood. */
type Put = (v: Expr) => Option['apply']

/**
 * A piece or a space: the dropdown that says what it is, then the dropdowns for what it is found from. `choices` are what
 * can stand here instead, each put by `put`; `others` are choices of the slot it is in that are no expression.
 */
function spot(c: Ctx, e: Expr, label: string, choices: () => Option<Expr>[], put: Put, others: Option[] = []): Part[] {
  const { def, at } = c
  const all = (): Option[] => {
    const mine = choices().map(o => ({ ...o, apply: put(keepShape(e, o.ast)) }))
    return [...mine, ...others.filter(o => !mine.some(m => m.words === o.words))]
  }
  // "the Stone on" is followed by the space: no one choice of the list says it.
  const onSpace = !!pointedSet(e) && isSpace(def, at, setParts(pointedSet(e)!)!.place ?? HOLE)
  const head = (text: string, shown = text): Part => pick(label, text, all, ast => !onSpace && same(shape(ast as Expr), shape(e)), { filled: !isHole(e), shown: shown || 'choose…' })
  const inner = (part: Expr, as: string, from: () => Option<Expr>[], back: (v: Expr) => Expr): Part[] => spot(c, part, as, from, v => put(back(v)))
  const spaces = () => spaceValues(def, at)
  const set = pointedSet(e)
  if (set) {
    const { kind, place } = setParts(set)!
    const { fn, args } = e as { fn: string; args: Expr[] }
    const name = kindName(def, kind)
    const again = (p: Expr | undefined) => call(fn, p ? kindIn(p, kind) : everyPiece(kind), ...args.slice(1) as Expr[])
    const where = (also: Option<Expr>[]) => inner(place!, `Where the ${name} is`, () => [...placeValues(def, at), ...also], p => again(p))
    if (fn === 'first' || fn === 'last') return [head(`the ${fn === 'first' ? `bottom ${name} of` : isSpace(def, at, place!) ? `${name} on` : `top ${name} of`}`), ...where([])]
    const prop = pathOf((args[1] as unknown as { body: Expr }).body)?.[1]
    const numbers = () => properties(def, { on: 'piece', id: kind }).filter(p => p.type === 'number')
    const anywhere: Option<Expr> = { words: 'every one, anywhere', ast: everyPiece(kind), apply: line => line! }
    const scope: Part[] = place ? [sayAt(def, set, at).split(' ')[0]!, ...inner(place, `Among which ${name}s`, () => [...placeValues(def, at), anywhere],
      p => call(fn, same(p, everyPiece(kind)) ? p : kindIn(p, kind), args[1]!))]
      : [pick(`Among which ${name}s`, 'anywhere', () => [anywhere, ...placeValues(def, at)].map(o => ({ ...o, apply: put(same(o.ast, everyPiece(kind)) ? e : again(o.ast)) })), ast => same(ast, everyPiece(kind)))]
    return [head(`the ${name} with the ${fn === 'maxBy' ? 'highest' : 'lowest'}`),
      pick('Property', prop ? propName(def, at, e, prop) : '…', () => numbers().map(p => ({ words: p.name, ast: p.id, apply: put(call(fn, set, lambda('x', path('x', p.id)))) })), ast => ast === prop, { filled: !!prop, shown: 'property' }),
      ...scope]
  }
  const node = e as { fn?: string; args?: Expr[] }
  const [a, b, n] = node.args ?? []
  if (!pathOf(e) && node.fn === 'spaceBetween') return [head('the space between'), ...inner(a!, 'Between', spaces, v => between(v, b!)), 'and', ...inner(b!, 'And', spaces, v => between(a!, v))]
  if (!pathOf(e) && node.fn === 'spaceStep') {
    const theirs = relativeWay(b!)
    const board = boardOf(def, at, a!) ?? def.boards![0]!.id
    const player = theirs?.player ?? someone(def, at)
    const shape = shapeOf(boardAt(def, board))
    const ways = (): Option<Expr>[] => [...Object.entries(WAYS[shape]).map(([w, kind]) => [w, way(kind)] as const),
      ...(hasForward(shape) ? [['forward', ahead(board, player)] as const, ['back', behind(board, player)] as const] : [])]
      .map(([words, to]) => ({ words, ast: to, apply: put(stepped(a!, to, n!)) }))
    const name = theirs ? (theirs.back ? 'back' : 'forward') : wayName(b!, shape)!
    return [head('the space'), ...amount(def, at, n!, k => put(stepped(a!, b!, k)), 'How far'),
      pick('Which way', name, ways, ast => same(ast, b), { shown: name }),
      ...(theirs ? ['for', ...playerSlot(c, theirs.player, p => put(stepped(a!, theirs.back ? behind(theirs.board, p) : ahead(theirs.board, p), n!)))] : []),
      'from', ...inner(a!, 'From', spaces, v => stepped(v, b!, n!))]
  }
  if (!pathOf(e) && node.fn === 'spaceOf' && !pathOf(a!)) {
    const kind = kindOfPiece(def, at, a!)
    return [...inner(a!, 'Whose space', () => pieceForms(def, kind, setParts(pointedSet(a!)!)!.place ?? HOLE), v => call('spaceOf', v)), head("'s space")]
  }
  return [head(say(def, e, at))]
}

/** A form chosen again keeps the places already chosen. */
const keepShape = (old: Expr, next: Expr): Expr => {
  const [was, now] = [pointedSet(old), pointedSet(next)]
  const prop = (x: Expr) => (x as { args: Expr[] }).args.slice(1)
  // One that says where it is comes as it is.
  if (!was || !now || setParts(was)!.kind !== setParts(now)!.kind || !isHole(setParts(now)!.place ?? HOLE)) return next
  const { fn } = next as { fn: string }
  return call(fn, was, ...(prop(next).length ? (prop(old).length ? prop(old) : prop(next)) : []))
}

function playerSlot(c: Ctx, player: Expr, put: Put, label = 'For which player'): Part[] {
  const { def, at } = c
  // Not one found from another again: those are chosen where the value is.
  const all = () => playerValues(def, at).filter(o => !isTurn(o.ast) && !pointed(o.ast)).map(o => ({ ...o, apply: put(o.ast) }))
  return [pick(label, say(def, player, at), all, ast => same(ast, player))]
}

/** What a chosen player is found from: the pointed piece before the word for it, or the player it comes after. */
function foundFrom(c: Ctx, v: Expr, put: Put): { before: Part[]; after: Part[] } {
  const off = pointed(v)
  if (off) return { before: spotPiece(c, off.of, x => put(reread(v, x))), after: [] }
  if (!isTurn(v)) return { before: [], after: [] }
  const { fn, args } = v as { fn: string; args: Expr[] }
  const [whose, ...test] = args as [Expr, ...Expr[]]
  const where = test.length ? parseWhere(lambdaBody(test[0]!)) : NO_TESTS
  // The players it may land on, narrowed the way any set is.
  const among: SetTest = { t: 'count', set: ref('players'), where: where ?? NO_TESTS, op: '>=', right: HOLE }
  return { before: [], after: [
    ...playerSlot(c, whose, p => put(call(fn, p, ...test)), 'Which player'),
    ...(where ? onOwn(() => whereParts(c, among, true), among, made => {
      const { tests } = (made as SetTest).where
      return put(tests.length ? call(fn, whose, lambda('x', writeCond((made as SetTest).where))) : call(fn, whose))
    }) : []),
  ] }
}

/** A test of a space, read as "⟨space⟩ is next to ⟨space⟩" or "⟨space⟩ has another player's Stone". */
function spotParts(c: Ctx, t: Test, s: Spot): Part[] {
  const { def, at } = c
  const retest = (next: Expr): Option['apply'] => (line, i = 0) => editTest(line, i, at, old => spotTest(def, at, next, s.rel, old))
  const tests = conditionLefts(def, at)
  const subject: Part[] = isNode(s.space) && s.space.op === 'call'
    && !(s.space.fn === 'spaceOf' && pathOf(s.space.args[0] as Expr)) ? spot(c, s.space, 'What is tested', () => spaceValues(def, at), retest)
    : [pick('What is tested', say(def, s.space, at), () => [...spaceValues(def, at).map(o => ({ ...o, apply: retest(o.ast) })), ...tests], ast => same(ast, s.space))]
  const words = relations(def, at, t).find(o => o.ast === s.rel)?.words ?? s.rel
  const rel = pick('Where it is', words.replace(/ …$/, ''), d => relations(d, at, t), ast => ast === s.rel, { shown: words })
  const before: Part[] = [...subject, ...(isPosition(s.rel) && s.rel !== 'steps' ? ['is'] : [])]
  if (t.t === 'cmp') {
    const entry = entryFor(def, at, t.left)
    if (s.rel === 'steps') return [...subject, 'is', rel, `this ${kindName(def, kindOfRoot(def, at, 'this'))}`, ...compare(c, entry, t.op, t.right),
      { said: 'steps away', word: 'steps' }]
    return [...subject, pick('Where it is', `'s ${propName(def, at, s.space, s.rel.slice(5))}`, d => relations(d, at, t), ast => ast === s.rel), ...compare(c, entry, t.op, t.right)]
  }
  const near = t as Extract<Test, { t: 'near' }>
  const set = (patch: Partial<typeof near>): Option['apply'] => (line, i = 0) => editTest(line, i, at, old => ({ ...old as typeof near, ...patch }))
  const other: Part[] = near.of === undefined ? []
    : pathOf(near.of) || (isNode(near.of) && near.of.op === 'call' && near.of.fn === 'spaceOf' && pathOf(near.of.args[0] as Expr))
      // "next to this Pawn", not "next to this Pawn's space".
      ? [pick('The other space', say(def, pathOf(near.of) ? near.of : (near.of as { args: Expr[] }).args[0]!, at),
        () => spaceValues(def, at).map(o => ({ ...o, apply: set({ of: o.ast }) })), ast => same(ast, near.of), { filled: !isHole(near.of), shown: isHole(near.of) ? 'choose…' : say(def, near.of, at) })]
      : spot(c, near.of, 'The other space', () => spaceValues(def, at), v => set({ of: v }))
  const board = def.boards?.find(b => b.id === boardOf(def, at, near.space)) ?? def.boards?.[0]
  const grid = board?.generate?.kind === 'grid' ? board.generate : undefined
  const spelled = near.offsets.map(sayStep).join(', ')
  const shape = shapeOf(board)
  /** One of a few words that narrow the relation. */
  const choose = <V,>(label: string, value: V, of: [V, string][], patch: (v: V) => Partial<typeof near>): Part => {
    const now = of.find(([v]) => same(v, value))![1]
    return pick(label, now, () => of.map(([v, words]) => ({ words, ast: words, apply: set(patch(v)) })), ast => ast === now, { shown: now })
  }
  const ways = shape === 'square' && (near.rel === 'next' || near.rel === 'line')
    ? [choose('Which way', near.ways, [[undefined, 'any way'], ['straight', 'straight'], ['diagonal', 'diagonally']] as [Ways | undefined, string][], v => ({ ways: v }))] : []
  const narrow: Part[] = near.rel !== 'line' ? [] : [
    choose('How far', near.n !== undefined, [[false, 'any distance'], [true, 'exactly']], v => ({ n: v ? 2 : undefined })),
    ...(near.n === undefined ? [] : [...amount(def, at, near.n, k => set({ n: k }), 'Distance'), 'away']),
    choose('What may be between', !!near.clear, [[false, 'over anything'], [true, 'nothing between']], v => ({ clear: v || undefined })),
  ]
  const edges: [Edge, string][] = [['top', 'the top'], ['bottom', 'the bottom'], ['left', 'the left'], ['right', 'the right'], ['far', 'the far side']]
  return [
    ...before, rel,
    ...(near.edge ? [choose('Which edge', near.edge, edges, edge => ({ edge, ...(edge === 'far' ? { player: near.player ?? someone(def, at), board: board!.id } : { player: undefined, board: shape === 'hex' ? 'hex' : undefined }) }))] : []),
    ...other,
    ...ways, ...narrow,
    ...(near.player ? ['for', ...playerSlot(c, near.player, p => set({ player: p }))] : []),
    ...(near.rel === 'painted' ? [{ slot: 'grid', said: spelled ? `(${spelled})` : '(…)', rows: grid?.rows ?? 1, cols: grid?.cols ?? 1,
      chosen: near.offsets, tick: (o: string) => step(at, o), piece: kindName(def, kindOfRoot(def, at, 'this')) } as Part] : []),
  ]
}

/** What "any", "how many", a calculation and For each can go through. */
const sets = (def: Def, at: At) => [{ set: ref('players'), group: 'Players' }, ...pieceSets(def, at), ...boards(def).map(b => ({ set: spacesOf(b.id), group: 'Places' }))]
const setWords = (def: Def, at: At, set: Expr, group: string, many = false) => `${sayOne(def, set, at, many)}${group === 'Pieces' ? ' anywhere' : ''}`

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
  const found = reach(def, at).find(x => same(x.path, e))
  if (found) return found
  const off = readOff(e)
  const p = !off ? undefined : isPiece(off.of) ? properties(def, { on: 'piece', id: kindOfPiece(def, at, off.of) }).find(x => x.id === off.prop)
    : spaceProps(def, boardOf(def, at, off.of) ?? '').find(x => x.id === off.prop)
  return { path: e, words: say(def, e, at), type: off?.prop === 'owner' ? 'player' : p?.type ?? 'number', group: '',
    writable: !!p && !p.fixed && p.worked === undefined, ...(p?.values ? { values: p.values } : {}) }
}

/** How far away a space is. */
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
export function literal(at: At, value: number | string | boolean | null, into: 'test' | 'set', words = String(value)): Option<Expr> {
  const v = lit(value)
  if (into === 'set') return { words, ast: v, apply: intoDo({ value: v }) }
  return {
    words, ast: v,
    // "is one of" takes several: choosing a value adds or removes it.
    apply: (line, i = 0) => editTest(line, i, at, t => (t?.t === 'oneOf'
      ? { ...t, of: t.of.includes(value!) ? t.of.filter(x => x !== value) : [...t.of, value!] }
      : ({ ...t, right: v }) as Test)),
  }
}

/** A number made by chance when the line runs. */
export function random(from: number, to: number): Option<Expr> {
  const v = call('random', from, Math.max(from, to))
  return { words: 'a random number…', ast: v, apply: intoDo({ value: v }) }
}

/**
 * The values of a list, yes and no, and everything of the same type; for a player, a piece or a place also nobody or
 * nothing. Numbers and text are also typed in: `literal`.
 */
export function rightsFor(def: Def, at: At, entry: Entry, into: 'test' | 'set'): Option<Expr>[] {
  const fixed = entry.type === 'list' ? [...(entry.empty ? [literal(at, '', into, '—')] : []), ...(entry.values ?? []).map(v => literal(at, v, into))]
    : entry.type === 'yesno' ? [literal(at, true, into, 'yes'), literal(at, false, into, 'no')] : []
  const other = (words: string, path: Expr, group: string, deep?: boolean): Option<Expr> =>
    ({ words, group, deep, ast: path, apply: (line, i = 0) => (into === 'set'
      ? editDo(line, i, d => ({ ...d, value: keepPoint((d as { value?: Expr })?.value, path) }) as Do)
      : editTest(line, i, at, t => ({ ...t, right: keepPoint((t as { right?: Expr })?.right, path) }) as Test)) })
  if (isRef(entry.type)) {
    const same_ = (o: Option<Expr>) => !same(o.ast, entry.path)
    const all: Option<Expr>[] = entry.type === 'player' ? playerValues(def, at)
      : entry.type === 'place' ? [...movable(def, reach(def, at)).map(p => choice(p.words, p.group, p.path)), ...spaceValues(def, at)]
        : pieceChoices(def, at, HOLE).filter(o => (pointedSet(o.ast) ? setParts(pointedSet(o.ast)!)!.kind : heldAt(def, at, pathOf(o.ast)!).kind) === entry.kind)
    return [literal(at, null, into, entry.type === 'player' ? 'nobody' : 'nothing'),
      ...all.filter(same_).map(o => other(o.words, o.ast, o.group!, o.deep))]
  }
  // Lists go together when one holds all the other's words; a value set must fit what it is set on.
  const within = (a: string[] = [], b: string[] = []) => a.every(v => b.includes(v))
  const peers = reach(def, at).filter(e => e.type === entry.type && !same(e.path, entry.path) &&
    (e.type !== 'list' || within(e.values, entry.values) || (into === 'test' && within(entry.values, e.values))))
  // What is asked of a filtered piece is asked plainly.
  const work = entry.type === 'number' && !at.within ? (Object.keys(HOW) as How[]).map(h => ({ ...other(HOW[h][0], writeCalc(calc(h)), HOW[h][1]), work: true })) : []
  // The same object's properties come first.
  const near = (e: Entry) => Number(same(pathOf(e.path)?.slice(0, -1), pathOf(entry.path)?.slice(0, -1)))
  return [...fixed, ...peers.sort((a, b) => near(b) - near(a)).map(e => other(e.words, e.path, e.group, e.deep)), ...work]
}

/** What Set (any property) or Add and Subtract (numbers) can change. */
export function setTargets(def: Def, at: At, how: 'to' | 'add' | 'subtract' = 'to'): (Option<Do> & { entry: Entry })[] {
  return reach(def, at).filter(e => e.writable && (how === 'to' || e.type === 'number')).map(e => ({
    deep: e.deep, ...doOption(e.words, old => {
      const was = old?.do === 'set' ? old : undefined
      return { do: 'set', target: keepPoint(was?.target, e.path), how: was?.how ?? how, value: was && fits(def, at, e, was.value) ? was.value : HOLE }
    }, e.group),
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
    const { top: had, ...rest }: Extract<Do, { do: 'move' | 'show' }> = old?.do === 'move' || old?.do === 'show' ? old : { do: 'move', what: HOLE, to: HOLE }
    return { ...rest, what, ...(top === undefined ? {} : { top: had ?? top }) }
  }, group)
  return [
    ...entries.filter(e => e.type === 'piece' && (/^(this|each\d?|piece|thing|askPiece.*)$/.test(root(e)!) || e.writable)).map(e => move(e.words, e.group, e.path)),
    ...chosenSets(def, at).map(x => move(say(def, x.set, at), x.group, x.set)),
    // With one kind, "the top Card of…" is "the top of".
    ...pointable(def, at).filter(o => def.components.length > 1 || !/^the top /.test(o.words)).map(o => move(o.words, o.group!, o.ast)),
    ...movable(def, entries).map(p => move(`the top of ${p.words}`, 'The top of', p.path, 1)),
    ...movable(def, entries).map(p => move(`everything in ${p.words}`, 'Everything in', p.path)),
  ]
}

/** The players who can be the one to act in a stage: those the game can name with nothing else chosen. */
export const stagePlayers = (def: Def): Option<Expr>[] => playerValues(def, { owner: { on: 'game' }, trigger: 'event', ref: 'setup' })
  // A stage has no lines around it, so nobody who needs a second choice: no turn step, no piece to point at.
  .filter(o => !isTurn(o.ast) && pathOf(o.ast)?.[0] !== 'current' && !same(o.ast, ref('current')) && !o.words.endsWith("'s owner"))

/** Who a piece can be shown to. */
export function showTo(def: Def, at: At): Option<Expr>[] {
  const to = (words: string, ast: Expr, group = 'Players'): Option<Expr> => ({ words, group, ast, apply: intoDo({ to: ast }) })
  return [to('everyone', ref('players')), ...playerValues(def, at).filter(o => !pathOf(o.ast) || pathOf(o.ast)!.join('.') !== 'players').map(o => to(o.words, o.ast, o.group)), to('nobody', lit('nobody'))]
}

/** How many to take from the top, for a move that takes from the top. */
export function moveCount(n: number): Option<number> {
  return { words: String(n), ast: n, apply: intoDo({ top: n }) }
}

export function moveWheres(def: Def, at: At): Option<Expr>[] {
  // Going through the players, the current player's own places would give one player everything.
  const theirs = movable(def, reach(def, at)).filter(p => !(at.loops?.some(isPlayers) && ['me', 'current'].includes(root(p)!) && pathOf(p.path)!.length > 1))
  const to = (words: string, group: string, path: Expr, bottom?: boolean): Option<Expr> => ({ words, group, ast: path, apply: intoDo({ to: path, bottom }) })
  return [
    ...[false, true].flatMap(bottom => theirs.filter(p => !bottom || !isSpace(def, at, p.path))
      .map(p => to(bottom ? `the bottom of ${p.words}` : p.words, bottom ? 'The bottom of' : 'Places', p.path, bottom || undefined))),
    // The spaces found from another.
    ...spaceValues(def, at).filter(o => !pathOf(o.ast)).map(o => to(o.words, 'Places', o.ast)),
  ]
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

/** Who wins is a player, chosen like any other; "the most" lets all who are level win. */
export function endWinners(def: Def, at: At, line?: Line): Option<Do>[] {
  const end = (words: string, winners: Winners, group: string) => doOption(words, () => ({ do: 'end', winners }), group)
  const test = condOf(line)?.tests.find(t => t.t === 'any' && !t.not && isPlayers(t.set)) as Extract<Test, { t: 'any' }> | undefined
  const looped = at.loops?.map((set, i) => (isPlayers(set) ? loopVar(i) : '')).filter(Boolean).at(-1)
  return [
    // Going through the players, "that player" is the one the loop is on.
    ...(looped ? [end('that player', { who: 'player', player: ref(looped) }, 'Players')]
      : test ? [end('that player', { who: 'matching', where: test.where }, 'Players')] : []),
    ...playerValues(def, at).filter(o => !looped || pathOf(o.ast)?.join(".") !== looped)
      .map(o => {
      const rank = rankOf(o.ast)
      return rank ? end(sayWinners(def, rank, at).replace(/ wins$/, ''), rank, o.group!) : end(o.words, { who: 'player', player: o.ast }, o.group!)
    }),
    end('nobody', { who: 'nobody' }, 'Players'),
  ]
}

/** What a For each can go through; `at` is where the For each itself stands. */
export function forEachSets(def: Def, at: At): Option<Expr>[] {
  return sets(def, at).map(({ set, group }) => ({
    words: `each ${sayOne(def, set, at)}`, group, ast: set,
    apply: (line, i = 0) => editDo(line, i, d => ({ do: 'each', var: loopVar(at.loops?.length ?? 0), each: set, lines: d?.do === 'each' ? d.lines : [] })),
  }))
}

/** Inside a For each. */
export const inEach = (at: At, set: Expr): At => ({ ...at, loops: [...(at.loops ?? []), set] })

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
  | { slot: 'values'; values: string[]; chosen: unknown[]; tick: (v: string) => Option<Expr> }
  | { slot: 'grid'; rows: number; cols: number; chosen: string[]; tick: (offset: string) => Option<string>; piece: string }
  | { slot: 'button'; label: string; text: string; option: Option }
))
export type News = NewThing | { kind: 'player' | 'game'; numberOnly: true }

/** Said in the sentence, and shown once the slot before it is chosen. */
const hide = (p: Part): Part => (typeof p === 'string' ? p : { ...p, hidden: true })

const said = (parts: Part[]) => parts.map(p => (typeof p === 'string' ? p : p.said)).filter(Boolean).join(' ').replace(/ '/g, "'").replace(/\( /g, '(').replace(/ \)/g, ')')

/** A dropdown; while nothing is chosen it shows what it is for. */
const pick = (label: string, text: string, options: (def: Def) => Option[], is: (ast: unknown, words: string) => boolean,
  { filled = true, news, shown = text }: { filled?: boolean; news?: News[]; shown?: string } = {}): Part =>
  ({ slot: 'pick', label, said: text, options, is, shown: filled ? shown : undefined, news })

/** Each calculation's words and the heading it is under. */
const HOW: Record<How, [words: string, group: string]> = {
  count: ['the number of', 'Calculations'], total: ['the total of', 'Calculations'], highest: ['the highest', 'Calculations'], lowest: ['the lowest', 'Calculations'],
  '+': ['+', 'Calculations'], '-': ['−', 'Calculations'], '*': ['×', 'Calculations'],
}

/** The right side of a test, the value of a Set or what is given back: one slot, or the parts of a number worked out. */
function value(def: Def, at: At, entry: Entry, v: Expr, into: 'test' | 'set', plain = false): Part[] {
  const work = plain ? null : calcOf(v)
  if (work) return calcParts({ def, at }, work, entry, into)
  const put: Put = x => (into === 'set' ? intoDo({ value: x }) : intoTest(at, { right: x }))
  const options = () => rightsFor(def, at, entry, into).filter(o => !plain || !o.work)
  // A piece or a space pointed to is chosen part by part; what else could stand here is offered with it.
  if (entry.type === 'piece' && pointedSet(v)) return spotPiece({ def, at }, v, put, options())
  if (entry.type === 'place' && !isHole(v) && !pathOf(v) && isPlace(v)) return spot({ def, at }, v, 'Value', () => spaceValues(def, at), put, options())
  const off = pointed(v)
  const { before, after } = foundFrom({ def, at }, v, put)
  const typed = entry.type === 'number' || entry.type === 'text' ? entry.type : undefined
  const words = off ? `'s ${propName(def, at, off.of, off.prop)}` : v === null && entry.type === 'player' ? 'nobody'
    : isTurn(v) ? say(def, v, at).split(say(def, (v as { args: Expr[] }).args[0]!, at))[0]!.trim() : say(def, v, at)
  return [...before, { slot: 'value', label: into === 'test' ? 'Compared with' : 'Value', said: words, value: v, typed, options, type: n => literal(at, n, into),
    // Chance is for what happens, not for what is asked.
    ...(into === 'set' && typed === 'number' && at.trigger !== 'worked' && !at.ref?.startsWith('limit.') ? { chance: random } : {}) }, ...after]
}

/** A count or a distance: any number value, typed, worked out or read off something, put where `put` says. */
function amount(def: Def, at: At, v: Expr, put: (x: Expr) => Option['apply'], label: string): Part[] {
  const scratch: Line = { kind: 'do', do: { do: 'set', target: HOLE, how: 'to', value: v } }
  const made = (o: Option): Expr => ((o.apply(scratch, 0) as Extract<Line, { kind: 'do' }>).do as Extract<Do, { do: 'set' }>).value
  return value(def, at, { path: HOLE, words: '', type: 'number', group: '', writable: false }, v, 'set').map(p => {
    const through_ = through(p, o => ({ ...o, apply: (line, i) => put(made(o as Option))(line, i) }))
    return typeof through_ !== 'string' && 'slot' in through_ && through_.slot === 'value' && through_.label === 'Value' ? { ...through_, label } : through_
  })
}

/** The part with every choice in it passed through `f`. */
function through(p: Part, f: <A>(o: Option<A>) => Option<A>): Part {
  if (typeof p === 'string' || !('slot' in p)) return p
  switch (p.slot) {
    case 'pick': return { ...p, options: d => p.options(d).map(f) }
    case 'value': { const { chance } = p; return { ...p, options: () => p.options().map(f), type: (n: string | number) => f(p.type(n)), ...(chance ? { chance: (a: number, b: number) => f(chance(a, b)) } : {}) } }
    case 'values': return { ...p, tick: v => f(p.tick(v)) }
    case 'grid': return { ...p, tick: o => f(p.tick(o)) }
    case 'button': return { ...p, option: f(p.option) }
  }
}

/** Where the line is; `line` is needed only by what follows a test of it (the winners). */
interface Ctx { def: Def; at: At; line?: Line }

/** What a test is about, however it is compared: the "what is tested" choice it came from. */
const about = (t: Test): unknown => (t.t === 'cmp' ? t.left : t.t === 'oneOf' ? t.value : t.t === 'near' ? t.space : t.t === 'stuck' ? t.player : t.t === 'either' ? t : t.t === 'shown' ? t.piece : t.set)

const left = ({ at }: Ctx, t: Test, text: string): Part => pick('What is tested', text, d => conditionLefts(d, at),
  ast => (ast as Test).t !== 'near' && same(shape(about(ast as Test) as Expr), shape(about(t) as Expr)), { filled: !(t.t === 'cmp' && isHole(t.left)), news: ['player', 'game'], shown: text })

/** The operator and what it compares with. */
function compare({ def, at }: Ctx, entry: Entry, op: Cmp, right: Expr): Part[] {
  const far = isDistance(entry.path)
  return [pick('Compare', (far && FAR[op]) || sayOp(op, entry.type === 'number'), () => operatorsFor(entry.type, at, far), ast => ast === op, { shown: 'Compare' }), ...value(def, at, entry, right, 'test')]
}

// ── numbers worked out ─────────────────────────────────────────────────────

/** The number properties a calculation can go through, by kind of piece; a worked-out value is not found from itself. */
const numbers = (def: Def, at: At) => def.components.flatMap(c => properties(def, { on: 'piece', id: c.id })
  .filter(p => p.type === 'number' && !(at.owner.on === 'piece' && at.owner.id === c.id && p.id === at.ref?.split('.')[2])).map(p => ({ kind: c.id, p })))

/** Each of its choices puts the whole new value into the slot it stands in. */
function calcParts(c: Ctx, work: Calc, entry: Entry, into: 'test' | 'set'): Part[] {
  const { def, at } = c
  const { how } = work
  /** A place only one kind can be in is counted itself: how many it holds is shown to those who cannot see what. */
  const write = (next: Calc): Expr => {
    const place = next.how === 'count' && !next.where.tests.length ? setParts(next.set)?.place : undefined
    return place && same(soleSet(def, at, place), next.set) ? call('count', place) : writeCalc(next)
  }
  const set = how === 'count' && pathOf(work.set) ? soleSet(def, at, work.set) ?? work.set : work.set
  const put = (v: Expr): Option['apply'] => (into === 'set' ? intoDo({ value: v }) : intoTest(at, { right: v }))
  const to = <A>(words: string, ast: A, next: Partial<Calc>, more: Partial<Option<A>> = {}): Option<A> => ({ words, ast, apply: put(write({ ...work, ...next })), ...more })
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
  const holds = (s: Expr) => how === 'count' || (!boardSet(s) && (!work.prop || (!isPlayers(s) && all.some(x => x.p.id === work.prop && x.kind === kindOfSet(def, s)))))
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
  const over = (): Option<Expr>[] => sets(def, at).filter(o => holds(o.set)).map(o => ({ words: setWords(def, at, o.set, o.group, how === 'count' && isPlayers(o.set)), group: o.group, ast: o.set,
    apply: put(write({ ...work, set: o.set, where: same(o.set, set) ? work.where : NO_TESTS })) }))
  const filter = isHole(set) ? [] : onOwn(() => whereParts(c, counted, true), counted, made => put(write({ ...work, set, where: (made as typeof counted).where })))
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
  const of = sayOne(def, t.set, at, true)
  if (!first) return [filter('+ where', `add a filter to ${of}`, [EMPTY])]
  const rest = testParts({ ...c, at: inner }, first)
  const own = first.t === 'cmp' ? pathOf(first.left) : first.t === 'oneOf' ? pathOf(first.value) : null
  if (short && own?.[0] === 'x' && own.length === 2) rest[0] = { ...(rest[0] as Exclude<Part, string>), said: propFor(def, inner, 'x', own[1]!)?.name ?? own[1]! }
  return [{ said: 'where', word: 'where' }, ...rest, filter('− where', `remove the filter from ${of}`, []),
    ...(more.length ? [{ said: `${t.where.join} ${more.map(m => said(testParts({ ...c, at: inner }, m))).join(` ${t.where.join} `)}`, word: `${t.where.join} more (Advanced)` }] : [])]
}

/**
 * "there is a", "there is no" or "the number of", then the set, then, when one is added, the filter each is put to:
 * "there is no Gem on Field", "there is a player where Points ≥ 20".
 */
function ofSet(c: Ctx, t: SetTest, word: string): Part[] {
  const { def, at } = c
  const [first] = t.where.tests
  const one = sayOne(def, t.set, at, t.t === 'count')
  // With nothing asked of them, the sentence says where the pieces are: "a Pawn is on the chosen space".
  const bare = !first && !isPlayers(t.set)
  const stated = !bare || t.t === 'count' ? one : `${sayKind(def, t.set)} ${sayAt(def, t.set, at) || 'anywhere'}`
  const count = t.t === 'count' ? compare(c, entryFor(def, at, call('count', t.set)), t.op, t.right) : []
  const many = (words: string, make: (old: SetTest) => SetTest): Option<string> => ({ words, ast: words,
    apply: (line, i = 0) => editTest(line, i, at, old => asStored(def, at, make(asSet(def, at, old!)!))) })
  const how = pick('There is, or how many', word, () => [
    ...(['there is a', 'there is no'] as const).map(w => many(w, old => ({ t: 'any', not: w === 'there is no', set: old.set, where: old.where }))),
    many('the number of', old => (old.t === 'count' ? old : { t: 'count', set: old.set, where: old.where, op: '==', right: HOLE })),
  ], ast => ast === word)
  const place = setParts(t.set)?.place
  const found = place && !pathOf(place) && !(isNode(place) && place.op === 'call' && place.fn === 'spaceOf' && pathOf(place.args[0] as Expr))
  // Shown for choosing only: the sentence has said it with the set.
  const moved: Part[] = found ? spot(c, place, 'Where that is', () => spaceValues(def, at), next => (line, i = 0) =>
    editTest(line, i, at, old => asStored(def, at, { ...asSet(def, at, old!)!, set: kindIn(next, kindOfSet(def, t.set)) })))
    .map((p): Part => (typeof p === 'string' ? { said: '', word: p } : { ...p, said: '' })) : []
  return [how, left(c, t, stated), ...moved, ...whereParts(c, t, t.t === 'any'), ...count]
}

/** One test edited as the only test of a line of its own, and put back where it stands. */
function onOwn(parts: (own: Line) => Part[], test: Test, back: (made: Test) => Option['apply']): Part[] {
  const own: Line = { kind: 'where', cond: { join: 'and', tests: [test] } }
  return parts(own).map(p => through(p, o => ({ ...o, apply: (line, i) => back((o.apply(own, 0) as Extract<Line, { kind: 'where' }>).cond.tests[0]!)(line, i) })))
}

const TESTS: { [K in Test['t']]: (c: Ctx, t: Extract<Test, { t: K }>) => Part[] } = {
  near: (c, t) => spotParts(c, t, spotOf(c.def, c.at, t)!),
  stuck: (c, t) => [left(c, t, `${say(c.def, t.player, c.at)} can do nothing`)],
  shown: (c, t) => [left(c, t, say(c.def, t.piece, c.at)),
    pick('Is or is not', t.not ? 'is not shown to' : 'is shown to', () => [false, true].map(no => ({ words: no ? 'is not shown to' : 'is shown to', ast: no,
      apply: (line, i = 0) => editTest(line, i, c.at, old => ({ ...old as typeof t, not: no })) })), ast => ast === t.not),
    ...playerSlot(c, t.player, p => intoTest(c.at, { player: p }))],
  either: (c, t) => {
    const put = (tests: Test[]): Option['apply'] => (line, i = 0) => editTest(line, i, c.at, () => (tests.length === 1 ? tests[0]! : { t: 'either', tests }))
    return ['(', ...t.tests.flatMap((inner, j): Part[] => [
      ...(j ? ['or'] : []),
      ...onOwn(() => testParts(c, inner), inner, made => put(t.tests.map((x, n) => (n === j ? made : x)))),
      { slot: 'button', said: '', text: '− or', label: `Remove "or" test ${j + 1}`, option: { words: '− or', ast: j, apply: put(t.tests.filter((_, n) => n !== j)) } },
    ]), ')']
  },
  cmp: (c, t) => {
    const counted = asSet(c.def, c.at, t)
    if (counted) return ofSet(c, counted, 'the number of')
    const off = pointed(t.left)
    const entry = entryFor(c.def, c.at, t.left)
    const subject = off ? `'s ${propName(c.def, c.at, off.of, off.prop)}` : say(c.def, t.left, c.at)
    const theirs = off ? spotPiece(c, off.of, x => intoTest(c.at, { left: reread(t.left, x) })) : []
    const parts = [...theirs, left(c, t, subject), ...compare(c, entry, t.op, t.right)]
    // The operator always stands between the two sides; the right side opens once the left is chosen.
    return isHole(t.left) ? [parts[0]!, parts[1]!, ...parts.slice(2).map(hide)] : parts
  },
  oneOf: (c, t) => {
    const entry = entryFor(c.def, c.at, t.value)
    const off = pointed(t.value)
    return [
      ...(off ? spotPiece(c, off.of, x => intoTest(c.at, { value: reread(t.value, x) })) : []),
      left(c, t, off ? `'s ${propName(c.def, c.at, off.of, off.prop)}` : say(c.def, t.value, c.at)),
      pick('Compare', `is one of ${t.of.map(v => say(c.def, lit(v), c.at)).join(', ')}`, () => operatorsFor(entry.type, c.at), ast => ast === 'oneOf', { shown: 'Compare' }),
      { slot: 'values', said: '', values: entry.values ?? [], chosen: t.of, tick: v => literal(c.at, v, 'test') },
    ]
  },
  any: (c, t) => ofSet(c, t, t.not ? 'there is no' : 'there is a'),
  count: (c, t) => ofSet(c, t, 'the number of'),
}

export function testParts(c: Ctx, t: Test): Part[] {
  // What is said of a space is said one way, however it is written.
  const space = t.t === 'cmp' ? spotOf(c.def, c.at, t) : null
  return space ? spotParts(c, t, space) : (TESTS[t.t] as (c: Ctx, t: Test) => Part[])(c, t)
}

/** A condition as one sentence; a distance and a straight line to the same space are said as one. */
function sayCond(def: Def, c: Cond, at: At): string {
  const far = c.join === 'and' ? c.tests.findIndex(t => t.t === 'cmp' && isDistance(t.left)) : -1
  const straight = far < 0 ? -1 : c.tests.findIndex(t => t.t === 'near' && t.rel === 'line' && t.ways === 'straight' && t.n === undefined && !t.clear)
  return c.tests.flatMap((t, i) => (i === straight ? [] : [said(testParts({ def, at }, t)) + (i === far && straight >= 0 ? ' (straight)' : '')])).join(` ${c.join} `)
}

const DOS: { [K in Do['do']]: (c: Ctx, d: Extract<Do, { do: K }>) => Part[] } = {
  // One verb: who is next is the next player, or a player of the designer's choosing (which sets whose turn it is).
  each: ({ def, at }, d) => ['For', pick('Each', `each ${sayOne(def, d.each, at)}`, n => forEachSets(n, at), ast => same(ast, d.each), { filled: !isHole(d.each), news: ['place'] })],
  if: () => [],
  pass: ({ def, at }) => ['End the turn', { slot: 'pick', label: 'Who is next', said: '', shown: 'next: the next player', is: () => false,
    options: () => playerValues(def, at).map(o => ({ ...o, apply: (line, i = 0) => editDo(line, i, () => ({ do: 'set', target: ref('current'), how: 'to', value: o.ast })) })) }],
  give: ({ def, at }, d) => {
    // Its type is the worked-out property's; a limit is a number.
    if (at.ref!.startsWith('limit.')) return value(def, at, { path: HOLE, words: '', type: 'number', group: '', writable: false }, d.value, 'set')
    const own = properties(def, at.owner).find(p => p.id === at.ref!.split('.')[2])!
    return value(def, at, { path: HOLE, words: '', type: own.type, group: '', writable: false, ...(own.values ? { values: own.values } : {}) }, d.value, 'set')
  },
  set: ({ def, at }, d) => {
    // Whose turn it is, said as ending the turn: who is next is a player value like any other.
    if (isCurrent(d.target)) return ['End the turn, next is', ...value(def, at, { path: d.target, words: '', type: 'player', group: '', writable: true }, d.value, 'set')
      .map(p => (typeof p !== 'string' && 'slot' in p && p.slot === 'value' && p.label === 'Value' && same(p.value, d.value) ? { ...p, options: () => [asUsual, ...p.options()] } : p))]
    const empty = isHole(d.target)
    const entry = empty ? undefined : entryFor(def, at, d.target)
    const target = pick('What changes', say(def, d.target, at), n => setTargets(n, at, d.how),
      ast => same((ast as typeof d).target, d.target), { filled: !empty, news: d.how === 'to' ? ['player', 'game'] : [{ kind: 'player', numberOnly: true }, { kind: 'game', numberOnly: true }] })
    // Only a number can be added to, so only it has the choice of verb.
    const verb: Part = empty || entry!.type === 'number'
      ? pick('How it changes', HOW_WORDS[d.how], n => setHows({ ...entryFor(n, at, d.target), type: 'number' }), ast => ast === d.how)
      : HOW_WORDS[d.how]
    const to: Part[] = entry ? value(def, at, entry, d.value, 'set') : [{ said: say(def, d.value, at), word: '…' }]
    const off = pointed(d.target)
    if (off) (target as { said: string }).said = (target as { shown: string }).shown = `'s ${propName(def, at, off.of, off.prop)}`
    const whose: Part[] = off ? [...spotPiece({ def, at }, off.of, x => intoDo({ target: reread(d.target, x) })), target] : [target]
    return d.how === 'to' ? [verb, ...whose, 'to', ...to] : [verb, ...to, d.how === 'add' ? 'to' : 'from', ...whose]
  },
  move: ({ def, at }, d) => {
    const where = () => moveWheres(def, at)
    const goes: Part[] = !pathOf(d.to) && isPlace(d.to)
      ? spot({ def, at }, d.to, 'Where it goes', () => spaceValues(def, at), x => intoDo({ to: x }), where().filter(o => pathOf((o.ast as Expr))))
      : [pick('Where it goes', `${d.bottom ? 'the bottom of ' : ''}${say(def, d.to, at)}`, n => moveWheres(n, at),
        (ast, words) => same(ast, d.to) && words.startsWith('the bottom of ') === !!d.bottom, { filled: !isHole(d.to), news: ['place'], shown: say(def, d.to, at) })]
    return ['Move', ...takenParts({ def, at }, d), 'to', ...goes]
  },
  show: ({ def, at }, d) => {
    const to = isPlayers(d.to) ? 'everyone' : litOf(d.to) === 'nobody' ? 'nobody' : say(def, d.to, at)
    return ['Show', ...takenParts({ def, at }, d), 'to', pick('Shown to', to, n => showTo(n, at), ast => same(ast, d.to), { filled: !isHole(d.to), shown: to })]
  },
  goto: ({ def }, d) => ['Go to stage', pick('Stage', d.stage ? stageName(def, d.stage) : '…', n => n.phases.map(p => doOption(stageName(n, p.id), () => ({ do: 'goto', stage: p.id }))),
    ast => same(ast, d), { filled: !!d.stage, shown: d.stage ? stageName(def, d.stage) : '…' })],
  shuffle: ({ def, at }, d) => ['Shuffle', pick('Place', say(def, d.place, at), n => shufflePlaces(n, at), ast => same(ast, d), { filled: !isHole(d.place), news: ['place'] })],
  run: ({ def, at }, d) => ['Run', pick('Ruleset', d.ruleset ? `“${rulesetName(def, `procedures.${d.ruleset}`)}”` : '…', n => runTargets(n, at), ast => same(ast, d),
    { filled: !!d.ruleset, news: ['ruleset'], shown: d.ruleset })],
  raise: ({ def }, d) => ['Raise', pick('Event', d.event ? `“${namedEvents(def).find(e => e.id === d.event)?.name ?? d.event}”` : '…', raiseTargets, ast => same(ast, d),
    { filled: !!d.event, news: ['event'], shown: d.event })],
  end: ({ def, at, line }, d) => {
    const player = d.winners.who === 'player' ? d.winners.player : HOLE
    const { before, after } = foundFrom({ def, at, line }, player, p => intoDo({ winners: { who: 'player', player: p } }))
    return [{ said: 'End the game,', word: 'End the game, who wins' }, ...before,
      pick('Who wins', sayWinners(def, d.winners, at), n => endWinners(n, at, line), ast => same(ast, d),
        { filled: !(d.winners.who === 'player' && isHole(player)), news: [{ kind: 'player', numberOnly: true }], shown: 'players who match' }), ...after]
  },
}

/** The slots of what a move or a show is about. */
function takenParts({ def, at }: Ctx, d: Extract<Do, { do: 'move' | 'show' }>): Part[] {
  const from = say(def, d.what, at)
  const whole = pathOf(d.what) !== null && (allPlaces(def).some(z => z.id === pathOf(d.what)!.at(-1)) || !!spaceRoot(def, at, pathOf(d.what)![0]!))
  const what = d.top === 1 ? `the top of ${from}` : typeof d.top === 'number' ? `the top ${d.top} of ${from}`
    : d.top !== undefined ? `${say(def, d.top, at)} from the top of ${from}` : whole ? `everything in ${from}` : from
  const one = pointedSet(d.what)
  const moved: Part[] = one ? spotPiece({ def, at }, d.what, x => intoDo({ what: x, top: undefined }), moveWhats(def, at).filter(o => !pointedSet((o.ast as typeof d).what)))
    : [pick(d.do === 'move' ? 'What moves' : 'What is shown', what, n => moveWhats(n, at), ast => { const o = ast as typeof d; return same(shape(o.what), shape(d.what)) && (o.top !== undefined) === (d.top !== undefined) },
      { filled: !isHole(d.what), news: ['place'], shown: from })]
  return [...moved, ...(d.top === undefined ? [] : [{ said: '', word: '×' }, ...amount(def, at, d.top, x => intoDo({ top: x }), 'How many').map((p): Part => (typeof p === 'string' ? { said: '', word: p } : { ...p, said: '' }))])]
}

/** The turn ends the usual way: on to the next player. */
const asUsual: Option<Expr> = { words: 'the next player', ast: ref('?next'), apply: (line, i = 0) => editDo(line, i, () => ({ do: 'pass' })) }

export const doParts = (c: Ctx, d: Do): Part[] => (DOS[d.do] as (c: Ctx, d: Do) => Part[])(c, d)

/** What a slot nothing is chosen for asks for, by its label. */
const NEEDS: Record<string, string> = {
  'What is tested': 'what to test', 'Compared with': 'a value', Value: 'a value', 'Typed value': 'a value', 'What changes': 'what to change', 'What moves': 'what moves', 'What is shown': 'what is shown', 'Shown to': 'who sees it', Stage: 'a stage',
  'Where it goes': 'where it goes', Place: 'a place', Property: 'a property', Which: 'which pieces', Ruleset: 'a ruleset', Event: 'an event', 'Who wins': 'who wins', Each: 'what to go through',
  'For which player': 'a player', 'Which player': 'a player', 'The other space': 'the other space', Between: 'a space', And: 'a second space', From: 'a space to start from', 'Which piece': 'a piece',
}

/** What the first empty slot of these parts asks for. */
function missing(parts: Part[]): string | null {
  for (const p of parts) {
    if (typeof p === 'string' || !('slot' in p) || p.hidden) continue
    if (p.slot === 'pick' && p.shown === undefined) return NEEDS[p.label] ?? (/^(Where the|Among which)/.test(p.label) ? 'a place' : p.label.toLowerCase())
    if (p.slot === 'value' && isHole(p.value)) return NEEDS[p.label]!
    if (p.slot === 'values' && !p.chosen.length) return 'a value'
    if (p.slot === 'grid' && !p.chosen.length) return 'painted steps'
  }
  return null
}

/** What an unfinished line still needs, in the order the line is read; read from the same slot table. */
export function needs(def: Def, line: Line, at: At): string {
  const inside = (lines: Line[], where: At) => (lines.length ? lines.map(l => (unfinished(l) ? needs(def, l, where) : null)).find(Boolean) ?? null : 'a line inside')
  const ofDo = (d: Do): string | null => (d.do === 'if' ? inside(d.lines, at)
    : missing(doParts({ def, at, line }, d)) ?? (d.do === 'each' ? inside(d.lines, inEach(at, d.each)) : null))
  const found = (): string | null => {
    switch (line.kind) {
      case 'do': return ofDo(line.do)
      case 'raw': return null
      default: {
        const asked = line.cond.tests.map(t => missing(testParts({ def, at }, t))).find(Boolean)
        if (asked) return asked
        if (line.kind === 'refuse') return line.message ? null : 'a reason'
        if (line.kind === 'if') return line.then.map(ofDo).find(Boolean) ?? (line.then.length || line.stop ? null : 'what happens')
        return null
      }
    }
  }
  return found() ?? 'a value'
}

/** What a method's filter picks among. */
export function whereNoun(def: Def, at: At): string {
  const ask = askOf(at.ref?.split('.')[2] ?? '')
  return !ask ? 'space' : ask.kind ? kindName(def, ask.kind) : 'player'
}

/** `alone`: the only line of a worked-out value, which is then just what it is. */
export function lineWords(def: Def, line: Line, at: At, alone = false): string {
  const inner = (lines: Line[], where: At) => lines.map(l => lineWords(def, l, where)).join('. ')
  const sayDo = (d: Do): string => (d.do === 'if' ? inner(d.lines, at) : d.do === 'each' ? `${said(doParts({ def, at }, d))} → ${inner(d.lines, inEach(at, d.each))}` : said(doParts({ def, at }, d)))
  const gives = line.kind === 'if' && line.then[0]?.do === 'give' ? sayDo(line.then[0]) : null
  if (gives !== null) return otherwise(line) ? `${alone ? '' : 'Otherwise → give back '}${gives}` : `If ${sayCond(def, (line as Extract<Line, { kind: 'if' }>).cond, at)} → give back ${gives}`
  const when = (l: Extract<Line, { kind: 'if' }>) => (otherwise(l) ? 'Otherwise' : `${l.else ? 'Otherwise if' : 'If'} ${sayCond(def, l.cond, at)}`)
  switch (line.kind) {
    case 'where': return line.cond.tests.length ? `A ${whereNoun(def, at)} where ${sayCond(def, line.cond, at)}` : `Any ${whereNoun(def, at)}`
    case 'do': return sayDo(line.do)
    case 'if': return `${when(line)} → ${[...line.then.map(sayDo), ...(line.stop ? ['Stop'] : [])].join('. ')}`
    case 'refuse': return `If ${sayCond(def, line.cond, at)} → Refuse “${line.message}”`
    default: return 'Advanced'
  }
}
