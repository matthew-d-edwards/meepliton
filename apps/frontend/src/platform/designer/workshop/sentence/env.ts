// What names mean at one point of a rule, how to say a node in plain words, and what can be chosen for a slot.
import type { Expr, GameDefinition, RuleDef } from '../../../../engine/types'
import { valueIds, valueNamed } from '../../../../engine/values'
import { HAND, sayExpr, spaced } from './words'
import { Arg, bin, call, get, isBin, isCall, isGet, isLambda, isLit, isNot, isRef, keyOf, lit, ref } from './ast'

export interface Env {
  def: GameDefinition
  /** Choices an action asks for. */
  params: { name: string; label: string; numeric?: boolean; kind?: string }[]
  /** Names the rule's event gives (piece, from, to, old, new, player, me, action, previous). */
  events: string[]
  /** `me` is nothing here (a rule that reacts to a move, a change, a turn, a clock or a standing condition): new steps say `current` instead. */
  noMe?: boolean
  /** Plainer words for some of those names, for the game at hand ("the card" for `piece`). */
  eventWords?: Record<string, string>
  /** Names bound to a player by a "for each" or a "where". */
  playerVars: string[]
  /** Names bound to a piece by a "for each" or a "where". */
  pieceVars: string[]
  /** Names made by a step (a die roll). */
  numberVars: string[]
  /** Names remembered by earlier steps (remember x = ...). */
  remembered?: Remembered[]
  /** Names a calculation or routine is given. */
  inputVars?: string[]
  /** Routines a step can run. */
  procedures: { id: string; params: string[] }[]
  /** The steps belong to an answer of a question: "go ahead" and "cancel" make sense. */
  placeVars?: string[]
  /** The value a change rule watches (its last name): what `old` and `new` can hold. */
  watchName?: string
  inPrompt?: boolean
  /** These steps are an action's effect: it may begin by asking a question first. */
  canHold?: boolean
  /**
   * For a rule that reacts to a move: do the moves that cause this rule's event pass the turn in their own steps (`yes`, so `current` is
   * already the player after the one who moved), leave it (`no`), or is it mixed or unknown (`mixed`)? Undefined for other rules.
   */
  turnPassed?: 'yes' | 'no' | 'mixed'
}

/** A name a step remembered for the steps after it: what kind of thing it holds. */
export interface Remembered { name: string; kind: 'number' | 'list' | 'piece' | 'player' | 'place'; elem?: 'player' | 'place' | 'piece' | 'unknown' }

/** An expansion lists only what it adds, so a list it does not mention can be missing: read it as empty. */
function withLists(def: GameDefinition): GameDefinition {
  const d = def as Partial<GameDefinition>
  return d.vars && d.zones && d.components && d.phases && d.actions ? def : { ...def, vars: d.vars ?? [], zones: d.zones ?? [], components: d.components ?? [], phases: d.phases ?? [], actions: d.actions ?? [] }
}

export function baseEnv(def: GameDefinition, over: Partial<Env> = {}): Env {
  return { def: withLists(def), params: [], events: [], playerVars: [], pieceVars: [], numberVars: [], procedures: (def.procedures ?? []).map(p => ({ id: p.id, params: p.params })), ...over }
}

/** What a "when this changes" rule is watching, in the engine's own resolution order (format reference 21.4). */
export type WatchKind = 'none' | 'var' | 'player' | 'piece' | 'place' | 'expr'

export interface WatchChoice { value: string; label: string; kind: WatchKind; of: string }

