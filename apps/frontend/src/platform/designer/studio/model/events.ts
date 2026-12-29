// Events: a ruleset an object runs when something happens. Each is one engine rule (`moved`, `changed`), or a
// procedure called by one (`turn`) or by a named event. `builder.studio` says which object a ruleset sits on.
import { boardAt, isBoard, places, spaceIds, spaceName, spacesOf } from './boards'
import { isValue } from './lines'
import { askOf, bin, call, cmd, get, isNode, lambda, lit, litOf, not, path, pathOf, ref, same, type Arg, type Expr, type Stmt } from './ast'
import { addRuleset, keyOf, kindName, newId, objOf, placeName, properties, rowsOf, studioOf, unused, withStudio, type Def, type ObjRef, type Prop, type Rule, type RulesetRef } from './objects'

export type EventName = 'arrive' | 'leave' | 'moves' | 'changes' | 'turn' | 'happens' | 'start' | 'chosen' | 'end' | 'blocked' | 'stuck'

/** An event on an object, with what its ruleset is given. */
export interface EventInfo {
  name: EventName
  on: ObjRef
  /** The kind of the piece the event gives; an event of a place is only for that kind. */
  kind?: string
  zone?: string
  /** Of a move onto or off a board: only one space (`id`), or the spaces where a property has this value. */
  space?: { prop: string; value: number | string | boolean }
  prop?: Prop
  /** The named event listened for. */
  named?: string
}

export interface EventChoice { words: string; info: EventInfo }

const stmtsOf = (script: unknown): Stmt[] => (Array.isArray(script) ? (script as Stmt[]) : [])

// ── guards ────────────────────────────────────────────────────────────────

const isKind = (root: string, kind: string): Expr => bin('==', path(root, 'kind'), lit(kind))
export const toSomewhere: Expr = bin('!=', ref('to'), lit(null))
/** `every ⟨kind⟩ in ⟨place⟩`; `others` leaves out the piece the event is about. */
export const kindIn = (place: Expr, kind: string, others = false): Expr =>
  call('filter', place, lambda('x', others ? bin('&&', isKind('x', kind), bin('!=', ref('x'), ref('piece'))) : isKind('x', kind)))

/** Every ⟨kind⟩ whose space is next to this one: by any link, or (`straight`, a square board) edge to edge. */
export const besideKind = (space: Expr, kind: string, straight = false): Expr => {
  const its = call('spaceOf', ref('n'))
  const near = call('isNext', its, space)
  // By an edge: a neighbour in the same row or column. Asked this way it costs no more than any neighbour does.
  const edge = bin('||', bin('==', get(its, 'row'), get(space, 'row')), bin('==', get(its, 'col'), get(space, 'col')))
  return call('filter', call('pieces', lit(kind)), lambda('n', straight ? bin('&&', near, edge) : near))
}

/** Every player's ⟨place⟩ at once: "anyone's Hand". */
export const anyones = (zone: string): Expr => call('flatten', call('map', ref('players'), lambda('x', path('x', zone))))
export const anyonesOf = (e: unknown): string | undefined => {
  const zone = isNode(e) && e.op === 'call' && e.fn === 'flatten' ? (e as { args: { args?: { body?: { prop?: string } }[] }[] }).args[0]?.args?.[1]?.body?.prop : undefined
  return zone !== undefined && same(e as Expr, anyones(zone)) ? zone : undefined
}

/** Of a set on a board, those in the row, column or painted area that For each is on: "Stones in that column". */
export const inGroup = (set: Expr, prop: string, loop: string): Expr => call('filter', set, lambda('x', bin('==', get(call('spaceOf', ref('x')), prop), ref(loop))))

