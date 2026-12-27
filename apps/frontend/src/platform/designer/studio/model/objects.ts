// The definition seen as objects with properties, methods and events, and the commands that change it.
// Behaviour lives only in the engine's own fields; `builder.studio` holds what the engine has no place for.
import type { ActionDef, BoardDef, ComponentSet, GameDefinition, PropValue, RuleDef, ValueDef, VarDef, ZoneLayout } from '../../../../engine/types'
import { asWords, linkLook, middleKey, targetOf, boardAt, boardNamed, boardSet, boards, isBoard, look, pickOf, placed, placeName, placeOf, places, spaceIds, grows, shapeOf, type Shape, startPlace, startsOf, toOf } from './boards'
import { plural, spaceProps } from './words'
import { askOf, type AskSort, bin, call, get, isNode, lambda, list, lit, litOf, path, pathOf, ref, same, type Arg, type Expr, type Scalar, type Stmt } from './ast'
import { HELPER_NAMES, withHelpers } from './point'
import { filtered, formOf } from './forms'
import { addEvent, addNamedEvent, dropRuleset, eventInfo, eventsOf, eventWords, namedEvents, ownEvents, setParts, type EventInfo, type EventName } from './events'
import { listOf } from './words'
import { coloursFor, picturesFor, writtenLooks, writtenSpaces, type KindLook, type SpacesLook } from './looks'
import { COMMANDS, readMethod, readScript, readWhere, readWorked, writeMethod, writeRuleset, writeWhere, writeWorked, whereOf, type Do, type Line, shareOf, shareRule } from './lines'

export type T = 'number' | 'text' | 'yesno' | 'list' | 'player' | 'piece' | 'place'
/** `min` and `max`: what a typed number is meant to be within. A row outside them is marked; nothing is changed. */
export interface Column { id: string; name: string; type: T; values?: string[]; min?: number; max?: number }
/**
 * `actions.<id>` (a method), `procedures.<id>` (a named ruleset, a named event or a listener), `rules.<id>` (an event of the
 * engine), `where.<action>` (the spaces a method may pick),
 * `where.<action>.<ask>` (which players or pieces it may be asked for), `limit.<action>.<ask>.<min|max>` (the limits of a
 * number asked for, or how many pieces),
 * `worked.<object>.<property>` (how a worked-out value is found) or `setup` (the game starts).
 */
export type RulesetRef = string
export interface Studio {
  v: 1
  /** `look`: the shape, size, back and face of a kind of piece, where its designer chose them. */
  kinds: Record<string, { name: string; columns: Column[]; look?: KindLook; /** Of a board: how its spaces show what they have. */ spaces?: SpacesLook }>
  rulesets: Record<RulesetRef, { on: string; as: 'method' | 'ruleset' | 'event' | 'named'; name?: string; event?: EventName }>
  /** The asks (`<action>.<ask>`) that offer the values of a list property, and which. */
  lists?: Record<string, { id: string; kind?: string }>
  /** The methods a stage does not allow; every other method of the game is allowed in it. */
  off?: Record<string, string[]>
  /** Rulesets with a line still to finish, as they are being written. The engine never reads them. */
  drafts?: Partial<Record<RulesetRef, Line[]>>
}
/** A rule as Studio writes it: trees only, and a `check` rule has nothing to do. */
export type Rule = Omit<RuleDef, 'do' | 'of'> & { do?: Stmt[]; of?: Expr }
/** A board as Studio writes it: a grid, with what is painted on its squares. */
export type StudioBoard = Omit<BoardDef, 'generate' | 'spaces' | 'links'> & {
  /** Absent on a board whose spaces and links are drawn by hand. */
  generate?: { kind: 'grid'; rows: number; cols: number; diagonals: true; grows?: true } | { kind: 'hex'; rows: number; cols: number; grows?: true } | { kind: 'track'; count: number; loop: true }
  spaces?: { id: string; label?: string; x?: number; y?: number; w?: number; h?: number; props?: Record<string, PropValue> }[]
  links?: MapLink[]
}
/** A link drawn between two spaces, and what it costs to go along it. */
export interface MapLink { from: string; to: string; props: { cost: number }; /** Written on the line: the cost, once links differ in it. */ label?: string }
export type Def = Omit<GameDefinition, 'builder' | 'meta' | 'rules' | 'boards'> & {
  boards?: StudioBoard[]
  rules?: Rule[]
  meta: Omit<GameDefinition['meta'], 'description'> & { description?: string }
  builder?: { studio?: Studio }
}

export type ObjRef = { on: 'game' } | { on: 'player' } | { on: 'piece'; id: string } | { on: 'place'; id: string } | { on: 'stage'; id: string }
/** A property of the game, a player, a kind of piece, a place or a board's spaces. `fixed` ones are typed in for each piece or
 *  painted on the squares, `worked` ones are worked out, and the others start somewhere and change. `own`: a player's value
 *  that only that player sees. */
export interface Prop { id: string; name: string; type: T; values?: string[]; /** A list that may hold nothing yet: the engine has '' among its values. */ empty?: boolean; /** The kind of piece a `piece` property holds. */ of?: string; fixed: boolean; start?: unknown; min?: number; max?: number; show?: boolean; worked?: Expr; own?: boolean; /** Of a board's links, not of its spaces. */ link?: boolean; /** How a shown number is drawn: a die, a track, tokens; absent for its figure. */ as?: 'die' | 'track' | 'tokens'; /** The picture drawn beside it, or as each token. */ icon?: string }
export interface Obj { ref: ObjRef; name: string; properties: Prop[]; methods: Ruleset[]; events: Ruleset[]; rulesets: Ruleset[]; worked: Ruleset[] }

export const keyOf = (r: ObjRef): string => ('id' in r ? `${r.on}:${r.id}` : r.on)
export function objOf(key: string): ObjRef {
  const [on, id = ''] = key.split(':')
  return on === 'piece' || on === 'place' || on === 'stage' ? { on, id } : { on: on === 'player' ? 'player' : 'game' }
}

export const studioOf = (def: Def): Studio => def.builder?.studio ?? { v: 1, kinds: {}, rulesets: {} }
export const kindName = (def: Def, id: string): string => studioOf(def).kinds[id]?.name ?? id
export const columns = (def: Def, kind: string): Column[] => studioOf(def).kinds[kind]?.columns ?? []

const FROM_ENGINE: Partial<Record<string, T>> = { toggle: 'yesno', choice: 'list' }
/** A property that remembers something of the game: it starts with nothing and changes in play. */
export const isRef = (type: T): boolean => type === 'player' || type === 'piece' || type === 'place'

const TO_ENGINE: Partial<Record<T, VarDef['type']>> = { yesno: 'toggle', list: 'choice' }

function propOf(v: VarDef | ValueDef): Prop {
  const type = FROM_ENGINE[v.type ?? ''] ?? ((v.type as T | undefined) ?? (typeof v.initial === 'boolean' ? 'yesno' : typeof v.initial === 'string' ? 'text' : 'number'))
  const { compute, visibility } = v as VarDef
  const { min, max, display, icon } = v as VarDef
  return { id: v.id, name: ('label' in v && v.label) || v.id, type, fixed: false, start: v.initial, ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }), show: 'show' in v && v.show === true,
    ...(v.values ? { values: v.values.map(String).filter(x => x !== ''), ...(v.values.includes('') ? { empty: true } : {}) } : {}), ...(v.kind ? { of: v.kind } : {}), ...(compute === undefined ? {} : { worked: compute as Expr }), ...(visibility === 'owner' ? { own: true } : {}), ...((v as ValueDef).on === 'link' ? { link: true } : {}),
    ...(display === 'die' || display === 'track' || display === 'tokens' ? { as: display } : {}), ...(icon ? { icon } : {}) }
}

/** The kinds of piece, the places and the boards: each has an id, and may have values of its own. */
const things = (def: Def): { id: string; vars?: ValueDef[] }[] => [...def.components, ...def.zones, ...boards(def)]
type Thing = { id: string; label?: string; vars?: ValueDef[] }
const eachThing = (def: Def, f: <X extends Thing>(all: X[]) => X[]): Def =>
  ({ ...def, components: f(def.components), zones: f(def.zones), ...(def.boards ? { boards: f(def.boards) } : {}) })
const changeThing = (def: Def, id: string, to: Partial<Thing>): Def => eachThing(def, all => all.map(x => (x.id === id ? { ...x, ...to } : x)))

/** The values of a kind of piece, a place or a board's spaces. */
const varsOn = (def: Def, id: string): ValueDef[] => things(def).find(x => x.id === id)?.vars ?? []
const withVars = (def: Def, id: string, vars: ValueDef[]): Def => changeThing(def, id, { vars })

/** The object whose columns and changing values are kept under this id. */
export const holder = (def: Def, id: string): ObjRef => ({ on: def.components.some(c => c.id === id) ? 'piece' : 'place', id })
export const isColumn = (def: Def, kind: string, id: string): boolean => columns(def, kind).some(c => c.id === id)

/**
 * The one list of an object's properties, however the engine stores them: a kind of piece and a board have typed columns (and
 * their own `vars`), the game and the players have `vars`. Reading is here and writing is in `addProperty`, `updateProperty`
 * and `remove`; nothing else knows the difference.
 */
export function properties(def: Def, of: ObjRef): Prop[] {
  if (of.on === 'stage') return []
  if (of.on === 'game' || of.on === 'player') return def.vars.filter(v => v.scope === (of.on === 'game' ? 'shared' : 'player')).map(propOf)
  return [...columns(def, of.id).map(c => ({ ...c, fixed: true })), ...varsOn(def, of.id).map(propOf)]
}

/** The kind a method belongs to, or null for a method of the game. */
export function kindOf(def: Def, action: ActionDef): string | null {
  if (action.params?.[0]?.name !== 'this') return null
  const on = studioOf(def).rulesets[`actions.${action.id}`]?.on
  return on?.startsWith('piece:') ? on.slice(6) : (def.components[0]?.id ?? null)
}

export { placeName }
export const stageName = (def: Def, id: string): string => def.phases.find(p => p.id === id)?.label || id
export const objectName = (def: Def, at: ObjRef): string =>
  at.on === 'stage' ? stageName(def, at.id) : at.on === 'piece' ? kindName(def, at.id) : at.on === 'place' ? placeName(def, at.id) : at.on === 'game' ? 'Game' : 'Player'

// ── rulesets ─────────────────────────────────────────────────────────────

export interface Ruleset {
  ref: RulesetRef
  /** The object it sits on. */
  owner: ObjRef
  trigger: 'method' | 'event' | 'ruleset' | 'worked'
  event?: EventInfo
  /** The method it is, when it is one. */
  action?: ActionDef
  /** Its name on its object (`viewer`, for an event two objects show); `title` says the object too. */
  name: string
  title: string
  lines: Line[]
  put(lines: Line[]): Def
  rename(name: string): Def
}

/**
 * One ruleset, wherever the engine keeps it: a method, a named ruleset, an event of any sort, a refusal or setup.
 * Only this function reads what a ref begins with.
 */