/** Every value a change rule can watch: values of the game and of each player, values of pieces and of places. */
export function watchChoices(def: GameDefinition): WatchChoice[] {
  const out: WatchChoice[] = []
  for (const v of def.vars) if (v.id && v.compute === undefined) out.push(v.scope === 'player' ? { value: `player.${v.id}`, label: `Each player\u2019s ${v.label || v.id}`, kind: 'player', of: `player.${v.id}` } : { value: v.id, label: v.label || v.id, kind: 'var', of: v.id })
  for (const c of def.components) for (const k of valueIds(c.vars)) out.push({ value: `${c.id}.${k}`, label: `${c.id}: ${k}`, kind: 'piece', of: `${c.id}.${k}` })
  for (const z of def.zones) for (const k of valueIds(z.vars)) out.push({ value: `${z.id}.${k}`, label: `${z.label || z.id}: ${k}`, kind: 'place', of: `${z.id}.${k}` })
  for (const b of def.boards ?? []) for (const k of valueIds(b.vars, 'space')) out.push({ value: `${b.id}.${k}`, label: `${b.label || b.id} (each space): ${k}`, kind: 'place', of: `${b.id}.${k}` })
  return out
}

/** The kind of thing a rule's `of` names; anything that is not a declared value is a watched count or calculation. */
export function watchKindOf(def: GameDefinition, of: string | undefined): WatchKind {
  if (!of) return 'none'
  return watchChoices(def).find(c => c.of === of)?.kind ?? 'expr'
}

/** Does this script (text or steps) set `current`? */
function setsCurrent(n: unknown): boolean {
  if (typeof n === 'string') return /(^|[^\w.])current\s*=(?!=)/.test(n)
  if (Array.isArray(n)) return n.some(setsCurrent)
  if (n !== null && typeof n === 'object') {
    const o = n as Record<string, unknown>
    if (o['op'] === 'assign' && isRef(o['target'], 'current')) return true
    return Object.values(o).some(setsCurrent)
  }
  return false
}

const asText = (n: unknown): string => (typeof n === 'string' ? n : JSON.stringify(n ?? ''))
const MOVES = /\b(move|deal|place|draw)\b/

/** The moves that can cause a "when a piece moves" rule's event: those that move a piece, to the place the rule's test names when it names one. */
export function movesCausing(def: GameDefinition, test: unknown): GameDefinition['actions'] {
  const t = asText(test)
  const named = (def.zones ?? []).filter(z => new RegExp(`(^|[^\\w])${z.id}($|[^\\w])`).test(t)).map(z => z.id)
  return (def.actions ?? []).filter(a => {
    const e = asText(a.effect)
    return MOVES.test(e) && (named.length === 0 || named.some(z => new RegExp(`(^|[^\\w])${z}($|[^\\w])`).test(e)))
  })
}

/** Do the moves that cause this rule's event pass the turn? Mixed when they disagree or none can be told. */
export function turnPassedFor(def: GameDefinition, test: unknown): 'yes' | 'no' | 'mixed' {
  const causes = movesCausing(def, test)
  if (causes.length === 0) return 'mixed'
  const passes = causes.map(a => setsCurrent(a.effect))
  return passes.every(Boolean) ? 'yes' : passes.some(Boolean) ? 'mixed' : 'no'
}

export function envForRule(def: GameDefinition, r: Pick<RuleDef, 'on' | 'thing'> & { of?: string; if?: unknown }): Env {
  const wk = r.on === 'changed' && r.of !== undefined ? watchKindOf(def, r.of) : 'none'
  const changed = r.on !== 'changed' ? [] : r.thing === false || r.of === undefined
    ? ['old', 'new']
    : wk === 'piece' || wk === 'place' ? ['thing', 'old', 'new'] : wk === 'player' ? ['thing', 'player', 'old', 'new'] : ['old', 'new']
  const ev: string[] = r.on === 'moved' ? ['piece', 'from', 'to']
    : r.on === 'changed' ? changed
    : r.on === 'acted' ? ['me', 'action'] : r.on === 'turn' ? ['previous'] : r.on === 'check' ? ['me', 'action'] : []
  return baseEnv(def, {
    events: ev,
    noMe: r.on !== 'acted' && r.on !== 'check',
    turnPassed: r.on === 'moved' ? turnPassedFor(def, r.if) : undefined,
    playerVars: ev.filter(x => x === 'player' || x === 'previous' || (x === 'thing' && wk === 'player')),
    pieceVars: ev.includes('piece') ? ['piece'] : wk === 'piece' ? ['thing'] : [],
    placeVars: wk === 'place' ? ['thing'] : [],
    watchName: r.on === 'changed' && r.of !== undefined && wk !== 'expr' ? r.of.slice(r.of.lastIndexOf('.') + 1) : undefined,
  })
}

