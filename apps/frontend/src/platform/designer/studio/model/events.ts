// Events: a ruleset an object runs when something happens. Each is one engine rule (`moved`, `changed`, `check`), or a
// procedure called by one (`turn`) or by a named event. `builder.studio` says which object a ruleset sits on.
import { bin, call, cmd, get, isNode, lambda, list, lit, litOf, path, pathOf, ref, same, type Arg, type Expr, type Stmt } from './ast'
import {
  keyOf, kindName, kindOf, newId, objOf, pieceProps, studioOf, unused, vars, withStudio,
  type Def, type ObjRef, type Prop, type Rule, type RulesetRef,
} from './objects'

export type EventName = 'arrive' | 'leave' | 'moves' | 'changes' | 'before' | 'turn' | 'happens'

/** An event on an object, with what its ruleset is given. */
export interface EventInfo {
  name: EventName
  on: ObjRef
  /** The kind of the piece the event gives. */
  kind?: string
  /** Set when the event is only for that kind (a place that several kinds can be in). */
  only?: string
  zone?: string
  prop?: Prop
  /** The named event listened for. */
  named?: string
}

export interface EventChoice { words: string; info: EventInfo }

// ── what moves where ───────────────────────────────────────────────────────

interface Move { what: Expr; to: Expr; loop?: Expr }

const stmtsOf = (script: unknown): Stmt[] => (Array.isArray(script) ? (script as Stmt[]) : [])

/** Every move in a script, and (through `calls`) in the procedures it runs. */
function moves(script: unknown, calls: (fn: string) => unknown, loop?: Expr): Move[] {
  return stmtsOf(script).flatMap((st): Move[] => {
    if (st.op === 'if') return [...moves(st.then, calls, loop), ...moves(st.else, calls, loop)]
    if (st.op === 'foreach') return moves(st.do, calls, st.in)
    if (st.op !== 'do') return []
    if (st.fn !== 'move') return moves(calls(st.fn), calls, loop)
    let what: Expr = st.args[0]!
    // `take(reverse(pile), n)` comes from the pile.
    while (isNode(what) && what.op === 'call' && (what.fn === 'take' || what.fn === 'reverse')) what = what.args[0] as Expr
    return [{ what, to: st.args[1]!, loop }]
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
    return moves(a.effect, calls).some(m => last(m.to) === zone)
  }).map(a => a.id)
}

/** The kinds of piece that can be in a place: those that start there, and those a rule can move there. */
export function kindsIn(def: Def, zone: string): string[] {
  const found = new Map<string, Set<string>>()
  const at = (z: string) => found.get(z) ?? found.set(z, new Set()).get(z)!
  def.components.forEach(c => { if (c.zone) at(c.zone).add(c.id) })
  const none = () => []
  const all = [
    ...[def.setup, ...(def.procedures ?? []).map(p => p.body), ...(def.rules ?? []).map(r => r.do)].flatMap(s => moves(s, none).map(m => ({ ...m, self: null as string | null }))),
    ...def.actions.flatMap(a => moves(a.effect, none).map(m => ({ ...m, self: kindOf(def, a) }))),
  ]
  for (let changed = true; changed;) {
    changed = false
    for (const m of all) {
      const to = last(m.to)
      const root = pathOf(m.what)?.join('.')
      const from = root === 'this' ? (m.self ? [m.self] : [])
        : root === 'each' && m.loop ? [...at(last(m.loop) ?? '')]
        : [...at(last(m.what) ?? '')]
      for (const k of from) if (to && !at(to).has(k)) { at(to).add(k); changed = true }
    }
  }
  return def.components.map(c => c.id).filter(k => at(zone).has(k))
}

// ── guards ────────────────────────────────────────────────────────────────

const isKind = (root: string, kind: string): Expr => bin('==', path(root, 'kind'), lit(kind))
/** `every ⟨kind⟩ in ⟨place⟩`, for a place several kinds can be in. */
export const kindIn = (place: Expr, kind: string): Expr => call('filter', place, lambda('x', isKind('x', kind)))