/** The kind and place a set of pieces is about: `pieces("k")`, `filter(place, x => x.kind == "k")`, or that in one row or column (`group`). */
export function setParts(set: Arg): { kind: string; place?: Expr; others?: boolean; beside?: Expr; straight?: boolean; group?: Expr } | null {
  // Several pieces the player chose are a set of their own.
  if (isNode(set) && set.op === 'ref') { const kind = askOf(set.name)?.kind; return kind ? { kind } : null }
  if (!isNode(set) || set.op !== 'call') return null
  const [a, b] = set.args as Arg[]
  if (set.fn === 'pieces') {
    const kind = a === undefined ? undefined : litOf(a)
    return typeof kind === 'string' && set.args.length === 1 ? { kind } : null
  }
  if (set.fn !== 'filter' || !a || !b || !isNode(b) || b.op !== 'lambda') return null
  const test = isNode(b.body) && b.body.op === 'binary' && b.body.operator === '&&' ? b.body.left : b.body
  const near = isNode(test) && test.op === 'call' && test.fn === 'isNext' ? test.args[1] as Expr | undefined : undefined
  const of = near !== undefined && isNode(a) && a.op === 'call' && a.fn === 'pieces' ? litOf(a.args[0] as Expr) : undefined
  if (typeof of === 'string') {
    const straight = !same(set, besideKind(near!, of))
    return !straight || same(set, besideKind(near!, of, true)) ? { kind: of, beside: near!, straight } : null
  }
  const by = isNode(test) && test.op === 'binary' && test.operator === '==' ? test : undefined
  const loop = by && pathOf(by.right as Expr)?.join('.')
  if (loop && /^each\d?$/.test(loop) && isNode(by!.left) && by!.left.op === 'get' && same(set, inGroup(a as Expr, by!.left.prop, loop))) {
    const of = setParts(a)
    return of && { ...of, group: by!.right as Expr }
  }
  if (!isValue(a)) return null
  const others = isNode(b.body) && b.body.op === 'binary' && b.body.operator === '&&'
  const body = others ? (b.body as { left: Expr }).left : b.body
  const kind = isNode(body) && body.op === 'binary' ? litOf(body.right) : undefined
  return typeof kind === 'string' && same(set, kindIn(a as Expr, kind, others)) ? { kind, place: a as Expr, ...(others ? { others } : {}) } : null
}

/** True of the place this event is on, on the side (`to` or `from`) the piece moved. */
export function here(def: Def, zone: string, side: 'to' | 'from'): Expr {
  const each = (boardAt(def, zone) ?? def.zones.find(z => z.id === zone))?.scope === 'player'
  if (isBoard(def, zone)) return each ? call('any', ref('players'), lambda('x', call('contains', spacesOf(path('x', zone)), ref(side)))) : call('contains', spacesOf(ref(zone)), ref(side))
  return each ? call('any', ref('players'), lambda('x', bin('==', path('x', zone), ref(side)))) : bin('==', ref(side), ref(zone))
}

function guardKind(e: unknown): string | undefined {
  if (!isNode(e) || e.op !== 'binary') return undefined
  if (e.operator === '&&') return guardKind(e.right)
  const k = litOf(e.right)
  return pathOf(e.left)?.join('.') === 'piece.kind' && typeof k === 'string' ? k : undefined
}

/** The space a move's guard is narrowed to: a test of `to` (or `from`) itself among its conditions. */
function guardSpace(e: unknown, side: string): EventInfo['space'] {
  if (!isNode(e) || e.op !== 'binary') return undefined
  if (e.operator === '&&') return guardSpace(e.left, side) ?? guardSpace(e.right, side)
  const [root, prop, ...more] = pathOf(e.left) ?? []
  const value = litOf(e.right)
  return e.operator === '==' && root === side && prop && !more.length && value !== undefined && value !== null ? { prop, value } : undefined
}

// ── reading ────────────────────────────────────────────────────────────────

export const namedEvents = (def: Def): { id: string; name: string; listeners: RulesetRef[] }[] =>
  (def.procedures ?? []).filter(p => studioOf(def).rulesets[`procedures.${p.id}`]?.as === 'named').map(p => ({
    id: p.id,
    name: studioOf(def).rulesets[`procedures.${p.id}`]?.name ?? p.id,
    listeners: stmtsOf(p.body).flatMap(s => (s.op === 'do' ? [`procedures.${s.fn}`] : [])),
  }))

const ruleAt = (def: Def, at: RulesetRef) => def.rules?.find(r => `rules.${r.id}` === at)