export function envForAction(def: GameDefinition, a: { params?: { name: string; label?: string; kind?: string }[] }): Env {
  return baseEnv(def, { params: (a.params ?? []).filter(p => p.name).map(p => ({ name: p.name, label: p.label || p.name, numeric: p.kind === 'number', kind: p.kind })), canHold: true })
}

export const withPlayer = (env: Env, name: string): Env => ({ ...env, playerVars: [...env.playerVars, name] })
export const withPiece = (env: Env, name: string): Env => ({ ...env, pieceVars: [...env.pieceVars, name] })
export const withNumber = (env: Env, name: string): Env => ({ ...env, numberVars: [...env.numberVars, name] })
export const withRemembered = (env: Env, r: Remembered): Env => ({ ...env, numberVars: [...env.numberVars, r.name], remembered: [...(env.remembered ?? []), r] })

// ── Facts about the game ─────────────────────────────────────────────────────

export const zoneLabel = (def: GameDefinition, id: string): string => def.zones.find(z => z.id === id)?.label || id
export const varLabel = (def: GameDefinition, id: string): string => def.vars.find(v => v.id === id)?.label || id

/** Piece properties used in the game, with the values each can take. */
export type PropValue = string | number | boolean
export function knownProps(def: GameDefinition): Map<string, PropValue[]> {
  const out = new Map<string, Set<PropValue>>()
  const add = (k: string, v: unknown): void => { if (!out.has(k)) out.set(k, new Set()); if (v !== undefined && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) out.get(k)?.add(v) }
  for (const c of def.components) {
    for (const [k, vs] of Object.entries(c.product ?? {})) vs.forEach(v => add(k, v))
    for (const [k, v] of Object.entries(c.props ?? {})) add(k, v)
    for (const it of c.items ?? []) for (const [k, v] of Object.entries(it.props ?? {})) (Array.isArray(v) ? v : [v]).forEach(x => add(k, x))
    for (const raw of c.vars ?? []) { add(raw.id, undefined); for (const x of declaredValues(raw)) add(raw.id, x) }
  }
  return new Map([...out].map(([k, v]) => [k, [...v]]))
}

/** The piece column that tells pieces apart best (the most different values, such as a card's rank), or undefined when none has two. */
export function bestColumn(def: GameDefinition): string | undefined {
  let best: string | undefined
  let most = 1
  for (const [k, vs] of knownProps(def)) if (vs.length > most) { best = k; most = vs.length }
  return best
}

/** The first value a piece column takes, as a node. */
export function firstColumnValue(def: GameDefinition, col: string): Expr {
  const v = knownProps(def).get(col)?.[0]
  return typeof v === 'number' || typeof v === 'boolean' ? v : lit(v === undefined ? '' : String(v))
}

/** The fewest and most players the game takes. */
export function playerRange(def: GameDefinition): { min: number; max: number } {
  const m = def.meta as Partial<GameDefinition['meta']> | undefined
  const min = Math.max(1, Math.trunc(m?.minPlayers ?? 2))
  return { min, max: Math.max(min, Math.trunc(m?.maxPlayers ?? min)) }
}

/** The choices a declared value may take (format reference 21.1): empty when it is not a declared choice. */
function declaredValues(raw: unknown): (string | number)[] {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return []
  const d = raw as { type?: string; values?: unknown }
  return d.type === 'choice' && Array.isArray(d.values) ? d.values.filter((x): x is string | number => typeof x === 'string' || typeof x === 'number') : []
}

