// Events: a ruleset an object runs when something happens. Each is one engine rule (`moved`, `changed`, `check`), or a
// procedure called by one (`turn`) or by a named event. `builder.studio` says which object a ruleset sits on.
import { isBoard, places, spacesOf } from './boards'
import { isPlace } from './point'
import { askOf, bin, call, cmd, get, isNode, lambda, list, lit, litOf, path, pathOf, ref, same, type Arg, type Expr, type Stmt } from './ast'
import {
  addRuleset, keyOf, kindName, newId, objOf, placeName, properties, studioOf, unused, withStudio,
  type Def, type ObjRef, type Prop, type Rule, type RulesetRef,
} from './objects'

export type EventName = 'arrive' | 'leave' | 'moves' | 'changes' | 'before' | 'turn' | 'happens'

/** An event on an object, with what its ruleset is given. */
export interface EventInfo {
  name: EventName
  on: ObjRef
  /** The kind of the piece the event gives; an event of a place is only for that kind. */
  kind?: string
  zone?: string
  prop?: Prop
  /** The named event listened for. */
  named?: string
}

export interface EventChoice { words: string; info: EventInfo }

// ── what moves where ───────────────────────────────────────────────────────

const stmtsOf = (script: unknown): Stmt[] => (Array.isArray(script) ? (script as Stmt[]) : [])

/** Where every move in a script goes, and (through `calls`) in the procedures it runs. */
function moves(script: unknown, calls: (fn: string) => unknown): Expr[] {
  return stmtsOf(script).flatMap((st): Expr[] => {
    if (st.op === 'if') return [...moves(st.then, calls), ...moves(st.else, calls)]
    if (st.op === 'foreach') return moves(st.do, calls)
    if (st.op !== 'do') return []
    return st.fn === 'move' ? [st.args[1]!] : moves(calls(st.fn), calls)
  })
}

const last = (e: Expr): string | undefined => pathOf(e)?.slice(-1)[0]

/** The players' methods that can move a piece into the place, directly or through what they run. */
export function actionsInto(def: Def, zone: string): string[] {
  return def.actions.filter(a => {
    const seen = new Set<string>()
    const calls = (fn: string) => {
      if (seen.has(fn)) return []
      seen.add(fn)
      return def.procedures?.find(p => p.id === fn)?.body
    }
    return moves(a.effect, calls).some(to => last(to) === zone)
  }).map(a => a.id)
}

// ── guards ────────────────────────────────────────────────────────────────

const isKind = (root: string, kind: string): Expr => bin('==', path(root, 'kind'), lit(kind))
/** `every ⟨kind⟩ in ⟨place⟩`; `others` leaves out the piece the event is about. */
export const kindIn = (place: Expr, kind: string, others = false): Expr =>
  call('filter', place, lambda('x', others ? bin('&&', isKind('x', kind), bin('!=', ref('x'), ref('piece'))) : isKind('x', kind)))

/** The kind and place a set of pieces is about: `pieces("k")` or `filter(place, x => x.kind == "k")`. */
export function setParts(set: Arg): { kind: string; place?: Expr; others?: boolean } | null {
  // Several pieces the player chose are a set of their own.
  if (isNode(set) && set.op === 'ref') { const kind = askOf(set.name)?.kind; return kind ? { kind } : null }
  if (!isNode(set) || set.op !== 'call') return null
  const [a, b] = set.args as Arg[]
  if (set.fn === 'pieces') {
    const kind = a === undefined ? undefined : litOf(a)
    return typeof kind === 'string' && set.args.length === 1 ? { kind } : null
  }
  if (set.fn !== 'filter' || !a || !b || !isPlace(a) || !isNode(b) || b.op !== 'lambda') return null
  const others = isNode(b.body) && b.body.op === 'binary' && b.body.operator === '&&'
  const body = others ? (b.body as { left: Expr }).left : b.body
  const kind = isNode(body) && body.op === 'binary' ? litOf(body.right) : undefined
  return typeof kind === 'string' && same(set, kindIn(a as Expr, kind, others)) ? { kind, place: a as Expr, ...(others ? { others } : {}) } : null
}

/** True of the place this event is on, on the side (`to` or `from`) the piece moved. */
function here(def: Def, zone: string, side: 'to' | 'from'): Expr {
  if (isBoard(def, zone)) return call('contains', spacesOf(zone), ref(side))
  const each = def.zones.find(z => z.id === zone)?.scope === 'player'
  return each ? call('any', ref('players'), lambda('x', bin('==', path('x', zone), ref(side)))) : bin('==', ref(side), ref(zone))
}