export function eventInfo(def: Def, at: RulesetRef): EventInfo | undefined {
  const entry = studioOf(def).rulesets[at]
  if (entry?.as !== 'event' || !entry.event) return undefined
  const on = objOf(entry.on)
  const info: EventInfo = { name: entry.event, on }
  const rule = ruleAt(def, at)
  if (on.on === 'place') {
    info.zone = on.id
    const kind = guardKind(rule?.if)
    if (kind) info.kind = kind
  }
  if (on.on === 'piece') info.kind = on.id
  const space = info.zone && isBoard(def, info.zone) ? guardSpace(rule?.if, info.name === 'arrive' ? 'to' : 'from') : undefined
  if (space) info.space = space
  if (info.name === 'changes' && rule?.of !== undefined) {
    const id = pathOf(rule.of)?.slice(-1)[0]
    const prop = properties(def, on).find(p => p.id === id)
    if (prop) info.prop = prop
  }
  const named = info.name === 'happens' ? namedEvents(def).find(e => e.listeners.includes(at))?.id : undefined
  if (named) info.named = named
  return info
}

export const a = (word: string) => (word.startsWith('other ') ? `an${word}` : `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`)

/** The sentence of an event, as the object it is looked at from (`viewer`) says it. */
export function eventWords(def: Def, info: EventInfo, viewer: ObjRef = info.on): string {
  const board = info.zone !== undefined && isBoard(def, info.zone)
  if (viewer.on === 'piece' && (info.name === 'arrive' || info.name === 'leave')) {
    return `this ${kindName(def, viewer.id)} ${info.name === 'arrive' ? (board ? 'arrives on' : 'arrives at') : 'leaves'} ${info.space ? spaceWords(def, info.zone!, info.space) : placeName(def, info.zone!)}`
  }
  const kind = info.kind ? kindName(def, info.kind) : 'piece'
  const piece = def.components.length > 1 && info.kind ? a(kind) : 'a piece'
  switch (info.name) {
    case 'arrive': return board ? `${piece} arrives on ${info.space ? spaceWords(def, info.zone!, info.space) : 'a space'}` : `${piece} arrives here`
    case 'leave': return board ? `${piece} leaves ${info.space ? spaceWords(def, info.zone!, info.space) : 'a space'}` : `${piece} leaves here`
    case 'moves': return `this ${kind} moves (anywhere)`
    case 'changes': return info.on.on === 'piece' ? `${info.prop?.name ?? '…'} of this ${kind} changes` : `${info.prop?.name ?? '…'} changes`
    case 'blocked': return 'the current player can do nothing'
    case 'stuck': return 'nobody can do anything'
    case 'turn': return info.on.on === 'player' ? "this player's turn starts" : 'a turn starts'
    // Where everyone acts at once, the stage is entered again for every round.
    case 'start': return def.phases.find(p => info.on.on === 'stage' && p.id === info.on.id)?.mode === 'simultaneous' ? 'each round starts' : 'this stage starts'
    case 'chosen': return 'everyone has chosen'
    case 'end': return 'this stage ends'
    case 'happens': return `when ${namedEvents(def).find(e => e.id === info.named)?.name ?? '…'} happens`
  }
}

/** "space 4 of Path", "a Path space where Colour is Red". */
function spaceWords(def: Def, zone: string, { prop, value }: NonNullable<EventInfo['space']>): string {
  const board = boardAt(def, zone)!
  if (prop === 'id') return `${spaceIds(board).includes(String(value)) ? spaceName(board, String(value)) : 'a space that is gone'} of ${placeName(def, zone)}`
  const name = properties(def, { on: 'place', id: zone }).find(p => p.id === prop)?.name ?? prop
  return `a ${placeName(def, zone)} space where ${name} is ${typeof value === 'boolean' ? (value ? 'yes' : 'no') : value}`
}

const storedOn = (def: Def, on: ObjRef): RulesetRef[] =>
  Object.entries(studioOf(def).rulesets).filter(([, e]) => e.as === 'event' && e.on === keyOf(on)).map(([at]) => at)

/** The event a place already has for this move: one event, whichever object it is asked from. */
const moveEvent = (def: Def, { name, zone, kind, space }: EventInfo): RulesetRef | undefined =>
  storedOn(def, { on: 'place', id: zone! }).find(at => {
    const has = eventInfo(def, at)!
    return has.name === name && has.kind === kind && same(has.space, space)
  })