export interface DeclaredChoices { values: (string | number)[]; labels: Record<string, string> }

/** The declared choices of a value or property called `name`, wherever it is declared (a game or player value, a piece, a place or a board's spaces). */
export function declaredChoices(def: GameDefinition, name: string): DeclaredChoices | null {
  const values: (string | number)[] = []
  const labels: Record<string, string> = {}
  const take = (raw: unknown): void => {
    for (const v of declaredValues(raw)) if (!values.includes(v)) values.push(v)
    const l = raw !== null && typeof raw === 'object' ? (raw as { labels?: Record<string, string> }).labels : undefined
    if (l && declaredValues(raw).length > 0) Object.assign(labels, l)
  }
  for (const v of def.vars) if (v.id === name) take(v)
  for (const c of def.components) take(valueNamed(c.vars, name))
  for (const z of def.zones) take(valueNamed(z.vars, name))
  for (const b of def.boards ?? []) take(valueNamed(b.vars, name))
  return values.length > 0 ? { values, labels } : null
}

/** The name a node reads or writes, when it is a plain value or property: `weather`, `me.morale`, `piece.facing`. */
export function valueNameOf(n: unknown): string | null {
  if (isRef(n)) return n.name
  if (isGet(n)) return n.prop
  return null
}

export const choiceLabel = (c: DeclaredChoices, v: string | number): string => c.labels[String(v)] ?? (String(v) === '' ? '(nothing)' : String(v))

const isPlayerVar = (def: GameDefinition, name: string): boolean => def.vars.some(v => v.id === name && v.scope === 'player')
const isPlayerZone = (def: GameDefinition, name: string): boolean => def.zones.some(z => z.id === name && z.scope === 'player')
/** A board each player has (`me.mat`): it is named through its player, as a player's zone is. */
export const isPlayerBoard = (def: GameDefinition, name: string): boolean => (def.boards ?? []).some(b => b.id === name && b.scope === 'player')

export const FIRST_PLAYER: Expr = call('first', ref('players'))
export const RANDOM_PLAYER: Expr = call('at', ref('players'), call('random', 0, bin('-', call('count', ref('players')), 1)))
const FIRST_KEY = keyOf(FIRST_PLAYER)
const RANDOM_KEY = keyOf(RANDOM_PLAYER)

/** Is this node a player? */
export function playerish(n: unknown, env: Env): boolean {
  if (keyOf(n) === FIRST_KEY || keyOf(n) === RANDOM_KEY) return true
  if (isRef(n) && env.remembered?.some(r => r.name === n.name && r.kind === 'player')) return true
  if (isRef(n)) return n.name === 'me' || n.name === 'current' || env.playerVars.includes(n.name) || env.events.includes(n.name) && (n.name === 'me' || n.name === 'player' || n.name === 'previous')
  if (isCall(n, 'next') || isCall(n, 'prev')) return n.args.length === 1 && playerish(n.args[0], env)
  if (isCall(n, 'owner')) return true
  return false
}

/** A place itself (a zone, or a space held in a name), as opposed to a list: its last piece is the top one. */
export function isPlaceNode(n: unknown, env: Env): boolean {
  if (isRef(n)) return env.placeVars?.includes(n.name) === true || env.remembered?.some(r => r.name === n.name && r.kind === 'place') === true || env.def.zones.some(z => z.id === n.name)
  if (isGet(n)) return env.def.zones.some(z => z.id === n.prop)
  return false
}

function possessive(n: unknown, env: Env): string | null {
  if (isRef(n, 'me')) return 'your'
  if (isRef(n, 'current')) return 'the current player\u2019s'
  if (isRef(n) && env.playerVars.includes(n.name)) return n.name === 'player' ? 'the player\u2019s' : n.name === 'previous' ? 'the last player\u2019s' : 'that player\u2019s'
  if (isCall(n, 'owner')) return 'the holder\u2019s'
  if (isCall(n, 'next') && playerish(n.args[0], env)) return 'the next player\u2019s'
  if (isCall(n, 'prev') && playerish(n.args[0], env)) return 'the previous player\u2019s'
  return null
}

