// The one source of every dropdown: what is in reach of the object a ruleset sits on, and the slot options made from it. Nothing is guessed from names.
import { orderMark } from './order'
import { boardAt, boardNamed, boardOfSet, boardSet, groupsOf, placeName, placeOf, hasForward, isBoard, isLinks, shapeOf, places as allPlaces, spacesOf, WAYS, type Shape } from './boards'
import { askOf, call, get, handed, HOLE, holes, isHole, isNode, list, lit, litOf, pathOf, ref, same, type Expr } from './ast'
import { a, anyones, inGroup, kindIn, besideKind, namedEvents, setParts } from './events'
import { FORM, FORMS, filtered, formOf, isEnd, isFlat, isSet, keep, shape, tokens, withWhere, type Form, type Takes } from './forms'
import { isDistance, isNamed, stepsFn, stepsFrom, wayName } from './point'
import { holds, isConditional, movedTo, picksFrom, tidy, withCond, type Conditional } from './lineEdits'
import { unfinished, EMPTY, infix, NO_TESTS, otherwise, parseWhere, writeCond, type Cmp, type Cond, type Do, type Line, type Edge, type Rel, type Ways, type Test, type Winners } from './lines'
import { allRefs, asNumber, hasTeams, isRef, kindName, linesOf, namedRulesets, properties, ruleset, setPick, stageName, type Def, type NewThing, type Prop, type RulesetRef, type T } from './objects'
import { boardOf, fromBoard, grouped, standsOn, isPlayers, isSpace, kindOfRoot, kindOfSet, listOf, lists, loopVar, named, placeList, propName, propsOf, say, sayAt, sayKind, sayOne, sayOp, sayStep, sayTop, sayWinners, asSubject, spaceProps, spaceRoot, whatIs, whoseOf, type At } from './words'

export type { At }

/** `deep`: read through something remembered. */
export interface Entry { path: Expr; words: string; type: T; values?: string[]; kind?: string; writable: boolean; group: string; deep?: boolean; moved?: boolean; /** What is typed into a row never changes: it is not asked whether it is nothing. */ fixed?: boolean }

export function atFor(def: Def, at: RulesetRef): At {
  const { owner, trigger, event } = ruleset(def, at)
  return { owner, trigger, ref: at, ...(event ? { event } : {}) }
}

const seen = new WeakMap<Def, Map<string, Entry[]>>()
/** Everything in reach of a ruleset. A definition is never changed in place, so what was found in it stays found. */
export function reach(def: Def, at: At): Entry[] {
  const known = seen.get(def) ?? seen.set(def, new Map()).get(def)!, key = JSON.stringify(at)
  return known.get(key) ?? known.set(key, reached(def, at)).get(key)!
}