/** The arrivals and departures of a kind of piece, which sit on the places. */
const movesOf = (def: Def, on: ObjRef): RulesetRef[] => (on.on !== 'piece' ? []
  : places(def).flatMap(z => storedOn(def, { on: 'place', id: z.id }).filter(at => eventInfo(def, at)!.kind === on.id)))

/** The events that go when this object goes. */
export const ownEvents = (def: Def, on: ObjRef): RulesetRef[] => [...storedOn(def, on), ...movesOf(def, on)]

/** The events on one object, in the order of the definition. A kind of piece also shows the arrivals and departures that are about it. */
export function eventsOf(def: Def, on: ObjRef): RulesetRef[] {
  const order = [...(def.rules ?? []).map(r => `rules.${r.id}`), ...(def.procedures ?? []).map(p => `procedures.${p.id}`)]
  return ownEvents(def, on).sort((x, y) => order.indexOf(x) - order.indexOf(y))
}

/** The events this object can have and does not have yet. */
export function eventChoices(def: Def, on: ObjRef): EventChoice[] {
  const infos: EventInfo[] = []
  const changes = (more: Partial<EventInfo> = {}) => properties(def, on).filter(p => !p.fixed && !p.worked).forEach(prop => infos.push({ name: 'changes', on, prop, ...more }))
  if (on.on === 'game') { infos.push({ name: 'turn', on }, { name: 'blocked', on }, { name: 'stuck', on }); changes() }
  if (on.on === 'player') changes()
  if (on.on === 'piece') { infos.push({ name: 'moves', on, kind: on.id }); changes({ kind: on.id }) }
  if (on.on === 'place') {
    for (const name of ['arrive', 'leave'] as const) def.components.forEach(k => infos.push({ name, on, zone: on.id, kind: k.id }))
  }
  if (on.on === 'stage') {
    const together = def.phases.find(p => p.id === on.id)?.mode === 'simultaneous'
    // A game of one stage never leaves it.
    for (const name of ['start', ...(together ? ['chosen' as const] : []), ...(def.phases.length > 1 ? ['end' as const] : [])] as const) infos.push({ name, on })
  } else namedEvents(def).forEach(e => infos.push({ name: 'happens', on, named: e.id }))
  const has = new Set(eventsOf(def, on).map(at => eventWords(def, eventInfo(def, at)!, on)))
  return infos.map(info => ({ words: eventWords(def, info), info }))
    .filter(c => (c.info.name === 'arrive' || c.info.name === 'leave' ? !moveEvent(def, c.info) : !has.has(c.words)))
}

/** "This Token arrives at…": the places it can be said of, then each board's spaces and those with some property value. `addEvent` opens the event when the place has it already. */
export function moveChoices(def: Def, kind: string, name: 'arrive' | 'leave'): (EventChoice & { group?: string })[] {
  const of = (zone: string, space?: EventInfo['space']): EventInfo => ({ name, on: { on: 'place', id: zone }, zone, kind, ...(space ? { space } : {}) })
  const all = places(def)
  return [...all.map(z => ({ words: z.name, info: of(z.id) })), ...all.filter(z => z.board).flatMap(z => {
    const board = boardAt(def, z.id)!
    const rows = rowsOf(def, z.id)
    const narrowed = properties(def, { on: 'place', id: z.id }).filter(p => !p.link && !p.worked).flatMap(p => {
      const values = p.type === 'yesno' ? [true] : p.type === 'list' ? (p.values ?? []).filter(Boolean)
        : p.type === 'number' && p.fixed ? [...new Set(rows.map(r => r[p.id] as number).filter(Boolean))] : []
      return values.map(value => ({ prop: p.id, value }))
    })
    return [...spaceIds(board).map(id => ({ words: `${spaceName(board, id)} of ${z.name}`, info: of(z.id, { prop: 'id', value: id }) })),
      ...narrowed.map(space => ({ words: spaceWords(def, z.id, space), info: of(z.id, space) }))].map(c => ({ ...c, group: `${z.name} spaces` }))
  })]
}

// ── commands ───────────────────────────────────────────────────────────────