const EVENT_WORDS: Record<string, string> = {
  piece: 'the piece that moved', from: 'the place it came from', to: 'the place it went to', old: 'the old value', new: 'the new value',
  player: 'the player', previous: 'the player whose turn just ended', action: 'the action that was done',
  thing: 'the thing that changed',
}

/** A node in plain words, or null when it has no plain words yet. */
/** A call to one of the game's own calculations, with every input given. */
export function userCall(n: unknown, env: Env): { fn: string; params: string[]; args: Arg[] } | null {
  if (!isCall(n)) return null
  const f = (env.def.functions ?? []).find(x => x.id === n.fn)
  return f && n.args.length === f.params.length ? { fn: f.id, params: f.params, args: n.args } : null
}

const NOT_A_NOUN = new Set(['to', 'from', 'on', 'in', 'at', 'by', 'with', 'into', 'onto', 'for', 'of', 'up', 'down', 'over', 'under', 'becomes', 'turned'])
const QUESTION_WORD = /^(how|what|which|where|who|when)$/i

/** A choice the player makes, in a sentence: "the chosen piece"; a name that is not a plain noun ("Move to") is quoted instead. */
export function choiceWords(label: string): string {
  const words = label.trim().split(/\s+/)
  const last = words[words.length - 1].toLowerCase()
  const plain = words.length <= 3 && words.every(x => /^[A-Za-z]+$/.test(x)) && !NOT_A_NOUN.has(last) && !QUESTION_WORD.test(words[0])
  return plain ? `the chosen ${label.trim().toLowerCase()}` : `the \u201C${label.trim()}\u201D choice`
}

/**
 * A node in plain words, or null when it has no plain words yet. Whatever there are words for is said the way the read-only sentences
 * say it (words.ts), so a chip reads the same as the rule's summary; only a part words.ts leaves as "worked out by hand" keeps the older phrase.
 */
export function describe(n: Expr | Arg, env: Env): string | null {
  const own = describeOwn(n, env)
  if (own === null || typeof n !== 'object' || n === null || isLambda(n)) return own
  const said = sayExpr(n as Expr, env)
  return said === HAND ? own : said
}