export function ruleset(def: Def, at: RulesetRef, viewer?: ObjRef): Ruleset {
  const [section, id = '', worked] = at.split('.')
  if (section === 'worked') return workedOut(def, at, objOf(id), worked!)
  const event = eventInfo(def, at)
  const action = section === 'actions' || section === 'where' || section === 'limit' ? def.actions.find(a => a.id === id) : undefined
  const kind = action && kindOf(def, action)
  const studio = studioOf(def)
  const owner: ObjRef = kind ? { on: 'piece', id: kind } : objOf(studio.rulesets[at]?.on ?? 'game')
  // Of a `where` or a `limit`, which of the method's asks it is.
  const param = action?.params?.find(p => p.name === (worked ?? 'target'))
  const bound = at.split('.')[3] as 'min' | 'max'
  const name = action ? (section === 'where' ? (worked ? `${action.label}: which ${param?.label}` : `${action.label} to`)
    : section === 'limit' ? `${action.label}: ${bound === 'min' ? 'lowest' : 'highest'} ${param?.label}` : action.label)
    : at === 'setup' ? 'Game starts'
      : event ? eventWords(def, event, viewer)
        : section === 'procedures' ? (studio.rulesets[at]?.name ?? id) : at
  const title = event ? `${objectName(def, event.on)} · ${eventWords(def, event)}` : kind ? `${kindName(def, kind)} · ${name}` : name

  const withAction = (to: ActionDef) => ({ ...def, actions: def.actions.map(a => (a === action ? to : a)) })
  const [read, write]: [() => Line[], (lines: Line[]) => Def] =
    at === 'setup' ? [() => readScript(def.setup), l => ({ ...def, setup: writeRuleset(l) })]
    : section === 'where' ? [() => (action ? readWhere(action, param?.name) : []),
      l => (action && param ? withAction(writeWhere(action, l, whereOf(param.from!, param.name).base, param.name)) : def)]
      : section === 'limit' ? [() => (param ? readWorked(param[bound] as Expr) : []),
        l => (action && param ? withAction(setLimit(action, param.name, bound, writeWorked(l, param[bound] as Expr))) : def)]
      : section === 'actions' ? [() => (action ? readMethod(action) : []), l => (action ? withAction(writeMethod(action, l)) : def)]
        : section === 'rules' ? [() => readScript(def.rules?.find(r => r.id === id)?.do), l => ({ ...def, rules: def.rules?.map(r => (r.id === id ? { ...r, do: writeRuleset(l) } : r)) })]
            : [() => readScript(def.procedures?.find(p => p.id === id)?.body), l => ({ ...def, procedures: def.procedures?.map(p => (p.id === id ? { ...p, body: writeRuleset(l) } : p)) })]

  return {
    ref: at, owner, name, title, action, event,
    trigger: action ? 'method' : event ? (event.name === 'happens' ? 'ruleset' : 'event') : at === 'setup' ? 'event' : 'ruleset',
    get lines() { return read() },
    put: lines => sync(write(lines)),
    rename: to => (section === 'actions'
      ? { ...def, actions: def.actions.map(a => (a === action ? { ...a, label: to } : a)) }
      : withStudio(def, { rulesets: { ...studio.rulesets, [at]: { ...studio.rulesets[at]!, name: to } } })),
  }
}

/** A limit of an ask; "exactly N" pieces keeps its two limits the same. */
function setLimit(action: ActionDef, name: string, bound: 'min' | 'max', to: Expr): ActionDef {
  return { ...action, params: action.params!.map(p => (p.name !== name ? p
    : askOf(name)?.sort === 'several' && same(p.min, p.max) ? { ...p, min: to, max: to } : { ...p, [bound]: to })) }
}

/** What a worked-out value is while nothing else is chosen. */
const nothing = (p: Prop): Expr => lit(initialFor(p.type, p.values))
/** Whether something was chosen for how it is worked out. */
export const isChosen = (p: Prop): boolean => p.worked !== undefined && !same(p.worked, nothing(p))

function workedOut(def: Def, at: RulesetRef, owner: ObjRef, id: string): Ruleset {
  const kind = 'id' in owner ? owner.id : undefined
  const prop = properties(def, owner).find(p => p.id === id)
  const name = prop?.name ?? id
  const change = (to: { name?: string; worked?: Expr }) => updateProperty(def, { id, kind, ...to })
  return {
    ref: at, owner, name, title: `${objectName(def, owner)} · ${name}`, trigger: 'worked',
    get lines() { return prop?.worked === undefined ? [] : readWorked(prop.worked) },
    put: lines => (prop ? sync(change({ worked: writeWorked(lines, nothing(prop)) })) : def),
    rename: to => change({ name: to }),
  }
}

export const workedRef = (of: ObjRef, id: string): RulesetRef => `worked.${keyOf(of)}.${id}`

/** Every object that can have worked-out values, and the values it has. */
const everyWorked = (def: Def): { of: ObjRef; prop: Prop }[] =>
  [{ on: 'game' as const }, { on: 'player' as const }, ...def.components.map(c => ({ on: 'piece' as const, id: c.id })), ...places(def).map(p => ({ on: 'place' as const, id: p.id }))]
    .flatMap(of => properties(def, of).filter(p => p.worked !== undefined).map(prop => ({ of, prop })))

export const linesOf = (def: Def, at: RulesetRef): Line[] => ruleset(def, at).lines
export const rulesetName = (def: Def, at: RulesetRef): string => ruleset(def, at).title
export const setRuleset = (def: Def, { ref: at, lines }: { ref: RulesetRef; lines: Line[] }): Def => ruleset(def, at).put(lines)

/** The rulesets the designer named: not events, not listeners. */
export const namedRulesets = (def: Def): Ruleset[] => (def.procedures ?? [])
  .filter(p => (studioOf(def).rulesets[`procedures.${p.id}`]?.as ?? 'ruleset') === 'ruleset').map(p => ruleset(def, `procedures.${p.id}`))

export function objects(def: Def): Obj[] {
  const methods = (kind: string | null) => def.actions.filter(a => kindOf(def, a) === kind).map(a => ruleset(def, `actions.${a.id}`))
  const events = (of: ObjRef) => eventsOf(def, of).map(at => ruleset(def, at, of))
  const obj = (at: ObjRef, name: string, more: Partial<Obj> = {}): Obj => {
    const own = properties(def, at)
    return { ref: at, name, properties: own, methods: [], events: events(at), rulesets: [], worked: own.filter(p => p.worked !== undefined).map(p => ruleset(def, workedRef(at, p.id))), ...more }
  }
  return [
    obj({ on: 'game' }, 'Game', {
      methods: methods(null),
      events: [ruleset(def, 'setup'), ...events({ on: 'game' })],
      rulesets: namedRulesets(def),
    }),
    obj({ on: 'player' }, 'Player'),
    ...def.components.map(c => obj({ on: 'piece', id: c.id }, kindName(def, c.id), { methods: methods(c.id) })),
    ...places(def).map(p => obj({ on: 'place', id: p.id }, p.name)),
    ...def.phases.map(p => obj({ on: 'stage', id: p.id }, stageName(def, p.id))),
  ]
}

/** Every ruleset with lines of its own. */
export const allRefs = (def: Def): RulesetRef[] => ['setup', ...everyWorked(def).map(w => workedRef(w.of, w.prop.id)), ...def.actions.map(a => `actions.${a.id}`),
  ...def.actions.filter(a => toOf(a)).map(a => `where.${a.id}`),
  ...def.actions.flatMap(a => (a.params ?? []).flatMap(p => (askOf(p.name) === null ? [] : [
    ...(p.from !== undefined && whereOf(p.from as Expr, p.name).test !== undefined ? [`where.${a.id}.${p.name}`] : []),
    ...(p.min === undefined ? [] : [`limit.${a.id}.${p.name}.min`, `limit.${a.id}.${p.name}.max`]),
  ]))),
  ...Object.entries(studioOf(def).rulesets).filter(([, e]) => e.as === 'ruleset' || e.as === 'event').map(([at]) => at)]

/** Mirrors the API's Blank template (DesignerTemplates.Blank). */
export function blank(name: string): Def {
  return {
    schemaVersion: 5,
    meta: { name, minPlayers: 2, maxPlayers: 4, teams: 'none' },
    components: [], zones: [], vars: [], functions: [], setup: '',
    phases: [{ id: 'play', label: 'Play', active: 'current', prompt: '', actions: [] }],
    actions: [], view: {},
  }
}

// ── ids ──────────────────────────────────────────────────────────────────

/** Names the engine or Studio already means something by. */
const RESERVED = [...['askNumber', 'askPlayer', 'askChoice'].flatMap(n => [n, ...[2, 3, 4, 5, 6].map(i => `${n}${i}`)]), 'var', 'if', 'else', 'foreach', 'in', 'true', 'false', 'null', 'and', 'or', 'not', 'is', 'me', 'current', 'players', 'phase',
  'order', 'option', 'this', 'each', 'each2', 'each3', 'x', 'target', 'space', 'card', 'player', 'piece', 'from', 'to', 'thing', 'old', 'new', 'previous', 'action', 'name', 'seat', 'team']
const RESERVED_COLUMNS = ['kind', 'item', 'owner', 'index', 'id']
/** A space's own names. */
const RESERVED_SPACE = [...RESERVED_COLUMNS, 'row', 'col', 'label', 'state', 'board', 'cost']

function camel(name: string): string {
  const words = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean)
  const id = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1).toLowerCase())).join('')
  return /^[a-z]/.test(id) ? id : `n${id}`
}