/** The kind and place a set of pieces is about: `pieces("k")`, `filter(place, x => x.kind == "k")` or a place. */
export function setParts(set: Arg): { kind?: string; place?: Expr } | null {
  if (pathOf(set)) return { place: set as Expr }
  if (!isNode(set) || set.op !== 'call') return null
  const [a, b] = set.args as Arg[]
  if (set.fn === 'pieces') {
    const kind = a === undefined ? undefined : litOf(a)
    return typeof kind === 'string' && set.args.length === 1 ? { kind } : null
  }
  if (set.fn !== 'filter' || !a || !b || !pathOf(a) || !isNode(b) || b.op !== 'lambda') return null
  const body = b.body
  const kind = isNode(body) && body.op === 'binary' ? litOf(body.right) : undefined
  return typeof kind === 'string' && same(set, kindIn(a as Expr, kind)) ? { kind, place: a as Expr } : null
}

/** True of the place this event is on, on the side (`to` or `from`) the piece moved. */
function here(def: Def, zone: string, side: 'to' | 'from'): Expr {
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
    const only = guardKind(rule?.if)
    const kind = only ?? kindsIn(def, on.id)[0] ?? def.components[0]?.id
    if (only) info.only = only
    if (kind) info.kind = kind
  }
  if (on.on === 'piece') info.kind = on.id
  if (info.name === 'changes' && rule?.of !== undefined) {
    const id = pathOf(rule.of)?.slice(-1)[0]
    const prop = (on.on === 'piece' ? pieceProps(def, on.id) : vars(def, on.on === 'game' ? 'shared' : 'player')).find(p => p.id === id)
    if (prop) info.prop = prop
  }
  const named = info.name === 'happens' ? namedEvents(def).find(e => e.listeners.includes(at))?.id : undefined
  if (named) info.named = named
  return info
}