function describeOwn(n: Expr | Arg, env: Env): string | null {
  const def = env.def
  if (typeof n === 'number') return String(n)
  if (typeof n === 'boolean') return n ? 'yes' : 'no'
  if (n === null) return 'nothing'
  if (typeof n === 'string') return null
  if (isLambda(n)) return null
  if (keyOf(n) === FIRST_KEY) return 'the first player'
  if (keyOf(n) === RANDOM_KEY) return 'a random player'
  if (isLit(n)) return `\u201C${n.value}\u201D`
  if (isRef(n)) {
    const nm = n.name
    if (nm === 'me') return 'you'
    if (nm === 'self') return 'this piece'
    if (nm === 'current') return 'the current player'
    if (nm === 'players') return 'all players'
    if (nm === 'phase') return 'the current stage'
    if (nm === 'order') return 'the players in turn order'
    const p = env.params.find(x => x.name === nm)
    if (p) return choiceWords(p.label)
    const ew = env.events.includes(nm) ? env.eventWords?.[nm] : undefined
    if (ew) return ew
    if (nm === 'thing' && env.events.includes('thing')) return 'the thing that changed'
    if (env.playerVars.includes(nm)) return nm === 'player' ? 'the player' : nm === 'previous' ? 'the player whose turn just ended' : 'that player'
    if (env.pieceVars.includes(nm)) return nm === 'piece' ? 'the piece that moved' : nm === 'card' ? 'the piece being drawn' : nm === 'link' ? 'the link being drawn' : 'that piece'
    if (env.placeVars?.includes(nm)) return 'that space'
    if (env.inputVars?.includes(nm)) return `the given ${nm}`
    if (env.remembered?.some(r => r.name === nm)) return `${nm} (remembered)`
    if (env.numberVars.includes(nm)) return env.numberVars.includes(nm) && !env.inputVars?.includes(nm) && /^(roll|die)/.test(nm) ? `the number rolled (${nm})` : `${nm} (remembered)`
    if (env.events.includes(nm) && EVENT_WORDS[nm]) return EVENT_WORDS[nm]
    const v = def.vars.find(x => x.id === nm && x.scope === 'shared')
    if (v) return v.label || v.id
    const z = def.zones.find(x => x.id === nm && x.scope === 'shared')
    if (z) return z.label || z.id
    const b = (def.boards ?? []).find(x => x.id === nm)
    if (b) return b.label || b.id
    return null
  }
  if (isGet(n)) {
    const poss = possessive(n.target, env)
    if (poss) {
      if (isPlayerVar(def, n.prop)) return `${poss} ${varLabel(def, n.prop)}`
      if (isPlayerZone(def, n.prop)) return `${poss} ${zoneLabel(def, n.prop)}`
      if (isPlayerBoard(def, n.prop)) return `${poss} ${(def.boards ?? []).find(b => b.id === n.prop)?.label || n.prop}`
      if (n.prop === 'name' || n.prop === 'seat') return `${poss} ${n.prop}`
      return null
    }
    const inner = describe(n.target, env)
    return inner ? `the ${n.prop} of ${inner}` : null
  }
  if (isCall(n)) {
    const a0 = n.args[0] as Expr | undefined
    if ((n.fn === 'last' || n.fn === 'first') && n.args.length === 1 && isPlaceNode(a0, env)) { const d = describe(a0 as Expr, env); return d ? `the ${n.fn === 'last' ? 'top' : 'bottom'} piece of ${d}` : null }
    if (n.fn === 'count' && n.args.length === 1) {
      if (isRef(a0, 'players')) return 'the number of players'
      const d = describe(a0 as Expr, env); return d ? `the number of pieces in ${d}` : null
    }
    if (n.fn === 'owner' && n.args.length === 1 && isRef(a0, 'self')) return 'the player holding this piece'
    if ((n.fn === 'next' || n.fn === 'prev') && n.args.length === 1 && playerish(a0, env)) {
      const who = isRef(a0, 'me') || isRef(a0, 'current') ? '' : ` after ${describe(a0 as Expr, env)}`
      return `the ${n.fn === 'next' ? 'next' : 'previous'} player${who}`
    }
    if (n.fn === 'random' && n.args.length === 2) { const a = describe(n.args[0] as Expr, env); const b = describe(n.args[1] as Expr, env); return a && b ? `a random number from ${a} to ${b}` : null }
    if ((n.fn === 'min' || n.fn === 'max') && n.args.length === 2) { const a = describe(n.args[0] as Expr, env); const b = describe(n.args[1] as Expr, env); return a && b ? `the ${n.fn === 'min' ? 'smaller' : 'larger'} of ${a} and ${b}` : null }
    if (n.fn === 'owner' && n.args.length === 1) { const d = describe(a0 as Expr, env); return d ? `the owner of ${d}` : null }
    if (n.fn === 'opponents' && n.args.length === 1 && playerish(a0, env)) return isRef(a0, 'me') ? 'the other players' : null
    const uc = userCall(n, env)
    if (uc) {
      const parts = uc.args.map(a => describe(a, env))
      return parts.every(x => x !== null) ? `${uc.fn}${parts.length > 0 ? ` for ${parts.join(' and ')}` : ''}` : null
    }
    return null
  }
  if (isBin(n) && ['+', '-', '*'].includes(n.operator)) {
    const a = describe(n.left, env); const b = describe(n.right, env)
    if (!a || !b || isBin(n.left) || isBin(n.right)) return null
    return `${a} ${n.operator === '+' ? 'plus' : n.operator === '-' ? 'minus' : 'times'} ${b}`
  }
  return null
}