export function unused(name: string, taken: Set<string>): string {
  const base = camel(name)
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}${n}`
  return id
}

/** One id maker for the whole game. */
export function newId(def: Def, name: string): string {
  return unused(name, new Set([
    ...RESERVED,
    ...COMMANDS,
    ...HELPER_NAMES,
    ...[...def.vars, ...def.zones, ...boards(def), ...def.actions, ...def.components, ...(def.procedures ?? []), ...(def.functions ?? [])].map(x => x.id),
  ]))
}

// ── kept in step ─────────────────────────────────────────────────────────

/** The top piece of a place, as a list: what a method takes when there is nothing to choose between. */
const topOf = (place: Expr): Expr => call('take', call('reverse', place), 1)

/** The place a piece method works from. */
function fromPlace(e: Expr): Expr {
  if (!isNode(e) || e.op !== 'call' || (e.fn !== 'filter' && e.fn !== 'take')) return e
  const of = e.args[0] as Expr
  return isNode(of) && of.op === 'call' && of.fn === 'reverse' ? (of.args[0] as Expr) : fromPlace(of)
}

/** Takes the top piece: nothing is asked of the player. */
export const isTop = (e: unknown): boolean => {
  const is = (x: unknown, fn: string): x is { fn: string; args: unknown[] } => isNode(x as Expr) && (x as { op: string }).op === 'call' && (x as { fn: string }).fn === fn
  return is(e, 'filter') ? isTop(e.args[0]) : is(e, 'take') && is(e.args[0], 'reverse')
}

/** Nobody can see into the place, so what a method takes from it starts as the top piece. */
export const faceDownPile = (def: Def, place: string): boolean => def.zones.find(z => z.id === place)?.visibility === 'hidden'

/** A place's pieces, or only its top one. */
const fromOr = (place: Expr, top: boolean): Expr => (top ? topOf(place) : place)

/** `card.name`, or a chain by kind when there is more than one. */
function byKind(def: Def, of: (kind: string) => Expr): Expr {
  const kinds = def.components.map(c => c.id)
  return kinds.slice(0, -1).reduceRight<Expr>((rest, k) => ({ op: 'cond', if: bin('==', get(ref('card'), 'kind'), lit(k)), then: of(k), else: rest }), of(kinds[kinds.length - 1]!))
}

/** A card's face: its first text property as the title, then a line each for the others ("Cost 2", "Gain 2 points"). */
function face(def: Def, kind: string): { label: Expr; detail: Expr; mark: Expr | null } {
  const title = columns(def, kind).find(c => c.type === 'text')
  const each = def.components.find(c => c.id === kind)?.scope === 'player'
  const shown = properties(def, { on: 'piece', id: kind }).filter(c => c.id !== title?.id && !isRef(c.type) && !(c.worked !== undefined && !c.show)).map(c => asWords(c, get(ref('card'), c.id)))
  // The table draws a detail that has line breaks on the face.
  const lines = shown.reduce<Expr | null>((all, x) => (all === null ? bin('+', x, lit('\n')) : bin('+', all, bin('+', x, lit('\n')))), null)
  // A player's own piece says whose it is, so it is not told by colour alone.
  const theirs = (what: Expr): Expr => (each ? bin('+', bin('+', get(get(ref('card'), 'owner'), 'name'), lit("'s ")), what) : what)
  // Without a name of its own, a piece that comes in kinds is named by which: "Red Ticket", so two can be told apart.
  const sorts = properties(def, { on: 'piece', id: kind }).filter(p => p.fixed && p.type === 'list' && !p.empty)
  const sort = sorts.length === 1 ? sorts[0] : undefined
  const name = title ? get(ref('card'), title.id) : sort ? bin('+', get(ref('card'), sort.id), lit(` ${kindName(def, kind)}`)) : lit(kindName(def, kind))
  // A yes on the table also marks the face, however small it is drawn.
  const marks = properties(def, { on: 'piece', id: kind }).filter(p => p.type === 'yesno' && !p.fixed && p.show).map(p => asWords(p, get(ref('card'), p.id), ' '))
  return { label: theirs(name), detail: lines ?? lit(''), mark: marks.length ? marks.reduce((all, m) => bin('+', all, m)) : null }
}

/** Each stage lists the methods it allows; a method takes only its own kind (on a board, only the mover's own). */
export function sync(def0: Def): Def {
  const def = placed(def0)
  const off = studioOf(def).off ?? {}
  const phases = (def.phases.length ? def.phases : blank('').phases).map(p => ({ ...p, actions: def.actions.map(a => a.id).filter(id => !off[p.id]?.includes(id)) }))
  const owned = (kind: string) => def.components.find(c => c.id === kind)?.scope === 'player'
  // The label and the detail are the face in words (its name, and what a screen reader or the "i" tells); what is drawn is the look.
  const card = def.components.length === 0 ? undefined : {
    label: byKind(def, k => face(def, k).label),
    detail: byKind(def, k => face(def, k).detail),
    ...(def.components.some(c => face(def, c.id).mark) ? { mark: byKind(def, k => face(def, k).mark ?? lit('')) } : {}),
    // A face-down piece's back says what it is.
    ...(def.components.some(c => c.faceDown) ? { backLabel: byKind(def, k => lit(kindName(def, k))) } : {}),
    ...writtenLooks(def),
  }
  const actions = def.actions.map(a => {
    const kind = kindOf(def, a)
    let params = a.params ?? []
    let top = false
    const [param, ...rest] = params
    if (kind && param) {
      const place = fromPlace(param.from!)
      const board = !!boardNamed(def, place)
      const isKind = bin('==', get(ref('x'), 'kind'), lit(kind))
      const test = board && owned(kind) ? bin('&&', isKind, bin('==', get(ref('x'), 'owner'), ref('me'))) : isKind
      top = isTop(param.from)
      const source = fromOr(place, top)
      const from = def.components.length > 1 || board ? call('filter', source, lambda('x', test)) : source
      params = [{ ...param, label: kindName(def, kind), from }, ...rest]
    }
    // A piece the player chooses is dragged to its space; without one the method's button comes first.
    const input: ActionDef['input'] = kind && !top ? (toOf(a) ? { drag: { piece: 'this', to: 'target' } } : undefined) : toOf(a) || top ? { button: true } : undefined
    const { input: _was, ...action } = a
    // What is clicked on the table is asked before what is typed or ticked.
    const clicked = (p: (typeof params)[number]) => Number(!!p.kind && p.kind !== 'pick')
    return { ...action, ...(a.params ? { params: [...params].sort((x, y) => clicked(x) - clicked(y)) } : {}), ...(input ? { input } : {}) }
  })
  // A link a method picks is clicked on the table like a space, so it is a place there.
  const picked = new Set(def.actions.map(a => targetOf(a)).filter(t => t?.links).map(t => t!.board))
  const drawn = def.boards?.map(({ linkPlaces: _was, ...b }) => ({ ...look(b, properties(def, { on: 'place', id: b.id }), writtenSpaces(def, b.id)), ...(picked.has(b.id) ? { linkPlaces: true } : {}) }))
  const { link: _link, ...view } = def.view ?? {}
  const link = linkLook(boards(def).flatMap(b => properties(def, { on: 'place', id: b.id })), boards(def).some(b => b.links?.some(l => l.label)))
  return withHelpers({ ...def, actions, phases, view: { ...view, card, ...(link ? { link } : {}) }, ...(drawn ? { boards: drawn } : {}) })
}

export const withStudio = (def: Def, studio: Partial<Studio>): Def => ({ ...def, builder: { ...def.builder, studio: { ...studioOf(def), ...studio } } })

// ── stages ───────────────────────────────────────────────────────────────

/** Who acts in a stage: the current player in turn, everyone at once, or the one player a value names. */
/** Who acts in a stage: the player whose turn it is, anyone in any order, everyone in secret (`all`), or one player worked out. */
export type Acts = 'turn' | 'any' | 'all' | Expr

export function addStage(def: Def, { name }: { name: string }): Def {
  return sync({ ...def, phases: [...def.phases, { id: unused(name, new Set(def.phases.map(p => p.id))), label: name, active: 'current', prompt: '', actions: [] }] })
}

export function setActs(def: Def, { id, acts }: { id: string; acts: Acts }): Def {
  const next = sync({ ...def, phases: def.phases.map(p => {
    if (p.id !== id) return p
    const { mode: _was, ...phase } = p
    return acts === 'all' ? { ...phase, active: 'all', mode: 'simultaneous' as const } : { ...phase, active: (acts === 'turn' ? 'current' : acts === 'any' ? 'all' : acts) as string }
  }) })
  // Everyone at once has an outcome: its event is there to be written, and goes again if it never was.
  const on: ObjRef = { on: 'stage', id }
  const has = eventsOf(next, on).find(at => eventInfo(next, at)!.name === 'chosen')
  if (acts === 'all') return has ? next : addEvent(next, { info: { name: 'chosen', on } }).def
  return has && !linesOf(next, has).length && !studioOf(next).drafts?.[has] ? dropRuleset(next, has) : next
}

export const actsOf = (def: Def, id: string): Acts => {
  const p = def.phases.find(x => x.id === id)!
  // Stored as text, or as the tree of the same words (a game saved from outside the editor).
  const tree = p.active as { op?: string; name?: string } | undefined
  const active = tree?.op === 'ref' ? tree.name : p.active
  return p.mode === 'simultaneous' ? 'all' : active === 'current' || active === undefined ? 'turn' : active === 'all' ? 'any' : (p.active as Expr)
}

/** A method taken in turn, with nothing that ever ends a turn: the same player stays on turn. */
export function turnStays(def: Def, method: string): boolean {
  if (!def.phases.some(p => !p.endTurn && p.actions?.includes(method) && actsOf(def, p.id) === 'turn')) return false
  // What else could end it: a ruleset that is run, and what happens on anything but a turn starting.
  const after = [def.actions.find(a => a.id === method)!.effect, def.procedures, def.rules?.filter(r => r.on !== 'turn' && r.on !== 'started'), def.phases.map(p => p.rules)]
  return !/"fn":"(finishTurn|endTurnNow|goto)"|"target":\{"op":"ref","name":"current"\}/.test(JSON.stringify(after))
}

export function allow(def: Def, { stage, method, on }: { stage: string; method: string; on: boolean }): Def {
  const off = studioOf(def).off ?? {}
  const rest = (off[stage] ?? []).filter(m => m !== method)
  return sync(withStudio(def, { off: { ...off, [stage]: on ? rest : [...rest, method] } }))
}

// ── commands ─────────────────────────────────────────────────────────────

/** How many pieces a kind with nothing of its own is. */
export function setCount(def: Def, kind: string, n: number): Def {
  const rows = rowsOf(def, kind)
  const made = setRows(def, { kind, rows: Array.from({ length: n }, (_, i) => rows[i] ?? {}) })
  return n ? made : { ...made, components: made.components.map(c => (c.id === kind ? { ...c, count: 0 } : c)) }
}

export function addKind(def: Def, { name }: { name: string }): Def {
  const id = newId(def, name)
  const set: ComponentSet = { id, zone: '', props: { kind: id }, items: [] }
  return sync(withStudio({ ...def, components: [...def.components, set] }, { kinds: { ...studioOf(def).kinds, [id]: { name, columns: [] } } }))
}

export function cell(c: Pick<Column, 'type' | 'values'>, v: unknown): PropValue {
  if (c.type === 'number') return Math.trunc(Number(v)) || 0
  if (c.type === 'yesno') return v === true || /^(true|yes|1)$/i.test(String(v))
  const text = v === undefined || v === null ? '' : String(v)
  return c.type === 'list' && !c.values?.includes(text) ? (c.values?.[0] ?? '') : text
}

/** Where a row's piece starts on a board travels with the row under this key, which no column can have. */
export const AT = '@at'
/** A row's id goes with it through every edit, so what is kept for one row (a picture of its own) stays with that row. */
const ID = '@id'

/** A row's "only when" travels with it the same way. */
export const WHEN = '@when'

/** Rows as the piece table has them, or a board's squares, keyed by column id; blanks and wrong cells are filled by type. */
export function setRows(def: Def, { kind, rows }: { kind: string; rows: Record<string, unknown>[] }): Def {
  const cells = (row: Record<string, unknown>) => Object.fromEntries(columns(def, kind).map(c => [c.id, cell(c, row[c.id])]))
  let last = Math.max(0, ...rows.map(row => Number(/^r(\d+)$/.exec(String(row[ID]))?.[1] ?? 0)))
  // A piece's number or choice not filled in yet stays blank, not a value nobody chose.
  const typed = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(cells(row)).filter(([id]) => (row[id] ?? '') !== '' || !['number', 'list'].includes(columns(def, kind).find(c => c.id === id)!.type)))
  const items = rows.map(row => ({ id: (row[ID] as string | undefined) ?? `r${++last}`, props: typed(row), ...(row[AT] ? { at: row[AT] as string | string[] } : {}), ...(row[WHEN] ? { when: row[WHEN] as Expr } : {}) }))
  const painted = (b: StudioBoard): StudioBoard => {
    if (b.id !== kind) return b
    const { spaces, ...rest } = b
    const painted = columns(def, kind).length > 0
    // A drawn board keeps where each space is; a laid-out one lists its spaces only to paint them.
    if (b.generate && !painted) return rest
    return { ...rest, spaces: spaceIds(b).map((id, i) => {
      const { props: _props, ...space } = spaces?.find(s => s.id === id) ?? { id }
      return painted ? { ...space, props: cells(rows[i] ?? {}) } : space
    }) }
  }
  return sync({
    // A set that has never had rows is one piece, so when the last row goes, none is said by its count.
    ...def, components: def.components.map(c => { if (c.id !== kind) return c; const { count, ...set } = c; const n = items.length ? count || undefined : c.items?.length ? 0 : count; return { ...set, items, ...(n === undefined ? {} : { count: n }) } }),
    ...(def.boards ? { boards: def.boards.map(b => (b.id === kind ? painted(b) : b)) } : {}),
  })
}

/**
 * Where a kind's pieces begin ('' for nowhere yet). A place of each player gives every player their own set; on a board that
 * is chosen (`each`), and every piece has a square.
 */
export function startIn(def: Def, { kind, place, each }: { kind: string; place: string; each?: boolean }): Def {
  const board = isBoard(def, place)
  const next: Def = { ...def, components: def.components.map(c => {
    if (c.id !== kind) return c
    const { scope, ...set } = c
    if (board && !set.items?.length) delete set.count
    // What starts on a board each player has is that player's.
    const theirs = board ? boardAt(def, place)!.scope === 'player' || (each ?? scope === 'player') : def.zones.find(z => z.id === place)?.scope === 'player'
    const items = board && !set.items?.length ? [{ id: 'r1', props: Object.fromEntries(columns(def, kind).map(x => [x.id, cell(x, undefined)])) }] : set.items
    return { ...set, zone: board ? `${place}@0,0` : place, ...(items ? { items } : {}), ...(theirs ? { scope: 'player' as const } : {}) }
  }) }
  return board || def.boards?.length ? sync(next) : next
}

/** The kind of which one piece starts in the middle of a growing board; '' for none. */
export const middleOf = (def: Def, board: string): string => def.components.find(c => startPlace(c) !== board && c.items?.some(i => i.at === middleKey(board)))?.id ?? ''

/** One piece of this kind starts in the middle; the rest stay where the kind starts. */
export function setMiddle(def: Def, { board, kind }: { board: string; kind: string }): Def {
  const key = middleKey(board)
  return sync({ ...def, components: def.components.map((c): ComponentSet => {
    const items = c.items?.map(i => { if (i.at !== key) return i; const { at: _at, ...rest } = i; return rest })
    if (c.id !== kind) return items ? { ...c, items } : c
    const { count: _count, ...set } = c
    const [first = { id: 'r1', props: {} }, ...more] = items ?? []
    return { ...set, items: [{ ...first, at: key }, ...more] }
  }) })
}

export type Sees = 'everyone' | 'owner' | 'nobody'
const visibilityOf = (sees: Sees, each: boolean) => (sees === 'everyone' ? 'public' : sees === 'owner' && each ? 'owner' : 'hidden')

/** How a place is laid out: its pieces in one pile, row or fan, or on the spaces of a board of some shape. */
export type Made = ZoneLayout | Shape
export const isShape = (made: Made): made is Shape => made === 'square' || made === 'hex' || made === 'ring' || made === 'map'
export interface Size { rows: number; cols: number; count: number }

/**
 * A new place. Its layout, whose it is and who sees its pieces are chosen apart: a pile, a row or a board, shared or one for
 * each player. A board's spaces can then be painted, and pieces start on them.
 */
export function addPlace(def: Def, { name, each, sees, startsWith, layout = each ? 'fan' : 'pile', rows = 5, cols = 5, count = 10, grows, id = newId(def, name) }:
  { name: string; each: boolean; sees: Sees; startsWith?: string; layout?: Made; grows?: boolean; id?: string } & Partial<Size>): Def {
  const visibility = visibilityOf(sees, each)
  let next: Def
  if (isShape(layout)) {
    const generate = generated(layout, { rows, cols, count }, grows)
    const board: StudioBoard = { id, label: name, ...(each ? { scope: 'player' as const } : {}), ...(visibility === 'public' ? {} : { visibility }),
      ...(generate ? { generate } : { drawLinks: true, spaces: around(['s1', 's2', 's3']), links: [] }) }
    next = sync(withStudio({ ...def, boards: [...boards(def), board] }, { kinds: { ...studioOf(def).kinds, [id]: { name, columns: [] } } }))
  } else next = { ...def, zones: [...def.zones, { id, label: name, scope: each ? 'player' : 'shared', visibility, layout }] }
  return startsWith ? startIn(next, { kind: startsWith, place: id }) : next
}

/** A kind of piece starting in a place of each player's own, made for it: all of them shown, to everyone. */
export function startInOwn(def: Def, kind: string): Def {
  const name = `${kindName(def, kind)} supply`
  return addPlace(def, { name, each: true, sees: 'everyone', startsWith: kind })
}

const initialFor = (type: T, values?: string[]) => (type === 'number' ? 0 : type === 'yesno' ? false : type === 'text' ? '' : type === 'list' ? (values?.[0] ?? '') : null)

/**
 * A new property: of the game or each player; or of a kind of piece or a board's spaces, where it is either typed in for each
 * (a column) or one that `changes` in play.
 */
export function addProperty(def: Def, { name, type, values, of: holds, start, changes, worked, link, ...of }: ({ kind: string } | { on: 'game' | 'player' }) & { name: string; type: T; values?: string[]; of?: string; start?: number | string | boolean; changes?: boolean; worked?: boolean; /** Of a board's links: one that changes in play. */ link?: boolean }): Def {
  const value = (id: string) => ({
    id, type: TO_ENGINE[type] ?? (type as VarDef['type']), ...(values ? { values: start === '' && type === 'list' ? ['', ...values] : values } : {}), ...(holds ? { kind: holds } : {}),
    ...(worked ? { compute: lit(initialFor(type, values)) } : { initial: start ?? initialFor(type, values) }), label: name, show: true, ...(link ? { on: 'link' as const } : {}),
  })
  if ('kind' in of) {
    const entry = studioOf(def).kinds[of.kind]!
    const vars = varsOn(def, of.kind)
    const ofPlace = !def.components.some(c => c.id === of.kind)
    const id = unused(name, new Set([...(ofPlace ? RESERVED_SPACE : RESERVED_COLUMNS), ...[...(entry?.columns ?? []), ...vars].map(c => c.id)]))
    // A place with no spaces has no table of them: what it has is one value, its own.
    if (changes || worked || link || isRef(type) || !entry) return sync(withVars(def, of.kind, [...vars, value(id)]))
    const next = withStudio(def, { kinds: { ...studioOf(def).kinds, [of.kind]: { ...entry, columns: [...entry.columns, { id, name, type, ...(values ? { values } : {}) }] } } })
    return setRows(next, { kind: of.kind, rows: rowsOf(def, of.kind) })
  }
  const { id, ...v } = value(newId(def, name))
  return { ...def, vars: [...def.vars, { id, scope: of.on === 'game' ? 'shared' : 'player', ...v }] }
}


/** A method of a piece kind works on a piece in the place `from`; a method of the game is a button. */
export function addMethod(def: Def, { on, name, from }: { on: ObjRef; name: string; from?: string }): Def {
  const id = newId(def, name)
  const piece = on.on === 'piece' ? on.id : null
  if (piece && !places(def).some(z => z.id === from)) throw new Error('A method of a piece says which place the piece is in.')
  const action: ActionDef = { id, label: name, params: [], require: [], effect: [] }
  const rulesets = { ...studioOf(def).rulesets, [`actions.${id}`]: { on: 'game', as: 'method' as const } }
  const next = sync(withStudio({ ...def, actions: [...def.actions, action] }, { rulesets }))
  return piece ? (setPick(next, { method: id, pick: 'this', kind: piece, place: from! }) as { def: Def }).def : next
}

export function addRuleset(def: Def, { name, as = 'ruleset', id = newId(def, name) }: { name: string; as?: 'ruleset' | 'named'; id?: string }): Def {
  const rulesets = { ...studioOf(def).rulesets, [`procedures.${id}`]: { on: 'game', as, name } }
  return withStudio({ ...def, procedures: [...(def.procedures ?? []), { id, params: [], body: [] }] }, { rulesets })
}

export type Target =
  | Exclude<ObjRef, { on: 'game' } | { on: 'player' }>
  /** Of a kind of piece when `kind` is said, else of the game or the players. */
  | { on: 'property'; id: string; kind?: string }
  /** Something chosen before play. */
  | { on: 'option'; id: string }
  | { on: 'ruleset'; ref: RulesetRef }

/** Changes what is shown; ids, and so rules, stay as they are. */
export function rename(def: Def, { target, name }: { target: Target; name: string }): Def {
  const studio = studioOf(def)
  switch (target.on) {
    case 'option': return { ...def, options: def.options?.map(o => (o.id === target.id ? { ...o, label: name } : o)) }
    case 'piece': return sync(withStudio(def, { kinds: { ...studio.kinds, [target.id]: { ...studio.kinds[target.id]!, name } } }))
    case 'place': return changeThing(def, target.id, { label: name })
    case 'stage': return { ...def, phases: def.phases.map(p => (p.id === target.id ? { ...p, label: name } : p)) }
    case 'property': return updateProperty(def, { ...target, name })
    case 'ruleset': return ruleset(def, target.ref).rename(name)
  }
}

// ── changing what is declared ──

/** Changes what is said about a property; a key given as undefined is taken off. */
/** The four ways a piece on a grid has a side, clockwise from the top. */
export const SIDES = ['up', 'right', 'down', 'left'] as const

/**
 * Sides that turn: four properties of a kind are what is printed on its sides. This adds how far the piece has been turned
 * (0 to 3 quarter turns, changed by any rule) and, for each way, the side now facing it: a worked-out property whose lines
 * can be opened and read like any other.
 */
export function addSides(def: Def, { kind, sides }: { kind: string; sides: string[] }): Def {
  const of: ObjRef = { on: 'piece', id: kind }
  const had = columns(def, kind).filter(c => sides.includes(c.id))
  if (sides.length !== SIDES.length || new Set(sides).size !== SIDES.length || had.length !== SIDES.length || new Set(had.map(c => c.type)).size !== 1) return def
  let next = properties(def, of).some(p => p.id === 'turned') ? def : addProperty(def, { kind, name: 'Turned', type: 'number', start: 0, changes: true })
  next = updateProperty(next, { id: 'turned', kind, min: 0, max: 3, show: false })
  const turned = path('self', 'turned')
  SIDES.forEach((way, i) => {
    const before = properties(next, of).length
    next = addProperty(next, { kind, name: `Facing ${way}`, type: had[0]!.type, ...(had[0]!.values ? { values: had[0]!.values } : {}), worked: true })
    if (properties(next, of).length === before) return
    const side = (turns: number): Do => ({ do: 'give', value: path('self', sides[(i - turns + SIDES.length) % SIDES.length]!) })
    next = ruleset(next, workedRef(of, properties(next, of).at(-1)!.id)).put([
      ...[0, 1, 2].map((t): Line => ({ kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', left: turned, op: '==', right: lit(t) }] }, then: [side(t)] })),
      { kind: 'if', cond: { join: 'and', tests: [] }, then: [side(3)] },
    ])
  })
  return next
}

export function updateProperty(def: Def, { on: _on, id, kind, ...to }: { on?: 'property'; id: string; kind?: string; name?: string; type?: T; of?: string; values?: string[]; start?: number | string | boolean | null; min?: number | null; max?: number | null; show?: boolean; worked?: Expr; own?: boolean; as?: Prop['as'] | null; icon?: string | null }): Def {
  const change = <X extends object>(x: X, more: object): X => Object.fromEntries(Object.entries({ ...x, ...more }).filter(([, v]) => v !== undefined)) as X
  const { name, type, of, start, worked, own, min, max, as, icon, ...rest } = to
  // A number may be kept from … to …; no other type has limits.
  const limits = (now: { min?: number; max?: number }) => (type !== undefined && type !== 'number' ? { min: undefined, max: undefined }
    : { min: min === undefined ? now.min : min ?? undefined, max: max === undefined ? now.max : max ?? undefined })
  if (kind === undefined || !isColumn(def, kind, id)) {
    const more = { ...rest, ...(name === undefined ? {} : { label: name }), ...(type === undefined ? {} : { type: TO_ENGINE[type] ?? (type as VarDef['type']), kind: of }),
      ...(own === undefined ? {} : { visibility: own ? 'owner' : undefined }), ...(worked === undefined ? {} : { compute: worked }),
      ...(as === undefined ? {} : { display: as ?? undefined }), ...(icon === undefined ? {} : { icon: icon ?? undefined }) }
    // A worked-out value has no start: what would be its start is what it is until something is chosen.
    const starts = (v: object) => (!('start' in to) ? {} : 'compute' in v ? { compute: lit(start ?? null) } : { initial: start })
    const changed = <X extends ValueDef>(v: X): X => {
      if (v.id !== id) return v
      const kept = limits(v as { min?: number; max?: number })
      // The engine pins a number inside its limits.
      // "Nothing yet", once chosen, stays one of the engine's values.
      const none = v.type === 'choice' && (start === '' || v.values?.includes('')) ? { values: ['', ...(rest.values ?? v.values!.map(String).filter(x => x !== ''))] } : {}
      return change(v, { ...more, ...none, ...starts(v), ...kept, clamp: kept.min === undefined && kept.max === undefined ? undefined : true })
    }
    return kind === undefined ? { ...def, vars: def.vars.map(changed) } : sync(withVars(def, kind, varsOn(def, kind).map(changed)))
  }
  const entry = studioOf(def).kinds[kind]!
  const cols = entry.columns.map(c => (c.id === id ? change(c, { ...rest, ...(name === undefined ? {} : { name }), ...(type === undefined ? {} : { type }), ...limits(c) }) : c))
  return sync(withStudio(def, { kinds: { ...studioOf(def).kinds, [kind]: { ...entry, columns: cols } } }))
}

// ── uses ─────────────────────────────────────────────────────────────────

/** `root` is what the first word of a path stands for: a player (`@`), a piece of a kind (its id, `?` if not said) or neither. */
interface Seen { at: RulesetRef; path: string[]; root?: string }

type Literal = { op: 'lit'; value: unknown }
const isLiteral = (e: unknown): e is Literal => isNode(e) && e.op === 'lit'

/** Every path and command name in every ruleset, with what its first word stands for; and every text set on or compared with a path. */
function walk(def: Def, visit: (s: Seen) => void, ran: (at: RulesetRef, fn: string) => void,
  value: (s: Seen, text: Literal) => void = () => undefined, copy: (to: Seen, from: Seen) => void = () => undefined): void {
  let at: RulesetRef = 'setup'
  type Env = Record<string, string | undefined>
  const rootOf = (set: Arg): string => {
    const of = isNode(set) && set.op === 'call' ? pathOf(set.args[0]!)?.[0] : undefined
    if (boardSet(set)) return boardSet(set)!
    if (pathOf(set)?.[0] === 'players' || of === 'players') return '@'
    const parts = setParts(set)
    if (parts) return parts.kind
    // What is kept of a set, or read off it, is still of its kind.
    return isNode(set) && set.op === 'call' && (set.fn === 'filter' || set.fn === 'map') ? rootOf(set.args[0]!) : '?'
  }
  let alias: string[] | null = null
  /** What each remembering property holds: a player (`@`) or a kind of piece. */
  const held = new Map([...def.vars, ...things(def).flatMap(x => x.vars ?? [])]
    .flatMap(v => (v.type === 'player' ? [[v.id, '@'] as const] : v.type === 'piece' && v.kind ? [[v.id, v.kind] as const] : [])))
  /** The asks that offer a list property's values are read as that property. */
  let asked: Record<string, { path: string[]; root?: string }> = {}
  const seen = (p: string[], env: Env): Seen => {
    if (p.length === 1 && asked[p[0]!]) return { at, ...asked[p[0]!]! }
    const full = alias && p.length === 1 && (p[0] === 'old' || p[0] === 'new') ? alias : p
    // What comes after a remembered player or piece is theirs.
    return { at, path: full, root: full.slice(1, -1).reduce((root, step) => held.get(step) ?? root, env[full[0]!]) }
  }
  // What is read off a player, piece or space that is pointed to ("my partner's Gold") is theirs.
  const readAs = (e: Arg, env: Env): Seen | null => {
    const off = pathOf(e) ? null : formOf(e as Expr)
    if (off?.form.id !== 'prop') return null
    const target = off.args['of']!
    const prop = String(litOf(off.args['prop']!))
    const inner = seenAs(target, env)
    if (inner) return { at, path: [...inner.path, prop], root: inner.root }
    const of = formOf(target as Expr)
    const root = of?.form.gives === 'player' ? '@' : (of?.args['set'] !== undefined && setParts(filtered(of.args['set']).base)?.kind) || '?'
    return { at, path: ['*', prop], root }
  }
  function seenAs(e: Arg, env: Env): Seen | null { const p = pathOf(e); return p ? seen(p, env) : readAs(e, env) }
  const beside = (of: Arg, text: unknown, env: Env) => { const s = seenAs(of, env); if (s && isLiteral(text)) value(s, text) }
  const expr = (e: Arg | undefined, env: Env): void => {
    if (!isNode(e)) return
    const p = pathOf(e)
    if (p) return visit(seen(p, env))
    const off = readAs(e, env)
    if (off) visit(off)
    if (e.op === 'binary') {
      beside(e.left, e.right, env); beside(e.right, e.left, env)
      // `x.kind == "item"`: the rule is about that kind of piece.
      if (pathOf(e.left)?.[1] === 'kind' && isLiteral(e.right)) visit({ at, path: ['pieces', String(e.right.value)] })
    }
    if (e.op === 'call' && e.fn === 'pieces' && isLiteral(e.args[0])) visit({ at, path: ['pieces', String((e.args[0] as Literal).value)] })
    if (e.op === 'call' && e.fn === 'contains' && isNode(e.args[0]!) && (e.args[0] as Expr & { op: string }).op === 'list')
      (e.args[0] as { items: Expr[] }).items.forEach(x => beside(e.args[1]!, x, env))
    const goes = () => (e.op === 'call' && (e.fn === 'next' || e.fn === 'prev') ? '@' : rootOf((e as { args: Arg[] }).args[0]!))
    if (e.op === 'call') e.args.forEach((a: Arg) => expr(a, isNode(a) && a.op === 'lambda' ? { ...env, [a.param]: goes() } : env))
    else if (e.op === 'lambda') expr(e.body, env)
    else Object.values(e).forEach(v => (Array.isArray(v) ? v.forEach(x => expr(x as Arg, env)) : expr(v as Arg, env)))
  }
  const script = (s: unknown, env: Env): void => {
    for (const st of Array.isArray(s) ? (s as Stmt[]) : []) {
      if (st.op === 'assign') {
        const [to, from] = [seenAs(st.target, env), seenAs(st.value, env)]
        if (to && from) copy(to, from)
        beside(st.target, st.value, env); expr(st.target, env); expr(st.value, env)
      }
      else if (st.op === 'var') expr(st.value, env)
      else if (st.op === 'do') { ran(at, st.fn); st.args.forEach(a => expr(a, env)) }
      else if (st.op === 'if') { expr(st.cond, env); script(st.then, env); script(st.else, env) }
      else {
        const of = listOf(def, st.in)
        const on = of && def.components.find(c => properties(def, { on: 'piece', id: c.id }).some(p => p.id === of.id))?.id
        const holder = on ?? (of && properties(def, { on: 'player' }).some(p => p.id === of.id) ? 'actor' : undefined)
        // Read as that property of whoever has it, so its words are renamed here too.
        if (of) (st.in as { items: Expr[] }).items.forEach(x => beside((holder ? get(ref(holder), of.id) : ref(of.id)) as Expr, x, base))
        expr(st.in, env); script(st.do, { ...env, [st.var]: rootOf(st.in) })
      }
    }
  }
  // A `changed` rule's watched value is named by its kind (`item.cost`).
  const base: Env = { me: '@', actor: '@', current: '@', ...Object.fromEntries(def.components.map(c => [c.id, c.id])),
    ...Object.fromEntries(def.vars.filter(v => v.scope === 'shared' && held.has(v.id)).map(v => [v.id, held.get(v.id)])) }
  script(def.setup, base)
  for (const r of def.rules ?? []) {
    at = `rules.${r.id}`
    const info = eventInfo(def, at)
    const kind = info?.kind ?? '?'
    const board = info?.zone && isBoard(def, info.zone) ? info.zone : undefined
    const env = { ...base, player: '@', piece: kind, thing: kind, to: board, from: board }
    // In a `changed` rule, `old` and `new` are words of the value watched.
    if (r.of !== undefined) { expr(r.of, env); alias = pathOf(r.of) } else alias = null
    if (r.if !== undefined) expr(r.if, env)
    script(r.do, env)
  }
  alias = null
  for (const a of def.actions) {
    at = `actions.${a.id}`
    const env = { ...base, this: kindOf(def, a) ?? undefined, target: toOf(a) || undefined,
      ...Object.fromEntries((a.params ?? []).filter(p => askOf(p.name)?.sort === 'player').map(p => [p.name, '@'])) }
    asked = Object.fromEntries((a.params ?? []).flatMap(p => {
      const of = studioOf(def).lists?.[`${a.id}.${p.name}`]
      if (!of) return []
      const shared = of.kind === undefined && def.vars.find(v => v.id === of.id)?.scope === 'shared'
      return [[p.name, shared ? { path: [of.id] } : { path: ['*', of.id], root: of.kind ?? '@' }]]
    }))
    a.params?.forEach(p => { expr(p.from, env); expr(p.min, env); expr(p.max, env) })
    a.require?.forEach(r => expr(r.when, env))
    script(a.effect, env)
  }
  asked = {}
  for (const p of def.procedures ?? []) { at = `procedures.${p.id}`; script(p.body, base) }
  for (const { of, prop } of everyWorked(def)) {
    at = workedRef(of, prop.id)
    const holds = 'id' in of ? of.id : undefined
    const env = { ...base, player: '@', self: holds }
    // What it gives is a word of its own list, or copied from another.
    const self: Seen = { at, path: of.on === 'game' ? [prop.id] : [of.on === 'player' ? 'player' : 'self', prop.id], root: of.on === 'player' ? '@' : holds }
    const gives = (e: Expr): void => {
      const from = pathOf(e)
      if (isNode(e) && e.op === 'cond') { gives(e.then); gives(e.else) }
      else if (from) copy(self, seen(from, env))
      else if (isLiteral(e)) value(self, e)
    }
    expr(prop.worked!, env)
    gives(prop.worked!)
  }
  // "Only when", and what a stage works out for itself.
  const gated = (name: string, e: unknown) => { at = `when:${name}`; expr(e as Expr | undefined, base) }
  for (const a of def.actions) gated(a.label ?? a.id, a.when)
  for (const z of [...def.zones, ...(def.boards ?? [])]) gated(z.label ?? z.id, z.when)
  for (const c of def.components) [c, ...(c.items ?? [])].forEach(x => gated(`${kindName(def, c.id)} pieces`, x.when))
  for (const r of def.rules ?? []) if (r.when !== undefined) { at = `rules.${r.id}`; expr(r.when, base) }
  for (const p of def.procedures ?? []) if (p.when !== undefined) { at = `procedures.${p.id}`; expr(p.when, base) }
  for (const v of def.vars) gated(v.label ?? v.id, v.when)
  for (const p of def.phases) {
    const name = stageName(def, p.id)
    gated(`${name}: who acts`, p.active)
    ;[p.when, p.timeLimit, p.resolveOrder].forEach(e => gated(name, e))
    for (const r of p.rules ?? []) { gated(name, r.when); expr(r.if, base); script(r.do, base) }
  }
}

/** A ruleset's name, or the name of whatever else holds an expression. */
const holderName = (def: Def, at: RulesetRef): string => (at.startsWith('when:') ? at.slice(5) : rulesetName(def, at))

/** Whether a path in a ruleset means this thing. */
function refersTo(def: Def, target: Target, { at, path, root }: Seen): boolean {
  const own = () => {
    const a = def.actions.find(x => `actions.${x.id}` === at)
    return a ? kindOf(def, a) : null
  }
  const [first, ...rest] = path
  if (target.on === 'option') return first === 'option' && rest[0] === target.id
  const prop = rest[rest.length - 1]
  // A value of a place is named after the place (`pile.top`, `me.hand.top`), or is its own `self.top`.
  if (target.on === 'property' && target.kind !== undefined && def.zones.some(z => z.id === target.kind))
    return prop === target.id && (path[path.length - 2] === target.kind || (first === 'self' && root === target.kind))
  if (target.on === 'piece' || (target.on === 'property' && target.kind !== undefined)) {
    const kind = target.on === 'piece' ? target.id : target.kind!
    if (target.on === 'piece' && own() === kind) return false // its methods go with it
    const cols = target.on === 'piece' ? properties(def, { on: 'piece', id: target.id }).map(c => c.id) : [target.id]
    if (target.on === 'piece' && first === 'pieces') return rest[0] === kind
    return (root === kind || root === '?') && !!prop && cols.includes(prop)
  }
  if (target.on === 'place') return first === target.id || (root === '@' && rest.includes(target.id))
  if (target.on !== 'property') return false
  return def.vars.find(v => v.id === target.id)?.scope === 'shared' ? path.length === 1 && first === target.id : root === '@' && prop === target.id
}

/** The rulesets that use a thing, by name; for a place also the pieces that start in it. */
export function uses(def: Def, target: Target): string[] {
  // A stage is used by the lines that go to it.
  if (target.on === 'stage') return allRefs(def).filter(at => JSON.stringify(linesOf(def, at)).includes(`"do":"goto","stage":"${target.id}"`)).map(at => rulesetName(def, at))
  const found = new Set<RulesetRef>()
  const event = target.on === 'ruleset' ? namedEvents(def).find(e => `procedures.${e.id}` === target.ref) : undefined
  walk(def, seen => { if (refersTo(def, target, seen)) found.add(seen.at) },
    (at, fn) => {
      // What makes an event happen is not a use of its ruleset.
      const wiring = def.rules?.some(r => `rules.${r.id}` === at && !studioOf(def).rulesets[at]) || studioOf(def).rulesets[at]?.as === 'named'
      if (!wiring && target.on === 'ruleset' && target.ref === `procedures.${fn}`) found.add(at)
    })
  event?.listeners.forEach(at => found.add(at))
  if (target.on === 'property') for (const [key, of] of Object.entries(studioOf(def).lists ?? {})) if (of.id === target.id && of.kind === target.kind) found.add(`actions.${key.split('.')[0]}`)
  // A worked-out value's own working is not a use of it, nor are the values that go with their object.
  for (const at of found) {
    const [section, of = '', id] = at.split('.')
    if (section === 'worked' && ((target.on === 'property' && id === target.id && (target.kind ?? '') === (of.split(':')[1] ?? '')) || ((target.on === 'piece' || target.on === 'place') && of === keyOf(target)))) found.delete(at)
  }
  const starts = target.on === 'place' ? def.components.filter(c => startPlace(c) === target.id).map(c => `${kindName(def, c.id)} starts here`)
    : target.on === 'piece' ? [...def.vars, ...things(def).flatMap(x => x.vars ?? [])].filter(v => v.kind === target.id).map(v => `${v.label ?? v.id} remembers one`) : []
  return [...new Set([...found].map(at => holderName(def, at))), ...starts]
}

// ── changing things after they are made ──────────────────────────────────

export type PropRef = Extract<Target, { on: 'property' }>
/** What has a list of words: a property, or a setting chosen before play. */
export type Listed = PropRef | Extract<Target, { on: 'option' }>

/** The property itself. */
const propAt = (def: Def, { id, kind }: PropRef): Prop | undefined =>
  (kind === undefined ? def.vars.map(propOf) : properties(def, holder(def, kind))).find(p => p.id === id)

export const valuesOf = (def: Def, target: Listed): string[] => (target.on === 'option'
  ? def.options?.find(o => o.id === target.id)?.choices?.map(c => c.value) ?? [] : propAt(def, target)?.values ?? [])

/**
 * What each word of a property is drawn as, written down as it is now before the word changes its name (`to`) or goes: a colour
 * or a picture the editor was choosing by the word or by its place in the list would otherwise move to another.
 */
function keptLooks(def: Def, target: Listed, word: string, to?: string): Def {
  if (target.on === 'option' || target.kind === undefined) return def
  const kind = target.kind
  const notes = studioOf(def).kinds[kind]
  const prop = properties(def, holder(def, kind)).find(p => p.id === target.id)
  if (!notes || !prop) return def
  const moved = <X,>(pairs: [Scalar, X | undefined][]) => Object.fromEntries(pairs.filter(([v, x]) => x !== undefined && (String(v) !== word || to !== undefined))
    .map(([v, x]) => [String(v) === word ? to! : String(v), x!])) as Record<string, X>
  const shows = notes.look?.shows?.map(e => (e.of !== prop.id ? e
    : e.as === 'color' ? { ...e, colours: moved(coloursFor(def, kind, prop, e)) }
      : e.as === 'image' ? { ...e, pictures: moved(picturesFor(def, kind, prop, e)) } : e))
  const picture = notes.spaces?.picture?.of === prop.id ? { ...notes.spaces.picture, pictures: moved(picturesFor(def, kind, prop, notes.spaces.picture)) } : undefined
  return withStudio(def, { kinds: { ...studioOf(def).kinds, [kind]: {
    ...notes,
    ...(shows ? { look: { ...notes.look, shows } } : {}),
    ...(picture ? { spaces: { ...notes.spaces, picture } } : {}),
  } } })
}

function withValues(def: Def, target: Listed, values: string[], old?: string, next?: string): Def {
  const swap = (v: unknown) => (old !== undefined && v === old ? next! : v)
  if (target.on === 'option') return { ...def, options: def.options?.map(o => (o.id !== target.id ? o
    : { ...o, choices: values.map(v => ({ value: v, label: v })), default: values.includes(String(swap(o.default))) ? String(swap(o.default)) : values[0]! })) }
  const { kind, id } = target
  // A worked-out value has no start: saying one would take the place of how it is worked out.
  if (kind === undefined || !isColumn(def, kind, id)) {
    const prop = propAt(def, target)!
    return relist(updateProperty(def, { ...target, values, ...(prop.worked === undefined ? { start: swap(prop.start) as string } : {}) }))
  }
  return relist(setRows(updateProperty(def, { ...target, values }), { kind, rows: rowsOf(def, kind).map(r => ({ ...r, [id]: swap(r[id]) })) }))
}

/** Rules that copy one list into another: the second must keep every word of the first. */
function copies(def: Def): { at: RulesetRef; from: Listed; to: Listed }[] {
  const lists: Listed[] = [
    ...(def.options ?? []).filter(o => o.kind === 'choice').map(o => ({ on: 'option' as const, id: o.id })),
    ...things(def).flatMap(c => properties(def, holder(def, c.id)).filter(x => x.type === 'list').map(x => ({ on: 'property' as const, kind: c.id, id: x.id }))),
    ...def.vars.filter(v => propOf(v).type === 'list').map(v => ({ on: 'property' as const, id: v.id })),
  ]
  const found: ReturnType<typeof copies> = []
  walk(def, () => undefined, () => undefined, undefined, (to, from) => {
    const [a, b] = [from, to].map(seen => lists.find(t => refersTo(def, t, seen)))
    if (a && b) found.push({ at: to.at, from: a, to: b })
  })
  return found
}

/** A new word also goes on every list this one is copied into. */
export function addValue(def: Def, { target, value }: { target: Listed; value: string }): Def {
  const values = valuesOf(def, target)
  if (!value || values.includes(value)) return def
  return copies(def).filter(c => same(c.from, target)).reduce((d, c) => addValue(d, { target: c.to, value }), withValues(def, target, [...values, value]))
}

/** The new word takes the old one's place in the list, in every cell and starting value, and in every rule; lists copied
 *  from or into this one change with it. */
export function renameValue(def: Def, { target, from, to }: { target: Listed; from: string; to: string }): Def {
  const linked = [target]
  const all = copies(def)
  for (const t of linked) for (const c of all) for (const [a, b] of [[c.from, c.to], [c.to, c.from]])
    if (same(a, t) && !linked.some(x => same(x, b))) linked.push(b!)
  const holding = linked.filter(t => valuesOf(def, t).includes(from))
  if (!to || holding.some(t => valuesOf(def, t).includes(to))) return def
  return holding.reduce((d, t) => {
    const next = structuredClone(keptLooks(d, t, from, to))
    walk(next, () => undefined, () => undefined, (seen, text) => { if (text.value === from && refersTo(next, t, seen)) text.value = to })
    return withValues(next, t, valuesOf(d, t).map(v => (v === from ? to : v)), from, to)
  }, def)
}

export function removeValue(def: Def, { target, value }: { target: Listed; value: string }): { def: Def } | { uses: string[] } {
  const found = new Set<string>()
  walk(def, () => undefined, () => undefined, (seen, text) => { if (text.value === value && refersTo(def, target, seen)) found.add(holderName(def, seen.at)) })
  for (const c of copies(def)) if (same(c.to, target) && valuesOf(def, c.from).includes(value)) found.add(holderName(def, c.at))
  if (target.on === 'option') { /* the usual choice falls back to the first */ } else if (target.kind !== undefined && isColumn(def, target.kind, target.id)) {
    const n = rowsOf(def, target.kind).filter(r => r[target.id] === value).length
    if (n) found.add(rowCount(def, target.kind, n))
  } else if (propAt(def, target)?.start === value) found.add('Starts at')
  return found.size ? { uses: [...found] } : { def: withValues(keptLooks(def, target, value), target, valuesOf(def, target).filter(v => v !== value)) }
}

const rowCount = (def: Def, kind: string, n: number) => (isBoard(def, kind) ? `${n} ${placeName(def, kind)} ${n === 1 ? 'space' : 'spaces'}` : `${n} ${kindName(def, kind)} ${n === 1 ? 'row' : 'rows'}`)

/** Whether making this a list would have no words to start from, so they are asked for. */
export const needsValues = (def: Def, { kind, id }: PropRef): boolean =>
  kind === undefined || !isColumn(def, kind, id) || rowsOf(def, kind).every(r => ['', '0', 'false', 'undefined'].includes(String(r[id])))

/** A property's type changes only while no rule uses it and no typed cell would be lost. */
export function setType(def: Def, { target, type, of, values: given }: { target: PropRef; type: T; of?: string; values?: string[] }): { def: Def } | { uses: string[] } {
  const used = uses(def, target)
  if (used.length) return { uses: used }
  const { kind, id } = target
  const column = kind !== undefined && isColumn(def, kind, id)
  const rows = column ? rowsOf(def, kind) : []
  const cells = [...new Set(rows.map(r => String(r[id] ?? '')).filter(Boolean))]
  const values = type === 'list' ? (given ?? (cells.length ? cells : ['Value 1'])) : undefined
  if (!column) return { def: updateProperty(def, { ...target, type, of, values, start: initialFor(type, values) }) }
  const next = { ...columns(def, kind).find(c => c.id === id)!, type, values }
  const lost = rows.filter(r => ![undefined, '', 0, false].includes(r[id] as never) && String(cell(next, r[id])) !== String(r[id])).length
  if (lost) return { uses: [rowCount(def, kind, lost)] }
  return { def: setRows(updateProperty(def, { ...target, type, values }), { kind, rows }) }
}

/** One or one for each player, and who sees it. Rules name the two sorts differently, so a used place cannot change sort. */
export const seesOf = (z: { visibility?: string; scope?: string }): Sees => (!z.visibility || z.visibility === 'public' ? 'everyone' : z.visibility === 'owner' ? 'owner' : 'nobody')

export function setPlace(def: Def, { id, each, sees, layout, grows: growing }: { id: string; each?: boolean; sees?: Sees; layout?: Made; grows?: boolean }): { def: Def } | { uses: string[] } {
  const board = boardAt(def, id)
  const z = board ?? def.zones.find(x => x.id === id)!
  const wasEach = z.scope === 'player'
  const isEach = each ?? wasEach
  const starting = def.components.filter(c => startPlace(c) === id)
  // Its spaces are another matter when it gets or loses them, or they are laid out another way.
  const reshaped = layout !== undefined && (board ? layout !== shapeOf(board) : isShape(layout))
  if (isEach !== wasEach || reshaped) {
    const used = uses({ ...def, components: def.components.map(c => (startPlace(c) === id ? { ...c, zone: '' } : c)) }, { on: 'place', id })
    if (used.length) return { uses: used }
  }
  // Who sees it stays as it is while it still fits.
  const seen: Sees = sees ?? (seesOf(z) === 'owner' && !isEach ? 'everyone' : seesOf(z))
  const visibility = visibilityOf(seen, isEach)
  let next: Def
  if (reshaped) {
    // The same place, made again: its id and name stay, its spaces and their values are new.
    const name = z.label ?? z.id
    const without: Def = { ...def, zones: def.zones.filter(x => x.id !== id), boards: boards(def).filter(b => b.id !== id),
      components: def.components.map(c => (startPlace(c) === id ? { ...c, zone: '', items: c.items?.map(({ at: _at, ...it }) => it) } : c)) }
    const placed = addPlace(unshown(without, id), { name, each: isEach, sees: seen, layout, id })
    // What the place itself had stays; on a board it becomes something each space has.
    const own = board ? undefined : varsOn(def, id)
    const made = own?.length ? withVars(placed, id, own) : placed
    next = board && !isShape(layout) ? withStudio(made, { kinds: Object.fromEntries(Object.entries(studioOf(made).kinds).filter(([k]) => k !== id)) }) : made
    if (growing) return setPlace(next, { id, grows: true })
  } else {
    next = board
      ? { ...def, boards: boards(def).map(b => {
        if (b.id !== id) return b
        const { scope: _scope, visibility: _visibility, ...rest } = b
        return { ...rest, ...(isEach ? { scope: 'player' as const } : {}), ...(visibility === 'public' ? {} : { visibility }) }
      }) }
      : { ...def, zones: def.zones.map(x => (x.id === id ? { ...x, scope: isEach ? 'player' : 'shared', visibility, layout: (layout as ZoneLayout | undefined) ?? (x as { layout?: ZoneLayout }).layout } : x)) }
    // A growing grid starts as one square; a fixed one starts five by five.
    const now = next.boards?.find(b => b.id === id)
    if (growing !== undefined && now && growing !== grows(now)) {
      const size = growing ? 1 : 5
      next = reshape(next, { ...now, generate: generated(shapeOf(now), { rows: size, cols: size, count: 0 }, growing) }).def
    }
  }
  return { def: sync(starting.reduce((d, c) => startIn(d, { kind: c.id, place: id }), next)) }
}

/** A thing made from inside a dropdown: the new definition and the new thing's id. */
export type NewThing = 'ruleset' | 'event' | 'player' | 'game'
export function create(def: Def, kind: NewThing, name: string, option: string): { def: Def; id: string } {
  if (kind === 'ruleset') { const next = addRuleset(def, { name }); return { def: next, id: next.procedures!.at(-1)!.id } }
  if (kind === 'event') return addNamedEvent(def, name)
  const next = addProperty(def, { on: kind, name, type: (option || 'number') as T })
  return { def: next, id: next.vars.at(-1)!.id }
}

/** Takes out the look of a place that is gone and the table's widgets for a thing that is, which would name nothing. */
function unshown(def: Def, id: string): Def {
  const without = <X,>(of: Record<string, X> | undefined) => of && Object.fromEntries(Object.entries(of).filter(([k]) => k !== id))
  const style = def.style && { ...def.style, ...(def.style.boards ? { boards: without(def.style.boards)! } : {}), ...(def.style.zones ? { zones: without(def.style.zones)! } : {}) }
  const table = def.table?.widgets && { ...def.table, widgets: def.table.widgets.filter(w => w.of !== id) }
  return { ...def, ...(style ? { style } : {}), ...(table ? { table } : {}) }
}

/** Removes the thing, or says what uses it and leaves the game as it was. An object's own events go with it. */
export function remove(def: Def, { target }: { target: Target }): { def: Def } | { uses: string[] } {
  if (target.on === 'ruleset' && eventInfo(def, target.ref)) return { def: sync(dropRuleset(def, target.ref)) }
  if (target.on === 'stage' && def.phases.length === 1) return { uses: ['A game has at least one stage'] }
  const own = target.on === 'piece' || target.on === 'place' || target.on === 'stage' ? ownEvents(def, target) : []
  const rest = own.reduce(dropRuleset, def)
  const used = uses(rest, target)
  if (used.length) return { uses: used }
  const studio = studioOf(rest)
  const without = <X>(o: Record<string, X>, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)))
  const not = <X extends { id: string }>(all: X[], id: string) => all.filter(x => x.id !== id)
  switch (target.on) {
    case 'piece': {
      const gone = rest.actions.filter(a => kindOf(rest, a) === target.id).map(a => a.id)
      const next = { ...rest, components: not(rest.components, target.id), actions: rest.actions.filter(a => !gone.includes(a.id)) }
      return { def: sync(withStudio(next, { kinds: without(studio.kinds, [target.id]), rulesets: without(studio.rulesets, gone.map(id => `actions.${id}`)) })) }
    }
    case 'place': {
      // A board's way forward goes with it.
      const next = { ...unshown(eachThing(rest, all => not(all, target.id)), target.id), functions: rest.functions?.filter(f => f.id !== `ahead_${target.id}`) }
      return { def: sync(withStudio(next, { kinds: without(studio.kinds, [target.id]) })) }
    }
    case 'stage': return { def: sync({ ...rest, phases: not(rest.phases, target.id) }) }
    case 'option': return { def: { ...rest, options: not(rest.options ?? [], target.id) } }
    case 'property': {
      if (target.kind === undefined) return { def: unshown({ ...rest, vars: not(rest.vars, target.id) }, target.id) }
      if (!isColumn(rest, target.kind, target.id)) return { def: sync(withVars(rest, target.kind, not(varsOn(rest, target.kind), target.id))) }
      const kind = studio.kinds[target.kind]!
      const next = withStudio(rest, { kinds: { ...studio.kinds, [target.kind]: { ...kind, columns: not(kind.columns, target.id) } } })
      return { def: setRows(next, { kind: target.kind, rows: rowsOf(rest, target.kind) }) }
    }
    case 'ruleset': return { def: sync(dropRuleset(rest, target.ref)) }
  }
}


/** How many may play. A player's own pieces get a start square for each.
 *  Partners sit opposite each other, so they need exactly four: with more, "my partner" would not be a pair. */
export const setPlayers = (def: Def, { min, max }: { min: number; max: number }): Def => {
  const pairs = def.meta.teams === 'seatParity'
  return sync({ ...def, meta: { ...def.meta, minPlayers: pairs ? 4 : Math.max(1, min), maxPlayers: pairs ? 4 : Math.max(1, max) } })
}

/** Partners: the players sitting opposite each other are a team (every other seat). */
export const hasTeams = (def: Def): boolean => def.meta.teams === 'seatParity'
export const setTeams = (def: Def, on: boolean): Def =>
  setPlayers({ ...def, meta: { ...def.meta, teams: on ? 'seatParity' : 'none' } }, { min: def.meta.minPlayers, max: def.meta.maxPlayers })

// ── boards ───────────────────────────────────────────────────────────────

const whole = (n: number, max: number, min = 1) => Math.min(max, Math.max(min, Math.trunc(n) || min))

/** `grows`: a grid that gets a new space wherever a piece is put on its edge. */
function generated(shape: Shape, { rows, cols, count }: Size, grows = false): StudioBoard['generate'] {
  const [r, c, n] = [whole(rows, 12), whole(cols, 12), whole(count, 40, 3)]
  const more = grows ? { grows: true as const } : {}
  return shape === 'square' ? { kind: 'grid', rows: r, cols: c, diagonals: true, ...more } : shape === 'hex' ? { kind: 'hex', rows: r, cols: c, ...more }
    : shape === 'ring' ? { kind: 'track', count: n, loop: true } : undefined
}

/** Drawn spaces stand in a circle, in the order they were added. */
export const around = (ids: string[]) => ids.map((id, i) => {
  const turn = (i / ids.length) * 2 * Math.PI - Math.PI / 2
  const size = Math.min(18, Math.round(240 / Math.max(ids.length, 8)))
  return { id, label: String(i + 1), x: Math.round(50 + 40 * Math.cos(turn)), y: Math.round(50 + 40 * Math.sin(turn)), w: size, h: size }
})

/**
 * A board made again with other spaces: what is painted stays on its space; a piece whose space is gone moves to a free one.
 * `lost` says what there was no room for ('' when nothing).
 */
function reshape(def: Def, next: StudioBoard): { def: Def; lost: string } {
  const id = next.id
  const was = boards(def).find(b => b.id === id)!
  const painted = rowsOf(def, id)
  const at = new Map(spaceIds(was).map((space, i) => [space, painted[i]!]))
  const keep = new Set(spaceIds(next))
  const wiped = [...at].filter(([space, row]) => !keep.has(space) && columns(def, id).some(c => row[c.id] !== cell(c, undefined))).length
  const moved = def.components.filter(c => startPlace(c) === id).flatMap(c => (c.items ?? []).flatMap(it => startsOf(it).slice(0, c.scope === 'player' ? def.meta.maxPlayers : 1)))
    .filter(key => !keep.has(key.split('@')[1]!)).length
  const out = setRows({ ...def, boards: boards(def).map(b => (b.id === id ? next : b)) }, { kind: id, rows: spaceIds(next).map(space => at.get(space) ?? {}) })
  const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`
  const lost = [wiped ? `Off the smaller board: ${count(wiped, 'painted space')}.` : '', moved ? `${count(moved, 'piece')} moved to another space.` : ''].filter(Boolean).join(' ')
  return { def: out, lost }
}