const a = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`

/** The sentence of an event, as the object it is looked at from (`viewer`) says it. */
export function eventWords(def: Def, info: EventInfo, viewer: ObjRef = info.on): string {
  if (viewer.on === 'piece' && (info.name === 'arrive' || info.name === 'leave')) {
    const place = def.zones.find(z => z.id === info.zone)
    return `this ${kindName(def, viewer.id)} ${info.name === 'arrive' ? 'arrives at' : 'leaves'} ${place?.label ?? info.zone}`
  }
  const kind = info.kind ? kindName(def, info.kind) : 'piece'
  const piece = info.only ? a(kindName(def, info.only)) : 'a piece'
  switch (info.name) {
    case 'arrive': return `${piece} arrives here`
    case 'leave': return `${piece} leaves here`
    case 'before': return 'refuse a piece here when…'
    case 'moves': return `this ${kind} moves (anywhere)`
    case 'changes': return info.on.on === 'piece' ? `${info.prop?.name ?? '…'} of this ${kind} changes` : `${info.prop?.name ?? '…'} changes`
    case 'turn': return info.on.on === 'player' ? "this player's turn starts" : 'a turn starts'
    case 'happens': return `when ${namedEvents(def).find(e => e.id === info.named)?.name ?? '…'} happens`
  }
}

/** The one kind an arrive or leave event of a place is about, if only one can be meant. */
function moveKind(def: Def, zone: string, only?: string): string | undefined {
  if (only) return only
  const can = kindsIn(def, zone)
  const all = can.length ? can : def.components.map(c => c.id)
  return all.length === 1 ? all[0] : undefined
}

const storedOn = (def: Def, on: ObjRef): RulesetRef[] =>
  Object.entries(studioOf(def).rulesets).filter(([, e]) => e.as === 'event' && e.on === keyOf(on)).map(([at]) => at)

/** The event a place already has for this move: one event, whichever object it is asked from. */
const moveEvent = (def: Def, { name, zone, only }: EventInfo): RulesetRef | undefined =>
  storedOn(def, { on: 'place', id: zone! }).find(at => {
    const has = eventInfo(def, at)!
    return has.name === name && moveKind(def, zone!, has.only) === moveKind(def, zone!, only)
  })

/** The events that go when this object goes: those on it, and for a kind of piece those only it can cause. */
export const ownEvents = (def: Def, on: ObjRef): RulesetRef[] => [
  ...storedOn(def, on),
  ...(on.on === 'piece' ? def.zones.flatMap(z => storedOn(def, { on: 'place', id: z.id }).filter(at => eventInfo(def, at)!.only === on.id)) : []),
]

/** The events on one object, in the order of the definition. A kind of piece also shows the arrivals and departures that are about it. */
export function eventsOf(def: Def, on: ObjRef): { ref: RulesetRef; name: string }[] {
  const order = [...(def.rules ?? []).map(r => { const zone = zoneOfCheck(r); return zone ? `check.${zone}` : `rules.${r.id}` }), ...(def.procedures ?? []).map(p => `procedures.${p.id}`)]
  const moved = on.on !== 'piece' ? [] : def.zones.flatMap(z => storedOn(def, { on: 'place', id: z.id }).filter(at => {
    const e = eventInfo(def, at)!
    return (e.name === 'arrive' || e.name === 'leave') && moveKind(def, z.id, e.only) === on.id
  }))
  return [...storedOn(def, on), ...moved].sort((x, y) => order.indexOf(x) - order.indexOf(y)).map(at => ({ ref: at, name: eventWords(def, eventInfo(def, at)!, on) }))
}

/** The events this object can have and does not have yet. */
export function eventChoices(def: Def, on: ObjRef): EventChoice[] {
  const infos: EventInfo[] = []
  const changes = (props: Prop[], more: Partial<EventInfo> = {}) => props.forEach(prop => infos.push({ name: 'changes', on, prop, ...more }))
  if (on.on === 'game') { infos.push({ name: 'turn', on }); changes(vars(def, 'shared')) }
  if (on.on === 'player') { changes(vars(def, 'player')); infos.push({ name: 'turn', on }) }
  if (on.on === 'piece') { infos.push({ name: 'moves', on, kind: on.id }); changes(pieceProps(def, on.id).filter(p => !p.fixed), { kind: on.id }) }
  if (on.on === 'place') {
    const can = kindsIn(def, on.id)
    const kinds = can.length ? can : def.components.map(c => c.id)
    const only = def.components.length > 1 && kinds.length > 1 ? kinds : [undefined]
    for (const name of ['arrive', 'leave'] as const)
      only.forEach(k => infos.push({ name, on, zone: on.id, ...(k ? { only: k, kind: k } : {}) }))
    infos.push({ name: 'before', on, zone: on.id })
  }
  namedEvents(def).forEach(e => infos.push({ name: 'happens', on, named: e.id }))
  const has = new Set(eventsOf(def, on).map(e => e.name))
  return infos.map(info => ({ words: eventWords(def, info), info }))
    .filter(c => (c.info.name === 'arrive' || c.info.name === 'leave' ? !moveEvent(def, c.info) : !has.has(c.words)))
}

/** "This Token arrives at…": the places it can be said of. `addEvent` opens the event when the place has it already. */
export const moveChoices = (def: Def, kind: string, name: 'arrive' | 'leave'): EventChoice[] =>
  def.zones.map(z => ({ words: z.label ?? z.id, info: { name, on: { on: 'place', id: z.id }, zone: z.id, kind, only: kind } }))

// ── commands ───────────────────────────────────────────────────────────────

export function addNamedEvent(def: Def, name: string): { def: Def; id: string } {
  const id = `event_${unused(name, new Set((def.procedures ?? []).map(p => p.id.replace('event_', ''))))}`
  const rulesets = { ...studioOf(def).rulesets, [`procedures.${id}`]: { on: 'game', as: 'named' as const, name } }
  return { def: withStudio({ ...def, procedures: [...(def.procedures ?? []), { id, params: [], body: [] }] }, { rulesets }), id }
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
    const at = name === 'moves' ? isKind('piece', info.kind!) : here(def, info.zone!, name === 'arrive' ? 'to' : 'from')
    rule = { id, on: 'moved', if: info.only ? bin('&&', at, isKind('piece', info.only)) : at, do: [] }
  }
  return done({ ...def, rules: [...rules, rule] }, `rules.${id}`)
}

/** Takes an event off its object, with what made it happen. */
export function dropEvent(def: Def, at: RulesetRef): Def {
  const [section, id] = at.split('.')
  const rulesets = Object.fromEntries(Object.entries(studioOf(def).rulesets).filter(([k]) => k !== at))
  const calls = (s: unknown) => stmtsOf(s).some(x => x.op === 'do' && x.fn === id)
  const rules = def.rules?.filter(r => (section === 'check' ? zoneOfCheck(r) !== id : section === 'rules' ? r.id !== id : !calls(r.do)))
  const procedures = section !== 'procedures' ? def.procedures
    : def.procedures?.filter(p => p.id !== id).map(p => (calls(p.body) ? { ...p, body: stmtsOf(p.body).filter(x => !(x.op === 'do' && x.fn === id)) } : p))
  return withStudio({ ...def, ...(rules ? { rules } : {}), ...(procedures ? { procedures } : {}) }, { rulesets })
}