// ── What can be chosen for a slot ────────────────────────────────────────────

export type Expect = 'place' | 'piece' | 'player' | 'players' | 'number' | 'any' | 'target'
export interface Choice { node: Expr; label: string }

const playerSelves = (env: Env): Expr[] => [ref('me'), ref('current'), call('next', ref('me')), call('prev', ref('me')), ...env.playerVars.map(ref)]

/** Every place a rule can name: shared places, and each player's own places seen through a player. */
function placeChoices(env: Env): Choice[] {
  const out: Choice[] = []
  const owners = [ref('me'), ref('current'), call('next', ref('me')), ...env.playerVars.map(ref), ...(env.inputVars ?? []).map(ref)]
  for (const pv of env.placeVars ?? []) out.push({ node: ref(pv), label: describe(ref(pv), env) ?? pv })
  for (const r of env.remembered ?? []) if (r.kind === 'place') out.push({ node: ref(r.name), label: describe(ref(r.name), env) ?? r.name })
  for (const z of env.def.zones) {
    if (z.scope === 'shared') out.push({ node: ref(z.id), label: z.label || z.id })
    else for (const o of owners) { const d = describe(get(o, z.id), env); if (d) out.push({ node: get(o, z.id), label: d }) }
  }
  return out
}

/** The boards a rule may name: a shared one as it is, a per-player one through each player in reach (`me.mat`). */
export function boardChoices(env: Env): Choice[] {
  const out: Choice[] = []
  const owners = [ref('me'), ref('current'), call('next', ref('me')), ...env.playerVars.map(ref), ...(env.inputVars ?? []).map(ref)]
  for (const b of env.def.boards ?? []) {
    if (!b.id) continue
    if (b.scope !== 'player') out.push({ node: ref(b.id), label: b.label || b.id })
    else for (const o of owners) { const d = describe(get(o, b.id), env); if (d) out.push({ node: get(o, b.id), label: d }) }
  }
  return out
}

function pieceChoices(env: Env): Choice[] {
  const out: Choice[] = []
  for (const p of env.params) if (!p.numeric) out.push({ node: ref(p.name), label: describe(ref(p.name), env) ?? p.name })
  for (const p of env.pieceVars) out.push({ node: ref(p), label: describe(ref(p), env) ?? p })
  for (const r of env.remembered ?? []) if (r.kind === 'piece') out.push({ node: ref(r.name), label: describe(ref(r.name), env) ?? r.name })
  for (const pl of placeChoices(env)) out.push({ node: call('last', pl.node), label: `the top piece of ${pl.label}` })
  return out
}

function playerChoices(env: Env): Choice[] {
  const out: Choice[] = []
  for (const nm of env.inputVars ?? []) out.push({ node: ref(nm), label: describe(ref(nm), env) ?? nm })
  for (const n of [...playerSelves(env), FIRST_PLAYER, RANDOM_PLAYER]) { const d = describe(n, env); if (d) out.push({ node: n, label: d }) }
  for (const r of env.remembered ?? []) if (r.kind === 'player') out.push({ node: ref(r.name), label: describe(ref(r.name), env) ?? r.name })
  for (const e of env.events) if (e === 'player' || e === 'previous') { if (!env.playerVars.includes(e)) out.push({ node: ref(e), label: describe(ref(e), env) ?? e }) }
  return out
}