export function resizeBoard(def: Def, { id, ...size }: { id: string } & Partial<Size>): { def: Def; lost: string } {
  const was = boards(def).find(b => b.id === id)!
  const g = was.generate
  const now: Size = g && 'rows' in g ? { rows: g.rows, cols: g.cols, count: 0 } : { rows: 0, cols: 0, count: g?.count ?? 0 }
  return reshape(def, { ...was, generate: generated(shapeOf(was), { ...now, ...size }, grows(was)) })
}

/** The spaces and links of a drawn board, as they now are. */
export function drawBoard(def: Def, { id, spaces, links }: { id: string; spaces: string[]; links: MapLink[] }): { def: Def; lost: string } {
  const was = boards(def).find(b => b.id === id)!
  const drawn = links.filter(l => spaces.includes(l.from) && spaces.includes(l.to))
  const differ = drawn.some(l => l.props.cost !== 1)
  const kept = drawn.map(({ label: _label, ...l }): MapLink => (differ ? { ...l, label: String(l.props.cost) } : l))
  // A space keeps its name, and where it stands once someone has put it somewhere; the others stand in a circle, a new one among them.
  const stood = new Map(around(spaceIds(was)).map(s => [s.id, s]))
  const old = (space: string) => was.spaces?.find(o => o.id === space)
  const put = (space: string) => { const o = old(space), c = stood.get(space); return o && c && (o.x !== c.x || o.y !== c.y) ? { x: o.x, y: o.y } : {} }
  const named = (space: string) => { const o = old(space), c = stood.get(space); return o?.label && o.label !== c?.label ? { label: o.label } : {} }
  return reshape(def, { ...was, spaces: around(spaces).map(s => ({ ...s, ...named(s.id), ...put(s.id), props: old(s.id)?.props ?? {} })), links: kept })
}