export function addNamedEvent(def: Def, name: string): { def: Def; id: string } {
  const id = `event_${unused(name, new Set((def.procedures ?? []).map(p => p.id.replace('event_', ''))))}`
  return { def: addRuleset(def, { name, as: 'named', id }), id }
}

export function addEvent(def: Def, { info }: { info: EventInfo }): { def: Def; ref: RulesetRef } {
  const { name, on } = info
  if (name === 'arrive' || name === 'leave') {
    const has = moveEvent(def, info)
    if (has) return { def, ref: has }
  }
  const rules = def.rules ?? []
  const done = (next: Def, at: RulesetRef) => ({
    def: withStudio(next, { rulesets: { ...studioOf(next).rulesets, [at]: { on: keyOf(on), as: 'event' as const, event: name } } }),
    ref: at,
  })
  if (name === 'turn' || name === 'happens') {
    const id = newId(def, name === 'turn' ? 'turn starts' : 'when heard')
    const body = [cmd(id)]
    const procedures = [...(def.procedures ?? []).map(p => (p.id === info.named ? { ...p, body: [...stmtsOf(p.body), ...body] } : p)), { id, params: [], body: [] }]
    // The engine hands out the first turn silently, so the start of the game runs it too.
    const wiring: Rule[] = name === 'happens' ? [] : [{ id: `${id}_turn`, on: 'turn', do: body }, { id: `${id}_first`, on: 'started', do: body }]
    return done({ ...def, procedures, ...(wiring.length ? { rules: [...rules, ...wiring] } : {}) }, `procedures.${id}`)
  }
  const id = unused(`on ${name}`, new Set(rules.map(r => r.id)))
  let rule: Rule
  if (name === 'blocked' || name === 'stuck') {
    const anyone = call('any', ref('players'), lambda('x', call('canAct', ref('x'))))
    // Skipping one player is only for while somebody else can still do something.
    rule = { id, on: 'always', if: name === 'stuck' ? not(anyone) : bin('&&', bin('&&', bin('!=', ref('current'), null), not(call('canAct', ref('current')))), anyone), do: [] }
  } else if (on.on === 'stage') {
    rule = { id, on: name === 'start' ? 'entered' : name === 'chosen' ? 'resolved' : 'left', phase: on.id, do: [] }
  } else if (name === 'changes') {
    const prop = info.prop!.id
    const of = on.on === 'game' ? ref(prop) : get(ref(on.on === 'player' ? 'player' : info.kind!), prop)
    rule = { id, on: 'changed', of, do: [] }
  } else {
    const kind = isKind('piece', info.kind!)
    const side = name === 'arrive' ? 'to' : 'from'
    const narrowed = info.space ? bin('&&', bin('==', path(side, info.space.prop), lit(info.space.value)), kind) : kind
    // A removal is a move to nowhere: it leaves a place, and is not "moves (anywhere)".
    rule = { id, on: 'moved', if: name === 'moves' ? bin('&&', toSomewhere, kind) : bin('&&', here(def, info.zone!, side), narrowed), do: [] }
  }
  return done({ ...def, rules: [...rules, rule] }, `rules.${id}`)
}

/** Takes a method, ruleset or event off the game, with what made it happen. */
export function dropRuleset(def: Def, at: RulesetRef): Def {
  const called = def.procedures?.find(p => `procedures.${p.id}` === at)?.id
  const rulesets = Object.fromEntries(Object.entries(studioOf(def).rulesets).filter(([k]) => k !== at))
  const calls = (s: unknown) => called !== undefined && stmtsOf(s).some(x => x.op === 'do' && x.fn === called)
  const actions = def.actions.filter(a => `actions.${a.id}` !== at)
  const rules = def.rules?.filter(r => `rules.${r.id}` !== at && !calls(r.do))
  const procedures = def.procedures?.filter(p => `procedures.${p.id}` !== at)
    .map(p => (calls(p.body) ? { ...p, body: stmtsOf(p.body).filter(x => !(x.op === 'do' && x.fn === called)) } : p))
  return withStudio({ ...def, actions, ...(rules ? { rules } : {}), ...(procedures ? { procedures } : {}) }, { rulesets })
}