function reached(def: Def, at: At): Entry[] {
  const out: Entry[] = []
  let deep = false
  const add = (path: Expr, type: T, group: string, more: Partial<Entry> = {}) => out.push({ path, words: say(def, path, at), type, group, writable: false, ...(deep ? { deep } : {}), ...more })
  const listed = (p: Prop) => ({ fixed: p.fixed, ...(p.values ? { values: p.values } : {}), ...(p.of ? { kind: p.of } : {}) })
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
    // While its own value is worked out it may stand anywhere.
    const on = root === 'self' ? undefined : standsOn(def, at, root)
    if (on) spaceProps(def, on).forEach(p => prop(call('spaceOf', ref(root)), p, group.startsWith('This ') ? `${group}'s space` : group))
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
      const one = (path: Expr, p: { name: string; type: T; values?: string[]; fixed?: boolean }, writable: boolean) => out.push({ fixed: p.fixed,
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
  const through = (root: string, set: Expr) => (grouped(def, set) ? add(ref(root), grouped(def, set)!.type, 'Spaces', listed(grouped(def, set)!)) : placeList(def, set) ? placeOfList(root, placeList(def, set)!) : listOf(def, set) ? add(ref(root), 'list', 'The game', { values: listOf(def, set)!.values }) : boardSet(set) ? space(root, 'Spaces') : isPlayers(set) ? player(root, 'Players') : piece(root, 'Pieces'))
  ;(at.loops ?? []).map((set, i) => [loopVar(i), set] as const).reverse().forEach(([root, set]) => through(root, set))
  if (at.within) {
    const [from, one] = [out.length, `Each ${sayKind(def, at.within)}`]
    through('x', at.within)
    out.slice(from).forEach(e => { e.group = one })
  }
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

/** What a line is marked with: it can never run, or says "my" or "me" where nobody is acting (which means whoever happened to move last, if anyone). */
export function lineMark(def: Def, at: At, lines: Line[], i: number): string | null {
  const why = unraised(def, at)
  if (why) return `Never runs: ${why}`
  if (lines.slice(0, i).some(l => l.kind === 'do' && l.do.do === 'end')) return 'Never runs: the game has ended above'
  const hands = def.components.every(c => c.scope !== 'player') && def.zones.find(z => z.scope !== 'player' && picksFrom(lines[i], z.id, ['owner']))
  if (hands) return `Nobody owns a piece in ${placeName(def, hands.id)}: choose “who played the highest …” instead`
  const order = orderMark(def, at, lines, i)
  if (order) return order
  return nobodyActs(at) && /"op":"ref","name":"(me|actor)"/.test(JSON.stringify(lines[i], (key, v) => (key === 'lines' ? undefined : v)))
    ? 'Nobody is acting here: “my” means no player' : null
}

/** What the method asks the player for that is in reach: all of it in its lines, what was asked before in an ask's limits, and in an ask's filter also the thing itself. */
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
  /** Of "typed number" and "typed text": the same choice with the value typed. */
  typed?: (v: number | string) => Option['apply'] }

const places = (entries: Entry[]) => entries.filter(e => e.type === 'place')
const root = (e: Entry) => pathOf(e.path)?.[0]

const condOf = (line?: Line): Cond | null => (isConditional(line) ? line.cond : null)

function editCond(line: Line | undefined, f: (c: Cond | null) => Cond): Line {
  if (isConditional(line)) return withCond(line, f(line.cond))
  return { kind: 'if', cond: f(null), then: [] }
}

/** Puts a changed test where the old one stood: test `i` of a line, unless it stands inside another. */
export type PutTest = (f: (t?: Test) => Test) => Option['apply']
type PutCond = (f: (c: Cond) => Cond) => Option['apply']
export const onLine: PutTest = f => (line, i = 0) => editCond(line, c => {
  const tests = [...(c?.tests ?? [])]
  tests[i] = f(tests[i])
  return { join: c?.join ?? 'and', tests }
})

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
  return isHole(value) || typeof litOf(value) === typed || formOf(value)?.form.gives === entry.type || owned || choices(def, at, entry, 'test').some(o => same(shape(o.ast), shape(value)))
}

/** The new thing to test, keeping the other slots of the old test wherever they still fit. */
function keeping(def: Def, at: At, old: Test | undefined, next: Test): Test {
  if (!old) return next
  if (next.t !== 'cmp' || (old.t !== 'cmp' && old.t !== 'oneOf')) return next
  next = { ...next, left: keep(old.t === 'cmp' ? old.left : old.value, next.left) }
  const entry = entryFor(def, at, next.left)
  if (old.t === 'oneOf') return entry.type === 'list' && old.of.every(v => entry.values?.includes(String(v))) ? { ...old, value: next.left } : next
  return { ...next, op: operatorsFor(entry.type, isDistance(next.left)).some(o => o.ast === old.op) ? old.op : next.op, right: fits(def, at, entry, old.right) ? old.right : HOLE }
}

/** Puts values into slots of outcome `i`, or of a test; the other slots stay. */
const intoDo = (patch: object): Option['apply'] => (line, i = 0) => editDo(line, i, d => ({ ...d, ...patch }) as Do)
const intoTest = (put: PutTest | undefined, patch: object): Option['apply'] => (put ?? onLine)(t => ({ ...t, ...patch }) as Test)

/** The verbs a line, or (with `line`) one more outcome of it, can start with. Its slots start empty. */
export function verbs(at: At, line?: Line, def?: Def): Option<string>[] {
  const make = (words: string, apply: Option['apply'], group = 'Check'): Option<string> => ({ words, group, ast: words, apply })
  const test: Cond = { join: 'and', tests: [EMPTY] }
  const each = (at.loops?.length ?? 0) < 3 ? [make('For each', (l, i = 0) => editDo(l, i, () => ({ do: 'each', var: loopVar(at.loops?.length ?? 0), each: HOLE, lines: [] })), 'Flow')] : []
  return [
    ...(line ? [] : [make('If…', () => ({ kind: 'if', cond: test, then: [] }))]),
    // A line of its own: it goes above the other lines of the method.
    ...(line || at.loops || at.trigger !== 'method' ? [] : [make('Refuse when… (checked first)', () => ({ kind: 'refuse', cond: test, message: '' }))]),
    ...(line ? [make('If…', (l, i = 0) => editDo(l, i, () => ({ do: 'if', lines: [{ kind: 'if', cond: test, then: [] }] })))] : []),
    // Where all choose at once there is no turn to end.
    ...VERBS.filter(([, , d]) => ((def?.phases.length ?? 0) > 1 || d.do !== 'goto') && (at.event?.name !== 'chosen' || d.do !== 'pass')).map(([words, group, d]) => make(words, (l, i = 0) => editDo(l, i, () => d), group)),
    ...each,
  ]
}

/** "me" or "this card" on its own is not something to test; of places, only where a moved piece was or went. */
const testable = (e: Entry) => (e.type === 'place' ? e.moved || e.writable : (e.type === 'player' && /^(each\d?|x)$/.test(pathOf(e.path)?.join('.') ?? '')) || !['me', 'this', 'each', 'piece', 'thing', 'player', 'self'].includes(pathOf(e.path)?.join('.') ?? ''))

/** Inside For each row, column or painted area: the pieces in it, in one choice. */
const groupedSets = (def: Def, at: At) => (at.loops ?? []).flatMap((loop, i) => { const by = grouped(def, loop); return by ? def.components.map(c => ({ group: 'Spaces', set: inGroup(kindIn(ref(by.board), c.id), by.id, loopVar(i)) })) : [] })

/** What can be gone through or asked about, besides the players. */
const pieceSets = (def: Def, at: At): { set: Expr; group: string }[] => [
  ...chosenSets(def, at),
  ...groupedSets(def, at),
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
export function relations(def: Def, at: At, t: Test, put: PutTest = onLine): Option<string>[] {
  const spot = spotOf(def, at, t)!
  const make = (group: string) => ([rel, words]: [string, string]): Option<string> =>
    ({ words, group, ast: rel, apply: put(old => spotTest(def, at, spot.space, rel, old)) })
  const board = boardOf(def, at, spot.space)
  const shape = shapeOf(boardAt(def, board ?? def.boards![0]!.id))
  const positions = POSITION.filter(([rel, , on]) => on.includes(shape) && (rel !== 'steps' || fromBoard(def, at))).flatMap(([rel, words]): [string, string][] => (
    rel === 'next' && shape === 'square' ? [['next', 'next to (edges)'], ['next/any', 'next to (edges and corners)'], ['next/diagonal', 'next to (corners)']] : [[rel, words]]))
  return [...positions.map(make('Position')), ...(board ? spaceProps(def, board) : []).map(p => make('Property')([`prop:${p.id}`, `${p.name} …`]))]
}

/** A square painted, or unpainted, around the piece. */
export const step = (offset: string, put: PutTest = onLine): Option<string> => ({ words: offset, ast: offset, apply: put(t => {
  const near = t as Extract<Test, { t: 'near' }>
  return { ...near, offsets: near.offsets.includes(offset) ? near.offsets.filter(o => o !== offset) : [...near.offsets, offset] }
}) })

/** Something of the one a filter is asking about: `x`, where it is not a filter's own further in. */
const ofEach = (e: unknown): boolean => typeof e === 'object' && e !== null && !((e as { param?: string }).param === 'x')
  && ((e as { name?: string }).name === 'x' && (e as { op?: string }).op === 'ref' || Object.values(e).some(ofEach))

/** What a condition can be about: everything in scope; inside a "where", only what each one of the set has. */
export function conditionLefts(def: Def, at: At, put: PutTest = onLine): Option<Test>[] {
  const entries = reach(def, at)
  const option = (words: string, group: string, test: Test, deep?: boolean): Option<Test> => ({ words, group, ast: test, deep, apply: put(old => keeping(def, at, old, test)) })
  // The steps between two spaces are said with the other places a space can be.
  const is = (o: Option<Expr>) => option(o.words, o.group!, { t: 'cmp', left: o.ast, op: '==', right: HOLE }, o.deep)
  const simple = [...entries.filter(e => testable(e) && !isDistance(e.path)).map(e => is(choice(e.words, e.group, e.path, e.deep))), ...ofAPlayer(def, () => true).map(is)]
  // What is worked out on the spot; how many there are is asked of the set itself.
  const work = formChoices(def, at, 'number', f => f.id === 'count' || f.id === 'random' || infix(f)).map(is)
  // What a space has that no property says: where it is, and what stands on it.
  const near = namedSpaces(def, at).map(s => option(`where ${say(def, s.ast, at)} is`, 'Places', spotTest(def, at, s.ast, 'next')))
  // Only where nothing is being decided can it be asked whether a player has a move.
  const acts = at.trigger === 'method' || at.trigger === 'worked' ? []
    : entries.filter(e => e.type === 'player' && !holes(e.path)).map(e => option(`${e.words} can do nothing`, 'Players', { t: 'acts', player: e.path, not: true }))
  // Of the move's own two places only "this place" is counted, and only where it has no name of its own (one per player).
  const moved = def.zones.find(z => z.id === at.event?.zone)?.scope === 'player' ? (at.event?.name === 'leave' ? 'from' : 'to') : ''
  // A place holding one kind is counted as the set of that kind; any other also as all its pieces.
  const whole = places(entries).filter(p => (!['to', 'from'].includes(root(p)!) || root(p) === moved) && !soleSet(def, at, p.path))
    .map((p): Option<Test> => { const left = call('count', p.path); return option(say(def, left, at), 'Places', { t: 'cmp', left, op: '==', right: HOLE }) })
  // The set comes first; "any", "no" or "how many" of it is chosen beside it.
  const ofSets = sets(def, at).map(({ set, group }): Option<Test> => ({ words: setWords(def, at, set, group, true), group, ast: { t: 'any', set, where: NO_TESTS },
    apply: put(old => {
      const was = old && asSet(def, at, old)
      return was ? asStored(def, at, { ...was, set, where: sameSort(was.set, set) ? was.where : NO_TESTS }) : { t: 'any', set, where: NO_TESTS }
    }) }))
  const shown = entries.filter(e => e.type === 'piece').map(e => option(`${e.words} is face up or down…`, e.group, { t: 'shown', piece: e.path, player: ref('players'), not: false }))
  const all = [...simple, ...near, ...ofSets, ...whole, ...work, ...acts, ...shown]
  const within = at.within
  if (!within) return all
  // "It" says nothing of a piece; a player has no other way to be told apart.
  return all.filter(o => ofEach(about(o.ast)) && (isPlayers(within) || !same(about(o.ast), ref('x')))).map(o => ({ ...o, group: `Each ${sayKind(def, within)}` }))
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
  // Whose there are most of, going through rows or columns: whose pieces in this one.
  const owned = f.id === 'only-owner' ? groupedSets(def, at).filter(x => ownsPieces(def, setParts(x.set)!.kind)).at(-1)?.set : undefined
  const given: Record<string, Record<string, Expr>> = {
    ...(owned ? { 'only-owner': { set: owned } } : {}),
    random: { a: 1, b: 6 }, next: { player: ref('current'), where: true }, prev: { player: ref('current'), where: true },
    between: { a: from, b: to }, step: { from, way: lit(Object.values(WAYS[shape])[0]!), n: asked ? ref(asked.name) : 1 }, steps: { fn: lit(stepsFn(shape)), a: from, b: to },
  }
  return f.write({ ...Object.fromEntries(f.slots.map(s => [s.name, HOLE])), ...given[f.id], ...(f.id.startsWith('who-') ? justPlayed(def, at) : {}) })
}

/** The pieces of the place a method moves its own piece to (this method's, else any), and their one number. Which of them count is asked at once: all of them is the × of it. */
function justPlayed(def: Def, at: At): Record<string, Expr> {
  const mine = def.actions.find(x => `actions.${x.id}` === at.ref)
  const place = movedTo(mine?.effect, 'this') ?? movedTo(def.actions, 'this')
  const kind = def.components.length === 1 ? def.components[0]!.id : at.owner.on === 'piece' ? at.owner.id : undefined
  if (!kind) return {}
  const numbers = properties(def, { on: 'piece', id: kind }).filter(p => p.type === 'number')
  return { ...(place ? { set: kindIn(ref(place), kind) } : {}), ...(numbers.length === 1 ? { prop: lit(numbers[0]!.id) } : {}) }
}

const ownsPieces = (def: Def, kind?: string): boolean => def.components.some(c => c.scope === 'player' && (!kind || c.id === kind))

/** The forms that give a type; those about spaces only where a board has them. */
function formChoices(def: Def, at: At, gives: Takes, but: (f: Form) => boolean = () => false): Option<Expr>[] {
  // Offered if any board has it; which board's way of counting is settled by the first place chosen.
  const shapes = (def.boards ?? []).map(shapeOf)
  const off = (f: Form) => (f.group === 'Places' && !shapes.length) || (shapes.every(s => s === 'map') && f.id === 'between') || (f.id === 'partner' && !hasTeams(def))
    || (f.id === 'only-owner' && !ownsPieces(def)) || (f.id === 'chain' && !def.boards?.some(b => shapeOf(b) === 'map')) || (f.id.startsWith('who-') && !def.components.some(c => properties(def, { on: 'piece', id: c.id }).some(p => p.type === 'number' || asNumber(def, c.id, p.id)))) || but(f)
  return FORMS.filter(f => f.gives === gives && f.menu && !off(f)).map(f => choice(f.menu, f.group, fresh(def, at, f)))
}

/** A property of a player who is still to choose: any player that can be named, the one with the most of something among them. */
const ofAPlayer = (def: Def, fits: (p: Prop) => boolean): Option<Expr>[] => properties(def, { on: 'player' }).filter(fits)
  .map(p => choice(`a player’s ${p.name}…`, 'Players', get(HOLE, p.id)))

/** The spaces that have a name: those the ruleset is given, and where its pieces stand. */
function namedSpaces(def: Def, at: At): Option<Expr>[] {
  const made = (ast: Expr) => choice(say(def, ast, at), 'Places', ast)
  const stands = (e: Entry) => /^(this|each\d?|x|piece|thing|self)$/.test(root(e)!) && !!standsOn(def, at, root(e)!)
  return [...places(reach(def, at)).filter(p => isSpace(def, at, p.path)).map(p => made(p.path)), ...reach(def, at).filter(e => e.type === 'piece' && stands(e)).map(e => made(call('spaceOf', e.path)))]
}

/** Every space: the named ones, those a property remembers, then those found from another. */
const spaceValues = (def: Def, at: At): Option<Expr>[] => (!def.boards?.length ? [] : [...namedSpaces(def, at),
  ...places(reach(def, at)).filter(p => p.writable).map(e => choice(e.words, 'Places', e.path)), ...formChoices(def, at, 'place', f => f.id === 'placeOf')])

/** Everything of a type that can be named or found: what is in reach, then the forms that give it. The one list behind every dropdown of players, pieces, places, spaces, numbers and words; `kind`:
 *  only that kind of piece. */
export function values(def: Def, at: At, type: T, kind?: string): Option<Expr>[] {
  const named = (type === 'place' ? movable(def, reach(def, at)) : reach(def, at).filter(e => e.type === type && (type !== 'piece' || !kind || e.kind === kind))).map(e => choice(e.words, e.group, e.path, e.deep))
  const written = (id: string, args: Record<string, Expr>, group: string) => { const ast = FORM[id]!.write(args); return choice(say(def, ast, at), group, ast) }
  switch (type) {
    // One chosen by a number of theirs has a choice for each number. Whose pieces there are most of comes first of what is found: it is the usual way a group or an area is won.
    case 'player': return [...named, ...formChoices(def, at, type, f => f.id !== 'only-owner'), ...properties(def, { on: 'player' }).filter(p => p.type === 'number').flatMap(p => ['most', 'fewest', 'only-most', 'only-fewest'].map(id => written(id, { prop: lit(p.id) }, 'Players'))), ...formChoices(def, at, type, f => f.id === 'only-owner')]
    case 'place': return [...named, ...spaceValues(def, at).filter(s => !named.some(n => same(n.ast, s.ast))), ...formChoices(def, at, type, f => f.id !== 'placeOf')]
    // Either end of every named place; without a board every set has a name, so the forms that ask for one add nothing.
    case 'piece': return [...named, ...movable(def, reach(def, at)).flatMap(p => def.components.filter(c => !kind || c.id === kind).flatMap(c => ['top', 'bottom'].map(id => written(id, { set: kindIn(p.path, c.id) }, 'Places')))),
      ...formChoices(def, at, type, f => !def.boards?.length && isEndForm(f))]
    default: return [...named, ...ofAPlayer(def, p => p.type === type), ...formChoices(def, at, type, f => f.id === 'random')]
  }
}
const isEndForm = (f: Form | undefined) => f?.id === 'top' || f?.id === 'bottom'

/** Everything that can stand where `entry` says: a value of the type. For a player, a piece or a place also nobody or nothing; of a list, its words; yes and no. Numbers and text are also typed in. */
export function choices(def: Def, at: At, entry: Entry, into: 'test' | 'set' = 'set', plain = false): Option<Expr>[] {
  // What is changed can also be what goes in ("add my Total to my Score, set my Total to 0"); only a test of it against itself says nothing.
  const all = values(def, at, entry.type, entry.kind).filter(o => (into === 'set' && !isRef(entry.type)) || !same(o.ast, entry.path))
  const asked = (os: Option<Expr>[]) => askedFirst(os, ast => youChose(at, ast as Expr))
  if (isRef(entry.type)) return [choice(entry.type === 'player' ? 'nobody' : 'nothing', '', null), ...asked(all)]
  // Lists go together when one holds all the other's words; a value set must fit what it is set on.
  const within = (a: string[] = [], b: string[] = []) => a.every(v => b.includes(v))
  const fitting = all.filter(o => { const has = entry.type === 'list' ? entryFor(def, at, o.ast).values : undefined
    return entry.type === 'list' ? within(has, entry.values) || (into === 'test' && within(entry.values, has)) : !plain || !infix(formOf(o.ast)?.form) })
  const fixed = entry.type === 'list' ? [...(entry.fixed ? [] : [choice('nothing', '', lit(''))]), ...(entry.values ?? []).map(v => choice(v, '', lit(v)))]
    : entry.type === 'yesno' ? [choice('yes', '', true), choice('no', '', false)] : []
  // A roll stands with the typed number; chance is for what happens, not for what is asked.
  const roll = entry.type === 'number' && into === 'set' && !at.within && at.trigger !== 'worked' && !at.ref?.startsWith('limit.') ? [choice(FORM['random']!.menu, '', fresh(def, at, FORM['random']!))] : []
  // The same object's properties come first.
  const near = (o: Option<Expr>) => { const p = pathOf(o.ast); return Number(!!p && same(p.slice(0, -1), pathOf(entry.path)?.slice(0, -1))) }
  return [...fixed, ...roll, ...asked(fitting.sort((a, b) => near(b) - near(a)))]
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

/** The filter each of a set is put to: a condition like any other, about each one. */
function filterParts(c: Ctx, base: Expr, where: Cond | null, back: (where: Cond) => Option['apply']): Part[] {
  if (!where) return [{ said: 'where (Advanced)', word: 'where (Advanced)' }]
  const of = sayOne(c.def, base, c.at, true)
  const parts = condParts({ ...c, at: { ...c.at, within: base } }, where, f => back(f(where)), `the filter of ${of}`, ['+ where', `add a filter to ${of}`])
  // Several tests are said in brackets: what follows them is about something else.
  return !where.tests.length ? parts : [{ said: where.tests.length > 1 ? `where (${said(parts)})` : '', row: [{ said: 'where', word: 'where' }, ...parts], filter: true }]
}
/** The filter of a set that is a value: written and read as the expression it is. */
const filterOf = (c: Ctx, base: Expr, where: Expr | undefined, put: (where?: Expr) => Option['apply']): Part[] =>
  filterParts(c, base, where === undefined ? NO_TESTS : parseWhere(where), w => put(w.tests.length ? writeCond(w) : undefined))

/** The space found from another that a set is on. Shown for choosing only: the sentence has said it with the set. */
const whereThat = (c: Ctx, place: Expr | undefined, put: Put): Part[] => (place && !isNamed(place) && !(typeof place === 'object' && place.op === 'call' && place.fn === 'flatten') ? unsaid(slot(c, want('place'), place, put, 'Where that is')) : []) // anyone's places are named, not found

/** A set: which one, where its pieces are when that is a space found from another, and the filter each is put to. */
function setSlot(c: Ctx, v: Expr, put: Put, label: string, fits: (set: Expr) => boolean, many: boolean, into = 'in'): Part[] {
  const { def, at } = c
  const { base, where } = filtered(v)
  const words = sayOne(def, base, at, many, into)
  const over = (): Option<Expr>[] => sets(def, at).filter(o => fits(o.set)).map(o => ({ words: setWords(def, at, o.set, o.group, many), group: o.group, ast: o.set, apply: put(same(o.set, base) ? v : withWhere(o.set, isHole(base) || sameSort(o.set, base) ? where : undefined)) }))
  const parts = setParts(base)
  const found = whereThat(c, parts?.place, x => put(withWhere(kindIn(x, parts!.kind, parts!.others), where)))
  return [pick(label, words, over, ast => same(ast, base), { filled: !holes(base), shown: words }), ...found, ...(isHole(base) ? [] : filterOf(c, base, where, w => put(withWhere(base, w))))]
}

/** A form as the parts it is chosen by: its words, the dropdown that says which form it is (`head`) and a slot for each thing it is made from, each a value again. `put` puts a whole new value where
 *  this one stands. */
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
  // Until the set is chosen, the properties of every kind of piece; then those of what the set holds. "Who played the highest …" is chosen among pieces, like a piece.
  const who = form.id.startsWith('who-'), ofPieces = form.gives === 'piece' || who
  const sortsIn = (def: Def): { of: string; kind?: string; props: Prop[] }[] => (form.gives === 'player' && !who ? [{ of: '', props: properties(def, { on: 'player' }) }] : !isHole(set) ? [{ of: '', kind: setParts(set)?.kind, props: membersHave(def, set) }]
    : def.components.map(k => ({ of: kindName(def, k.id), kind: k.id, props: properties(def, { on: 'piece', id: k.id }) })))
  const sorts = sortsIn(def)
  const named = form.id === 'prop' ? propName(def, at, args['of']!, String(prop)) : sorts.flatMap(s => s.props).find(p => p.id === prop)?.name
  // Who a new number property would be on.
  const owner = isPlayers(set) ? 'player' : boardSet(set) ?? sorts[0]?.kind
  const lacking = owner && !sorts.some(s => s.props.some(p => usable(p) || (s.kind && asNumber(def, s.kind, p.id))))
    ? (owner === 'player' ? 'Player' : boardSet(set) ? placeName(def, owner) : kindName(def, owner)) : undefined
  const one = (name: string): Part[] => {
    const spec = form.slots.find(s => s.name === name)!
    const v = args[name]!
    switch (spec.takes) {
      case 'prop': return [pick(spec.label, named ?? '…', n => sortsIn(n).flatMap(s => s.props.flatMap(p => {
        const option = { words: sorts.length > 1 ? `${s.of} ${p.name}` : p.name, ast: p.id, apply: into(name)(lit(p.id)) }
        if (usable(p)) return [option]
        return s.kind && asNumber(def, s.kind, p.id) ? [{ ...option, words: `${option.words} (a word list): make it a number`, make: (d: Def) => asNumber(d, s.kind!, p.id)! }] : []
      })), ast => ast === prop, { filled: named !== undefined, shown: named ?? 'property', 
        ...(lacking ? { news: [{ kind: owner === 'player' ? 'player' : `of:${owner!}`, numberOnly: true }], need: `a number property: add one to ${lacking} first`, link: `number property on ${lacking}` } : {}) })]
      case 'set': {
        // These ask the set again of each one, so a set found from "it" would be found from the wrong one.
        const again = form.id === 'same' || form.id.startsWith('only-') || form.id.startsWith('who-')
        // Only where the pieces are counts: the set's own test of each one is no matter.
        const from = (s: Expr) => { const p = setParts(s); return p ? p.place ?? p.beside : s }
        const has = (s: Expr) => !(again && holds(from(s), n => n.op === 'ref' && n.name === 'x')) && (form.id === 'only-owner' ? !!setParts(s) && ownsPieces(def, setParts(s)!.kind) : form.id === 'group' ? !!boardSet(s) && !isLinks(s) : form.id === 'chain' ? isLinks(s) : ofPieces ? !!setParts(s) && (!entry.kind || setParts(s)!.kind === entry.kind) : typeof prop !== 'string' || membersHave(def, s).some(p => p.id === prop && usable(p)))
        return setSlot(c, v, into(name), spec.label, has, !ofPieces, isEndForm(form) ? 'of' : 'in')
      }
      case 'cond': return filterOf(c, ref('players'), v === true ? undefined : v, w => into(name)(w ?? true))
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

/** "their Bid" changed to "a player's Coins…" is still theirs; the same property again is to choose whose. */
const theirs = (def: Def, at: At, was: Expr, next: Expr): Expr => (isNode(next) && next.op === 'get' && isHole(next.target) && isNode(was) && was.op === 'get' && was.prop !== next.prop && whatIs(def, at, was.target).is === 'player' ? get(was.target, next.prop) : keep(was, next))
/** The parts a value is chosen by: one dropdown while it has a name of its own, else the parts of its form. `head` makes the dropdown for a slot that has a list of its own; `others` are choices of
 *  the slot that are no value. */
function slot(c: Ctx, entry: Entry, e: Expr, put: Put, label: string,
  { into = 'set', plain = false, others = () => [], head, need = label === 'Value' ? OF_TYPE[entry.type] : undefined }: { into?: 'test' | 'set'; plain?: boolean; others?: () => Option[]; head?: (text: string, form: boolean) => Part; need?: string } = {}): Part[] {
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
    const mine = choices(def, at, entry, into, plain).map(o => ({ ...o, apply: to(theirs(def, at, shown, o.ast)) }))
    // A value of a form always has the way back to a plain one.
    const plainly = typed === 'number' ? choice('typed number', '', lit(1)) : choice('typed text', '', lit(''))
    return [...(made && typed ? [{ ...plainly, apply: put(plainly.ast), typed: (n: number | string) => put(lit(n)) }] : []), ...mine, ...others().filter(o => !mine.some(m => m.words === o.words))]
  }
  const own = head ?? ((text: string, form: boolean): Part => (form ? pick(label, text, all, ast => same(shape(ast), shape(shown)))
    : { slot: 'value', label, need, said: text, value: blank ? HOLE : shown, typed, options: all as () => Option<Expr>[], type: n => ({ words: String(n), ast: lit(n), apply: put(lit(n)) }) }))
  // Said in one go, and still narrowed by a filter: "the first player with the most Bid", "+ where".
  const narrow = !f || made ? [] : isEnd(f) ? filterOf(c, f.args['set']!, undefined, w => to(f.form.write({ set: withWhere(f.args['set']!, w) })))
    : f.form.slots.some(s => s.takes === 'cond') ? filterOf(c, ref('players'), undefined, w => to(f.form.write({ ...f.args, where: w ?? true }))) : []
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
  const put = c.put ?? onLine
  const retest: Put = next => put(old => spotTest(def, at, next, s.rel, old))
  /** A space chosen among the spaces (`others`: and whatever else the slot can hold); `short`: "next to this Pawn". */
  const space = (e: Expr, put: Put, label: string, others: () => Option[] = () => [], short = false, own = false) => slot(c, want('place'), e, put, label, { head: text =>
    pick(label, short && !pathOf(e) && isNamed(e) ? say(def, formOf(e)!.args['piece']!, at) : text, () => { const near = spaceValues(def, at).filter(o => !own || ofEach(o.ast)); return [...near.map(o => ({ ...o, apply: put(keep(e, o.ast)) })), ...others().filter(o => !near.some(n => n.words === o.words))] },
      ast => same(shape(ast), shape(e)), { filled: !isHole(e), shown: isHole(e) ? 'choose…' : text }) })
  const subject = space(s.space, retest, testedLabel(at), () => conditionLefts(def, at, put), false, !!at.within)
  // Read back, a next-to with no way said goes by corners too.
  const now = s.rel === 'next' && t.t === 'near' && !t.ways && shapeOf(boardAt(def, boardOf(def, at, t.space) ?? def.boards![0]!.id)) === 'square' ? 'next/any' : s.rel
  const words = relations(def, at, t, put).find(o => o.ast === now)?.words ?? s.rel
  const rel = pick('Where it is', words.replace(/ …$/, ''), d => relations(d, at, t, put), ast => ast === now, { shown: words })
  if (t.t === 'cmp') {
    const entry = entryFor(def, at, t.left)
    if (s.rel === 'steps') return [...subject, 'is', rel, `this ${kindName(def, kindOfRoot(def, at, 'this'))}`, ...compare(c, entry, t.op, t.right),
      { said: 'steps away', word: 'steps' }]
    return [...subject, pick('Where it is', `'s ${propName(def, at, s.space, s.rel.slice(5))}`, d => relations(d, at, t, put), ast => ast === s.rel), ...compare(c, entry, t.op, t.right)]
  }
  const near = t as Extract<Test, { t: 'near' }>
  const set = (patch: Partial<typeof near>) => intoTest(put, patch)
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
    ...subject, isOrNot(c, !!near.not), rel,
    ...(near.rel === 'edge' ? [choose<Edge | undefined>('Which edge', near.edge, edges, edge => ({ edge, ...(edge === 'far' ? { player: near.player ?? HOLE, board: board!.id } : { player: undefined, board: shape_ === 'hex' ? 'hex' : undefined }) }))] : []),
    ...(near.of === undefined ? [] : space(near.of, v => set({ of: v }), 'The other space', undefined, true)),
    ...ways, ...narrow,
    ...(near.rel === 'joined' ? ['through links', ...filterOf(c, call('links', placeOf(def, board!.id)), near.through === true ? undefined : near.through, w => set({ through: w ?? true }))] : []),
    ...(near.player ? ['for', ...slot(c, want('player'), near.player, p => set({ player: p }), 'For which player')] : []),
    ...(near.rel === 'painted' ? [{ slot: 'grid', said: spelled ? `(${spelled})` : '(…)', rows: grid?.rows ?? 1, cols: grid?.cols ?? 1,
      chosen: near.offsets, tick: (o: string) => step(o, put), piece: kindName(def, kindOfRoot(def, at, 'this')) } as Part] : []),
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

export function viewOf(t: Test | undefined): SetTest | null {
  if (t?.t === 'any') return t
  const f = t?.t === 'cmp' ? formOf(t.left) : null
  if (t?.t !== 'cmp' || f?.form.id !== 'count') return null
  const { base, where } = filtered(f.args['set']!)
  const cond = where === undefined ? NO_TESTS : parseWhere(where)
  return cond && { t: 'count', set: base, where: cond, op: t.op, right: t.right }
}

/** "There is no" is stored as a count of none, however it was chosen. */
export const stored = (t: SetTest): Test => (t.t === 'any' && !t.not ? t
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
  return { path: e, words: say(def, e, at), type, group: '', writable: !!p && !p.fixed && p.worked === undefined, fixed: p?.fixed, ...(p?.values ? { values: p.values } : {}), ...(is.kind ? { kind: is.kind } : {}) }
}

/** How far away a space is. */
const FAR: Partial<Record<Cmp, string>> = { '==': 'exactly', '<=': 'at most' }

export function operatorsFor(type: T, far = false, put: PutTest = onLine): Option<Cmp | 'oneOf' | 'notOneOf'>[] {
  const ops: Cmp[] = far ? ['==', '<='] : type === 'number' ? ['==', '!=', '<', '<=', '>', '>='] : ['==', '!=']
  const out: Option<Cmp | 'oneOf' | 'notOneOf'>[] = ops.map(op => ({
    words: far ? FAR[op]! : sayOp(op), ast: op,
    // Coming from "is one of", the first value ticked is kept.
    apply: put(t => (t?.t === 'oneOf' ? { t: 'cmp', left: t.value, op, right: t.of.length ? lit(t.of[0]!) : HOLE } : ({ ...t, op }) as Test)),
  }))
  if (type === 'list') out.push(...[false, true].map((no): Option<'oneOf' | 'notOneOf'> => ({
    words: no ? 'is not one of' : 'is one of', ast: no ? 'notOneOf' : 'oneOf',
    apply: put(t => {
      const { not: _was, ...some } = t?.t === 'cmp' ? { t: 'oneOf' as const, value: t.left, of: [litOf(t.right)].filter(v => typeof v === 'string'), not: false } : t as Extract<Test, { t: 'oneOf' }>
      return no ? { ...some, not: true } : some
    }),
  })))
  return out
}

/** Pieces go into piles, rows and spaces; a board as a whole is only asked about. */
const movable = (def: Def, entries: Entry[]) => places(entries).filter(p => !boardNamed(def, p.path))

type Taking = Extract<Do, { do: 'move' | 'show' | 'remove' }>
/** What moves, turns or goes: a piece, several chosen, so many from the top of a place, or all it holds (all on a board too). */
function takings(def: Def, at: At): Option<Pick<Taking, 'what' | 'top'>>[] {
  const from = places(reach(def, at))
  const of = (words: string, group: string, what: Expr, top?: number) => ({ ...choice(words, group, what), ast: { what, ...(top === undefined ? {} : { top }) } })
  // The piece the event is about is what is usually meant; the top of a place is so many of it.
  const about = (o: Option<Expr>) => !!at.event && pathOf(o.ast)?.join('.') === 'piece'
  const pieces = values(def, at, 'piece').filter(o => { const f = formOf(o.ast); return !f || !isEnd(f) }).sort((a, b) => Number(about(b)) - Number(about(a)))
  const [named, found] = [pieces.filter(o => pathOf(o.ast)), pieces.filter(o => !pathOf(o.ast))]
  return askedFirst([
    ...named.map(o => of(o.words, about(o) ? `This ${kindName(def, kindOfRoot(def, at, 'piece'))}` : o.group!, o.ast)),
    ...chosenSets(def, at).map(x => of(say(def, x.set, at), x.group, x.set)),
    // What a method's own tests ask about, such as the pieces on the space jumped over.
    ...testedSets(def, at).map(x => of(x.words, 'Tested', x.set)),
    ...found.map(o => of(o.words, o.group!, o.ast)),
    ...movable(def, from).map(p => of(sayTop(def, 1, p.words), 'The top of', p.path, 1)),
    ...from.map(p => of(`everything ${boardNamed(def, p.path) ? 'on' : 'in'} ${p.words}`, 'Everything in', p.path)),
  ], ast => youChose(at, (ast as Taking).what))
}

/** The sets of pieces a method asks "is there one" of, in its "to a space" and in its own lines, with their filters. */
function testedSets(def: Def, at: At): { set: Expr; words: string }[] {
  if (at.trigger !== 'method' || !at.ref?.startsWith('actions.')) return []
  const lines = [...linesOf(def, `where.${at.ref.slice(8)}`), ...linesOf(def, at.ref as RulesetRef)]
  const found = lines.flatMap(l => (isConditional(l) ? l.cond.tests : [])).flatMap(t => {
    const v = viewOf(t)
    if (!v || (v.t === 'any' ? v.not : litOf(v.right) === 0 && v.op === '==') || !setParts(v.set)) return []
    const set = v.where.tests.length ? withWhere(v.set, writeCond(v.where)) : v.set
    const where = v.where.tests.length ? ` ${said(filterParts({ def, at }, v.set, v.where, () => line => line!))}` : ''
    return [{ set, words: `${sayOne(def, v.set, at, true)}${where}` }]
  })
  return found.filter((x, i) => found.findIndex(y => same(x.set, y.set)) === i)
}

/** The players who can be the one to act in a stage: those the game can name with nothing else chosen. */
export const stagePlayers = (def: Def): Option<Expr>[] => values(def, { owner: { on: 'game' }, trigger: 'event', ref: 'setup' }, 'player')
  // A stage has no lines around it, so nobody who needs a second choice: no turn step, no piece to point at.
  .filter(o => !formOf(o.ast)?.form.menu && pathOf(o.ast)?.[0] !== 'current' && !o.words.endsWith("'s owner"))

/** One piece, not several: it has an owner of its own to name. */
const isOne = (def: Def, at: At, what: Expr, top?: Expr): boolean => top === undefined && !isHole(what) && !chosenSets(def, at).some(x => same(x.set, what)) && whatIs(def, at, what).is === 'piece'

/** A destination that goes by the owner, said again for what is now moved. Everything of a place to each player would all go to the first: that is asked again. */
function retarget(def: Def, at: At, d: Extract<Do, { do: 'move' }>, what: Expr, top?: Expr): Expr {
  const many = handed(d.to)
  const zone = many?.own ? many.zone : isNode(d.to) && d.to.op === 'get' && same(d.to.target, get(d.what, 'owner')) ? d.to.prop : null
  return many && !many.own && top === undefined ? HOLE : zone === null ? d.to : isOne(def, at, what, top) ? get(get(what, 'owner'), zone) : ref(`?own.${zone}`)
}

/** Where a piece can go: a place, its bottom, each player's own, or a space not yet asked for. */
function goings(def: Def, at: At, move?: Extract<Do, { do: 'move' }>): Option<Expr>[] {
  // A method that moves its piece off its space can still name it: "the space this Gem left", before the move or after.
  const moves = at.trigger === 'method' && holds(def.actions.find(a => `actions.${a.id}` === at.ref)?.effect, o => o.fn === 'move' && same(o.args?.[0], ref('this')))
  const left = FORM['left']!.write({ piece: ref('this') })
  const all = values(def, at, 'place').map(o => (moves && same(o.ast, here()) ? choice(say(def, left, at), 'Places', left) : o))
  // Going through the players, the current player's own places would give one player everything.
  const named = all.filter(o => movable(def, reach(def, at)).some(p => same(p.path, o.ast) && !(at.loops?.some(isPlayers) && ['me', 'current'].includes(root(p)!) && pathOf(p.path)!.length > 1)))
  const to = (words: string, group: string, ast: Expr, bottom?: boolean): Option<Expr> =>
    ({ words, group, ast, apply: (line, i = 0) => editDo(line, i, d => ({ ...d, to: keep((d as { to?: Expr } | undefined)?.to, ast), bottom }) as Do) })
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
  const asks = (method ? def.boards ?? [] : []).map(b => ({ ...to(`+ ask for a space on ${placeName(def, b.id)}`, 'New', ref('target')), ast: ref(`?${b.id}`),
    make: (d: Def) => (setPick(d, { method, pick: 'target', place: b.id }) as { def: Def }).def }))
  // Each player's own place of one name: what is moved goes each to its owner's, or (from the top, or not chosen) once to each player.
  const what = move?.what ?? HOLE, top = move?.top
  const owned = def.components.some(c => c.scope === 'player')
  const one = isOne(def, at, what, top)
  const deals = allPlaces(def).filter(z => z.each && !isBoard(def, z.id)).flatMap(z => [
    ...(owned && !isHole(what) ? [to(`its owner’s ${z.name}`, 'Places', one ? get(get(what, 'owner'), z.id) : ref(`?own.${z.id}`))] : []),
    ...((isHole(what) || top !== undefined) && !at.loops?.some(isPlayers) ? [to(`each player’s ${z.name}`, 'Places', ref(`?each.${z.id}`))] : []),
  ])
  return [...askedFirst([...named.map(o => to(o.words, 'Places', o.ast)), ...named.filter(o => !isSpace(def, at, o.ast)).map(o => to(`the bottom of ${o.words}`, 'The bottom of', o.ast, true)),
    // The places found from another.
    ...all.filter(o => !pathOf(o.ast) && !named.includes(o)).map(o => to(o.words, 'Places', o.ast))].map(counted), ast => youChose(at, ast as Expr) || !!onward(ast)), ...deals, ...asks]
}

/** Who wins is a player, chosen like any other; "the most" lets all who are level win. */
function winners(def: Def, at: At, line?: Line): Option<Winners>[] {
  const end = (words: string, ast: Winners, group = 'Players'): Option<Winners> => ({ words, group, ast, apply: intoDo({ winners: ast }) })
  const test = condOf(line)?.tests.find(t => t.t === 'any' && t.not === false && isPlayers(t.set)) as Extract<Test, { t: 'any' }> | undefined
  const looped = at.loops?.map((set, i) => (isPlayers(set) ? loopVar(i) : '')).filter(Boolean).at(-1)
  return [
    // Going through the players, "that player" is the one the loop is on.
    ...(looped ? [end('that player', { who: 'player', player: ref(looped) })] : test ? [end('that player', { who: 'matching', where: test.where })] : []),
    // Nobody is no winner: "the only player with the most" is for values, here those who are level share.
    ...values(def, at, 'player').filter(o => (!looped || pathOf(o.ast)?.join('.') !== looped) && !formOf(o.ast)?.form.id.startsWith('only-')).map(o => {
      const f = formOf(o.ast)
      const rank: Winners | null = f?.form.id === 'most' || f?.form.id === 'fewest' ? { who: f.form.id, prop: String(litOf(f.args['prop']!)) } : null
      // Who is after whom is the designer's to say: nothing is filled in for them.
      return rank ? end(sayWinners(def, rank, at).replace(/ wins$/, ''), rank, o.group) : end(o.words, { who: 'player', player: f?.form.id === 'next' || f?.form.id === 'prev' ? f.form.write({ player: HOLE, where: true }) : o.ast }, o.group)
    }),
    ...(hasTeams(def) ? properties(def, { on: 'player' }).filter(p => p.type === 'number').map(p => end(`the team with the most ${p.name} (tie: nobody)`, { who: 'team', prop: p.id })) : []),
    end('everyone except…', { who: 'except', player: HOLE }), end('nobody', { who: 'nobody' }),
  ]
}

/** What a For each can go through; `at` is where the For each itself stands. */
function lots(def: Def, at: At): Option<Expr>[] {
  const words = lists(def).map(p => ({ set: list(...p.values!.map(lit)) as Expr, group: 'The game', say: `each ${p.name} (${p.values!.join(', ')})` }))
  // The places that have a property of one name, to go through one after another.
  const having = [...new Map(def.zones.filter(z => z.scope !== 'player').flatMap(z => properties(def, { on: 'place', id: z.id })).map(p => [p.id, p.name]))].map(([id, name]) => {
    const those = def.zones.filter(z => z.scope !== 'player' && properties(def, { on: 'place', id: z.id }).some(q => q.id === id))
    return { set: list(...those.map(z => ref(z.id))) as Expr, group: 'Places', say: `each place with ${name} (${those.map(z => placeName(def, z.id)).join(', ')})` }
  })
  // A board's spaces fall into the different values of what they have: each row, each column, each thing painted.
  const by = sets(def, at).flatMap(x => (boardSet(x.set) && !isLinks(x.set) ? spaceProps(def, boardSet(x.set)!).filter(p => !isRef(p.type))
    .map(p => ({ set: groupsOf(boardOfSet(x.set)!, p.id), group: 'Places', say: `each ${p.name} of ${placeName(def, boardSet(x.set)!)}` })) : []))
  return [...sets(def, at).map(x => ({ ...x, say: `each ${setWords(def, at, x.set, x.group)}` })), ...by, ...having, ...words]
    .map(({ set, group, say }) => ({ words: say, group, ast: set, apply: intoDo({ each: set }) }))
}

/** Inside a For each: what is gone through, whatever narrows it. */
export const inEach = (at: At, set: Expr): At => ({ ...at, loops: [...(at.loops ?? []), filtered(set).base] })

// ── the slot table: everything a line can hold. Its row in the editor and its sentence are both read from here ──

/** A word of the line, or a slot. `said` is its text in the sentence; a `hidden` part is said but not shown yet. A slot is a dropdown, a value (which a number or text can be typed into), how many, or
 *  several ticked values. */
export type Part = string | ({ said: string; hidden?: boolean } & (
  | { word: string }
  /** Parts that stay together, said as they are read; `filter`: they stand under the rest of their test. */
  | { row: Part[]; filter?: boolean }
  | { slot: 'pick'; label: string; options: (def: Def) => Option[]; is: (ast: unknown, words: string) => boolean; shown?: string; news?: News[]; /** What an empty one asks for, where the label does not say. */ need?: string; /** What makes the one thing missing, when there is nothing to choose. */ link?: string }
  | { slot: 'value'; label: string; need?: string; value: Expr; typed?: 'number' | 'text'; options: () => Option<Expr>[]; type: (v: number | string) => Option<Expr> }
  | { slot: 'values'; values: string[]; chosen: unknown[]; tick: (v: string) => Option<Expr> }
  | { slot: 'grid'; rows: number; cols: number; chosen: string[]; tick: (offset: string) => Option<string>; piece: string }
  | { slot: 'button'; label: string; text: string; option: Option; look?: 'add' | 'del' }
))
export type News = NewThing | { kind: 'player' | 'game' | `of:${string}`; numberOnly: true }

/** Said in the sentence, and shown once the slot before it is chosen. */
const hide = (p: Part): Part => (typeof p === 'string' ? p : { ...p, hidden: true })

const said = (parts: Part[]): string => parts.map(p => (typeof p === 'string' ? p : 'row' in p && !p.said ? said(p.row) : p.said)).filter(Boolean).join(' ').replace(/ '/g, "'").replace(/\( /g, '(').replace(/ \)/g, ')')

const button = (text: string, label: string, apply: Option['apply'], look?: 'add' | 'del'): Part => ({ slot: 'button', said: '', text, label, look, option: { words: text, ast: label, apply } })

/** A dropdown; while nothing is chosen it shows what it is for. */
const pick = (label: string, text: string, options: (def: Def) => Option[], is: (ast: unknown, words: string) => boolean,
  { filled = true, news, shown = text, need, link }: { filled?: boolean; news?: News[]; shown?: string; need?: string; link?: string } = {}): Part =>
  ({ slot: 'pick', label, said: text, options, is, shown: filled ? shown : undefined, news, need, link })

/** Where the line is; `line` is needed only by what follows a test of it (the winners). */
export interface Ctx { def: Def; at: At; line?: Line; /** Where the test being chosen stands, when that is not the line itself. */ put?: PutTest }

/** What a test is about, however it is compared: the "what is tested" choice it came from. */
const about = (t: Test | SetTest): unknown => (t.t === 'cmp' ? t.left : t.t === 'oneOf' ? t.value : t.t === 'near' ? t.space : t.t === 'acts' ? t.player : t.t === 'group' ? t : t.t === 'shown' ? t.piece : t.set)

/** What the first slot of a test is called while nothing is chosen in it. */
const testedLabel = (at: At): string => (!at.within ? 'What is tested' : isPlayers(at.within) ? 'their …' : 'its …')

const left = ({ at, put }: Ctx, t: Test | SetTest, text: string): Part =>
  pick(testedLabel(at), text, d => conditionLefts(d, at, put),
    ast => (ast as Test).t !== 'near' && ((ast as Test).t === 'acts') === (t.t === 'acts') && same(shape(about(ast as Test) as Expr), shape(about(t) as Expr)),
    { filled: !(t.t === 'cmp' && isHole(t.left)), news: at.within ? [] : ['player', 'game'], shown: text })

/** "is" or "is not", for a test that is not a comparison. */
const isOrNot = (c: Ctx, no: boolean, [yes, not]: [string, string] = ['is', 'is not']): Part =>
  pick('Is or is not', no ? not : yes, () => [yes, not].map(words => ({ words, ast: words, apply: intoTest(c.put, { not: words === not || undefined }) })), ast => ast === (no ? not : yes))

/** The operator and what it compares with. */
function compare(c: Ctx, entry: Entry, op: Cmp, right: Expr): Part[] {
  const far = isDistance(entry.path)
  return [pick('Compare', (far && FAR[op]) || sayOp(op), () => operatorsFor(entry.type, far, c.put), ast => ast === op, { shown: 'Compare' }), ...slot(c, entry, right, x => intoTest(c.put, { right: x }), 'Compared with', { into: 'test', need: `${OF_TYPE[entry.type] ?? 'something'} to compare with` })]
}

/** A condition: its tests, each a row of its own, joined by "and" or "or", and what adds one or takes one off. The same wherever a condition stands: If, Refuse when, what may be chosen, and what
 *  narrows a set. `none`: it may hold no test, and is then started with this. */
export function condParts(c: Ctx, { join, tests }: Cond, put: PutCond, name: string, none?: [text: string, label: string]): Part[] {
  const to: PutCond = f => put(old => tidy(f(old)))
  const add = (j: Cond['join'], [text, label]: [string, string] = [`+ ${j}`, `+ ${j}: add a test to ${name}`]) => button(text, label, to(old => (old.tests.length > 1 && j !== old.join
    // Among several joined one way, the other way brackets the last of them.
    ? { ...old, tests: [...old.tests.slice(0, -1), { t: 'group', join: j, tests: [old.tests.at(-1)!, EMPTY] }] } : { join: j, tests: [...old.tests, EMPTY] })), 'add')
  if (!tests.length) return none ? [add('and', none)] : []
  return [...tests.map((t, i): Part => {
    const parts = testParts({ ...c, put: f => to(old => ({ ...old, tests: old.tests.map((x, n) => (n === i ? f(x) : x)) })) }, t)
    const under = (p: Part) => typeof p !== 'string' && 'row' in p && !!p.filter
    const and: Part[] = i ? [pick('And or', join, () => (['and', 'or'] as const).map(j => ({ words: j, ast: j, apply: to(old => ({ ...old, join: j })) })), ast => ast === join)] : []
    return { said: said([...and, ...parts]), row: [...and, ...parts.filter(p => !under(p)),
      ...(tests.length > 1 || none ? [button('×', `Remove test ${i + 1} of ${name}`, to(old => ({ ...old, tests: old.tests.filter((_, n) => n !== i) })), 'del')] : []), ...parts.filter(under)] }
  }), ...(name === BRACKETS ? [add(join)] : [add('and'), add('or')])]
}
const BRACKETS = 'the brackets'

/** The condition of a line. */
export const lineCond = (c: Ctx, line: Conditional, name: string): Part[] =>
  condParts(c, line.cond, f => l => withCond(l as Conditional, f((l as Conditional).cond)), name, line.kind === 'where' ? ['+ test', '+ test'] : undefined)

/** "there is a", "there is no" or "the number of", then the set, then, when one is added, the filter each is put to: "there is no Gem on Field", "there is a player where Points ≥ 20". */
function ofSet(c: Ctx, t: SetTest, word: string, stored?: SetTest): Part[] {
  const { def, at } = c
  const [first] = t.where.tests
  const one = sayOne(def, t.set, at, t.t === 'count')
  // With nothing asked of them, the sentence says where the pieces are: "a Pawn is on the chosen space".
  const bare = !first && !isPlayers(t.set)
  const stated = !bare || t.t === 'count' ? one : `${sayKind(def, t.set)} ${sayAt(def, t.set, at) || 'anywhere'}`
  const count = t.t === 'count' ? compare(c, entryFor(def, at, call('count', t.set)), t.op, t.right) : []
  const to = (make: (old: SetTest) => SetTest) => (c.put ?? onLine)(old => asStored(def, at, make(asSet(def, at, old!)!)))
  const many = (words: string, make: (old: SetTest) => SetTest): Option<string> => ({ words, ast: words, apply: to(make) })
  const how = pick('There is, or the number of', word, () => [
    ...(['there is a', 'there is no'] as const).map(w => many(w, old => ({ t: 'any', not: w === 'there is no', set: old.set, where: old.where }))),
    // Asked how many again where it is stored as none: the number is to choose.
    many('the number of', old => (old.t === 'count' && !stored ? old : { t: 'count', set: old.set, where: old.where, op: '==', right: HOLE })),
  ], ast => ast === word, { filled: word !== '…' })
  const moved = whereThat(c, setParts(t.set)?.place, next => to(old => ({ ...old, set: kindIn(next, kindOfSet(def, t.set)) })))
  return [how, left(c, t, stated), ...moved, ...filterParts(c, t.set, t.where, where => to(old => ({ ...old, where }))), ...count]
}

/** What a test is about: chosen from everything a test can be about, then by the parts of its form. */
const tested = (c: Ctx, t: Test, e: Expr, key: 'left' | 'value'): Part[] =>
  slot(c, want('number'), e, x => intoTest(c.put, { [key]: x }), testedLabel(c.at), { head: text => left(c, t, text) })

const TESTS: { [K in Test['t']]: (c: Ctx, t: Extract<Test, { t: K }>) => Part[] } = {
  near: (c, t) => spotParts(c, t, spotOf(c.def, c.at, t)!),
  acts: (c, t) => [left(c, t, asSubject(say(c.def, t.player, c.at))), isOrNot(c, !!t.not, ['can do something', 'can do nothing'])],
  shown: (c, t) => {
    // Of everybody it is which way up the piece lies; of one player, whether they see it.
    const all = isPlayers(t.player)
    const ways: [string, boolean, boolean][] = [['is face up', true, false], ['is face down', true, true], ['is shown to', false, false], ['is not shown to', false, true]]
    const now = ways.find(([, a, no]) => a === all && no === t.not)![0]
    return [left(c, t, say(c.def, t.piece, c.at)),
      pick('Is or is not', now, () => ways.map(([words, a, no]) => ({ words, ast: words, apply: intoTest(c.put, { player: a ? ref('players') : all ? HOLE : t.player, not: no }) })), ast => ast === now),
      ...(all ? [] : slot(c, want('player'), t.player, p => intoTest(c.put, { player: p }), 'For which player'))]
  },
  group: (c, t) => ['(', ...condParts(c, t, f => (c.put ?? onLine)(old => ({ t: 'group', ...f(old as typeof t) })), BRACKETS), ')'],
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
      pick('Compare', `is ${t.not ? 'not ' : ''}one of ${t.of.map(v => say(c.def, lit(v), c.at)).join(', ')}`, () => operatorsFor(entry.type, false, c.put), ast => ast === (t.not ? 'notOneOf' : 'oneOf'), { shown: 'Compare' }),
      { slot: 'values', said: '', values: entry.values ?? [], chosen: t.of, tick: v => ({ words: v, ast: lit(v), apply: intoTest(c.put, { of: t.of.includes(v) ? t.of.filter(x => x !== v) : [...t.of, v] }) }) }]
  },
  any: (c, t) => ofSet(c, t, t.not === undefined ? '…' : t.not ? 'there is no' : 'there is a'),
}

export function testParts(c: Ctx, t: Test): Part[] {
  // What is said of a space is said one way, however it is written.
  const space = t.t === 'cmp' ? spotOf(c.def, c.at, t) : null
  return space ? spotParts(c, t, space) : (TESTS[t.t] as (c: Ctx, t: Test) => Part[])(c, t)
}

/** A condition as one sentence. */
const sayCond = (def: Def, c: Cond, at: At): string => said(condParts({ def, at }, c, () => line => line!, ''))

// ── the line table ─────────────────────────────────────────────────────────

const changes = (how: 'to' | 'add' | 'subtract'): Do => ({ do: 'set', target: HOLE, how, value: HOLE })
/** What starts a line: its word, the heading it is under, and the line with its slots empty. */
const VERBS: [word: string, group: string, empty: Do][] = [
  ['Set', 'Change', changes('to')], ['Add', 'Change', changes('add')], ['Subtract', 'Change', changes('subtract')],
  ['Move', 'Move', { do: 'move', what: HOLE, to: HOLE }], ['Remove', 'Move', { do: 'remove', what: HOLE }], ['Turn face up or down', 'Move', { do: 'show', what: HOLE, to: ref('players') }], ['Shuffle', 'Move', { do: 'shuffle', place: HOLE }],
  ['Run', 'Flow', { do: 'run', ruleset: '' }], ['Raise', 'Flow', { do: 'raise', event: '' }], ['Go to stage', 'Flow', { do: 'goto', stage: '' }],
  ['End the turn', 'Flow', { do: 'pass', next: HOLE }], ['A player loses', 'Flow', { do: 'lose', player: HOLE }], ['End the game', 'Flow', { do: 'end', winners: { who: 'player', player: HOLE } }],
]
/** How each line reads: words, and the slots of `SLOTS` in braces. The row in the editor and the sentence are both this. */
const READS: Record<Exclude<Do['do'], 'set'> | 'to' | 'add' | 'subtract', string> = {
  to: '{how} {target} to {value}', add: '{how} {value} to {target}', subtract: '{how} {value} from {target}',
  move: 'Move {what} to {to}', remove: 'Remove {what}', show: 'Turn {what} {face}', shuffle: 'Shuffle {place}', run: 'Run {ruleset}', raise: 'Raise {event}',
  goto: 'Go to stage {stage}', pass: 'End the turn, next: {next}', lose: '{loser} loses', end: 'End the game, {winners}', each: 'For {each}', if: '', give: '{value}',
}
type Of<K extends Do['do']> = Extract<Do, { do: K }>
type SlotOf<K extends Do['do']> = (c: Ctx, d: Of<K>) => Part[]
const HOW_WORDS = { to: 'Set', add: 'Add', subtract: 'Subtract' } as const

/** A slot that names one thing of the game's own: a stage, a place, a ruleset or an event. */
const one = <K extends 'goto' | 'shuffle' | 'run' | 'raise'>(label: string, key: 'stage' | 'place' | 'ruleset' | 'event', all: (def: Def, at: At) => { id: Expr | string; words: string }[], news?: News[], quoted = !!news): SlotOf<K> => ({ def, at }, d) => {
  const value = (d as unknown as Record<string, unknown>)[key], now = all(def, at).find(o => same(o.id, value))?.words ?? (value && !isHole(value) ? (typeof value === 'string' ? value : say(def, value as Expr, at)) : undefined)
  return [pick(label, now === undefined ? '…' : quoted ? `“${now}”` : now, n => all(n, at).map(o => ({ words: o.words, ast: o.id, apply: intoDo({ [key]: o.id }) })), ast => same(ast, value), { filled: now !== undefined, news, shown: now })]
}
/** What a value stands for where the line itself says: the property being worked out, or a limit, which is a number. */
const given = ({ def, at }: Ctx): Entry => {
  const own = at.ref!.startsWith('limit.') ? undefined : properties(def, at.owner).find(p => p.id === at.ref!.split('.')[2])!
  return want(own?.type ?? 'number', own?.values ? { values: own.values } : {})
}
/** What changes, as what a value put in it is compared with; undefined while a Set has not chosen it. */
const changed = ({ def, at }: Ctx, d: Of<'set'>): Entry | undefined => (!isHole(d.target) ? entryFor(def, at, d.target) : d.how === 'to' ? undefined : want('number'))

const SLOTS = {
  stage: one<'goto'>('Stage', 'stage', def => def.phases.map(p => ({ id: p.id, words: stageName(def, p.id) }))),
  place: one<'shuffle'>('Place', 'place', (def, at) => places(reach(def, at)).filter(p => !spaceRoot(def, at, root(p)!)).map(p => ({ id: p.path, words: p.words }))),
  ruleset: one<'run'>('Ruleset', 'ruleset', (def, at) => namedRulesets(def).filter(r => r.ref !== at.ref).map(r => ({ id: r.ref.slice('procedures.'.length), words: r.name })), ['ruleset']),
  event: one<'raise'>('Event', 'event', def => namedEvents(def).map(e => ({ id: e.id, words: e.name })), ['event']),
  each: (c: Ctx, d: Of<'each'>) => {
    const { base, where } = filtered(d.each)
    return [pick('Each', `each ${sayOne(c.def, base, c.at)}`, n => lots(n, c.at), ast => same(ast, base), { filled: !isHole(base) }),
      ...(isHole(base) || listOf(c.def, base) || grouped(c.def, base) ? [] : filterOf(c, base, where, w => intoDo({ each: withWhere(base, w) }))),
      // The one gone through is "they" and "their" in the lines inside: said here, where it is chosen.
      ...(isPlayers(base) ? ['(they)'] : [])]
  },
  // Who goes next is always said: usually the next player, else any player that can be named.
  next: (c: Ctx, d: Of<'pass'>) => {
    const to: Put = x => intoDo({ next: x })
    const usual: Option = { words: 'the next player', ast: 'usual', apply: intoDo({ next: 'usual' }) }
    const who = (text: string): Part => pick('Who is next', text, n => [usual, ...choices(n, c.at, want('player')).filter(o => o.ast !== null).map(o => ({ ...o, apply: to(o.ast) }))],
      ast => ast === d.next || (ast !== 'usual' && same(shape(ast), shape(d.next))), { filled: !isHole(d.next) })
    return d.next === 'usual' ? [who('the next player')] : slot(c, want('player'), d.next, to, 'Who is next', { head: who })
  },
  loser: (c: Ctx, d: Of<'lose'>) => slot(c, want('player'), d.player, p => intoDo({ player: p }), 'Who loses'),
  // Only a number can be added to, so only it has the choice of verb.
  how: (c: Ctx, d: Of<'set'>) => [!changed(c, d) || changed(c, d)!.type === 'number'
    ? pick('How it changes', HOW_WORDS[d.how], () => (['to', 'add', 'subtract'] as const).map(how => ({ words: HOW_WORDS[how], ast: how, apply: intoDo({ how }) })), ast => ast === d.how) : HOW_WORDS[d.how]],
  target: (c: Ctx, d: Of<'set'>) => {
    const { at } = c, number = d.how !== 'to'
    const counted = (o: Option<Expr>) => (number && hasTeams(c.def) /* the table adds a team's numbers up */ && o.words.startsWith('a player’s ') ? { ...o, words: `${o.words.slice(0, -1)} (team total)…` } : o)
    const all = (n: Def): Option<Expr>[] => [...reach(n, at).filter(e => e.writable && (!number || e.type === 'number')).map(e => choice(e.words, e.group, e.path, e.deep)), ...ofAPlayer(n, p => p.worked === undefined && (!number || p.type === 'number')).map(counted)]
      .map(o => { const target = theirs(n, at, d.target, o.ast); return { ...o, apply: intoDo({ target, value: fits(n, at, entryFor(n, at, o.ast), d.value) ? d.value : HOLE }) } })
    return slot(c, want('number'), d.target, x => intoDo({ target: x }), 'What changes', { head: text => pick('What changes', text, all,
      ast => same(shape(ast), shape(d.target)), { filled: !isHole(d.target), news: number ? [{ kind: 'player', numberOnly: true }, { kind: 'game', numberOnly: true }] : ['player', 'game'] }) })
  },
  value: (c: Ctx, d: Of<'set' | 'give'>) => {
    const entry = d.do === 'give' ? given(c) : changed(c, d)
    return entry ? slot(c, entry, d.value, x => intoDo({ value: x }), 'Value') : [{ said: say(c.def, d.value, c.at), word: '…' }]
  },
  /** The thing, or so many from the top of it. */
  what: (c: Ctx, d: Taking) => {
    const { def, at } = c
    const last = isNode(d.what) && d.what.op === 'get' ? d.what.prop : pathOf(d.what)?.at(-1)
    const whole = isNamed(d.what) && (allPlaces(def).some(z => z.id === last) || (pathOf(d.what) !== null && !!spaceRoot(def, at, pathOf(d.what)![0]!)))
    const label = d.do === 'move' ? 'What moves' : d.do === 'show' ? 'What turns' : 'What goes'
    // A set narrowed by a filter: the set, then the filter it is put to.
    const { base, where } = filtered(d.what)
    const moved = slot(c, want('piece'), base, x => intoDo({ what: x, top: undefined }), label, { head: (text, form) => {
      const what = form ? text : typeof d.top === 'number' ? sayTop(def, d.top, text)
        : d.top !== undefined ? `${say(def, d.top, at)} from the top of ${text}` : whole ? `everything ${boardNamed(def, d.what) ? 'on' : 'in'} ${text}` : text
      return pick(label, what, n => takings(n, at).map(o => {
        const next = keep(d.what, o.ast.what), top = o.ast.top === undefined ? undefined : d.top ?? o.ast.top
        return { ...o, apply: intoDo({ what: next, top, ...(d.do === 'move' ? { to: retarget(n, at, d, next, top) } : {}) }) }
      }),
        ast => { const o = ast as typeof d; return same(shape(o.what), shape(d.what)) && (o.top !== undefined) === (d.top !== undefined) }, { filled: !isHole(d.what), shown: text })
    } })
    return [...moved, ...(where === undefined ? [] : filterOf(c, base, where, w => intoDo({ what: withWhere(base, w) }))), ...(d.top === undefined ? [] : [{ said: '', word: 'how many' }, ...unsaid(slot(c, want('number'), d.top, x => intoDo({ top: x }), 'How many'))])]
  },
  to: (c: Ctx, d: Of<'move'>) => slot(c, want('place'), d.to, x => intoDo({ to: x }), 'Where it goes', { head: text => pick('Where it goes', `${d.bottom ? 'the bottom of ' : ''}${text}`, n => goings(n, c.at, d),
    (ast, words) => same(shape(ast), shape(d.to)) && words.startsWith('the bottom of ') === !!d.bottom, { filled: !isHole(d.to), shown: say(c.def, d.to, c.at) }) }),
  face: (c: Ctx, d: Of<'show'>) => {
    const to = (v: Expr, text: string) => (isPlayers(v) ? 'face up' : litOf(v) === 'nobody' ? 'face down' : `face up for ${text} too`)
    const all = (n: Def) => [ref('players'), lit('nobody')].map(v => choice(to(v, ''), '', v)).concat(values(n, c.at, 'player').map(o => ({ ...o, words: to(o.ast, o.words) })))
    return slot(c, want('player'), d.to, x => intoDo({ to: x }), 'Which way up', { head: text => pick('Which way up', to(d.to, text), n => all(n).map(o => ({ ...o, apply: intoDo({ to: o.ast }) })),
      ast => same(shape(ast), shape(d.to)), { filled: !isHole(d.to), shown: to(d.to, say(c.def, d.to, c.at)) }) })
  },
  winners: (c: Ctx, d: Of<'end'>) => {
    const { def, at, line } = c, w = d.winners, except = w.who === 'except'
    const player = w.who === 'player' ? w.player : HOLE
    const who = (text: string, form = false): Part => pick('Who wins', text, n => winners(n, at, line),
      ast => (except ? (ast as Winners).who === 'except' : form ? same(shape((ast as { player?: Expr }).player), shape(player)) : same(ast, w)), { filled: !(w.who === 'player' && isHole(player)), news: [{ kind: 'player', numberOnly: true }] })
    if (w.who === 'except') return [who('everyone except'), ...slot(c, want('player'), w.player, p => intoDo({ winners: { who: 'except', player: p } }), 'Except whom'), 'wins']
    const parts = slot(c, want('player'), player, p => intoDo({ winners: { who: 'player', player: p } }), 'Who wins', { head: (text, form) => who(form ? text : sayWinners(def, w, at), form) })
    return parts.length > 1 ? [...parts, 'wins'] : parts
  },
}

/** The words and slots of a line, by its row of the table. */
export const doParts = (c: Ctx, d: Do): Part[] => tokens(READS[d.do === 'set' ? d.how : d.do]).flatMap(t => ('slot' in t ? (SLOTS as unknown as Record<string, (c: Ctx, d: Do) => Part[]>)[t.slot]!(c, d) : 'word' in t ? [t.word] : []))

/** What a slot nothing is chosen for asks for, by its label. */
const NEEDS: Record<string, string> = {
 'What is tested': 'what to test', 'its …': 'what to test', 'their …': 'what to test', 'There is, or the number of': '"there is a", "there is no" or "the number of"', 'Which edge': 'which edge', 'What changes': 'what to change', 'What moves': 'what moves', 'What goes': 'what to remove', 'What turns': 'what turns', 'Which way up': 'which way up', Stage: 'a stage',
  'Where it goes': 'where it goes', Place: 'a place', Where: 'a place', 'Where that is': 'a space', Property: 'a property', Which: 'which pieces or spaces', Ruleset: 'a ruleset', Event: 'an event',
  'Who wins': 'who wins', 'Who loses': 'who loses', 'Except whom': 'who is left out', 'Who is next': 'who is next', Each: 'what to go through', 'For which player': 'a player', 'Which player': 'a player', 'The other space': 'the other space', Between: 'a space', And: 'a second space',
  From: 'a space to start from', To: 'a space', 'Which piece': 'a piece', 'Which space': 'a space', 'Which way': 'a direction',
}
const NUMBERS = ['How many', 'How far', 'Distance', 'First number', 'Second number']
const OF_TYPE: Partial<Record<T, string>> = { number: 'a number', text: 'some text', player: 'a player', piece: 'a piece', place: 'a place', list: 'a word', yesno: 'yes or no' }

/** What an empty slot of this label asks for: the words its dropdown shows and its line's mark says. */
export const wants = (label: string): string => NEEDS[label] ?? (NUMBERS.includes(label) ? 'a number' : label === 'Value' ? 'a value' : label.toLowerCase())
/** What the first empty slot of these parts asks for. */
function missing(parts: Part[]): string | null {
  for (const p of parts) {
    if (typeof p === 'string' || p.hidden) continue
    if ('row' in p) { const inside = missing(p.row); if (inside) return inside; continue }
    if (!('slot' in p)) continue
    if (p.slot === 'pick' && p.shown === undefined) return p.need ?? wants(p.label)
    if (p.slot === 'value' && isHole(p.value)) return p.need ?? wants(p.label)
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
    // With a filter after it anywhere it is not known to be the same player: each is said in full.
    return after.length < 2 || after.some(x => x.startsWith(' where ')) ? all : `${before}${phrase}${after.join('that player')}`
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