/** Where a space of a drawn board stands (percent across and down its picture), and what it is called; a name of '' is its number again. */
export function placeSpace(def: Def, { id, space, x, y, name }: { id: string; space: string; x?: number; y?: number; name?: string }): Def {
  const pin = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10
  return sync({ ...def, boards: boards(def).map(b => (b.id !== id ? b : { ...b, spaces: b.spaces?.map((s, i) => (s.id !== space ? s : {
    ...s, ...(x === undefined ? {} : { x: pin(x) }), ...(y === undefined ? {} : { y: pin(y) }), ...(name === undefined ? {} : { label: name.trim().slice(0, 40) || String(i + 1) }),
  })) })) })
}

/** Puts a value on spaces of a board. */
export function paint(def: Def, { board, prop, value, on }: { board: string; prop: string; value: unknown; on: string[] }): Def {
  const ids = spaceIds(boards(def).find(b => b.id === board)!)
  return setRows(def, { kind: board, rows: rowsOf(def, board).map((row, i) => (on.includes(ids[i]!) ? { ...row, [prop]: value } : row)) })
}

/** Where one piece (a row, and whose when each player has their own) starts. */
export function setStart(def: Def, { kind, row, seat, key }: { kind: string; row: number; seat: number; key: string }): Def {
  return sync({ ...def, components: def.components.map(c => (c.id !== kind ? c : { ...c, items: c.items?.map((item, i) => {
    if (i !== row) return item
    const at = startsOf(item)
    at[seat] = key
    return { ...item, at: c.scope === 'player' ? at : at[0]! }
  }) })) })
}