function guardKind(e: unknown): string | undefined {
  if (!isNode(e) || e.op !== 'binary') return undefined
  if (e.operator === '&&') return guardKind(e.right)
  const k = litOf(e.right)
  return pathOf(e.left)?.join('.') === 'piece.kind' && typeof k === 'string' ? k : undefined
}

/** A `check` rule's condition is `⟨the methods that put a piece here⟩ && ⟨the line's condition⟩`. */
export const checkGuard = (def: Def, zone: string): Expr => call('contains', list(...actionsInto(def, zone).map(lit)), ref('action'))

export const isCheckGuard = (e: unknown): boolean =>
  isNode(e) && e.op === 'call' && e.fn === 'contains' && pathOf(e.args[1]!)?.join('.') === 'action'

export const checkPrefix = (zone: string) => `before_${zone}_`
export const zoneOfCheck = (r: Rule): string | null => (r.on === 'check' ? (/^before_([A-Za-z0-9]+)_\d+$/.exec(r.id)?.[1] ?? null) : null)
/** The ruleset a rule belongs to: the refusals of one place are one. */
export const refOfRule = (r: Rule): RulesetRef => { const zone = zoneOfCheck(r); return zone ? `check.${zone}` : `rules.${r.id}` }

/** The methods that can put a piece somewhere change with the rules, so every "before" condition follows them. */
export function syncChecks(def: Def): Def {
  if (!def.rules?.some(zoneOfCheck)) return def
  return { ...def, rules: def.rules.map(r => {
    const zone = zoneOfCheck(r)
    const c = r.if
    if (!zone || !isNode(c) || c.op !== 'binary' || !isCheckGuard(c.left)) return r
    return { ...r, if: bin('&&', checkGuard(def, zone), c.right) }
  }) }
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
    return `this ${kindName(def, viewer.id)} ${info.name === 'arrive' ? (board ? 'arrives on' : 'arrives at') : 'leaves'} ${placeName(def, info.zone!)}`
  }
  const kind = info.kind ? kindName(def, info.kind) : 'piece'
  const piece = def.components.length > 1 && info.kind ? a(kind) : 'a piece'
  switch (info.name) {
    case 'arrive': return board ? `${piece} arrives on a space` : `${piece} arrives here`
    case 'leave': return board ? `${piece} leaves a space` : `${piece} leaves here`
    // It refuses these methods altogether, so it names them.
    case 'before': return `refuse ${actionsInto(def, info.zone!).map(id => def.actions.find(x => x.id === id)!.label).join(' or ') || 'a move here'} when…`
    case 'moves': return `this ${kind} moves (anywhere)`
    case 'changes': return info.on.on === 'piece' ? `${info.prop?.name ?? '…'} of this ${kind} changes` : `${info.prop?.name ?? '…'} changes`
    case 'turn': return info.on.on === 'player' ? "this player's turn starts" : 'a turn starts'
    case 'happens': return `when ${namedEvents(def).find(e => e.id === info.named)?.name ?? '…'} happens`
  }
}

const storedOn = (def: Def, on: ObjRef): RulesetRef[] =>
  Object.entries(studioOf(def).rulesets).filter(([, e]) => e.as === 'event' && e.on === keyOf(on)).map(([at]) => at)

/** The event a place already has for this move: one event, whichever object it is asked from. */
const moveEvent = (def: Def, { name, zone, kind }: EventInfo): RulesetRef | undefined =>
  storedOn(def, { on: 'place', id: zone! }).find(at => {
    const has = eventInfo(def, at)!
    return has.name === name && has.kind === kind
  })

/** The arrivals and departures of a kind of piece, which sit on the places. */
const movesOf = (def: Def, on: ObjRef): RulesetRef[] => (on.on !== 'piece' ? []
  : places(def).flatMap(z => storedOn(def, { on: 'place', id: z.id }).filter(at => eventInfo(def, at)!.kind === on.id)))

/** The events that go when this object goes. */
export const ownEvents = (def: Def, on: ObjRef): RulesetRef[] => [...storedOn(def, on), ...movesOf(def, on)]

/** The events on one object, in the order of the definition. A kind of piece also shows the arrivals and departures that are about it. */
export function eventsOf(def: Def, on: ObjRef): RulesetRef[] {
  const order = [...(def.rules ?? []).map(refOfRule), ...(def.procedures ?? []).map(p => `procedures.${p.id}`)]
  return ownEvents(def, on).sort((x, y) => order.indexOf(x) - order.indexOf(y))
}

