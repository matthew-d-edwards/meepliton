// The one source of every dropdown: what is in reach of the object a ruleset sits on, and the slot options made from it.
// Nothing is guessed from names.
import { boardAt, boardNamed, boardSet, placeName, placeOf, hasForward, isBoard, isLinks, shapeOf, places as allPlaces, spacesOf, startPlace, WAYS, type Shape } from './boards'
import { askOf, call, get, HOLE, holes, isHole, isNode, list, lit, litOf, pathOf, ref, same, type Expr } from './ast'
import { a, anyones, kindIn, besideKind, namedEvents, setParts } from './events'
import { FORM, FORMS, filtered, formOf, isEnd, isFlat, isSet, keep, shape, tokens, withWhere, type Form, type Takes } from './forms'
import { isDistance, isNamed, stepsFn, stepsFrom, wayName } from './point'
import { isConditional, movedTo, picksFrom, withCond } from './lineEdits'
import { unfinished, EMPTY, infix, NO_TESTS, otherwise, parseWhere, writeCond, type Cmp, type Cond, type Do, type Line, type Edge, type Rel, type Ways, type Test, type Winners } from './lines'
import { allRefs, hasTeams, isRef, kindName, linesOf, namedRulesets, properties, ruleset, rulesetName, setPick, stageName, type Def, type NewThing, type Prop, type RulesetRef, type T } from './objects'
import { boardOf, fromBoard, isPlayers, isSpace, kindOfRoot, kindOfSet, listOf, lists, loopVar, named, placeList, propFor, propName, propsOf, say, sayAt, sayKind, sayOne, sayOp, sayStep, sayTop, sayWinners, asSubject, spaceProps, spaceRoot, whatIs, whoseOf, type At } from './words'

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
    allPlaces(def).filter(z => z.each).forEach(z => place(get(base, z.id), z.id))
  }
  const player = (root: string, group: string) => {
    add(ref(root), 'player', group)
    playerValuesOf(ref(root), group)
    if (!hasTeams(def)) return
    // With partners, what a player's partner has is one step from the player.
    const mate = FORM['partner']!.write({ player: ref(root) })
    const was = deep
    deep = true
    add(mate, 'player', group)
    playerValuesOf(mate, group, false)
    deep = was
  }
  const piece = (root: string, group: string) => {
    const kind = kindOfRoot(def, at, root)
    add(ref(root), 'piece', group, { kind })
    properties(def, { on: 'piece', id: kind }).forEach(p => prop(ref(root), p, group))
    // Whose a piece is, where the name does not already say: its owner, else the player whose place it is in.
    if (root !== 'this' && root !== 'self') {
      if (def.components.find(c => c.id === kind)?.scope === 'player') add(get(ref(root), 'owner'), 'player', group)
      else {
        // A card out of a shared deck is nobody's own: who moved it there is what is usually meant.
        add(call('mover', ref(root)), 'player', group)
        if (def.zones.some(z => z.scope === 'player')) add(call('owner', ref(root)), 'player', group)
      }
    }
  }
  /** A space of a board, or a link of one, and what it has. */
  const space = (root: string, group: string) => {
    const { board, link } = named(def, at, root)
    add(ref(root), 'place', link ? group.replace(/space/i, m => (m === 'Space' ? 'Link' : 'link')) : group)
    spaceProps(def, board!, link).forEach(p => prop(ref(root), p, link ? group.replace(/space/i, m => (m === 'Space' ? 'Link' : 'link')) : group))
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
      if (c.scope === 'player') return one(get(of, 'owner'), { name: 'owner', type: 'player' }, false)
      if (def.zones.some(z => z.scope === 'player')) one(call('owner', of), { name: 'owner', type: 'player' }, false)
    })
  }

  /** One of several places gone through: what every one of them has can be read of it. */
  const placeOfList = (root: string, ids: string[], group = 'Places') => {
    add(ref(root), 'place', group, { moved: true, writable: true })
    properties(def, { on: 'place', id: ids[0]! }).filter(p => ids.every(id => properties(def, { on: 'place', id }).some(q => q.id === p.id))).forEach(p => prop(ref(root), p, group))
  }

  // What the line is going through comes first: inside For each, "their Hand" is what is usually meant.
  const through = (root: string, set: Expr) => (placeList(def, set) ? placeOfList(root, placeList(def, set)!) : listOf(def, set) ? add(ref(root), 'list', 'The game', { values: listOf(def, set)!.values }) : boardSet(set) ? space(root, 'Spaces') : isPlayers(set) ? player(root, 'Players') : piece(root, 'Pieces'))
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
    if (fromBoard(def, at) === spaceRoot(def, at, 'target') && !named(def, at, 'target').link) add(stepsFrom(shapeOf(boardAt(def, spaceRoot(def, at, 'target')!)), here(), ref('target')), 'number', 'The chosen space')
  }
  for (const x of asksIn(def, at)) {
    const sort = askOf(x.name)!.sort
    if (sort === 'number') add(ref(x.name), 'number', 'Chosen')
    else if (sort === 'player') player(x.name, 'Chosen')
    else if (sort === 'place') placeOfList(x.name, placeList(def, x.from!)!, 'Chosen')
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
      // Where the piece is now comes before where it was: it is what is usually meant.
      if (isBoard(def, event.zone!)) space(here, 'This space')
      else add(ref(here), 'place', 'Places')
      add(ref(there), 'place', 'Places', { moved: true })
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
    if (!nobodyActs(at)) player('actor', 'Players')
  }
  game()
  return out
}

/** No player's move runs this: there is no "me" to speak of. */
export const nobodyActs = (at: At): boolean => at.ref === 'setup' || ['start', 'chosen', 'end', 'turn', 'blocked', 'stuck'].includes(at.event?.name ?? '')

/** True when anything in the game runs one of these commands. */
const does = (def: Def, ...fns: string[]) => fns.some(fn => JSON.stringify([def.actions, def.rules, def.procedures, def.phases, def.setup]).includes(`"fn":"${fn}"`))

/** What makes the event a ruleset is on impossible: nothing in the game could set it off. */
function unraised(def: Def, { event }: At): string | null {
  if (event?.name === 'arrive' && !does(def, 'move', 'moveAmounts', 'create')) return 'nothing moves a piece'
  if (event?.name === 'leave' && !does(def, 'move', 'moveAmounts', 'destroy')) return 'nothing moves or removes a piece'
  if (event?.name === 'moves' && !does(def, 'move', 'moveAmounts')) return 'nothing moves a piece'
  if (event?.name === 'happens' && !does(def, event.named!)) return 'nothing raises it'
  if (event?.name !== 'changes' || !event.prop) return null
  const sets = (v: unknown): boolean => typeof v === 'object' && v !== null && (Object.values(v).some(sets)
    || ((v as { op?: string }).op === 'assign' && [event.prop!.id, undefined].includes(((t: { name?: string; prop?: string }) => t.prop ?? t.name)((v as { target: object }).target))))
  return sets([def.actions, def.rules, def.procedures, def.phases]) ? null : `nothing changes ${event.prop.name}`
}

/**
 * What a line is marked with: it can never run, or says "my" or "me" where nobody is acting (which means whoever
 * happened to move last, if anyone).
 */
export function lineMark(def: Def, at: At, lines: Line[], i: number): string | null {
  const why = unraised(def, at)
  if (why) return `Never runs: ${why}`
  if (lines.slice(0, i).some(l => l.kind === 'do' && l.do.do === 'end')) return 'Never runs: the game has ended above'
  const hands = def.components.every(c => c.scope !== 'player') && def.zones.find(z => z.scope !== 'player' && picksFrom(lines[i], z.id, ['owner']))
  if (hands) return `Nobody owns a piece in ${placeName(def, hands.id)}: choose “who played the highest …” instead`
  return nobodyActs(at) && /"op":"ref","name":"(me|actor)"/.test(JSON.stringify(lines[i], (key, v) => (key === 'lines' ? undefined : v)))
    ? 'Nobody is acting here: “my” means no player' : null
}

/**
 * What the method asks the player for that is in reach: all of it in its lines, what was asked before in an ask's limits,
 * and in an ask's filter also the thing itself.
 */
function asksIn(def: Def, at: At): { name: string; values?: string[]; from?: Expr }[] {
  if (at.trigger !== 'method' || !at.ref) return []
  const [section, id, name = 'target'] = at.ref.split('.')
  const params = def.actions.find(a => a.id === id)?.params ?? []
  const here = params.findIndex(p => p.name === name)
  const seen = section === 'where' ? params.slice(0, here + 1) : section === 'limit' ? params.slice(0, here) : params
  return seen.filter(p => askOf(p.name)).map(p => {
    const from = p.from as Expr | undefined
    return { name: p.name, from, ...(from !== undefined && isNode(from) && from.op === 'list' ? { values: from.items.map(x => String(litOf(x))) } : {}) }
  })
}

/** An ask's filter is about the thing asked for. */
const subject = (at: At, name: string) => !!at.ref?.startsWith('where.') && at.ref.endsWith(`.${name}`)

/** The sets of pieces the player chose several of. */
const chosenSets = (def: Def, at: At) => asksIn(def, at).filter(x => askOf(x.name)!.sort === 'several' && !subject(at, x.name)).map(x => ({ set: ref(x.name), group: 'Chosen' }))

// ── slot options ───────────────────────────────────────────────────────────

/** A choice in a dropdown. `apply` puts it into test or outcome `i` of a line (none: a new line). */
export interface Option<A = unknown> { words: string; group?: string; deep?: boolean; ast: A; work?: boolean; apply(line?: Line, i?: number): Line;
  /** What has to be there first (a space the method asks for), made in the same step. */ make?: (def: Def) => Def
  /** Of "number…" and "text…": the same choice with the value typed. */
  typed?: (v: number | string) => Option['apply'] }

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
    const of = at.within ? viewOf(t) : null
    tests[i] = of ? stored({ ...of, where: { ...of.where, tests: [f(of.where.tests[0] ?? EMPTY), ...of.where.tests.slice(1)] } }) : f(t)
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
  // Whoever's property it is, a number of theirs stays a number.
  const owned = entry.type !== 'list' && formOf(value)?.form.id === 'prop' && entryFor(def, at, value).type === entry.type
  return isHole(value) || typeof litOf(value) === typed || formOf(value)?.form.gives === entry.type || owned || rightsFor(def, at, entry, 'test').some(o => same(shape(o.ast), shape(value)))
}