/** The place a method of a piece takes it from. */
export function fromOf(action: ActionDef): string {
  const from = action.params?.[0]?.from
  return from === undefined ? '' : (pathOf(fromPlace(from))?.slice(-1)[0] ?? '')
}

/**
 * Sets one of a method's picks: its piece (a kind and its place; kind '' for none, which makes the method the game's) or the
 * board a space is picked on ('' for none). Refused while a line asks what there will then not be: about the piece or the
 * chosen space or a property of either, or about the square the piece stands on, which it has only where it is taken from now.
 */
export function setPick(def: Def, { method, pick, place, kind, whose, links = false }: { method: string; pick: 'this' | 'target'; place: string; kind?: string; whose?: string; links?: boolean }): { def: Def } | { uses: string[] } {
  const action = def.actions.find(a => a.id === method)!
  const params = action.params ?? []
  const had = pickOf(action, pick)
  const refused = { uses: [rulesetName(def, `actions.${method}`)] }
  const done = (next: typeof params, from = def) => ({ def: sync({ ...from, actions: from.actions.map(a => (a.id === method ? { ...action, params: next } : a)) }) })
  // With a pick gone, is anything left that asks about it?
  const asks = (without: typeof params, about: (root: string | undefined, prop: string | undefined) => boolean) => {
    let used = false
    walk({ ...def, actions: [{ ...action, params: without }], rules: [], procedures: [], setup: '' }, ({ path: [root, prop] }) => { used ||= about(root, prop) }, () => undefined)
    return used
  }
  if (pick === 'this') {
    const was = kindOf(def, action) ?? ''
    const to = kind ?? was
    const zone = places(def).find(z => z.id === place)
    if (to === was && (!to || !zone || place === fromOf(action))) return { def }
    if (had && to && place !== fromOf(action) && JSON.stringify(action).includes(JSON.stringify(call('spaceOf', ref('this'))))) return refused
    const rest = params.filter(p => p !== had)
    if (to !== was && had && asks(rest, (root, prop) => root === 'this' && (!to || prop !== undefined))) return refused
    const [at, { rulesets }] = [`actions.${method}`, studioOf(def)]
    const top = had && zone?.id === fromOf(action) ? isTop(had.from) : faceDownPile(def, zone?.id ?? '')
    return done(to ? [{ name: 'this', label: kindName(def, to), from: fromOr(placeOf(def, zone!.id), top) }, ...rest] : rest,
      withStudio(def, { rulesets: { ...rulesets, [at]: { ...rulesets[at]!, on: to ? `piece:${to}` : 'game' } } }))
  }
  const has = (b: string, of: boolean, id: string) => spaceProps(def, b, of).find(p => p.id === id)?.type
  const was = targetOf(action)
  // With no board, the spaces it may pick go too, so only what it does is asked.
  if (asks(place ? params : [], (root, prop) => root === 'target' && (!place || (prop !== undefined && has(place, links, prop) !== has(was?.board ?? '', !!was?.links, prop))))) return refused
  // What was asked of the old board's spaces (or links) is asked of the new one's.
  const all = call(links ? 'links' : 'spaces', placeOf(def, place, whose ? ref(whose) : undefined))
  const from = had ? pickOf(writeWhere(action, readWhere(action), all), 'target')!.from : all
  return done([...params.filter(p => p !== had), ...(place ? [{ name: 'target', label: links ? 'Link' : 'Space', from }] : [])])
}