/** The events this object can have and does not have yet. */
export function eventChoices(def: Def, on: ObjRef): EventChoice[] {
  const infos: EventInfo[] = []
  const changes = (more: Partial<EventInfo> = {}) => properties(def, on).filter(p => !p.fixed && !p.worked).forEach(prop => infos.push({ name: 'changes', on, prop, ...more }))
  if (on.on === 'game') { infos.push({ name: 'turn', on }); changes() }
  if (on.on === 'player') { changes(); infos.push({ name: 'turn', on }) }
  if (on.on === 'piece') { infos.push({ name: 'moves', on, kind: on.id }); changes({ kind: on.id }) }
  if (on.on === 'place') {
    for (const name of ['arrive', 'leave'] as const) def.components.forEach(k => infos.push({ name, on, zone: on.id, kind: k.id }))
    // A board's spaces are refused by what a method may pick.
    if (!isBoard(def, on.id)) infos.push({ name: 'before', on, zone: on.id })
  }
  namedEvents(def).forEach(e => infos.push({ name: 'happens', on, named: e.id }))
  const has = new Set(eventsOf(def, on).map(at => eventWords(def, eventInfo(def, at)!, on)))
  return infos.map(info => ({ words: eventWords(def, info), info }))
    .filter(c => (c.info.name === 'arrive' || c.info.name === 'leave' ? !moveEvent(def, c.info) : !has.has(c.words)))
}

/** "This Token arrives at…": the places it can be said of. `addEvent` opens the event when the place has it already. */
export const moveChoices = (def: Def, kind: string, name: 'arrive' | 'leave'): EventChoice[] =>
  places(def).map(z => ({ words: z.name, info: { name, on: { on: 'place', id: z.id }, zone: z.id, kind } }))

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
  if (name === 'before') return done(def, `check.${info.zone}`)
  if (name === 'turn' || name === 'happens') {
    const id = newId(def, name === 'turn' ? 'turn starts' : 'when heard')
    const body = [cmd(id)]
    const procedures = [...(def.procedures ?? []).map(p => (p.id === info.named ? { ...p, body: [...stmtsOf(p.body), ...body] } : p)), { id, params: [], body: [] }]
    // The engine hands out the first turn silently, so the first stage being entered runs it too.
    const wiring: Rule[] = name === 'happens' ? [] : [
      { id: `${id}_turn`, on: 'turn', do: body },
      { id: `${id}_first`, on: 'entered', phase: def.phases[0]!.id, do: body },
    ]
    return done({ ...def, procedures, ...(wiring.length ? { rules: [...rules, ...wiring] } : {}) }, `procedures.${id}`)
  }
  const id = unused(`on ${name}`, new Set(rules.map(r => r.id)))
  let rule: Rule
  if (name === 'changes') {
    const prop = info.prop!.id
    const of = on.on === 'game' ? ref(prop) : get(ref(on.on === 'player' ? 'player' : info.kind!), prop)
    rule = { id, on: 'changed', of, do: [] }
  } else {
    const kind = isKind('piece', info.kind!)
    rule = { id, on: 'moved', if: name === 'moves' ? kind : bin('&&', here(def, info.zone!, name === 'arrive' ? 'to' : 'from'), kind), do: [] }
  }
  return done({ ...def, rules: [...rules, rule] }, `rules.${id}`)
}

/** Takes a method, ruleset or event off the game, with what made it happen. */
export function dropRuleset(def: Def, at: RulesetRef): Def {
  const called = def.procedures?.find(p => `procedures.${p.id}` === at)?.id
  const rulesets = Object.fromEntries(Object.entries(studioOf(def).rulesets).filter(([k]) => k !== at))
  const calls = (s: unknown) => called !== undefined && stmtsOf(s).some(x => x.op === 'do' && x.fn === called)
  const actions = def.actions.filter(a => `actions.${a.id}` !== at)
  const rules = def.rules?.filter(r => refOfRule(r) !== at && !calls(r.do))
  const procedures = def.procedures?.filter(p => `procedures.${p.id}` !== at)
    .map(p => (calls(p.body) ? { ...p, body: stmtsOf(p.body).filter(x => !(x.op === 'do' && x.fn === called)) } : p))
  return withStudio({ ...def, actions, ...(rules ? { rules } : {}), ...(procedures ? { procedures } : {}) }, { rulesets })
}