function numberChoices(env: Env): Choice[] {
  const out: Choice[] = []
  for (const p of env.params) if (p.numeric) out.push({ node: ref(p.name), label: describe(ref(p.name), env) ?? p.name })
  for (const n of env.numberVars) out.push({ node: ref(n), label: describe(ref(n), env) ?? n })
  for (const n of env.events) if (n === 'old' || n === 'new') out.push({ node: ref(n), label: describe(ref(n), env) ?? n })
  for (const v of env.def.vars) {
    if (v.scope === 'shared') out.push({ node: ref(v.id), label: v.label || v.id })
    else for (const o of [ref('me'), ref('current'), ...env.playerVars.map(ref)]) { const d = describe(get(o, v.id), env); if (d) out.push({ node: get(o, v.id), label: d }) }
  }
  for (const pl of placeChoices(env)) out.push({ node: call('count', pl.node), label: `the number of pieces in ${pl.label}` })
  out.push({ node: call('count', ref('players')), label: 'the number of players' })
  for (const f of env.def.functions ?? []) if (f.id) out.push({ node: call(f.id, ...f.params.map(() => 0 as Expr)), label: spaced(f.id) })
  return out
}

function propChoices(env: Env): Choice[] {
  const out: Choice[] = []
  const props = [...knownProps(env.def).keys()]
  for (const pc of pieceChoices(env)) for (const p of props) { const n = get(pc.node, p); const d = describe(n, env); if (d) out.push({ node: n, label: d }) }
  return out
}

/**
 * `me` is nothing in a rule that reacts to a move, a change, a turn, a clock or a standing condition (format reference 13.4: only an
 * action's rules bind it), so what is offered there says `current`, the player whose turn it is, instead.
 */
export function rebindMe<T>(x: T): T {
  if (Array.isArray(x)) return x.map(rebindMe) as unknown as T
  if (x !== null && typeof x === 'object') {
    const o = x as Record<string, unknown>
    if (o['op'] === 'ref' && o['name'] === 'me') return { ...o, name: 'current' } as unknown as T
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rebindMe(v)])) as T
  }
  return x
}

export function choicesFor(env: Env, expect: Expect): Choice[] {
  const list = choicesForRaw(env, expect)
  if (!env.noMe) return list
  const seen = new Set<string>()
  const out: Choice[] = []
  for (const c of list) {
    const node = rebindMe(c.node)
    const k = keyOf(node)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(node === c.node ? c : { node, label: describe(node, env) ?? c.label })
  }
  return out
}

function choicesForRaw(env: Env, expect: Expect): Choice[] {
  switch (expect) {
    case 'place': return placeChoices(env)
    case 'piece': return pieceChoices(env)
    case 'player': return playerChoices(env)
    case 'players': return [{ node: ref('players'), label: 'all players' }, { node: call('opponents', ref('me')), label: 'the other players' }]
    case 'number': return numberChoices(env)
    case 'target': {
      const out: Choice[] = []
      for (const v of env.def.vars) {
        if (v.compute !== undefined) continue
        if (v.scope === 'shared') out.push({ node: ref(v.id), label: v.label || v.id })
        else for (const o of [ref('me'), ref('current'), ...env.playerVars.map(ref)]) { const d = describe(get(o, v.id), env); if (d) out.push({ node: get(o, v.id), label: d }) }
      }
      return out
    }
    case 'any': {
      const seen = new Set<string>(); const out: Choice[] = []
      for (const c of [...propChoices(env), ...numberChoices(env), ...pieceChoices(env), ...playerChoices(env), ...placeChoices(env), ...boardChoices(env)]) { const k = keyOf(c.node); if (!seen.has(k)) { seen.add(k); out.push(c) } }
      return out
    }
  }
}

export const COMPARATORS: { op: string; label: string }[] = [
  { op: '==', label: 'is' }, { op: '!=', label: 'is not' }, { op: '<', label: 'is less than' },
  { op: '<=', label: 'is at most' }, { op: '>', label: 'is more than' }, { op: '>=', label: 'is at least' },
]

export const litOrNumber = (v: string): Expr => (v.trim() !== '' && /^-?\d+$/.test(v.trim()) ? Number(v.trim()) : lit(v))
export { bin, isNot }