// ── what else a method asks for ──

const wordList = (values: string[]) => list(...values.map(v => lit(v)))
const listKey = (method: string, name: string) => `${method}.${name}`

/** The asks that offer a property's values, brought up to date with it. */
function relist(def: Def): Def {
  const lists = studioOf(def).lists ?? {}
  return { ...def, actions: def.actions.map(a => ({ ...a, params: a.params?.map(p => {
    const of = lists[listKey(a.id, p.name)]
    return of ? { ...p, from: wordList(valuesOf(def, { on: 'property', ...of })) } : p
  }) })) }
}

const withParams = (def: Def, method: string, f: (params: NonNullable<ActionDef['params']>) => NonNullable<ActionDef['params']>): Def =>
  sync({ ...def, actions: def.actions.map(a => (a.id === method ? { ...a, params: f(a.params ?? []) } : a)) })

const differs = (name: string, other: string): Expr => bin('!=', ref(name), ref(other))

const ofKind = (place: Expr, kind: string): Expr => call('filter', place, lambda('x', bin('==', get(ref('x'), 'kind'), lit(kind))))

/** A method asks for one more thing; `from` (a kind and its place) says what "several" are of. */
export function addAsk(def: Def, { method, sort, kind, place }: { method: string; sort: AskSort; kind?: string; place?: string }): Def {
  const taken = new Set(def.actions.find(a => a.id === method)!.params?.map(p => askOf(p.name)).filter(a => a?.sort === sort).map(a => a!.n))
  let n = 1
  while (taken.has(n)) n++
  const num = n > 1 ? String(n) : ''
  const word = `${sort[0]!.toUpperCase()}${sort.slice(1)}`
  const name = `ask${word}${num}${kind ? `_${kind}` : ''}`
  const label = sort === 'several' ? plural(kindName(def, kind!)) : sort === 'piece' ? kindName(def, kind!) : sort === 'choice' ? 'Choice' : word
  const zone = places(def).find(z => z.id === place)
  const param = sort === 'number' ? { kind: 'number', min: 1, max: 10 }
    : sort === 'player' ? { from: ref('players') }
      : sort === 'choice' ? { from: wordList(['One', 'Two']) }
        // Every place that is shared and has no spaces: the ones pieces are put straight into.
        : sort === 'place' ? { from: list(...def.zones.filter(z => z.scope !== 'player').map(z => ref(z.id))) }
        : sort === 'piece' ? { from: ofKind(fromOr(placeOf(def, zone!.id), faceDownPile(def, zone!.id)), kind!) }
          : { kind: 'pickMany', from: ofKind(placeOf(def, zone!.id), kind!), min: 0, max: 2 }
  return withParams(def, method, params => {
    // Another piece of a kind already chosen is a different one: said as a filter, which can be taken off.
    const before = sort === 'piece' ? params.filter(p => (p.name === 'this' ? p.label === label : askOf(p.name)?.sort === 'piece' && askOf(p.name)!.kind === kind)).at(-1) : undefined
    const from = before && same((before as { from?: Expr }).from, (param as { from: Expr }).from) ? { from: call('filter', (param as { from: Expr }).from, lambda(name, differs(name, before.name))) } : {}
    // Which one it is is said by the method ("the second Card"), so the label carries no number there.
    return [...params, { name, label: sort === 'piece' ? label : `${label}${num && ` ${num}`}`, ...param, ...from } as (typeof params)[number]]
  })
}