/** The new thing to test, keeping the other slots of the old test wherever they still fit. */
function keeping(def: Def, at: At, old: Test | undefined, next: Test): Test {
  if (!old) return next
  if (next.t !== 'cmp' || (old.t !== 'cmp' && old.t !== 'oneOf')) return next
  next = { ...next, left: keep(old.t === 'cmp' ? old.left : old.value, next.left) }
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
export function verbs(at: At, line?: Line, def?: Def): Option<string>[] {
  const make = (words: string, apply: Option['apply'], group = 'Check'): Option<string> => ({ words, group, ast: words, apply })
  const test: Cond = { join: 'and', tests: [EMPTY] }
  const each = (at.loops?.length ?? 0) < 3 ? [make('For each', (l, i = 0) => editDo(l, i, () => ({ do: 'each', var: loopVar(at.loops?.length ?? 0), each: HOLE, lines: [] })), 'Flow')] : []
  // Places that share a property are usually all treated alike: going through them is then offered before anything else.
  const had = (def?.zones ?? []).filter(z => z.scope !== 'player').flatMap(z => (z.vars ?? []).map(v => v.id))
  const alike = new Set(had).size < had.length
  return [
    ...(alike ? each : []),
    ...(line ? [] : [make('If…', () => ({ kind: 'if', cond: test, then: [] }))]),
    // A line of its own: it goes above the other lines of the method.
    ...(line || at.loops || at.trigger !== 'method' ? [] : [make('Refuse when… (checked first)', () => ({ kind: 'refuse', cond: test, message: '' }))]),
    ...(line ? [make('If…', (l, i = 0) => editDo(l, i, () => ({ do: 'if', lines: [{ kind: 'if', cond: test, then: [] }] })))] : []),
    // Where all choose at once there is no turn to end.
    ...VERBS.filter(([, d]) => ((def?.phases.length ?? 0) > 1 || d.do !== 'goto') && (at.event?.name !== 'chosen' || d.do !== 'pass')).map(([words, d]) => make(words, (l, i = 0) => editDo(l, i, () => d),
      d.do === 'set' ? 'Change' : d.do === 'move' || d.do === 'remove' || d.do === 'show' || d.do === 'shuffle' ? 'Move' : 'Flow')),
    ...(alike ? [] : each),
  ]
}

const set = (how: 'to' | 'add' | 'subtract'): Do => ({ do: 'set', target: HOLE, how, value: HOLE })
/** Each verb, with its slots empty. `doParts` says what the slots are. */
const VERBS: [string, Do][] = [
  ['Set', set('to')], ['Add', set('add')], ['Subtract', set('subtract')], ['Move', { do: 'move', what: HOLE, to: HOLE }], ['Remove', { do: 'remove', what: HOLE }],
  ['Turn face up or down', { do: 'show', what: HOLE, to: ref('players') }], ['Shuffle', { do: 'shuffle', place: HOLE }], ['Run', { do: 'run', ruleset: '' }], ['Raise', { do: 'raise', event: '' }],
  ['Go to stage', { do: 'goto', stage: '' }], ['End the turn', { do: 'pass' }], ['A player loses', { do: 'lose', player: HOLE }], ['End the game', { do: 'end', winners: { who: 'player', player: HOLE } }],
]
const HOW_WORDS = { to: 'Set', add: 'Add', subtract: 'Subtract' } as const

const equals = (e: Entry): Test => ({ t: 'cmp', left: e.path, op: '==', right: HOLE })
/** "me" or "this card" on its own is not something to test; of places, only where a moved piece was or went. */
const testable = (e: Entry) => (e.type === 'place' ? e.moved || e.writable : (e.type === 'player' && /^each\d?$/.test(pathOf(e.path)?.join('.') ?? '')) || !['me', 'this', 'each', 'x', 'piece', 'thing', 'player', 'self'].includes(pathOf(e.path)?.join('.') ?? ''))

/** What can be gone through or asked about, besides the players. */
const pieceSets = (def: Def, at: At): { set: Expr; group: string }[] => [
  ...chosenSets(def, at),
  // The piece that arrived is on the space it arrived on, so of its kind there it is the others that are meant.
  ...places(reach(def, at)).flatMap(p => def.components.map(c => ({ group: 'Places',
    set: kindIn(p.path, c.id, at.event?.name === 'arrive' && at.event.kind === c.id && root(p) === 'to' && !!spaceRoot(def, at, 'to')) }))),
  // Every player's at once.
  ...def.zones.filter(z => z.scope === 'player').flatMap(z => def.components.map(c => ({ set: kindIn(anyones(z.id), c.id), group: 'Places' }))),
  // On a space found from another: which is chosen beside it.
  ...def.components.flatMap(c => formChoices(def, at, 'place', f => f.id === 'placeOf').map(o => ({ set: kindIn(o.ast, c.id), group: 'Places' }))),
  // Around a space: what touches it, of each kind.
  ...namedSpaces(def, at).flatMap(s => def.components.flatMap(c => (isSquare(def, at, s.ast as Expr) ? [true, false] : [false])
    .map(straight => ({ set: besideKind(s.ast as Expr, c.id, straight), group: 'Places' })))),
  ...def.components.map(c => ({ set: call('pieces', lit(c.id)), group: 'Pieces' })),
]

// ── what is said of a space ────────────────────────────────────────────────

const isSquare = (def: Def, at: At, space: Expr): boolean => shapeOf(boardAt(def, boardOf(def, at, space) ?? def.boards?.[0]?.id ?? '')) === 'square'

/** A test about one space: where it is, what stands on it or a property of it. */
interface Spot { space: Expr; rel: string }

export function spotOf(def: Def, at: At, t: Test): Spot | null {
  if (t.t === 'near') return { space: t.space, rel: t.rel === 'next' && t.ways !== 'straight' && t.ways ? `next/${t.ways}` : t.rel }
  if (t.t !== 'cmp' || !isNode(t.left)) return null
  if (isDistance(t.left)) return { space: (t.left as unknown as { args: Expr[] }).args[1]!, rel: 'steps' }
  // A named space's property is listed by its name; one related to another is chosen part by part.
  const off = formOf(t.left)
  return off?.form.id === 'prop' && !isNamed(off.args['of']!) && isSpace(def, at, off.args['of']!) ? { space: off.args['of']!, rel: `prop:${litOf(off.args['prop']!)}` } : null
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
  const near: Extract<Test, { t: 'near' }> = { t: 'near', rel: rel.split('/')[0] as Rel, space, offsets: was?.offsets ?? [] }
  // Edge to edge unless corners are asked for.
  if (near.rel === 'next') return { ...near, of: was?.of ?? (fromBoard(def, at) && !same(space, here()) ? here() : HOLE), ...(shapeOf(board) !== 'square' || rel === 'next/any' ? {} : { ways: rel === 'next/diagonal' ? 'diagonal' : 'straight' }) }
  if (rel === 'corner') return shapeOf(board) === 'hex' ? { ...near, board: 'hex' } : near
  // Whose edge or way ahead is never assumed.
  const theirs = () => ({ player: was?.player ?? HOLE, board: board.id })
  if (rel === 'edge') return near
  const corners = shapeOf(board) === 'square' && !(was?.rel === 'joined' && !was.ways)
  return { ...near, ...(rel === 'joined' ? { through: was?.through ?? true, ...(corners ? { ways: 'straight' as const } : {}) } : {}), of: was?.of ?? (fromBoard(def, at) && !same(space, here()) ? here() : HOLE), ...(rel === 'ahead' ? theirs() : {}) }
}

/** The relations, each with the shapes of board it says something on. */
const POSITION: [rel: string, words: string, on: Shape[]][] = [
  ['next', 'next to', ['square', 'hex', 'ring', 'map']], ['line', 'in a line from', ['square', 'hex', 'ring']],
  ['steps', 'a number of steps from', ['square', 'hex', 'ring', 'map']], ['ahead', 'ahead of', ['square', 'hex']],
  ['painted', 'a painted step from', ['square']], ['edge', 'on the edge', ['square', 'hex']], ['corner', 'a corner', ['square', 'hex']], ['joined', 'joined to', ['square', 'hex', 'ring', 'map']],
]

/** Everything that can be said of a space, in three short groups. */
export function relations(def: Def, at: At, t: Test): Option<string>[] {
  const spot = spotOf(def, at, t)!
  const make = (group: string) => ([rel, words]: [string, string]): Option<string> =>
    ({ words, group, ast: rel, apply: (line, i = 0) => editTest(line, i, at, old => spotTest(def, at, spot.space, rel, old)) })
  const board = boardOf(def, at, spot.space)
  const shape = shapeOf(boardAt(def, board ?? def.boards![0]!.id))
  const positions = POSITION.filter(([rel, , on]) => on.includes(shape) && (rel !== 'steps' || fromBoard(def, at))).flatMap(([rel, words]): [string, string][] => (
    rel === 'next' && shape === 'square' ? [['next', 'next to (edges)'], ['next/any', 'next to (edges and corners)'], ['next/diagonal', 'next to (corners)']] : [[rel, words]]))
  return [
    ...positions.map(make('Position')),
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
    : entries.filter(e => e.type === 'player' && !holes(e.path))
      .map(e => testOption(def, `${e.words} can do nothing`, 'Players', at, { t: 'stuck', player: e.path }))
  // Of the move's own two places only "this place" is counted, and only where it has no name of its own (one per player).
  const moved = def.zones.find(z => z.id === at.event?.zone)?.scope === 'player' ? (at.event?.name === 'leave' ? 'from' : 'to') : ''
  // A place holding one kind is counted as the set of that kind; any other also as all its pieces.
  const whole = places(entries).filter(p => (!['to', 'from'].includes(root(p)!) || root(p) === moved) && !soleSet(def, at, p.path)).map(p => counted(def, at, p))
  // The set comes first; "any", "no" or "how many" of it is chosen beside it.
  const ofSets = sets(def, at).map(({ set, group }): Option<Test> => ({ words: setWords(def, at, set, group, true), group, ast: { t: 'any', set, where: NO_TESTS },
    apply: (line, i = 0) => editTest(line, i, at, old => {
      const was = old && asSet(def, at, old)
      return was ? asStored(def, at, { ...was, set, where: sameSort(was.set, set) ? was.where : NO_TESTS }) : { t: 'any', set, where: NO_TESTS }
    }) }))
  const shown = namedPieces(def, at).map(e => testOption(def, `${e.words} is face up or down…`, e.group, at, { t: 'shown', piece: e.path, player: ref('players'), not: false }))
  return [...simple, ...near, ...ofSets, ...whole, ...stuck, ...shown]
}

const counted = (def: Def, at: At, p: Entry): Option<Test> => {
  const left = call('count', p.path)
  return testOption(def, say(def, left, at), 'Places', at, { t: 'cmp', left, op: '==', right: HOLE })
}

// ── values: what can stand in a slot, and the parts it is chosen by ─────────

/** One thing that can stand in a slot. Whoever offers it says how it is put there, in place of this `apply`. */
const choice = (words: string, group: string, ast: Expr, deep?: boolean): Option<Expr> => ({ words, group, ast, deep, apply: line => line! })

/** Puts a new expression where the chosen one stood. */
type Put = (v: Expr) => Option['apply']

/** What a slot wants, as the entry a value put there is compared with. */
const want = (type: T, more: Partial<Entry> = {}): Entry => ({ path: HOLE, words: '', type, group: '', writable: false, ...more })

/** What a method asked the player for. */
function youChose(at: At, e: Expr): boolean {
  const [root = '', ...more] = pathOf(e) ?? []
  return at.trigger === 'method' && !more.length && !!(askOf(root) || root === 'target' || (root === 'this' && at.owner.on === 'piece'))
}
export const CHOSE = 'You chose'
/** What was asked for is offered first, under its own heading. */
function askedFirst<O extends { words: string; group?: string; ast: unknown }>(options: O[], asked: (ast: unknown) => boolean): O[] {
  const mine = options.map(o => (asked(o.ast) ? { ...o, group: CHOSE, deep: false } : o))
  return [...mine.filter(o => o.group === CHOSE), ...mine.filter(o => o.group !== CHOSE)]
}

/** A form with nothing chosen but what is nearly always meant: from the moving piece, or the space arrived on, as far as was chosen. */
function fresh(def: Def, at: At, f: Form): Expr {
  const arrived = at.event?.name === 'arrive' && isBoard(def, at.event.zone!)
  const from = fromBoard(def, at) ? here() : arrived ? ref('to') : HOLE
  const asked = asksIn(def, at).find(x => askOf(x.name)!.sort === 'number')
  const to = from !== HOLE && spaceRoot(def, at, 'target') ? ref('target') : HOLE
  const shape = shapeOf(boardAt(def, fromBoard(def, at) ?? spaceRoot(def, at, 'target') ?? (arrived ? at.event!.zone! : def.boards?.[0]?.id ?? '')))
  const given: Record<string, Record<string, Expr>> = {
    random: { a: 1, b: 6 }, next: { player: ref('current'), where: true }, prev: { player: ref('current'), where: true },
    between: { a: from, b: to }, step: { from, way: lit(Object.values(WAYS[shape])[0]!), n: asked ? ref(asked.name) : 1 }, steps: { fn: lit(stepsFn(shape)), a: from, b: to },
  }
  return f.write({ ...Object.fromEntries(f.slots.map(s => [s.name, HOLE])), ...given[f.id], ...(f.id.startsWith('who-') ? justPlayed(def, at) : {}) })
}

/** The pieces of the place a method moves its own piece to (this method's, else any), and their one number. */
function justPlayed(def: Def, at: At): Record<string, Expr> {
  const mine = def.actions.find(x => `actions.${x.id}` === at.ref)
  const place = movedTo(mine?.effect, 'this') ?? movedTo(def.actions, 'this')
  const kind = def.components.length === 1 ? def.components[0]!.id : at.owner.on === 'piece' ? at.owner.id : undefined
  if (!kind) return {}
  const numbers = properties(def, { on: 'piece', id: kind }).filter(p => p.type === 'number')
  return { ...(place ? { set: kindIn(ref(place), kind) } : {}), ...(numbers.length === 1 ? { prop: lit(numbers[0]!.id) } : {}) }
}

/** The forms that give a type; those about spaces only where a board has them. */
function formChoices(def: Def, at: At, gives: Takes, but: (f: Form) => boolean = () => false): Option<Expr>[] {
  // Offered if any board has it; which board's way of counting is settled by the first place chosen.
  const shapes = (def.boards ?? []).map(shapeOf)
  const off = (f: Form) => (f.group === 'Places' && !shapes.length) || (shapes.every(s => s === 'map') && f.id === 'between') || (f.id === 'partner' && !hasTeams(def))
    || (f.id === 'chain' && !def.boards?.some(b => shapeOf(b) === 'map')) || (f.id.startsWith('who-') && !def.components.some(c => properties(def, { on: 'piece', id: c.id }).some(p => p.type === 'number'))) || but(f)
  return FORMS.filter(f => f.gives === gives && f.menu && !off(f)).map(f => choice(f.menu, f.group, fresh(def, at, f)))
}

/** A property of a player who is still to choose: any player that can be named, the one with the most of something among them. */
const ofAPlayer = (def: Def, type: (p: Prop) => boolean): Option<Expr>[] => properties(def, { on: 'player' }).filter(type)
  .map(p => choice(`a player’s ${p.name}…`, 'Players', get(HOLE, p.id)))

/** Every player that can be named: those in reach, one chosen by a number of theirs, and one found from another. */
function playerValues(def: Def, at: At): Option<Expr>[] {
  const ranked = properties(def, { on: 'player' }).filter(p => p.type === 'number').flatMap(p => ['most', 'fewest', 'only-most', 'only-fewest'].map(id => FORM[id]!.write({ prop: lit(p.id) })))
  return [...reach(def, at).filter(e => e.type === 'player').map(e => choice(e.words, e.group, e.path, e.deep)),
    ...ranked.map(v => choice(say(def, v, at), 'Players', v)), ...formChoices(def, at, 'player')]
}

/** "the top Card of Pile", "the bottom Card of Pile": of every named place. */
const ends = (def: Def, at: At, kind?: string): Option<Expr>[] => movable(def, reach(def, at)).flatMap(p => def.components.filter(c => !kind || c.id === kind)
  .flatMap(c => ['top', 'bottom'].map(id => { const ast = FORM[id]!.write({ set: kindIn(p.path, c.id) }); return choice(say(def, ast, at), 'Places', ast) })))

/** The pieces a ruleset is given by name, and the kind of each. */
const namedPieces = (def: Def, at: At): Entry[] => reach(def, at).filter(e => e.type === 'piece' && root(e) !== 'x')

/** The spaces that have a name: those the ruleset is given, and where its pieces stand. */
function namedSpaces(def: Def, at: At): Option<Expr>[] {
  const made = (ast: Expr) => choice(say(def, ast, at), 'Places', ast)
  const given = places(reach(def, at)).filter(p => isSpace(def, at, p.path)).map(p => made(p.path))
  const stands = (e: Entry) => (root(e) === 'this' ? !!fromBoard(def, at) : isBoard(def, startPlace(def.components.find(c => c.id === e.kind)!)))
  return [...given, ...namedPieces(def, at).filter(e => /^(this|each\d?|piece|thing|self)$/.test(root(e)!) && stands(e)).map(e => made(call('spaceOf', e.path)))]
}

/** Every space: the named ones, those a property remembers, then those found from another. */
function spaceValues(def: Def, at: At): Option<Expr>[] {
  if (!def.boards?.length) return []
  return [...namedSpaces(def, at), ...places(reach(def, at)).filter(p => p.writable).map(e => choice(e.words, 'Places', e.path)), ...formChoices(def, at, 'place', f => f.id === 'placeOf')]
}

/**
 * Everything that can stand where `entry` says: the values of a list, yes and no, what is in reach of the same type and
 * the forms that give it; for a player, a piece or a place also nobody or nothing. Numbers and text are also typed in.
 */
function choices(def: Def, at: At, entry: Entry, into: 'test' | 'set' = 'set', plain = false): Option<Expr>[] {
  if (isRef(entry.type)) {
    const all = entry.type === 'player' ? playerValues(def, at)
      : entry.type === 'place' ? [...movable(def, reach(def, at)).map(p => choice(p.words, p.group, p.path)), ...spaceValues(def, at), ...formChoices(def, at, 'place', f => f.id !== 'placeOf')]
        : [...namedPieces(def, at).filter(e => !entry.kind || e.kind === entry.kind).map(e => choice(e.words, e.group, e.path)), ...ends(def, at, entry.kind),
          // Without a board every set of pieces has a name, so the forms that ask for one add nothing.
          ...formChoices(def, at, 'piece', f => !def.boards?.length && (f.id === 'top' || f.id === 'bottom'))]
    return [choice(entry.type === 'player' ? 'nobody' : 'nothing', '', null), ...askedFirst(all.filter(o => !same(o.ast, entry.path)), ast => youChose(at, ast as Expr))]
  }
  // What is asked of a filtered piece is asked plainly; chance is for what happens, not for what is asked.
  const asked = into === 'test' || at.trigger === 'worked' || !!at.ref?.startsWith('limit.')
  const chance = entry.type === 'number' && !at.within && !asked
  const fixed = entry.type === 'list' ? [...(entry.empty ? [choice('—', '', lit(''))] : []), ...(entry.values ?? []).map(v => choice(v, '', lit(v)))]
    : entry.type === 'yesno' ? [choice('yes', '', true), choice('no', '', false)] : []
  // Lists go together when one holds all the other's words; a value set must fit what it is set on.
  const within = (a: string[] = [], b: string[] = []) => a.every(v => b.includes(v))
  // What is changed can also be what goes in ("add my Total to my Score, set my Total to 0"); only a test of it against itself says nothing.
  const peers = reach(def, at).filter(e => e.type === entry.type && (into === 'set' || !same(e.path, entry.path)) &&
    (e.type !== 'list' || within(e.values, entry.values) || (into === 'test' && within(entry.values, e.values))))
  const work = entry.type === 'number' && !at.within ? formChoices(def, at, 'number', f => (plain && infix(f)) || f.id === 'random') : []
  // A roll is a value of its own: it stands with the typed number, not among the sums.
  const roll = chance ? [{ ...choice(FORM['random']!.menu, '', fresh(def, at, FORM['random']!)) }] : []
  // The same object's properties come first.
  const near = (e: Entry) => Number(same(pathOf(e.path)?.slice(0, -1), pathOf(entry.path)?.slice(0, -1)))
  const theirs = entry.type === 'number' && !at.within ? ofAPlayer(def, p => p.type === 'number') : []
  return [...fixed, ...roll, ...askedFirst(peers.sort((a, b) => near(b) - near(a)).map(e => choice(e.words, e.group, e.path, e.deep)), ast => youChose(at, ast as Expr)), ...theirs, ...work]
}

/** How many a place holds, when only one kind can be in it, is counted as the place itself: that is shown to those who cannot see into it. */
function sole(def: Def, at: At, v: Expr): Expr {
  const f = formOf(v)
  const place = f?.form.id === 'count' ? setParts(f.args['set']!)?.place : undefined
  return place && pathOf(place) && same(soleSet(def, at, place), f!.args['set']) ? call('count', place) : v
}
function unsole(def: Def, at: At, v: Expr): Expr {
  const f = formOf(v)
  const set = f?.form.id === 'count' && pathOf(f.args['set']!) ? soleSet(def, at, f.args['set']!) : undefined
  return set ? FORM['count']!.write({ set }) : v
}

const unsaid = (parts: Part[]): Part[] => parts.map((p): Part => (typeof p === 'string' ? { said: '', word: p } : { ...p, said: '' }))

/** What the members of a set have. */
function membersHave(def: Def, set: Expr): Prop[] {
  const board = boardSet(set)
  return board ? spaceProps(def, board, isLinks(set)) : isPlayers(set) ? properties(def, { on: 'player' }) : properties(def, { on: 'piece', id: kindOfSet(def, set) })
}

/** The filter each of a set is put to: "+ where" until there is one. */
function filterParts(c: Ctx, base: Expr, where: Expr | undefined, back: (where?: Expr) => Option['apply']): Part[] {
  const cond = where === undefined ? NO_TESTS : parseWhere(where)
  if (!cond) return [{ said: 'where (Advanced)', word: 'where (Advanced)' }]
  const view: SetTest = { t: 'count', set: base, where: cond, op: '>=', right: HOLE }
  return onOwn(() => whereParts(c, view, true), stored(view), made => { const v = viewOf(made); return back(v?.where.tests.length ? writeCond(v.where) : undefined) })
}

/** The space found from another that a set is on. Shown for choosing only: the sentence has said it with the set. */
const whereThat = (c: Ctx, place: Expr | undefined, put: Put): Part[] => (place && !isNamed(place) && !(typeof place === 'object' && place.op === 'call' && place.fn === 'flatten') ? unsaid(slot(c, want('place'), place, put, 'Where that is')) : []) // anyone's places are named, not found

/** A set: which one, where its pieces are when that is a space found from another, and the filter each is put to. */
function setSlot(c: Ctx, v: Expr, put: Put, label: string, fits: (set: Expr) => boolean, many: boolean, into = 'in'): Part[] {
  const { def, at } = c
  const { base, where } = filtered(v)
  const words = sayOne(def, base, at, many, into)
  const over = (): Option<Expr>[] => sets(def, at).filter(o => fits(o.set)).map(o => ({ words: setWords(def, at, o.set, o.group, many && isPlayers(o.set)), group: o.group, ast: o.set, apply: put(same(o.set, base) ? v : withWhere(o.set, sameSort(o.set, base) ? where : undefined)) }))
  const parts = setParts(base)
  const found = whereThat(c, parts?.place, x => put(withWhere(kindIn(x, parts!.kind, parts!.others), where)))
  return [pick(label, words, over, ast => same(ast, base), { filled: !holes(base), shown: words }), ...found, ...(isHole(base) ? [] : filterParts(c, base, where, w => put(withWhere(base, w))))]
}

/**
 * A form as the parts it is chosen by: its words, the dropdown that says which form it is (`head`) and a slot for each
 * thing it is made from, each a value again. `put` puts a whole new value where this one stands.
 */
function formParts(c: Ctx, { form, args }: NonNullable<ReturnType<typeof formOf>>, entry: Entry, put: Put, head: (text: string) => Part): Part[] {
  const { def, at } = c
  const into = (name: string): Put => v => written({ ...args, [name]: v, ...refit(name, v) })
  /** Puts the form made of these; what is left undefined is left out. */
  const written = (all: Record<string, Expr | undefined>) => put(form.write(Object.fromEntries(Object.entries(all).filter((x): x is [string, Expr] => x[1] !== undefined))))
  /** What the board of the chosen thing decides: how steps are counted, which ways there are, whether corners join. */
  const refit = (name: string, v: Expr): Record<string, Expr | undefined> => {
    if (name === 'set' && form.id === 'group') {
      const board = boardSet(filtered(v).base)
      if (board === boardSet(set)) return {}
      return { ways: shapeOf(boardAt(def, board ?? '')) === 'square' ? lit('straight') : undefined }
    }
    const board = name === 'a' || name === 'from' ? boardOf(def, at, v) : undefined
    if (!board) return {}
    const on = shapeOf(boardAt(def, board))
    if (form.id === 'steps') return { fn: lit(stepsFn(on)) }
    const way = args['way'] && litOf(args['way'])
    return form.id === 'step' && way !== undefined && !Object.values(WAYS[on]).includes(String(way)) && Object.values(WAYS[on]).length ? { way: lit(Object.values(WAYS[on])[0]!) } : {}
  }
  const set = args['set'] === undefined ? HOLE : filtered(args['set']).base
  const prop = args['prop'] === undefined ? undefined : litOf(args['prop'])
  // Numbers are added up and compared; anything can be the same. A worked-out value is not found from itself.
  const usable = (p: Prop) => !isRef(p.type) && (form.id === 'same' || p.type === 'number') && !(at.trigger === 'worked' && p.id === at.ref?.split('.')[2])
  // Until the set is chosen, the properties of every kind of piece; then those of what the set holds.
  // "Who played the highest …" is chosen among pieces, like a piece.
  const who = form.id.startsWith('who-'), ofPieces = form.gives === 'piece' || who
  const sorts = form.gives === 'player' && !who ? [{ of: '', props: properties(def, { on: 'player' }) }] : !isHole(set) ? [{ of: '', props: membersHave(def, set) }]
    : def.components.map(k => ({ of: kindName(def, k.id), props: properties(def, { on: 'piece', id: k.id }) }))
  const named = form.id === 'prop' ? propName(def, at, args['of']!, String(prop)) : sorts.flatMap(s => s.props).find(p => p.id === prop)?.name
  const one = (name: string): Part[] => {
    const spec = form.slots.find(s => s.name === name)!
    const v = args[name]!
    switch (spec.takes) {
      case 'prop': return [pick(spec.label, named ?? '…', () => sorts.flatMap(s => s.props.filter(usable).map(p => ({
        words: sorts.length > 1 ? `${s.of} ${p.name}` : p.name, ast: p.id, apply: into(name)(lit(p.id)) }))), ast => ast === prop, { filled: named !== undefined, shown: named ?? 'property' })]
      case 'set': {
        const has = (s: Expr) => (form.id === 'only-owner' ? def.components.find(k => k.id === setParts(s)?.kind)?.scope === 'player' : form.id === 'group' ? !!boardSet(s) && !isLinks(s) : form.id === 'chain' ? isLinks(s) : ofPieces ? !!setParts(s) && (!entry.kind || setParts(s)!.kind === entry.kind) : typeof prop !== 'string' || membersHave(def, s).some(p => p.id === prop && usable(p)))
        return setSlot(c, v, into(name), spec.label, has, !ofPieces, form.id === 'top' || form.id === 'bottom' ? 'of' : 'in')
      }
      case 'cond': return filterParts(c, ref('players'), v === true ? undefined : v, w => into(name)(w ?? true))
      case 'way': {
        const board = boardOf(def, at, args['from'] ?? HOLE) ?? def.boards?.[0]?.id ?? ''
        const on = shapeOf(boardAt(def, board))
        const rel = formOf(v)
        const ways = (): Option<Expr>[] => [...Object.entries(WAYS[on]).map(([w, kind]) => choice(w, '', lit(kind))),
          ...(hasForward(on) ? ['forward', 'back'].map(id => choice(id, '', FORM[id]!.write({ board: lit(board), player: rel?.args['player'] ?? someone(def, at) }))) : [])]
          .map(o => ({ ...o, apply: into(name)(o.ast) }))
        const which = (text: string) => pick(spec.label, text, ways, ast => same(shape(ast), shape(v)), { shown: text })
        return rel ? formParts(c, rel, entry, into(name), which) : [which(wayName(v, on) ?? '…')]
      }
      default: {
        const is = spec.takes === 'any' ? whatIs(def, at, v) : undefined
        const type = (is ? (is.board ? 'place' : is.is === 'player' ? 'player' : 'piece') : spec.takes) as T
        return slot(c, want(type, is?.kind ? { kind: is.kind } : {}), v, into(name), is ? (type === 'place' ? 'Which space' : type === 'player' ? 'Which player' : 'Which piece') : spec.label, { plain: infix(form) })
      }
    }
  }
  // On a square board: do squares that only touch at a corner count as joined?
  const corners: Part[] = form.id === 'group' && boardSet(set) && shapeOf(boardAt(def, boardSet(set)!)) === 'square' ? (() => {
    const now = args['ways'] ? 'joined side by side' : 'joined any way'
    return [pick('Which way they are joined', now, () => [['joined side by side', lit('straight')], ['joined any way', undefined]].map(([words, ways]) =>
      ({ words: words as string, ast: words as string, apply: written({ ...args, ways: ways as Expr | undefined }) })), ast => ast === now, { shown: now })]
  })() : []
  // Of a piece, "number of the top Card of Pile"; of a player or a space, "my partner's Score".
  const all = tokens(form.id === 'prop' && whatIs(def, at, args['of']!).is !== 'piece' ? "{of}['s {prop}]" : form.words)
  return [...all.flatMap((t, i): Part[] => {
    if ('word' in t) return [t.word]
    // "my partner", not "the player who did this's partner".
    const next = all[i + 1]
    const mine = 'slot' in t && next && 'head' in next && next.head.startsWith("'s") ? whoseOf(def, at, args[t.slot]!) : null
    if ('slot' in t) return mine ? one(t.slot).map(p => (typeof p !== 'string' && 'slot' in p && p.slot === 'value' ? { ...p, said: mine } : p)) : one(t.slot)
    const before = all[i - 1]
    const own = before && 'slot' in before && t.head.startsWith("'s") && whoseOf(def, at, args[before.slot]!) ? t.head.slice(2).trim() : t.head
    const part = head(`${own}${t.prop ? named ?? '…' : ''}`)
    // On a space one piece stands: "the Stone on the chosen space".
    return [typeof part === 'string' ? part : all[0] === t && 'slot' in part && part.slot === 'pick' && form.id === 'prop' ? { ...part, is: () => false } : form.id === 'top' && isSpace(def, at, setParts(set)?.place ?? HOLE) ? { ...part, said: 'the' } : part]
  }), ...corners]
}

/**
 * The parts a value is chosen by: one dropdown while it has a name of its own, else the parts of its form. `head` makes
 * the dropdown for a slot that has a list of its own; `others` are choices of the slot that are no value.
 */
function slot(c: Ctx, entry: Entry, e: Expr, put: Put, label: string,
  { into = 'set', plain = false, others = () => [], head }: { into?: 'test' | 'set'; plain?: boolean; others?: () => Option[]; head?: (text: string, form: boolean) => Part } = {}): Part[] {
  const { def, at } = c
  const shown = unsole(def, at, e)
  const f = formOf(shown)
  // "a Card's number": which Card is not chosen yet.
  const blank = f?.form.id === 'top' && setParts(f.args['set']!)?.place === HOLE
  // A set narrowed by a filter has no words of its own to be taken apart into: it is said in one.
  const made = f && !blank && !isFlat(f) && f.form.words ? f : null
  const typed = entry.type === 'number' || entry.type === 'text' ? entry.type : undefined
  const to: Put = v => put(sole(def, at, v))
  const all = (): Option[] => {
    const mine = choices(def, at, entry, into, plain).map(o => ({ ...o, apply: to(keep(shown, o.ast)) }))
    // A value of a form always has the way back to a plain one.
    const plainly = typed === 'number' ? choice('number…', '', lit(1)) : choice('text…', '', lit(''))
    return [...(made && typed ? [{ ...plainly, apply: put(plainly.ast), typed: (n: number | string) => put(lit(n)) }] : []), ...mine, ...others().filter(o => !mine.some(m => m.words === o.words))]
  }
  const own = head ?? ((text: string, form: boolean): Part => (form ? pick(label, text, all, ast => same(shape(ast), shape(shown)))
    : { slot: 'value', label, said: text, value: blank ? HOLE : shown, typed, options: all as () => Option<Expr>[], type: n => ({ words: String(n), ast: lit(n), apply: put(lit(n)) }) }))
  // Said in one go, and still narrowed by a filter: "the first player with the most Bid", "+ where".
  const narrow = !f || made ? [] : isEnd(f) ? filterParts(c, f.args['set']!, undefined, w => to(f.form.write({ set: withWhere(f.args['set']!, w) })))
    : f.form.slots.some(s => s.takes === 'cond') ? filterParts(c, ref('players'), undefined, w => to(f.form.write({ ...f.args, where: w ?? true }))) : []
  return made ? formParts(c, made, entry, to, text => own(text, true)) : [own(blank ? '…' : shown === null && entry.type === 'player' ? 'nobody' : say(def, shown, at), false), ...narrow]
}

/** The sentence for a form, from the same parts it is chosen by. */
export function sayForm(def: Def, at: At, e: Expr): string | null {
  const f = formOf(e)
  return f && said(formParts({ def, at }, f, want('number'), () => line => line!, text => ({ said: text, word: text })))
}

/** A test of a space, read as "⟨space⟩ is next to ⟨space⟩" or "⟨space⟩ has another player's Stone". */
function spotParts(c: Ctx, t: Test, s: Spot): Part[] {
  const { def, at } = c
  const retest: Put = next => (line, i = 0) => editTest(line, i, at, old => spotTest(def, at, next, s.rel, old))
  /** A space chosen among the spaces (`others`: and whatever else the slot can hold); `short`: "next to this Pawn". */
  const space = (e: Expr, put: Put, label: string, others: () => Option[] = () => [], short = false) => slot(c, want('place'), e, put, label, { head: text =>
    pick(label, short && !pathOf(e) && isNamed(e) ? say(def, formOf(e)!.args['piece']!, at) : text, () => [...spaceValues(def, at).map(o => ({ ...o, apply: put(keep(e, o.ast)) })), ...others()],
      ast => same(shape(ast), shape(e)), { filled: !isHole(e), shown: isHole(e) ? 'choose…' : text }) })
  const subject = space(s.space, retest, 'What is tested', () => conditionLefts(def, at))
  // Read back, a next-to with no way said goes by corners too.
  const now = s.rel === 'next' && t.t === 'near' && !t.ways && shapeOf(boardAt(def, boardOf(def, at, t.space) ?? def.boards![0]!.id)) === 'square' ? 'next/any' : s.rel
  const words = relations(def, at, t).find(o => o.ast === now)?.words ?? s.rel
  const rel = pick('Where it is', words.replace(/ …$/, ''), d => relations(d, at, t), ast => ast === now, { shown: words })
  if (t.t === 'cmp') {
    const entry = entryFor(def, at, t.left)
    if (s.rel === 'steps') return [...subject, 'is', rel, `this ${kindName(def, kindOfRoot(def, at, 'this'))}`, ...compare(c, entry, t.op, t.right),
      { said: 'steps away', word: 'steps' }]
    return [...subject, pick('Where it is', `'s ${propName(def, at, s.space, s.rel.slice(5))}`, d => relations(d, at, t), ast => ast === s.rel), ...compare(c, entry, t.op, t.right)]
  }
  const near = t as Extract<Test, { t: 'near' }>
  const set = (patch: Partial<typeof near>): Option['apply'] => (line, i = 0) => editTest(line, i, at, old => ({ ...old as typeof near, ...patch }))
  const board = def.boards?.find(b => b.id === boardOf(def, at, near.space)) ?? def.boards?.[0]
  const grid = board?.generate?.kind === 'grid' ? board.generate : undefined
  const spelled = near.offsets.map(sayStep).join(', ')
  const shape_ = shapeOf(board)
  /** One of a few words that narrow the relation. */
  const choose = <V,>(label: string, value: V, of: [V, string][], patch: (v: V) => Partial<typeof near>): Part => {
    const now = of.find(([v]) => same(v, value))?.[1]
    return pick(label, now ?? '…', () => of.map(([v, words]) => ({ words, ast: words, apply: set(patch(v)) })), ast => ast === now, { filled: now !== undefined, shown: now })
  }
  const ways = shape_ === 'square' && near.rel === 'line'
    ? [choose('Which way', near.ways, [[undefined, 'any way'], ['straight', 'straight'], ['diagonal', 'diagonally']] as [Ways | undefined, string][], v => ({ ways: v }))] : []
  if (near.rel === 'joined' && shape_ === 'square') ways.push(choose('Which way', near.ways, [['straight', 'side by side'], [undefined, 'any way']] as [Ways | undefined, string][], v => ({ ways: v })))
  const narrow: Part[] = near.rel !== 'line' ? [] : [
    choose('How far', near.n !== undefined, [[false, 'any distance'], [true, 'exactly']], v => ({ n: v ? 2 : undefined })),
    ...(near.n === undefined ? [] : [...slot(c, want('number'), near.n, k => set({ n: k }), 'Distance'), 'away']),
    choose('What may be between', !!near.clear, [[false, 'over anything'], [true, 'nothing between']], v => ({ clear: v || undefined })),
  ]
  const edges: [Edge, string][] = [['top', 'at the top'], ['bottom', 'at the bottom'], ['left', 'on the left'], ['right', 'on the right'], ['far', 'on the far side']]
  return [
    ...subject, 'is', rel,
    ...(near.rel === 'edge' ? [choose<Edge | undefined>('Which edge', near.edge, edges, edge => ({ edge, ...(edge === 'far' ? { player: near.player ?? HOLE, board: board!.id } : { player: undefined, board: shape_ === 'hex' ? 'hex' : undefined }) }))] : []),
    ...(near.of === undefined ? [] : space(near.of, v => set({ of: v }), 'The other space', undefined, true)),
    ...ways, ...narrow,
    ...(near.rel === 'joined' ? ['through links', ...filterParts(c, call('links', placeOf(def, board!.id)), near.through === true ? undefined : near.through, w => set({ through: w ?? true }))] : []),
    ...(near.player ? ['for', ...slot(c, want('player'), near.player, p => set({ player: p }), 'For which player')] : []),
    ...(near.rel === 'painted' ? [{ slot: 'grid', said: spelled ? `(${spelled})` : '(…)', rows: grid?.rows ?? 1, cols: grid?.cols ?? 1,
      chosen: near.offsets, tick: (o: string) => step(at, o), piece: kindName(def, kindOfRoot(def, at, 'this')) } as Part] : []),
  ]
}

/** What "any", "how many", a calculation and For each can go through. */
function sets(def: Def, at: At): { set: Expr; group: string }[] {
  // Every board in reach, as it is named there: its spaces and, where they are drawn by hand, its links.
  const on = places(reach(def, at)).filter(p => boardNamed(def, p.path))
  return [{ set: ref('players'), group: 'Players' }, ...pieceSets(def, at), ...on.map(p => ({ set: spacesOf(p.path), group: 'Places' })),
    ...on.filter(p => shapeOf(boardAt(def, boardNamed(def, p.path)!)) === 'map').map(p => ({ set: call('links', p.path), group: 'Places' }))]
}
/** Two sets a filter fits alike: the players, the spaces of one board, or pieces of one kind. */
const sameSort = (a: Expr, b: Expr): boolean => same(a, b) || (isPlayers(a) ? isPlayers(b) : (setParts(a)?.kind ?? boardSet(a)) === (setParts(b)?.kind ?? boardSet(b)))

const setWords = (def: Def, at: At, set: Expr, group: string, many = false) => `${sayOne(def, set, at, many)}${group === 'Pieces' ? ' anywhere' : ''}`

/** The one kind of piece a place holds, as a set. */
function soleSet(def: Def, at: At, place: Expr): Expr | undefined {
  const held = pieceSets(def, at).filter(x => x.group === 'Places' && same(setParts(x.set)!.place, place))
  return held.length === 1 ? held[0]!.set : undefined
}

/** A test about a set: "there is a" or "there is no", or how many there are (a comparison with their number). */
type SetTest = Extract<Test, { t: 'any' }> | { t: 'count'; set: Expr; where: Cond; op: Cmp; right: Expr }

function viewOf(t: Test | undefined): SetTest | null {
  if (t?.t === 'any') return t
  const f = t?.t === 'cmp' ? formOf(t.left) : null
  if (t?.t !== 'cmp' || f?.form.id !== 'count') return null
  const { base, where } = filtered(f.args['set']!)
  const cond = where === undefined ? NO_TESTS : parseWhere(where)
  return cond && { t: 'count', set: base, where: cond, op: t.op, right: t.right }
}

/** "There is no" is stored as a count of none, however it was chosen. */
const stored = (t: SetTest): Test => (t.t === 'any' && !t.not ? t
  : { t: 'cmp', left: FORM['count']!.write({ set: withWhere(t.set, t.where.tests.length ? writeCond(t.where) : undefined) }), ...(t.t === 'any' ? { op: '==', right: lit(0) } : { op: t.op, right: t.right }) })

/** The test as one about a set; how many a one-kind place holds is stored as the place's plain count. */
function asSet(def: Def, at: At, t: Test | undefined): SetTest | null {
  const v = viewOf(t)
  if (v?.t !== 'count' || isSet(v.set)) return v
  const set = soleSet(def, at, v.set)
  return set ? { ...v, set } : null
}

function asStored(def: Def, at: At, t: SetTest): Test {
  const made = stored(t)
  return made.t === 'cmp' ? { ...made, left: sole(def, at, made.left) } : made
}

/** What a value is compared as: the entry in reach, or the type its form gives. */
export function entryFor(def: Def, at: At, e: Expr): Entry {
  const found = reach(def, at).find(x => same(x.path, e))
  if (found) return found
  const f = formOf(e)
  const id = f?.form.id === 'prop' ? litOf(f.args['prop']!) : undefined
  const p = f && id !== undefined ? propsOf(def, at, f.args['of']!).find(x => x.id === id) : undefined
  const is = whatIs(def, at, e)
  const type: T = id !== undefined ? (id === 'owner' ? 'player' : p?.type ?? 'number') : is.is === 'player' ? 'player' : is.is === 'piece' ? 'piece' : is.board ? 'place' : 'number'
  return { path: e, words: say(def, e, at), type, group: '', writable: !!p && !p.fixed && p.worked === undefined, ...(p?.values ? { values: p.values } : {}), ...(is.kind ? { kind: is.kind } : {}) }
}

/** How far away a space is. */
const FAR: Partial<Record<Cmp, string>> = { '==': 'exactly', '<=': 'at most' }

export function operatorsFor(type: T, at: At, far = false): Option<Cmp | 'oneOf'>[] {
  const ops: Cmp[] = far ? ['==', '<='] : type === 'number' ? ['==', '!=', '<', '<=', '>', '>='] : ['==', '!=']
  const out: Option<Cmp | 'oneOf'>[] = ops.map(op => ({
    words: far ? FAR[op]! : sayOp(op), ast: op,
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

/** What can stand on the right of a test (`into` 'test') or be the value of a Set, each put there when chosen. */
export function rightsFor(def: Def, at: At, entry: Entry, into: 'test' | 'set'): Option<Expr>[] {
  return choices(def, at, entry, into).map(o => (o.group === '' && litOf(o.ast) !== undefined ? literal(at, litOf(o.ast)!, into, o.words) : { ...o, apply: (line, i = 0) => (into === 'set'
    ? editDo(line, i, d => ({ ...d, value: keep((d as { value?: Expr })?.value, o.ast) }) as Do)
    : editTest(line, i, at, t => ({ ...t, right: keep((t as { right?: Expr })?.right, o.ast) }) as Test)) }))
}

/** What Set (any property) or Add and Subtract (numbers) can change. */
export function setTargets(def: Def, at: At, how: 'to' | 'add' | 'subtract' = 'to'): (Option<Do> & { entry: Entry })[] {
  const anyones = ofAPlayer(def, p => p.worked === undefined && (how === 'to' || p.type === 'number')).map(o => ({ ...entryFor(def, at, o.ast), words: o.words, group: o.group! }))
  return [...reach(def, at).filter(e => e.writable && (how === 'to' || e.type === 'number')), ...anyones].map(e => ({
    deep: e.deep, ...doOption(e.words, old => {
      const was = old?.do === 'set' ? old : undefined
      return { do: 'set', target: keep(was?.target, e.path), how: was?.how ?? how, value: was && fits(def, at, e, was.value) ? was.value : HOLE }
    }, e.group),
    entry: e,
  }))
}

export function setHows(entry: Entry): Option<'to' | 'add' | 'subtract'>[] {
  const hows = entry.type === 'number' ? (['to', 'add', 'subtract'] as const) : (['to'] as const)
  return hows.map(how => ({ words: HOW_WORDS[how], ast: how, apply: intoDo({ how }) }))
}

/** Pieces go into piles, rows and spaces; a board as a whole is only asked about. */
const movable = (def: Def, entries: Entry[]) => places(entries).filter(p => !boardNamed(def, p.path))

/** `boardsToo`: everything on a board can be turned or removed, though not picked up and put down as one. */
export function moveWhats(def: Def, at: At, boardsToo = false): Option<Do>[] {
  const entries = reach(def, at)
  const move = (words: string, group: string, what: Expr, top?: number): Option<Do> => doOption(words, old => {
    const { top: had, ...rest }: Taking = old?.do === 'move' || old?.do === 'show' || old?.do === 'remove' ? old : { do: 'move', what: HOLE, to: HOLE }
    return { ...rest, what: keep(rest.what, what), ...(top === undefined ? {} : { top: had ?? top }) }
  }, group)
  /** The piece the event is about is what is usually meant. */
  const about = (e: Entry) => Number(!!at.event && pathOf(e.path)?.join('.') === 'piece')
  return askedFirst([
    ...entries.filter(e => e.type === 'piece' && (/^(this|each\d?|piece|thing|askPiece.*)$/.test(root(e)!) || e.writable)).sort((a, b) => about(b) - about(a))
      .map(e => move(e.words, about(e) ? `This ${kindName(def, e.kind!)}` : e.group, e.path)),
    ...chosenSets(def, at).map(x => move(say(def, x.set, at), x.group, x.set)),
    // What a method's own tests ask about, such as the pieces on the space jumped over.
    ...testedSets(def, at).map(x => move(x.words, 'Tested', x.set)),
    ...formChoices(def, at, 'piece').map(o => move(o.words, o.group!, o.ast)),
    ...movable(def, entries).map(p => move(sayTop(def, 1, p.words), 'The top of', p.path, 1)),
    ...movable(def, entries).map(p => move(`everything in ${p.words}`, 'Everything in', p.path)),
    ...(boardsToo ? places(entries).filter(p => boardNamed(def, p.path)).map(p => move(`everything on ${p.words}`, 'Everything in', p.path)) : []),
  ], ast => youChose(at, (ast as Taking).what))
}

type Taking = Extract<Do, { do: 'move' | 'show' | 'remove' }>

/** The sets of pieces a method asks "is there one" of, in its "to a space" and in its own lines, with their filters. */
function testedSets(def: Def, at: At): { set: Expr; words: string }[] {
  if (at.trigger !== 'method' || !at.ref?.startsWith('actions.')) return []
  const lines = [...linesOf(def, `where.${at.ref.slice(8)}`), ...linesOf(def, at.ref as RulesetRef)]
  const found = lines.flatMap(l => (isConditional(l) ? l.cond.tests : [])).flatMap(t => {
    const v = viewOf(t)
    if (!v || (v.t === 'any' ? v.not : litOf(v.right) === 0 && v.op === '==') || !setParts(v.set)) return []
    const set = v.where.tests.length ? withWhere(v.set, writeCond(v.where)) : v.set
    const where = v.where.tests.length ? ` where ${sayCond(def, v.where, { ...at, within: v.set })}` : ''
    return [{ set, words: `${sayOne(def, v.set, at, true)}${where}` }]
  })
  return found.filter((x, i) => found.findIndex(y => same(x.set, y.set)) === i)
}

/** The players who can be the one to act in a stage: those the game can name with nothing else chosen. */
export const stagePlayers = (def: Def): Option<Expr>[] => playerValues(def, { owner: { on: 'game' }, trigger: 'event', ref: 'setup' })
  // A stage has no lines around it, so nobody who needs a second choice: no turn step, no piece to point at.
  .filter(o => !formOf(o.ast)?.form.menu && pathOf(o.ast)?.[0] !== 'current' && !same(o.ast, ref('current')) && !o.words.endsWith("'s owner"))

/** Who a piece can be shown to. */
export function showTo(def: Def, at: At): Option<Expr>[] {
  const to = (words: string, ast: Expr, group = 'Players'): Option<Expr> => ({ words, group, ast, apply: intoDo({ to: ast }) })
  return [to('face up', ref('players'), ''), to('face down', lit('nobody'), ''), ...playerValues(def, at).filter(o => !pathOf(o.ast) || pathOf(o.ast)!.join('.') !== 'players').map(o => to(`face up for ${o.words} too`, o.ast, o.group))]
}

export function moveWheres(def: Def, at: At): Option<Expr>[] {
  // Going through the players, the current player's own places would give one player everything.
  const theirs = movable(def, reach(def, at)).filter(p => !(at.loops?.some(isPlayers) && ['me', 'current'].includes(root(p)!) && pathOf(p.path)!.length > 1))
  const to = (words: string, group: string, path: Expr, bottom?: boolean): Option<Expr> =>
    ({ words, group, ast: path, apply: (line, i = 0) => editDo(line, i, d => ({ ...d, to: keep((d as { to?: Expr } | undefined)?.to, path), bottom }) as Do) })
  /** So many steps on, when a number was chosen: said in full, as it is the usual race move. */
  const onward = (ast: unknown) => { const f = formOf(ast as Expr); return f?.form.id === 'step' && youChose(at, f.args['n']!) && same(f.args['from'], here()) ? f.args : null }
  const counted = (o: Option<Expr>): Option<Expr> => {
    const args = onward(o.ast)
    if (!args) return o
    const way = wayName(args['way']!, shapeOf(boardAt(def, fromBoard(def, at)!)))
    return { ...o, words: `${say(def, args['n']!, at)} steps ${way === 'onwards' ? 'onwards ' : ''}from where it is` }
  }
  // A method that has not asked for a space yet offers to, on any board.
  const method = at.trigger === 'method' && !spaceRoot(def, at, 'target') ? at.ref!.slice('actions.'.length) : ''
  const asks = (method ? def.boards ?? [] : []).map(b => ({ ...to(`a space on ${placeName(def, b.id)} (asks the player)`, 'Places', ref('target')), ast: ref(`?${b.id}`),
    make: (d: Def) => (setPick(d, { method, pick: 'target', place: b.id }) as { def: Def }).def }))
  const players = ref('players')
  const deals = at.loops?.some(isPlayers) ? [] : allPlaces(def).filter(z => z.each && !isBoard(def, z.id)).map(z => {
    const inside = loopVar(at.loops?.length ?? 0)
    // A whole lot of players' pieces go each to its owner: given to the players one by one, the first would get them all.
    const owned = def.components.some(c => c.scope === 'player')
    return { ...to(`each player’s ${z.name}`, 'Places', ref(`?${z.id}`)), apply: (line?: Line, i = 0) => editDo(line, i, d => {
      const move = d as Extract<Do, { do: 'move' }> | undefined
      const each = owned && move?.what && pathOf(move.what) ? move.what : players
      const theirs = each === players ? ref(inside) : get(ref(inside), 'owner')
      return { do: 'each', var: inside, each, lines: [{ kind: 'do', do: { ...move, do: 'move', what: each === players ? move?.what! : ref(inside), to: get(theirs, z.id) } }] }
    }) }
  })
  return [...askedFirst([
    ...[false, true].flatMap(bottom => theirs.filter(p => !bottom || !isSpace(def, at, p.path))
      .map(p => to(bottom ? `the bottom of ${p.words}` : p.words, bottom ? 'The bottom of' : 'Places', p.path, bottom || undefined))),
    // The places found from another.
    ...choices(def, at, want('place')).filter(o => o.ast !== null && !pathOf(o.ast)).map(o => to(o.words, 'Places', o.ast)),
  ].map(counted), ast => youChose(at, ast as Expr) || !!onward(ast)), ...deals, ...asks]
}

export function shufflePlaces(def: Def, at: At): Option<Do>[] {
  return places(reach(def, at)).filter(p => !spaceRoot(def, at, root(p)!)).map(p => doOption(p.words, () => ({ do: 'shuffle', place: p.path })))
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
  const test = condOf(line)?.tests.find(t => t.t === 'any' && t.not === false && isPlayers(t.set)) as Extract<Test, { t: 'any' }> | undefined
  const looped = at.loops?.map((set, i) => (isPlayers(set) ? loopVar(i) : '')).filter(Boolean).at(-1)
  return [
    // Going through the players, "that player" is the one the loop is on.
    ...(looped ? [end('that player', { who: 'player', player: ref(looped) }, 'Players')]
      : test ? [end('that player', { who: 'matching', where: test.where }, 'Players')] : []),
    // Nobody is no winner: "the only player with the most" is for values, here those who are level share.
    ...playerValues(def, at).filter(o => (!looped || pathOf(o.ast)?.join('.') !== looped) && !formOf(o.ast)?.form.id.startsWith('only-')).map(o => {
      const f = formOf(o.ast)
      const rank: Winners | null = f?.form.id === 'most' || f?.form.id === 'fewest' ? { who: f.form.id, prop: String(litOf(f.args['prop']!)) } : null
      // Who is after whom is the designer's to say: nothing is filled in for them.
      const turn = f?.form.id === 'next' || f?.form.id === 'prev'
      return rank ? end(sayWinners(def, rank, at).replace(/ wins$/, ''), rank, o.group!) : end(o.words, { who: 'player', player: turn ? f.form.write({ player: HOLE, where: true }) : o.ast }, o.group!)
    }),
    ...(hasTeams(def) ? properties(def, { on: 'player' }).filter(p => p.type === 'number').map(p => end(`the team with the most ${p.name} (tie: nobody)`, { who: 'team', prop: p.id }, 'Players')) : []),
    end('everyone except…', { who: 'except', player: HOLE }, 'Players'),
    end('nobody', { who: 'nobody' }, 'Players'),
  ]
}

/** What a For each can go through; `at` is where the For each itself stands. */
export function forEachSets(def: Def, at: At): Option<Expr>[] {
  const words = lists(def).map(p => ({ set: list(...p.values!.map(lit)) as Expr, group: 'The game' }))
  // The places that have a property of one name, to go through one after another.
  const shared = def.zones.filter(z => z.scope !== 'player')
  const having = [...new Map(shared.flatMap(z => properties(def, { on: 'place', id: z.id })).map(p => [p.id, p.name]))]
    .map(([id, name]) => ({ set: list(...shared.filter(z => properties(def, { on: 'place', id: z.id }).some(q => q.id === id)).map(z => ref(z.id))) as Expr, group: 'Places', with: name }))
  return [...sets(def, at), ...having, ...words].map(({ set, group, ...more }) => ({
    words: 'with' in more ? `each place with ${more.with} (${placeList(def, set)!.map(id => placeName(def, id)).join(', ')})` : listOf(def, set) ? `each ${listOf(def, set)!.name} (${listOf(def, set)!.values!.join(', ')})` : `each ${setWords(def, at, set, group)}`, group, ast: set,
    apply: (line, i = 0) => editDo(line, i, d => ({ do: 'each', var: loopVar(at.loops?.length ?? 0), each: set, lines: d?.do === 'each' ? d.lines : [] })),
  }))
}

/** Inside a For each: what is gone through, whatever narrows it. */
export const inEach = (at: At, set: Expr): At => ({ ...at, loops: [...(at.loops ?? []), filtered(set).base] })

export const refuseWith = (message: string): Option<string> => ({ words: message, ast: message, apply: line => ({ ...(line as Extract<Line, { kind: 'refuse' }>), message }) })

// ── the slot table: everything a line can hold. Its row in the editor and its sentence are both read from here ──

/**
 * A word of the line, or a slot. `said` is its text in the sentence; a `hidden` part is said but not shown yet.
 * A slot is a dropdown, a value (which a number or text can be typed into), how many, or several ticked values.
 */
export type Part = string | ({ said: string; hidden?: boolean } & (
  | { word: string }
  | { slot: 'pick'; label: string; options: (def: Def) => Option[]; is: (ast: unknown, words: string) => boolean; shown?: string; news?: News[] }
  | { slot: 'value'; label: string; value: Expr; typed?: 'number' | 'text'; options: () => Option<Expr>[]; type: (v: number | string) => Option<Expr> }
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

/** The right side of a test, the value of a Set or what is given back. */
const valueOf = (c: Ctx, entry: Entry, v: Expr, into: 'test' | 'set'): Part[] =>
  slot(c, entry, v, x => (into === 'set' ? intoDo({ value: x }) : intoTest(c.at, { right: x })), into === 'test' ? 'Compared with' : 'Value', { into })

/** The part with every choice in it passed through `f`. */
function through(p: Part, f: <A>(o: Option<A>) => Option<A>): Part {
  if (typeof p === 'string' || !('slot' in p)) return p
  switch (p.slot) {
    case 'pick': return { ...p, options: d => p.options(d).map(f) }
    case 'value': return { ...p, options: () => p.options().map(f), type: (n: string | number) => f(p.type(n)) }
    case 'values': return { ...p, tick: v => f(p.tick(v)) }
    case 'grid': return { ...p, tick: o => f(p.tick(o)) }
    case 'button': return { ...p, option: f(p.option) }
  }
}

/** Where the line is; `line` is needed only by what follows a test of it (the winners). */
interface Ctx { def: Def; at: At; line?: Line }

/** What a test is about, however it is compared: the "what is tested" choice it came from. */
const about = (t: Test | SetTest): unknown => (t.t === 'cmp' ? t.left : t.t === 'oneOf' ? t.value : t.t === 'near' ? t.space : t.t === 'stuck' ? t.player : t.t === 'group' ? t : t.t === 'shown' ? t.piece : t.set)

const left = ({ at }: Ctx, t: Test | SetTest, text: string): Part => pick('What is tested', text, d => conditionLefts(d, at),
  ast => (ast as Test).t !== 'near' && same(shape(about(ast as Test) as Expr), shape(about(t) as Expr)), { filled: !(t.t === 'cmp' && isHole(t.left)), news: ['player', 'game'], shown: text })

/** The operator and what it compares with. */
function compare(c: Ctx, entry: Entry, op: Cmp, right: Expr): Part[] {
  const { at } = c
  const far = isDistance(entry.path)
  return [pick('Compare', (far && FAR[op]) || sayOp(op), () => operatorsFor(entry.type, at, far), ast => ast === op, { shown: 'Compare' }), ...valueOf(c, entry, right, 'test')]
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
function ofSet(c: Ctx, t: SetTest, word: string, stored?: SetTest): Part[] {
  const { def, at } = c
  const [first] = t.where.tests
  const one = sayOne(def, t.set, at, t.t === 'count')
  // With nothing asked of them, the sentence says where the pieces are: "a Pawn is on the chosen space".
  const bare = !first && !isPlayers(t.set)
  const stated = !bare || t.t === 'count' ? one : `${sayKind(def, t.set)} ${sayAt(def, t.set, at) || 'anywhere'}`
  const count = t.t === 'count' ? compare(c, entryFor(def, at, call('count', t.set)), t.op, t.right) : []
  const many = (words: string, make: (old: SetTest) => SetTest): Option<string> => ({ words, ast: words,
    apply: (line, i = 0) => editTest(line, i, at, old => asStored(def, at, make(asSet(def, at, old!)!))) })
  const how = pick('There is, or the number of', word, () => [
    ...(['there is a', 'there is no'] as const).map(w => many(w, old => ({ t: 'any', not: w === 'there is no', set: old.set, where: old.where }))),
    // Asked how many again where it is stored as none: the number is to choose.
    many('the number of', old => (old.t === 'count' && !stored ? old : { t: 'count', set: old.set, where: old.where, op: '==', right: HOLE })),
  ], ast => ast === word, { filled: word !== '…' })
  const moved = whereThat(c, setParts(t.set)?.place, next => (line, i = 0) =>
    editTest(line, i, at, old => asStored(def, at, { ...asSet(def, at, old!)!, set: kindIn(next, kindOfSet(def, t.set)) })))
  return [how, left(c, t, stated), ...moved, ...whereParts(c, t, t.t === 'any'), ...count]
}

/** One test edited as the only test of a line of its own, and put back where it stands. */
function onOwn(parts: (own: Line) => Part[], test: Test, back: (made: Test) => Option['apply']): Part[] {
  const own: Line = { kind: 'where', cond: { join: 'and', tests: [test] } }
  return parts(own).map(p => through(p, o => ({ ...o, apply: (line, i) => back((o.apply(own, 0) as Extract<Line, { kind: 'where' }>).cond.tests[0]!)(line, i) })))
}

/** What a test is about: chosen from everything a test can be about, then by the parts of its form. */
const tested = (c: Ctx, t: Test, e: Expr, key: 'left' | 'value'): Part[] =>
  slot(c, want('number'), e, x => intoTest(c.at, { [key]: x }), 'What is tested', { head: text => left(c, t, text) })

const TESTS: { [K in Test['t']]: (c: Ctx, t: Extract<Test, { t: K }>) => Part[] } = {
  near: (c, t) => spotParts(c, t, spotOf(c.def, c.at, t)!),
  stuck: (c, t) => [left(c, t, `${asSubject(say(c.def, t.player, c.at))} can do nothing`)],
  shown: (c, t) => {
    // Of everybody it is which way up the piece lies; of one player, whether they see it.
    const all = isPlayers(t.player)
    const ways: [string, boolean, boolean][] = [['is face up', true, false], ['is face down', true, true], ['is shown to', false, false], ['is not shown to', false, true]]
    const now = ways.find(([, a, no]) => a === all && no === t.not)![0]
    return [left(c, t, say(c.def, t.piece, c.at)),
      pick('Is or is not', now, () => ways.map(([words, a, no]) => ({ words, ast: words,
        apply: (line, i = 0) => editTest(line, i, c.at, old => ({ ...old as typeof t, player: a ? ref('players') : all ? HOLE : t.player, not: no })) })), ast => ast === now),
      ...(all ? [] : slot(c, want('player'), t.player, p => intoTest(c.at, { player: p }), 'For which player'))]
  },
  group: (c, t) => {
    const put = (tests: Test[]): Option['apply'] => (line, i = 0) => editTest(line, i, c.at, () => (tests.length === 1 ? tests[0]! : { ...t, tests }))
    return ['(', ...t.tests.flatMap((inner, j): Part[] => [
      ...(j ? [t.join] : []),
      ...onOwn(() => testParts(c, inner), inner, made => put(t.tests.map((x, n) => (n === j ? made : x)))),
      { slot: 'button', said: '', text: `− ${t.join}`, label: `Remove "${t.join}" test ${j + 1}`, option: { words: `− ${t.join}`, ast: j, apply: put(t.tests.filter((_, n) => n !== j)) } },
    ]), ')']
  },
  cmp: (c, t) => {
    const counted = asSet(c.def, c.at, t)
    // A count of none is "there is no", however it was chosen.
    if (counted) return counted.t === 'count' && counted.op === '==' && litOf(counted.right) === 0
      ? ofSet(c, { t: 'any', not: true, set: counted.set, where: counted.where }, 'there is no', counted)
      : ofSet(c, counted, 'the number of')
    const parts = [...tested(c, t, t.left, 'left'), ...compare(c, entryFor(c.def, c.at, t.left), t.op, t.right)]
    // The operator always stands between the two sides; the right side opens once the left is chosen.
    return isHole(t.left) ? [parts[0]!, parts[1]!, ...parts.slice(2).map(hide)] : parts
  },
  oneOf: (c, t) => {
    const entry = entryFor(c.def, c.at, t.value)
    return [...tested(c, t, t.value, 'value'),
      pick('Compare', `is one of ${t.of.map(v => say(c.def, lit(v), c.at)).join(', ')}`, () => operatorsFor(entry.type, c.at), ast => ast === 'oneOf', { shown: 'Compare' }),
      { slot: 'values', said: '', values: entry.values ?? [], chosen: t.of, tick: v => literal(c.at, v, 'test') }]
  },
  any: (c, t) => ofSet(c, t, t.not === undefined ? '…' : t.not ? 'there is no' : 'there is a'),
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
  each: (c, d) => {
    const { base, where } = filtered(d.each)
    return ['For', pick('Each', `each ${sayOne(c.def, base, c.at)}`, n => forEachSets(n, c.at), ast => same(ast, base), { filled: !isHole(base) }),
      ...(isHole(base) || listOf(c.def, base) ? [] : filterParts(c, base, where, w => intoDo({ each: withWhere(base, w) }))),
      // The one gone through is "they" and "their" in the lines inside: said here, where it is chosen.
      ...(isPlayers(base) ? ['(they)'] : [])]
  },
  if: () => [],
  // One verb: who is next is the next player, or a player of the designer's choosing (which sets whose turn it is).
  pass: ({ def, at }) => ['End the turn', { slot: 'pick', label: 'Who is next', said: '', shown: 'next: the next player', is: () => false,
    options: () => playerValues(def, at).map(o => ({ ...o, apply: (line, i = 0) => editDo(line, i, () => ({ do: 'set', target: ref('current'), how: 'to', value: o.ast })) })) }],
  give: (c, d) => {
    // Its type is the worked-out property's; a limit is a number.
    const own = c.at.ref!.startsWith('limit.') ? undefined : properties(c.def, c.at.owner).find(p => p.id === c.at.ref!.split('.')[2])!
    return valueOf(c, want(own?.type ?? 'number', own?.values ? { values: own.values } : {}), d.value, 'set')
  },
  set: (c, d) => {
    const { def, at } = c
    // Whose turn it is, said as ending the turn: who is next is a player value like any other.
    if (isCurrent(d.target)) return ['End the turn, next is', ...slot(c, want('player', { path: d.target }), d.value, x => intoDo({ value: x }), 'Who is next', { others: () => [asUsual] })]
    const empty = isHole(d.target)
    const entry = !empty ? entryFor(def, at, d.target) : d.how === 'to' ? undefined : want('number')
    const target = slot(c, want('number'), d.target, x => intoDo({ target: x }), 'What changes', { head: text => pick('What changes', text, n => setTargets(n, at, d.how),
      ast => same(shape((ast as typeof d).target), shape(d.target)), { filled: !empty, news: d.how === 'to' ? ['player', 'game'] : [{ kind: 'player', numberOnly: true }, { kind: 'game', numberOnly: true }] }) })
    // Only a number can be added to, so only it has the choice of verb.
    const verb: Part = empty || entry!.type === 'number'
      ? pick('How it changes', HOW_WORDS[d.how], n => setHows({ ...entryFor(n, at, d.target), type: 'number' }), ast => ast === d.how)
      : HOW_WORDS[d.how]
    const to: Part[] = entry ? valueOf(c, entry, d.value, 'set') : [{ said: say(def, d.value, at), word: '…' }]
    return d.how === 'to' ? [verb, ...target, 'to', ...to] : [verb, ...to, d.how === 'add' ? 'to' : 'from', ...target]
  },
  move: (c, d) => {
    const { def, at } = c
    const goes = slot(c, want('place'), d.to, x => intoDo({ to: x }), 'Where it goes', { head: text => pick('Where it goes', `${d.bottom ? 'the bottom of ' : ''}${text}`, n => moveWheres(n, at),
      (ast, words) => same(shape(ast), shape(d.to)) && words.startsWith('the bottom of ') === !!d.bottom, { filled: !isHole(d.to), shown: say(def, d.to, at) }) })
    return ['Move', ...takenParts(c, d), 'to', ...goes]
  },
  show: (c, d) => {
    const { def, at } = c
    const to = (text: string) => (isPlayers(d.to) ? 'face up' : litOf(d.to) === 'nobody' ? 'face down' : `face up for ${text} too`)
    return ['Turn', ...takenParts(c, d), ...slot(c, want('player'), d.to, x => intoDo({ to: x }), 'Which way up',
      { head: text => pick('Which way up', to(text), n => showTo(n, at), ast => same(shape(ast), shape(d.to)), { filled: !isHole(d.to), shown: to(say(def, d.to, at)) }) })]
  },
  goto: ({ def }, d) => ['Go to stage', pick('Stage', d.stage ? stageName(def, d.stage) : '…', n => n.phases.map(p => doOption(stageName(n, p.id), () => ({ do: 'goto', stage: p.id }))),
    ast => same(ast, d), { filled: !!d.stage, shown: d.stage ? stageName(def, d.stage) : '…' })],
  remove: (c, d) => ['Remove', ...takenParts(c, d)],
  lose: (c, d) => [...slot(c, want('player'), d.player, p => intoDo({ player: p }), 'Who loses'), 'loses'],
  shuffle: ({ def, at }, d) => ['Shuffle', pick('Place', say(def, d.place, at), n => shufflePlaces(n, at), ast => same(ast, d), { filled: !isHole(d.place) })],
  run: ({ def, at }, d) => ['Run', pick('Ruleset', d.ruleset ? `“${rulesetName(def, `procedures.${d.ruleset}`)}”` : '…', n => runTargets(n, at), ast => same(ast, d),
    { filled: !!d.ruleset, news: ['ruleset'], shown: d.ruleset })],
  raise: ({ def }, d) => ['Raise', pick('Event', d.event ? `“${namedEvents(def).find(e => e.id === d.event)?.name ?? d.event}”` : '…', raiseTargets, ast => same(ast, d),
    { filled: !!d.event, news: ['event'], shown: d.event })],
  end: (c, d) => {
    const { def, at, line } = c
    const player = d.winners.who === 'player' ? d.winners.player : HOLE
    if (d.winners.who === 'except') {
      const rest = pick('Who wins', 'everyone except', n => endWinners(n, at, line), ast => (ast as typeof d).winners.who === 'except', { filled: true, shown: 'everyone except' })
      return [{ said: 'End the game,', word: 'End the game, who wins' }, rest, ...slot(c, want('player'), d.winners.player, p => intoDo({ winners: { who: 'except', player: p } }), 'Except whom'), 'wins']
    }
    const who = (text: string, form: boolean): Part => pick('Who wins', form ? text : sayWinners(def, d.winners, at), n => endWinners(n, at, line),
      ast => (form ? same(shape(((ast as typeof d).winners as { player?: Expr }).player), shape(player)) : same(ast, d)),
      { filled: !(d.winners.who === 'player' && isHole(player)), news: [{ kind: 'player', numberOnly: true }], shown: 'players who match' })
    const parts = slot(c, want('player'), player, p => intoDo({ winners: { who: 'player', player: p } }), 'Who wins', { head: who })
    return [{ said: 'End the game,', word: 'End the game, who wins' }, ...parts, ...(parts.length > 1 ? ['wins'] : [])]
  },
}

/** The slots of what a move or a show is about: the thing, or so many from the top of it. */
function takenParts(c: Ctx, d: Taking): Part[] {
  const { def, at } = c
  const last = isNode(d.what) && d.what.op === 'get' ? d.what.prop : pathOf(d.what)?.at(-1)
  const whole = isNamed(d.what) && (allPlaces(def).some(z => z.id === last) || (pathOf(d.what) !== null && !!spaceRoot(def, at, pathOf(d.what)![0]!)))
  const label = d.do === 'move' ? 'What moves' : d.do === 'show' ? 'What turns' : 'What goes'
  // A set narrowed by a filter: the set, then the filter it is put to.
  const { base, where } = filtered(d.what)
  const moved = slot(c, want('piece'), base, x => intoDo({ what: x, top: undefined }), label, { head: (text, form) => {
    const what = form ? text : typeof d.top === 'number' ? sayTop(def, d.top, text)
      : d.top !== undefined ? `${say(def, d.top, at)} from the top of ${text}` : whole ? `everything ${boardNamed(def, d.what) ? 'on' : 'in'} ${text}` : text
    return pick(label, what, n => moveWhats(n, at, d.do !== 'move'), ast => { const o = ast as typeof d; return same(shape(o.what), shape(d.what)) && (o.top !== undefined) === (d.top !== undefined) },
      { filled: !isHole(d.what), shown: text })
  } })
  return [...moved, ...(where === undefined ? [] : filterParts(c, base, where, w => intoDo({ what: withWhere(base, w) }))), ...(d.top === undefined ? [] : [{ said: '', word: '×' }, ...unsaid(slot(c, want('number'), d.top, x => intoDo({ top: x }), 'How many'))])]
}

/** The turn ends the usual way: on to the next player. */
const asUsual: Option<Expr> = { words: 'the next player', ast: ref('?next'), apply: (line, i = 0) => editDo(line, i, () => ({ do: 'pass' })) }

export const doParts = (c: Ctx, d: Do): Part[] => (DOS[d.do] as (c: Ctx, d: Do) => Part[])(c, d)

/** What a slot nothing is chosen for asks for, by its label. */
const NEEDS: Record<string, string> = {
  'What is tested': 'what to test', 'There is, or the number of': '"there is a", "there is no" or "the number of"', 'Which edge': 'which edge', 'What changes': 'what to change', 'What moves': 'what moves', 'What goes': 'what to remove', 'What turns': 'what turns', 'Which way up': 'which way up', Stage: 'a stage',
  'Where it goes': 'where it goes', Place: 'a place', Where: 'a place', 'Where that is': 'a space', Property: 'a property', Which: 'which ones', Ruleset: 'a ruleset', Event: 'an event',
  'Who wins': 'who wins', 'Who loses': 'who loses', 'Except whom': 'who is left out', Each: 'what to go through', 'For which player': 'a player', 'Which player': 'a player', 'The other space': 'the other space', Between: 'a space', And: 'a second space',
  From: 'a space to start from', To: 'a space', 'Which piece': 'a piece', 'Which space': 'a space', 'Which way': 'a direction',
}
const NUMBERS = ['How many', 'How far', 'Distance', 'First number', 'Second number']

/** What the first empty slot of these parts asks for. */
function missing(parts: Part[]): string | null {
  for (const p of parts) {
    if (typeof p === 'string' || !('slot' in p) || p.hidden) continue
    if (p.slot === 'pick' && p.shown === undefined) return NEEDS[p.label] ?? p.label.toLowerCase()
    if (p.slot === 'value' && isHole(p.value)) return NEEDS[p.label] ?? (NUMBERS.includes(p.label) ? 'a number' : 'a value')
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
  return !ask ? (named(def, at, 'target').link ? 'link' : 'space') : ask.kind ? kindName(def, ask.kind) : 'player'
}

/** A player a sentence has already picked out is "that player" the next time. */
function thatPlayer(def: Def, at: At, line: Line, words: string): string {
  const picked = new Set<string>()
  JSON.stringify(line, (_, v: unknown) => { if (formOf(v as Expr)?.form.gives === 'player') picked.add(say(def, v as Expr, at)); return v })
  return [...picked].reduce((all, phrase) => {
    const [before, ...after] = all.split(phrase)
    return after.length < 2 ? all : `${before}${phrase}${after.join('that player')}`
  }, words)
}

/** `alone`: the only line of a worked-out value, which is then just what it is. */
export function lineWords(def: Def, line: Line, at: At, alone = false): string {
  const inner = (lines: Line[], where: At) => lines.map(l => lineWords(def, l, where)).join('. ')
  const sayDo = (d: Do): string => (d.do === 'if' ? inner(d.lines, at) : d.do === 'each' ? `${said(doParts({ def, at }, d))} → ${inner(d.lines, inEach(at, d.each))}` : said(doParts({ def, at }, d)))
  const gives = line.kind === 'if' && line.then[0]?.do === 'give' ? sayDo(line.then[0]) : null
  if (gives !== null) return otherwise(line) ? `${alone ? '' : 'Otherwise → give back '}${gives}` : `If ${sayCond(def, (line as Extract<Line, { kind: 'if' }>).cond, at)} → give back ${gives}`
  const when = (l: Extract<Line, { kind: 'if' }>) => (otherwise(l) ? 'Otherwise' : `${l.else ? 'Otherwise if' : 'If'} ${sayCond(def, l.cond, at)}`)
  const sayLine = () => {
    switch (line.kind) {
      case 'where': return line.cond.tests.length ? `A ${whereNoun(def, at)} where ${sayCond(def, line.cond, at)}` : `Any ${whereNoun(def, at)}`
      case 'do': return sayDo(line.do)
      case 'if': return `${when(line)} → ${[...line.then.map(sayDo), ...(line.stop ? ['Stop'] : [])].join('. ')}`
      case 'refuse': return `Refuse when ${sayCond(def, line.cond, at)} because “${line.message}”`
      default: return 'Advanced'
    }
  }
  return thatPlayer(def, at, line, sayLine())
}

/** What rules choices out. Methods named (a press that did nothing): each one's first condition. None: every method, with what refuses in its lines. */
export const ruledOut = (def: Def, types?: string[]) => types ? notThere(def, types) : def.actions.flatMap(a => {
  const said = allRefs(def).filter(r => `${r}.`.startsWith(`where.${a.id}.`) || r === `actions.${a.id}`).flatMap(r => linesOf(def, r).flatMap((l, i) => {
    const words = lineWords(def, l, atFor(def, r))
    return r.startsWith('where.') ? [`${a.label}: only ${words.replace(/^A /, 'a ')}`] : l.kind === 'refuse' ? [`${a.label}, line ${i + 1}: ${words}`] : []
  }))
  return said.length ? said : [`${a.label}: nothing to choose`]
}).join('. ') || undefined

const notThere = (def: Def, types: string[]) => {
  const said = def.actions.filter(a => types.includes(a.id)).flatMap(a => allRefs(def).filter(r => `${r}.`.startsWith(`where.${a.id}.`)).flatMap(r => linesOf(def, r).flatMap(l => {
    if (l.kind !== 'where' || !l.cond.tests.length) return []
    const words = lineWords(def, { ...l, cond: { ...l.cond, tests: l.cond.tests.slice(0, 1) } }, atFor(def, r))
    return [`${a.label}: ${words.replace(/^A .*? where (the chosen \w+ is )?/, '')}`]
  })))
  return said.length ? `Not there — ${said.join('; ')}` : undefined
}