/** Refused while a line, or another ask, still asks about what was chosen. */
export function removeAsk(def: Def, { method, name }: { method: string; name: string }): { def: Def } | { uses: string[] } {
  const action = def.actions.find(a => a.id === method)!
  const params = action.params!.filter(p => p.name !== name)
  const require = action.require?.filter(r => shareOf(r)?.name !== name)
  let used = false
  walk({ ...def, actions: [{ ...action, params, ...(require ? { require } : {}) }], rules: [], procedures: [], setup: '', builder: { studio: { ...studioOf(def), lists: {} } } },
    ({ path: [root] }) => { used ||= root === name }, () => undefined)
  if (used) return { uses: [rulesetName(def, `actions.${method}`)] }
  const { [listKey(method, name)]: _gone, ...lists } = studioOf(def).lists ?? {}
  const next = withParams(withStudio(def, { lists }), method, () => params)
  return { def: require ? { ...next, actions: next.actions.map(a => (a.id === method ? { ...a, require } : a)) } : next }
}

/** "several that share Colour": a property every one of those chosen must have the same value of; `''` asks nothing. */
export function setShare(def: Def, { method, name, prop }: { method: string; name: string; prop: string }): Def {
  return sync({ ...def, actions: def.actions.map(a => {
    if (a.id !== method) return a
    const others = (a.require ?? []).filter(r => shareOf(r)?.name !== name)
    const words = properties(def, { on: 'piece', id: askOf(name)!.kind! }).find(p => p.id === prop)?.name
    return { ...a, require: words ? [shareRule(name, prop, words), ...others] : others }
  }) })
}

/** What "one of a list" offers: a list property's values. */
export function setList(def: Def, { method, name, of }: { method: string; name: string; of: { id: string; kind?: string } }): Def {
  const lists = { ...studioOf(def).lists, [listKey(method, name)]: of }
  const to = { label: propAt(def, { on: 'property', ...of })!.name, from: wordList(valuesOf(def, { on: 'property', ...of })) }
  return withParams(withStudio(def, { lists }), method, params => params.map(p => (p.name === name ? { ...p, ...to } : p)))
}

/**
 * The place the piece or pieces of an ask are chosen from; their kind and the filter stay. `whose`: of a place each player has,
 * the chosen or remembered player it is taken from (else the one acting).
 */
export function setFrom(def: Def, { method, name, place, whose, top }: { method: string; name: string; place: string; whose?: string; top?: boolean }): Def {
  return withParams(def, method, params => params.map(p => {
    if (p.name !== name) return p
    // Which of them stays as it was chosen while the place does; a new place starts as its kind of place does.
    const source = placeOf(def, place, whose ? ref(whose) : undefined)
    const first = top ?? (same(fromPlace(p.from!), source) ? isTop(p.from) : faceDownPile(def, place))
    // The method's own piece: its kind is put on again as the game is kept in step.
    if (name === 'this') return { ...p, from: fromOr(source, first) }
    const set = ofKind(fromOr(source, first && askOf(name)!.sort === 'piece'), askOf(name)!.kind!)
    const { test } = whereOf(p.from as Expr, name)
    // "Not the one already chosen" holds only between picks from the same place.
    const other = params.slice(0, params.indexOf(p)).filter(q => askOf(q.name)?.kind === askOf(name)!.kind || q.name === 'this').at(-1)
    const own = other && test !== undefined && same(test, differs(name, other.name)) ? undefined : test
    const to = own === undefined ? set : call('filter', set, lambda(name, own))
    return { ...p, from: other && own === undefined && same(fromPlace(other.from!), source) ? call('filter', to, lambda(name, differs(name, other.name))) : to }
  }))
}

const shuffles = (l: Line, place: string): boolean => l.kind === 'do' && l.do.do === 'shuffle' && same(l.do.place, ref(place))

/** The method takes the top of a place it shuffles first: any of its pieces, by chance. */
export const takesAny = (def: Def, method: string, place: string): boolean => linesOf(def, `actions.${method}`).some(l => shuffles(l, place))

/**
 * "A random one" is the top one of a shuffled place, said in lines the designer sees: shuffled as the game starts, and
 * first thing whenever the method runs, so that the next top one is chance again. Unsaying it takes the method's line.
 */
export function setRandom(def: Def, { method, place, random }: { method: string; place: string; random: boolean }): Def {
  const line: Line = { kind: 'do', do: { do: 'shuffle', place: ref(place) } }
  const at = `actions.${method}`
  const rest = linesOf(def, at).filter(l => !shuffles(l, place))
  const next = setRuleset(def, { ref: at, lines: random ? [...rest.filter(l => l.kind === 'refuse'), line, ...rest.filter(l => l.kind !== 'refuse')] : rest })
  return !random || linesOf(next, 'setup').some(l => shuffles(l, place)) ? next : setRuleset(next, { ref: 'setup', lines: [...linesOf(next, 'setup'), line] })
}

/** "Up to" some number of pieces, or "exactly" that many. */
export function setExactly(def: Def, { method, name, exactly }: { method: string; name: string; exactly: boolean }): Def {
  return withParams(def, method, params => params.map(p => (p.name === name ? { ...p, min: exactly ? p.max : 0 } : p)))
}

export function rowsOf(def: Def, kind: string): Record<string, unknown>[] {
  const board = boards(def).find(b => b.id === kind)
  if (board) return spaceIds(board).map(id => board.spaces?.find(s => s.id === id)?.props ?? {})
  return def.components.find(c => c.id === kind)?.items?.map(i => ({ ...(i.props ?? {}), ...(i.id ? { [ID]: i.id } : {}), ...(startsOf(i).length ? { [AT]: i.at } : {}), ...(i.when ? { [WHEN]: i.when } : {}) })) ?? []
}

/** Cells copied from a spreadsheet, laid over the table from row `row`, column `col`. A first row of column names places them by name. */
export function pasteRows(def: Def, { kind, cells, row, col }: { kind: string; cells: string[][]; row: number; col: number }): Def {
  const cols = columns(def, kind)
  // A spreadsheet's blank first lines are not pieces, and pasted pieces take the place of blank rows at the end.
  cells = cells.slice(Math.max(0, cells.findIndex(line => line.some(x => x.trim()))))
  const names = cells[0]?.map(x => x.trim().toLowerCase()) ?? []
  const headed = names.length > 0 && names.every(n => cols.some(c => c.name.toLowerCase() === n))
  const at = headed ? names.map(n => cols.find(c => c.name.toLowerCase() === n)!) : cols.slice(col)
  const rows = rowsOf(def, kind).map(r => ({ ...r }))
  if (row >= rows.length) while (rows.length && Object.entries(rows.at(-1)!).every(([k, v]) => k === ID || ['', '0', 'false', 'undefined'].includes(String(v)))) rows.pop()
  row = Math.min(row, rows.length)
  ;(headed ? cells.slice(1) : cells).forEach((line, i) => {
    const target = (rows[row + i] ??= {})
    line.forEach((text, j) => {
      const c = at[j]
      if (c) target[c.id] = c.type === 'list' ? (c.values?.find(v => v.toLowerCase() === text.trim().toLowerCase()) ?? text.trim()) : text.trim()
    })
  })
  return setRows(def, { kind, rows })
}

/** The object, and the ruleset if any, that a problem's path (`actions[0].effect[1]`) is about. */
export function whereIs(def: Def, path: string): { object: ObjRef; ruleset?: RulesetRef } | null {
  const m = /^\/?(\w+)(?:[[./](\d+))?/.exec(path)
  if (!m) return null
  const [, section, index] = m
  const n = Number(index ?? -1)
  if (section === 'setup') return { object: { on: 'game' }, ruleset: 'setup' }
  if (section === 'phases') return def.phases[n] ? { object: { on: 'stage', id: def.phases[n]!.id } } : null
  const at = (ref: RulesetRef) => ({ object: ruleset(def, ref).owner, ruleset: ref })
  if (section === 'actions') return def.actions[n] ? at(`actions.${def.actions[n]!.id}`) : null
  if (section === 'procedures') return def.procedures?.[n] ? at(`procedures.${def.procedures[n]!.id}`) : null
  if (section === 'rules') return def.rules?.[n] ? at(`rules.${def.rules[n]!.id}`) : null
  const holding = (of: ObjRef, v: ValueDef | undefined) => (v && (v as VarDef).compute !== undefined ? { object: of, ruleset: workedRef(of, v.id) } : { object: of })
  // `components[0].vars[1].compute` is one of the thing's worked-out values.
  const nth = Number(/vars\[(\d+)\]/.exec(path)?.[1] ?? -1)
  const thing = section === 'components' ? def.components[n] : section === 'zones' ? def.zones[n] : section === 'boards' ? boards(def)[n] : undefined
  if (thing) return holding({ on: section === 'components' ? 'piece' : 'place', id: thing.id }, thing.vars?.[nth])
  if (section === 'vars') return def.vars[n] ? holding({ on: def.vars[n]!.scope === 'player' ? 'player' : 'game' }, def.vars[n]) : null
  return null
}
