// Plain-words reading of any rule, for the parts the editable sentences do not cover and for the one-line summaries. It never
// fails: whatever the node is, there is a way to say it. The rules for the words:
//   - things are named by their label (a value, a place, a board, a stage); with no label, by the id spaced out ("step targets");
//   - no brackets and no ids in the sentence; a part that has no short phrase is the single chip "worked out by hand";
//   - a name a step made up ("work out the roll") reads as what it is for, or as a tidy version of the name.
// The words are read-only; changing them goes through the editors.
import type { Expr, GameDefinition, Lambda, Stmt } from '../../../../engine/types'
import { isToggleValue, valueNamed } from '../../../../engine/values'
import { Arg, isLambda, isRef, keyOf, readEmptiness, readHasOneOf, readMatchTop } from './ast'
import { type Env, knownProps } from './env'
import { dieOfRoll, rolledBy } from './dice'
import { generalNoun, inNouns, itemsOf, pickClass, placeNoun, singular, tokensIn } from './picks'
import { type Deal, Pattern, directionWord, readDealTo, readDraw, readFaceUp, readEachPainted, readPainted, readPattern, readTop } from './patterns'

type Node = Exclude<Expr, string | number | boolean | null>

/** The chip for a part that cannot be said in a short phrase. It still opens the existing editor. */
export const HAND = 'worked out by hand'
/** A one-line summary is at most this many words before "and N more". */
export const SUMMARY_WORDS = 14
/** Any part of a sentence longer than this many words, or nested deeper than `MAX_DEPTH`, is "worked out by hand". */
const PART_WORDS = 18
let MAX_DEPTH = 5
/** How deep a sentence may nest before it is given up on; a whole expression that was given up on is tried once more, deeper. */
function withDepth<T>(n: number, fn: () => T): T {
  const was = MAX_DEPTH
  MAX_DEPTH = n
  try { return fn() } finally { MAX_DEPTH = was }
}
/** The longest part allowed right now: shorter while a one-line summary is being made. */
let partLimit = PART_WORDS
function withLimit<T>(n: number, fn: () => T): T {
  const was = partLimit
  partLimit = n
  try { return fn() } finally { partLimit = was }
}

const isNode = (n: unknown): n is Node => typeof n === 'object' && n !== null && 'op' in (n as object)
const isHand = (s: string): boolean => s === HAND
const wordCount = (s: string): number => s.split(/\s+/).filter(Boolean).length
const DIR_CODES: Record<string, true> = { n: true, s: true, w: true, e: true, nw: true, ne: true, sw: true, se: true }
const q = (s: string): string => `\u201C${s}\u201D`
const lowerFirst = (t: string): string => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t)
const upperFirst = (t: string): string => (t ? t[0].toUpperCase() + t.slice(1) : t)

// ── Names ────────────────────────────────────────────────────────────────────

/** Where a line of spaces in one direction lies, from its start: every space below it. */
const SIDE_OF: Record<string, string> = { n: 'above', s: 'below', w: 'left of', e: 'right of' }
const WORD_SWAPS: Record<string, string> = { phase: 'stage', idx: 'position', dir: 'direction', dirs: 'directions', pos: 'position', num: 'number' }

/** An id as spaced words: `stepTargets` is "step targets", `turn_total` is "turn total". */
export function spaced(id: string): string {
  const words = id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().toLowerCase().split(/\s+/).filter(Boolean)
  return words.map(w => WORD_SWAPS[w] ?? w).join(' ')
}

/** A label as it reads in a sentence: a trailing note in brackets ("Meadow (5 plots)") is dropped. */
const plainLabel = (label: string): string => label.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()

/** The label of something the game declares, or its id spaced out when it has none. */
function labelOf(label: string | undefined, id: string): string {
  const l = label === undefined ? '' : plainLabel(label)
  return l !== '' ? l : spaced(id)
}

const varOf = (def: GameDefinition, id: string): GameDefinition['vars'][number] | undefined => def.vars.find(v => v.id === id)
const zoneOf = (def: GameDefinition, id: string): GameDefinition['zones'][number] | undefined => def.zones.find(z => z.id === id)
const boardOf = (def: GameDefinition, id: string): NonNullable<GameDefinition['boards']>[number] | undefined => (def.boards ?? []).find(b => b.id === id)

/** A label in the middle of a sentence belonging to a player or a piece ("your money"): common nouns start in lower case. */
const mid = (label: string): string => lowerFirst(label).replace(/^your /, '')

/** A value or place declared by the game, said by its label. */
function declared(def: GameDefinition, id: string): { phrase: string; kind: 'var' | 'zone' | 'board'; player: boolean } | null {
  const v = varOf(def, id); if (v) return { phrase: labelOf(v.label, id), kind: 'var', player: v.scope === 'player' }
  const z = zoneOf(def, id); if (z) return { phrase: labelOf(z.label, id), kind: 'zone', player: z.scope === 'player' }
  const b = boardOf(def, id); if (b) return { phrase: labelOf(b.label, id), kind: 'board', player: b.scope === 'player' }
  return null
}

/** True when a name of a piece property is an on/off switch in the game ("king", "faceUp"). */
function isSwitch(def: GameDefinition, prop: string): boolean {
  for (const c of def.components) {
    const s = valueNamed(c.vars, prop)
    if (s && isToggleValue(s)) return true
  }
  const v = varOf(def, prop)
  return v !== undefined && typeof v.initial === 'boolean'
}

// ── What a name stands for ───────────────────────────────────────────────────

type Kind = 'player' | 'piece' | 'space' | 'link' | 'number' | 'item'

/** What a step made up and kept (`work out x`), for words and for spotting well-known shapes. */
interface Local { phrase: string; value?: Arg; kind?: Kind | null }

interface Cx {
  env: Env
  /** Names in scope: made by a step, a "for each" or a "where". */
  names: Map<string, Local>
  /** Phrases in use by names, so two of the same kind stay apart. */
  used: Set<string>
  /** The whole expression or script being said, for telling what a name is from how it is used. */
  root: unknown
}

const newCx = (env: Env, root: unknown): Cx => ({ env, names: new Map(), used: new Set(), root })

/** The one-letter names rules use for things; a guess for a name whose use does not say what it is. */
const LETTER_KIND: Record<string, Kind> = { p: 'player', c: 'piece', s: 'space', t: 'piece', g: 'piece' }
const withName = (cx: Cx, name: string, local: Local): Cx => ({ ...cx, names: new Map(cx.names).set(name, local), used: new Set(cx.used).add(local.phrase) })

const rememberedKind = (k: 'number' | 'list' | 'piece' | 'player' | 'place'): Kind | null => (k === 'list' ? null : k === 'place' ? 'space' : k)

const ZONE_CALLS = new Set(['allOn'])
const SPACE_CALLS = new Set(['spaces', 'beside', 'linked', 'ray', 'reachable'])
const LINK_CALLS = new Set(['links', 'linksAt', 'linksBetween', 'linksWithin'])
const KEEP_KIND_CALLS = new Set(['filter', 'sortBy', 'take', 'drop', 'reverse', 'distinct', 'without', 'union', 'intersect', 'minBy', 'maxBy', 'first', 'last'])

/** What the members of a list are, when that can be told from how the list is made. */
function elemKind(list: Arg | undefined, cx: Cx): Kind | null {
  if (!isNode(list)) return null
  if (list.op === 'ref') {
    if (list.name === 'players') return 'player'
    const l = cx.names.get(list.name)
    if (l?.value !== undefined && l.value !== list) return elemKind(l.value, cx)
    return zoneOf(cx.env.def, list.name) ? 'piece' : null
  }
  if (list.op === 'get') return zoneOf(cx.env.def, list.prop) ? 'piece' : null
  if (list.op === 'cond') return elemKind(list.then, cx) ?? elemKind(list.else, cx)
  if (list.op === 'list') return list.items.every(i => isNode(i) && i.op === 'lit') ? 'item' : null
  const shape = readPattern(list)
  if (shape && shape.pattern.gives === 'list:space') return 'space'
  if (list.op !== 'call') return null
  if (list.fn === 'opponents' || list.fn === 'teammates') return 'player'
  if (ZONE_CALLS.has(list.fn)) return 'piece'
  if (SPACE_CALLS.has(list.fn)) return 'space'
  if (LINK_CALLS.has(list.fn)) return 'link'
  if (list.fn === 'range') return 'number'
  if (KEEP_KIND_CALLS.has(list.fn)) return elemKind(list.args[0], cx)
  return null
}

/** What a place holds, by the name of the set that starts there ("card" for a place the cards start in); "piece" when it is not one set. */
function topNoun(a: Arg | undefined, cx: Cx): string {
  const zone = isNode(a) && a.op === 'ref' ? a.name : isNode(a) && a.op === 'get' ? a.prop : ''
  return placeNoun(cx.env.def, zone)
}

/** A place itself (a zone, or a space), not a list made from one: first and last of it are its bottom and top piece. */
function isPlace(a: Arg | undefined, cx: Cx): boolean {
  if (!isNode(a)) return false
  if (a.op === 'ref') {
    const l = cx.names.get(a.name)
    if (l?.kind === 'space') return true
    if (l?.value !== undefined && l.value !== a) return isPlace(l.value, cx)
    if (l === undefined && (cx.env.inputVars?.includes(a.name) || cx.env.params.some(x => x.name === a.name))) return (usageKind(a.name, cx.root, cx) ?? (a.name.length === 1 ? LETTER_KIND[a.name] ?? null : null)) === 'space'
    return !!zoneOf(cx.env.def, a.name) || cx.env.placeVars?.includes(a.name) === true
  }
  if (a.op === 'get') return !!zoneOf(cx.env.def, a.prop)
  if (a.op === 'call') return a.fn === 'space' || a.fn === 'spaceOf' || a.fn === 'go'
  return false
}

/** What a single value is, when that can be told from how it is made. */
function valueKind(e: Arg | undefined, cx: Cx): Kind | null {
  if (!isNode(e)) return typeof e === 'number' ? 'number' : null
  if (e.op === 'ref') {
    if (e.name === 'me' || e.name === 'current' || cx.env.playerVars.includes(e.name)) return 'player'
    if (cx.env.pieceVars.includes(e.name) || e.name === 'self') return 'piece'
    const r = cx.env.remembered?.find(x => x.name === e.name)
    if (r && r.kind !== 'list') return rememberedKind(r.kind)
    const l = cx.names.get(e.name)
    return l?.value !== undefined && l.value !== e ? valueKind(l.value, cx) : null
  }
  if (e.op === 'call') {
    if (['spaceOf', 'space', 'go'].includes(e.fn)) return 'space'
    if (['holder', 'on'].includes(e.fn)) return 'piece'
    if (['next', 'prev', 'owner'].includes(e.fn)) return 'player'
    if (['count', 'random', 'sum', 'min', 'max', 'distance', 'indexOf'].includes(e.fn)) return 'number'
    if (['first', 'last'].includes(e.fn) && isPlace(e.args[0], cx)) return 'piece'
    if (['first', 'last', 'at'].includes(e.fn)) return elemKind(e.args[0], cx)
  }
  if (e.op === 'binary' && ['+', '-', '*', '/', '%'].includes(e.operator)) return 'number'
  return null
}

const NOUN_PHRASE: Record<Kind, string> = { player: 'that player', piece: 'that piece', space: 'that space', link: 'that link', number: 'that number', item: 'that one' }
const NOUN: Record<Kind, string> = { player: 'player', piece: 'piece', space: 'space', link: 'link', number: 'number', item: 'one' }
const PLURAL: Record<Kind, string> = { player: 'players', piece: 'pieces', space: 'spaces', link: 'links', number: 'numbers', item: 'the ones' }

/** A name a step or a "for each" makes up, as words: its purpose where it can be told, else a tidy form of the name. */
export function localPhrase(name: string, kind: Kind | null, value: Arg | undefined, used: ReadonlySet<string> = new Set()): string {
  if (/^(roll|die|dice|rolled)/i.test(name) || (isNode(value) && value.op === 'call' && value.fn === 'random')) return 'the roll'
  const tidy = name === 'at' ? 'position' : spaced(name)
  const base = tidy.length >= 3 ? `the ${tidy}` : kind ? NOUN_PHRASE[kind] : NOUN_PHRASE.item
  if (!used.has(base)) return base
  return tidy.length >= 3 ? `the other ${tidy}` : `the other ${NOUN[kind ?? 'item']}`
}

/** Every node under another, for looking at how a name is used. */
function walk(n: unknown, fn: (x: Node) => void): void {
  if (Array.isArray(n)) { n.forEach(x => walk(x, fn)); return }
  if (typeof n !== 'object' || n === null) return
  if ('op' in n) fn(n as Node)
  for (const v of Object.values(n)) walk(v, fn)
}

/** What a loop name is, from how the loop uses it: its player values and names mean a player; piece properties mean a piece. */
function usageKind(name: string, body: unknown, cx: Cx): Kind | null {
  let found: Kind | null = null
  const props = knownProps(cx.env.def)
  walk(body, n => {
    if (found) return
    if (n.op === 'get' && isNode(n.target) && n.target.op === 'ref' && n.target.name === name) {
      if (n.prop === 'name' || n.prop === 'seat' || varOf(cx.env.def, n.prop)?.scope === 'player' || zoneOf(cx.env.def, n.prop)?.scope === 'player') found = 'player'
      else if (props.has(n.prop)) found = 'piece'
      else if (n.prop === 'row' || n.prop === 'col') found = 'space'
    }
    if (n.op === 'binary' && ['+', '-', '*', '/', '%', '<', '>', '<=', '>='].includes(n.operator) && [n.left, n.right].some(x => isNode(x) && x.op === 'ref' && x.name === name)) found = 'number'
    if (n.op === 'call' && n.args.some(a => isNode(a) && a.op === 'ref' && a.name === name)) {
      if (['spaceOf', 'owner', 'zoneOf', 'holder'].includes(n.fn)) found = 'piece'
      else if (n.fn === 'linked') found = 'space'
      else if (['next', 'prev', 'opponents', 'teammates'].includes(n.fn)) found = 'player'
    }
  })
  return found
}

/** A name of a loop or a "where", given the list it runs over and what the loop does with it. */
function loopLocal(name: string, list: Arg | undefined, cx: Cx, body?: unknown): Local {
  const kind = loopKind(name, list, cx, body)
  return { phrase: loopPhrase(name, kind, cx.used), kind }
}

/** What the item of a loop is called inside it: "that piece"; the loop's own name only when nothing says what it is. */
function loopPhrase(name: string, kind: Kind | null, used: ReadonlySet<string>): string {
  if (kind === null || kind === 'item') return localPhrase(name, kind, undefined, used)
  return used.has(NOUN_PHRASE[kind]) ? `the other ${NOUN[kind]}` : NOUN_PHRASE[kind]
}

/** The kind a loop's members are. */
const loopKind = (name: string, list: Arg | undefined, cx: Cx, body?: unknown): Kind | null => elemKind(list, cx) ?? (body === undefined ? null : usageKind(name, body, cx)) ?? (name.length === 1 ? LETTER_KIND[name] ?? null : null)

/** A pick in a sentence is its own name, as the move's Picks list shows it ("Card"), whatever the designer typed. */
export function pickWords(label: string): string {
  const clean = plainLabel(label)
  return clean === '' ? 'Choice' : `${clean.charAt(0).toUpperCase()}${clean.slice(1)}`
}

const EVENT_PHRASES: Record<string, string> = {
  piece: 'the piece that moved', from: 'the place it came from', to: 'the place it went to', old: 'the old value', new: 'the new value',
  player: 'the player', previous: 'the previous player', action: 'the action that was done', thing: 'the thing that changed',
}

/** A name that is a plain word of the game's own: "you", a value, a place, a choice, a made-up name. */
function refPhrase(name: string, cx: Cx): string {
  const env = cx.env
  const subject = env.subjects?.[name]
  if (subject) return subject.word
  const local = cx.names.get(name)
  if (local) return local.phrase
  switch (name) {
    case 'me': return 'you'
    // When a turn starts, the player whose turn it is is who the rule is about: "they", "their Score".
    case 'current': return cx.env.events.includes('previous') ? 'they' : 'the current player'
    case 'players': return 'all players'
    case 'self': return 'this piece'
    case 'phase': return 'the current stage'
    case 'order': return 'the players in turn order'
    case 'option': return 'the options'
    case 'all': return 'all players'
  }
  const p = env.params.find(x => x.name === name)
  if (p) return p.kind === 'amounts' ? (env.params.filter(x => x.kind === 'amounts').length > 1 ? `the amounts chosen for ${q(plainLabel(p.label))}` : 'the amounts chosen') : pickWords(p.label)
  if (env.events.includes(name) && (env.eventWords?.[name] ?? EVENT_PHRASES[name])) return env.eventWords?.[name] ?? EVENT_PHRASES[name]
  const r = env.remembered?.find(x => x.name === name)
  if (r) return localPhrase(name, rememberedKind(r.kind), undefined, cx.used)
  // A calculation's own typed input is called by its name: "the piece", "the space".
  if (env.selfCalc !== undefined && env.inputVars?.includes(name) && (env.pieceVars.includes(name) || env.playerVars.includes(name) || env.placeVars?.includes(name))) return `the ${spaced(name)}`
  if (env.playerVars.includes(name)) return name === 'player' ? 'the player' : name === 'previous' ? 'the previous player' : 'that player'
  if (env.pieceVars.includes(name)) return name === 'piece' ? 'the piece that moved' : 'that piece'
  if (env.placeVars?.includes(name)) return 'that space'
  const d = declared(env.def, name)
  if (d && !d.player) return d.phrase
  const kind = usageKind(name, cx.root, cx) ?? (name.length === 1 ? LETTER_KIND[name] ?? null : null)
  if (env.numberVars.includes(name) && !env.inputVars?.includes(name)) return 'the roll'
  if (env.inputVars?.includes(name)) return localPhrase(name, kind, undefined, cx.used)
  return d ? d.phrase : localPhrase(name, kind, undefined, cx.used)
}

// ── Arithmetic and comparisons ───────────────────────────────────────────────

const COMPARE: Record<string, string> = { '==': 'is', '!=': 'is not', '<': 'is less than', '<=': 'is at most', '>': 'is more than', '>=': 'is at least' }
const NEGATED: Record<string, string> = { '==': '!=', '!=': '==', '<': '>=', '<=': '>', '>': '<=', '>=': '<' }
const ARITH = new Set(['+', '-', '*', '/', '%'])
const SMALL = ['no', 'one', 'two', 'three', 'four', 'five']

const numberWord = (n: number): string => (Number.isInteger(n) && n >= 1 && n <= 5 ? SMALL[n] : String(n))

/** The shapes that read as one phrase however much is written inside them (they are the building blocks of a long list or test). */
const ROOMY = new Set(['spacesFrom', 'between', 'foeBetween', 'listIf'])

/** How deep a node nests: a name or a number is 0. */
function depth(e: Arg | undefined): number {
  if (!isNode(e)) return 0
  // A named shape is one phrase: it is as deep as the things in its blanks.
  const shape = readPattern(e)
  if (shape && ROOMY.has(shape.pattern.id) && !Object.values(shape.blanks).includes(e as Expr)) return 1 + Math.max(0, ...Object.values(shape.blanks).map(depth))
  switch (e.op) {
    case 'lit': case 'ref': return 0
    case 'get': return depth(e.target) === 0 ? 0 : 1 + depth(e.target)
    case 'unary': return 1 + depth(e.operand)
    case 'binary': return readEmptiness(e) ? 1 + depth(readEmptiness(e)?.place) : 1 + Math.max(depth(e.left), depth(e.right))
    case 'cond': return 1 + Math.max(depth(e.if), depth(e.then), depth(e.else))
    case 'list': return e.items.length === 0 ? 0 : 1 + Math.max(...e.items.map(depth))
    case 'call': return 1 + Math.max(0, ...e.args.map(a => (isLambda(a) ? depth(a.body) : depth(a))))
  }
}

export function isTextish(e: Arg): boolean {
  if (!isNode(e)) return typeof e === 'string'
  if (e.op === 'lit') return true
  if (e.op === 'call') return e.fn === 'str' || e.fn === 'join' || e.fn === 'upper' || e.fn === 'lower'
  if (e.op === 'binary' && e.operator === '+') return isTextish(e.left) || isTextish(e.right)
  return false
}

function plusChain(e: Arg): Arg[] {
  return isNode(e) && e.op === 'binary' && e.operator === '+' ? [...plusChain(e.left), ...plusChain(e.right)] : [e]
}

const lam = (a: Arg | undefined): Lambda | null => (a !== undefined && isLambda(a) ? a : null)

/** A user's own calculation by its id. */
const userFn = (def: GameDefinition, fn: string): { params: string[] } | undefined => (def.functions ?? []).find(f => f.id === fn)

/** Wraps a phrase: a part that is deep or long is the chip instead; two chips in one phrase make the whole phrase the chip. */
function fit(parts: string[], build: () => string, e?: Arg): string {
  if (parts.filter(isHand).length >= 2) return HAND
  if (e !== undefined && depth(e) > MAX_DEPTH) return HAND
  const s = build()
  return wordCount(s) > partLimit ? HAND : s
}

// ── One expression ───────────────────────────────────────────────────────────

/** One expression in plain words. Always returns something. */
export function sayExpr(e: Arg | undefined, env: Env): string {
  const t = inNouns(say(e, newCx(env, e)), env.def)
  if (!isHand(t)) return t
  // Too long to say in one go: said anyway, deeper and longer, with its middle left out ("spaces of Board where … is empty").
  const long = inNouns(withDepth(12, () => withLimit(80, () => say(e, newCx(env, e)))), env.def)
  return isHand(long) || long.includes(HAND) ? t : squeeze(long)
}

/** A long phrase with its middle left out: the start says what it is, the end says what it is about. */
function squeeze(text: string, head = 11, tail = 8): string {
  const w = text.split(/\s+/)
  if (w.length <= head + tail + 2) return text
  const a = w.slice(0, head).join(' ')
  const b = w.slice(-tail).join(' ')
  // Never cut inside a quotation.
  const open = (t: string): boolean => (t.match(/\u201C/g) ?? []).length !== (t.match(/\u201D/g) ?? []).length
  return open(a) || open(b) ? HAND : `${a} \u2026 ${b}`
}

const sayRoll = (e: Arg, cx: Cx): string | null => { const die = dieOfRoll(cx.env.def, e); return die ? `the roll of the ${spaced(die.id)}` : null }

function say(e: Arg | undefined, cx: Cx): string {
  if (e === undefined) return 'something'
  if (typeof e === 'number') return String(e)
  if (typeof e === 'boolean') return e ? 'yes' : 'no'
  if (e === null) return 'nothing'
  if (typeof e === 'string') return e
  if (isLambda(e)) return say(e.body, cx)
  switch (e.op) {
    case 'lit': return q(e.value)
    case 'ref': return refPhrase(e.name, cx)
    case 'get': return sayRoll(e, cx) ?? sayGet(e, cx)
    case 'unary': return sayNot(e, cx)
    case 'binary': return sayBinary(e, cx)
    case 'cond': {
      const parts = [say(e.then, cx), cnd(e.if, cx), say(e.else, cx)]
      return fit(parts, () => `${parts[0]} if ${parts[1]}, otherwise ${parts[2]}`, e)
    }
    case 'list': {
      if (e.items.length === 0) return 'an empty list'
      const parts = e.items.map(i => say(i, cx))
      if (e.items.length > 4) return `a list of ${e.items.length} things`
      // Directions are said as the board says them: "up, down, left, right".
      const dirs = e.items.map(i => (isNode(i) && i.op === 'lit' && typeof i.value === 'string' && i.value in DIR_CODES ? directionWord(i.value) : null))
      if (dirs.every(d => d !== null)) return dirs.join(', ')
      return fit(parts, () => `the list ${parts.join(', ')}`)
    }
    case 'call': return sayRoll(e, cx) ?? sayPattern(e, cx) ?? sayCall(e, cx)
  }
}

/** A pattern read from its table: its sentence with each blank said. null when no row reads this node. */
function sayPattern(e: Node, cx: Cx): string | null {
  const r = readPattern(e)
  if (!r) return null
  const parts = r.pattern.say(r.blanks).map(t => (typeof t === 'string' ? t : sayBlank(r.pattern, t.blank, r.blanks[t.blank], cx) + (t.after ?? '')))
  return ROOMY.has(r.pattern.id) ? withLimit(partLimit + 10, () => fit(parts, () => parts.join(' '))) : fit(parts, () => parts.join(' '))
}
function sayBlank(p: Pattern, key: string, v: Arg | undefined, cx: Cx): string {
  if (p.blanks.find(b => b.key === key)?.as === 'dir' && isNode(v) && v.op === 'lit') return directionWord(v.value)
  if (p.blanks.find(b => b.key === key)?.as === 'dirs' && isNode(v) && v.op === 'list') return v.items.map(i => (isNode(i) && i.op === 'lit' ? directionWord(i.value) : say(i, cx))).join(' and ')
  return say(v, cx)
}

/** The thing a property belongs to, as a possessive: "your", "that piece’s". */
function possessive(target: Expr, cx: Cx): string {
  if (isNode(target) && target.op === 'ref' && target.name === 'me') return 'your'
  if (isNode(target) && target.op === 'ref' && target.name === 'current' && cx.env.events.includes('previous')) return 'their'
  const t = say(target, cx)
  return t.endsWith('s') && !/ss$/.test(t) ? `${t}\u2019` : `${t}\u2019s`
}

function propWords(prop: string, cx: Cx, ownedByPlayer: boolean): string {
  const d = declared(cx.env.def, prop)
  if (d && (d.kind !== 'board' || d.player)) return ownedByPlayer ? mid(d.phrase) : d.phrase
  return spaced(prop)
}

function sayGet(e: Extract<Node, { op: 'get' }>, cx: Cx): string {
  const t = e.target
  const prop = e.prop
  const sub = isNode(t) && t.op === 'ref' ? cx.env.subjects?.[t.name] : undefined
  if (sub) return `${sub.word}\u2019s ${spaced(prop)}`
  if (prop === 'index' && isNode(t)) {
    const inner = say(t, cx)
    return fit([inner], () => `the position of ${inner}`)
  }
  if (prop === 'label') return fit([say(t, cx)], () => `the name of ${say(t, cx)}`)
  // The piece a rule is about has one owner: "its owner".
  if (prop === 'owner' && isNode(t) && t.op === 'ref' && t.name === 'piece' && cx.env.events.includes('piece')) return 'its owner'
  const simple = isNode(t) && t.op === 'ref'
  if (simple) {
    const who = possessive(t, cx)
    const d = declared(cx.env.def, prop)
    return `${who} ${d && (d.kind !== 'board' || d.player) ? (d.player || t.name === 'me' ? mid(d.phrase) : d.phrase) : prop === 'name' || prop === 'seat' ? prop : spaced(prop)}`
  }
  const inner = say(t, cx)
  // A player reached by turn order owns it: "the next player's Hand", not "the Hand of the next player".
  if (isNode(t) && t.op === 'call' && (t.fn === 'next' || t.fn === 'prev' || (t.fn === 'at' && typeof t.args[1] === 'number' && t.args[1] < 4 && inner.startsWith('the '))) && declared(cx.env.def, prop)?.player === true) return fit([inner], () => `${inner}\u2019s ${propWords(prop, cx, false)}`, e)
  return fit([inner], () => `the ${propWords(prop, cx, false)} of ${inner}`, e)
}

/** A condition: an on/off property says "that piece is king" rather than naming it as a value. */
function cnd(e: Arg | undefined, cx: Cx): string {
  if (isNode(e) && e.op === 'get' && isSwitch(cx.env.def, e.prop)) {
    const who = say(e.target, cx)
    return fit([who], () => `${who} is ${spaced(e.prop)}`)
  }
  return say(e, cx)
}

/** What a calculation's answer being full or empty is called: "has jump landings", "has no jump landings". */
export function hasPhrase(fn: string, some: boolean, plural = false): string {
  const rest = spaced(fn).replace(/^has /, '')
  return `${plural ? 'have' : 'has'} ${some ? '' : 'no '}${rest}`
}

/** A user's own calculation said as a short phrase: "step targets for the chosen piece"; a "has ..." one with a subject: "you have no jump". */
function sayUser(fn: string, args: Arg[], cx: Cx, form: 'plain' | 'not' | 'empty' | 'some'): string {
  const name = spaced(fn)
  const parts = args.map(a => say(a, cx))
  const joiner = /\b(for|of|in|at|on|with)$/.test(name) ? '' : ' for'
  const who = parts.length === 0 ? '' : `${joiner} ${parts.join(' and ')}`
  const m = /^(has|is|can) (.+)$/.exec(name)
  const build = (): string => {
    if (parts.length === 1 && !/\b(for|of|in|at|on|with)$/.test(name) && (form === 'empty' || form === 'some')) return `${parts[0]} ${hasPhrase(fn, form === 'some', parts[0] === 'you' || /players$/.test(parts[0]))}`
    if (form === 'empty') return `no ${name}${who}`
    if (form === 'some') return `there are ${name}${who}`
    if (m && parts.length >= 1 && form !== 'plain' || m && parts.length >= 1) {
      const subj = parts[0]
      const more = parts.length > 1 ? ` for ${parts.slice(1).join(' and ')}` : ''
      const plural = subj === 'you' || /players$/.test(subj)
      const neg = form === 'not'
      if (m[1] === 'has') return `${subj} ${plural ? 'have' : 'has'} ${neg ? 'no' : 'a'} ${m[2]}${more}`
      if (m[1] === 'can') return `${subj} ${neg ? 'cannot' : 'can'} ${m[2]}${more}`
      return `${subj} ${plural && subj === 'you' ? 'are' : 'is'} ${neg ? 'not ' : ''}${m[2]}${more}`
    }
    if (m && form === 'not') return m[1] === 'can' ? `cannot ${m[2]}` : `not ${name}`
    return form === 'not' ? `not ${name}${who}` : `${name}${who}`
  }
  return fit(parts, build)
}

/** A test of nothing but the item, that a calculation of the item has something: `count(jumpLandings(x)) > 0`. */
function userHasTest(l: Lambda | null): { fn: string; some: boolean } | null {
  const r = l ? readEmptiness(l.body) : null
  const u = r?.place
  return l && r && isNode(u) && u.op === 'call' && u.args.length === 1 && isRef(u.args[0], l.param) ? { fn: u.fn, some: !r.empty } : null
}

/** "one of your pieces on Board has jump landings", "none of …", "every player has …": a quantifier over a list, when the test says what the item has. */
function sayQuantUser(quant: 'any' | 'all' | 'none', call: Extract<Node, { op: 'call' }>, cx: Cx): string | null {
  const l = lam(call.args[1])
  const uh = userHasTest(l)
  if (!uh || !userFn(cx.env.def, uh.fn)) return null
  const list = say(call.args[0], cx)
  if (isHand(list)) return null
  const pred = (plural: boolean): string => hasPhrase(uh.fn, uh.some, plural)
  const named = isNode(call.args[0]) && readPattern(call.args[0])?.pattern.gives.startsWith('list:') === true
  const ek = isNode(call.args[0]) ? elemKind(call.args[0], cx) : null
  const who = list === 'all players' ? 'player' : named || ek === null || ek === 'item' ? null : NOUN[ek]
  if (who !== null) return `${quant === 'any' ? 'some' : quant === 'all' ? 'every' : 'no'} ${who}${list === 'all players' ? '' : ` in ${list}`} ${pred(false)}`
  if (!named) return null
  return quant === 'all' ? `all of ${list} ${pred(true)}` : `${quant === 'any' ? 'one' : 'none'} of ${list} ${pred(false)}`
}

function sayNot(e: Extract<Node, { op: 'unary' }>, cx: Cx): string {
  if (e.operator !== '!') {
    const inner = say(e.operand, cx)
    return fit([inner], () => `minus ${inner}`)
  }
  const o = e.operand
  if (isNode(o) && o.op === 'call' && o.fn === 'any' && o.args.length === 2) {
    const t = sayQuantUser('none', o, cx)
    if (t !== null) return t
    // "Follow if you can": nothing of one's own would match either.
    const l = o.args[1]
    const match = isLambda(l) ? readMatchTop(l.body) : null
    if (match && match.cols.length > 0 && match.rest.length === 0) return `you have no ${generalNoun(cx.env.def)} of that ${match.cols.map(spaced).join(' or ')}`
  }
  if (isNode(o) && o.op === 'binary' && readEmptiness(o)) return sayEmptiness({ ...o, operator: o.operator === '==' ? '>' : '==' }, cx) ?? HAND
  if (isNode(o) && o.op === 'call') {
    const f = userFn(cx.env.def, o.fn)
    if (f && o.args.length === f.params.length) return sayUser(o.fn, o.args, cx, 'not')
  }
  if (isNode(o) && o.op === 'get' && isSwitch(cx.env.def, o.prop)) {
    const who = say(o.target, cx)
    return fit([who], () => `${who} is not ${spaced(o.prop)}`)
  }
  if (isNode(o) && o.op === 'binary' && NEGATED[o.operator]) return sayBinary({ ...o, operator: NEGATED[o.operator] }, cx)
  const inner = say(o, cx)
  return fit([inner], () => `not ${inner}`, e)
}

/** `count(x) == 0` (x is empty) and `count(x) > 0` (x is not empty). */
function sayEmptiness(e: Extract<Node, { op: 'binary' }>, cx: Cx): string | null {
  const r = readEmptiness(e)
  if (!r) return null
  const u = r.place
  if (isNode(u) && u.op === 'call' && userFn(cx.env.def, u.fn)) return sayUser(u.fn, u.args, cx, r.empty ? 'empty' : 'some')
  const inner = say(u, cx)
  // A space the move picks: "Space has a piece", not "Space is not empty".
  const spacePick = !r.empty && isRef(u) && (cx.names.get((u as { name: string }).name)?.kind === 'space' || cx.env.params.some(p => p.name === (u as { name: string }).name && pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, cx.env.def) === 'space'))
  if (spacePick) return fit([inner], () => `${inner} has a ${generalNoun(cx.env.def)}`)
  return fit([inner], () => `${inner} is ${r.empty ? '' : 'not '}empty`)
}

const HAS: Record<string, string> = { '>=': 'has at least', '>': 'has more than', '<=': 'has at most', '<': 'has fewer than', '==': 'has exactly' }

/** `count(x) >= 2`: "Pile has at least 2 cards", not "the number of cards in Pile is at least 2". */
function sayHasCount(e: Extract<Node, { op: 'binary' }>, cx: Cx): string | null {
  const l = e.left
  const lead = HAS[e.operator]
  if (!lead || typeof e.right !== 'number' || !isNode(l) || l.op !== 'call' || l.fn !== 'count' || l.args.length !== 1 || userFn(cx.env.def, 'count')) return null
  const x = l.args[0]
  if (isRef(x, 'players')) return null
  const k = elemKind(x, cx)
  const n = e.right
  const noun = k === 'player' ? 'player' : k === 'space' ? 'space' : k === 'link' ? 'link' : k === 'piece' ? 'piece' : 'item'
  const inner = say(x, cx)
  if (isHand(inner)) return HAND
  return fit([inner], () => `${inner} ${lead} ${n} ${noun}${n === 1 ? '' : 's'}`)
}

/** "None of your pieces has jump landings" and "none of your pieces has step targets" about the same list are one thing: "none of your pieces has jump landings or step targets". */
function sayNoneOfEach(items: Arg[], cx: Cx): string | null {
  const read = items.map(i => {
    const o = isNode(i) && i.op === 'unary' && i.operator === '!' ? (i as { operand: Arg }).operand : null
    if (!isNode(o) || o.op !== 'call' || o.fn !== 'any' || o.args.length !== 2) return null
    const uh = userHasTest(lam(o.args[1]))
    return uh && uh.some && userFn(cx.env.def, uh.fn) ? { list: keyOf(o.args[0] as Expr), fn: uh.fn } : null
  })
  if (items.length < 2 || read.some(r => r === null) || new Set(read.map(r => r?.list)).size !== 1) return null
  const first = say(items[0], cx)
  const tail = hasPhrase(read[0]!.fn, true)
  const rest = read.map(r => spaced(r!.fn).replace(/^has /, ''))
  return first.endsWith(tail) ? `${first.slice(0, -tail.length)}has ${rest.join(' or ')}` : null
}

function sayBinary(e: Extract<Node, { op: 'binary' }>, cx: Cx): string {
  const op = e.operator
  const pat = sayPattern(e, cx)
  if (pat !== null) return pat
  const empty = sayEmptiness(e, cx)
  if (empty !== null) return empty
  const has = sayHasCount(e, cx)
  if (has !== null) return has
  if (op === '+' && isTextish(e)) {
    const parts = plusChain(e).map(x => (isNode(x) && x.op === 'lit' ? q(x.value) : isNode(x) && x.op === 'call' && x.fn === 'str' ? say(x.args[0], cx) : say(x, cx)))
    return fit(parts, () => `the text ${parts.join(', then ')}`, e)
  }
  if (op === '&&' || op === '||') {
    const items: Arg[] = []
    const flat = (x: Arg): void => { if (isNode(x) && x.op === 'binary' && x.operator === op) { flat(x.left); flat(x.right) } else items.push(x) }
    flat(e)
    const merged = op === '&&' ? sayNoneOfEach(items, cx) : null
    if (merged !== null) return merged
    const parts = items.map(i => cnd(i, cx))
    const word = op === '&&' ? 'and' : 'or'
    if (parts.filter(isHand).length >= 2) return HAND
    const s = parts.length === 2 ? `${parts[0]} ${word} ${parts[1]}` : `${parts.slice(0, -1).join(', ')} ${word} ${parts[parts.length - 1]}`
    return wordCount(s) > partLimit + 6 ? HAND : s
  }
  if (depth(e) > MAX_DEPTH) return HAND
  const l = say(e.left, cx)
  const r = say(e.right, cx)
  if (COMPARE[op]) {
    // "a list is empty" and "x is nothing" read better than a count compared to nothing.
    const verb = /^(they|you)$/i.test(l) ? COMPARE[op].replace(/^is\b/, 'are') : COMPARE[op]
    return fit([l, r], () => `${l} ${verb} ${r}`)
  }
  if (ARITH.has(op)) {
    const rn = typeof e.right === 'number' ? e.right : null
    if (op === '+' && rn !== null && rn > 0 && rn <= 5) return fit([l], () => `${numberWord(rn)} more than ${l}`)
    if (op === '-' && rn !== null && rn > 0 && rn <= 5) return fit([l], () => `${numberWord(rn)} less than ${l}`)
    if (op === '+' && typeof e.left === 'number' && e.left > 0 && e.left <= 5) return fit([r], () => `${numberWord(e.left as number)} more than ${r}`)
    const word = op === '+' ? 'plus' : op === '-' ? 'minus' : op === '*' ? 'times' : op === '/' ? 'divided by' : 'left over after dividing by'
    if (isNode(e.left) && e.left.op === 'binary' && ARITH.has(e.left.operator) || isNode(e.right) && e.right.op === 'binary' && ARITH.has(e.right.operator)) return HAND
    return fit([l, r], () => `${l} ${word} ${r}`)
  }
  return fit([l, r], () => `${l} ${op} ${r}`)
}

/** "1 to 7" when a list is `range(1, 7)`. */
function rangeOf(list: Arg | undefined, cx: Cx): string | null {
  if (!isNode(list) || list.op !== 'call' || list.fn !== 'range' || list.args.length !== 2) return null
  return `${say(list.args[0], cx)} to ${say(list.args[1], cx)}`
}

/** A test that asks only about the item of "only those that…": "are empty", "have a piece", "have one of yours". */
function ownTest(l: Lambda, cx: Cx): string | null {
  const own = (n: unknown): boolean => isRef(n, l.param)
  const em = readEmptiness(l.body)
  if (em && own(em.place)) return em.empty ? 'are empty' : `have a ${generalNoun(cx.env.def)}`
  const one = readHasOneOf(l.body)
  if (one && own(one.space) && isRef(one.who, 'me')) return 'have one of yours'
  return null
}

/** `at(L, (indexOf(L, X) + 1) % count(L))`: the one after X in L, coming back to the start at the end. Returns X. */
function ringNext(list: Arg | undefined, idx: Arg | undefined): Arg | null {
  if (!isNode(idx) || idx.op !== 'binary' || idx.operator !== '%' || !isNode(idx.left) || idx.left.op !== 'binary' || idx.left.operator !== '+' || idx.left.right !== 1) return null
  const pos = idx.left.left
  if (!isNode(pos) || pos.op !== 'call' || pos.fn !== 'indexOf' || keyOf(pos.args[0]) !== keyOf(list)) return null
  const n = idx.right
  return isNode(n) && n.op === 'call' && n.fn === 'count' && keyOf(n.args[0]) === keyOf(list) ? pos.args[1] ?? null : null
}

/** " in your hand", " of Board" (the spaces of a board), or nothing for everyone. */
function within(node: Arg | undefined, list: string): string {
  if (list === 'all players') return ''
  if (isNode(node) && node.op === 'call' && node.fn === 'spaces' && list.startsWith('every space of ')) return ` of ${list.slice('every space of '.length)}`
  return ` in ${list}`
}

function sayCall(e: Extract<Node, { op: 'call' }>, cx: Cx): string {
  const { fn, args } = e
  if (depth(e) > MAX_DEPTH + 1) return HAND
  const def = cx.env.def
  const uf = userFn(def, fn)
  if (uf && args.length === uf.params.length) return sayUser(fn, args, cx, 'plain')
  const a = (i: number): string => say(args[i], cx)
  const l = lam(args[1])
  const inLoop = (): { cx2: Cx; list: string; kind: Kind | null } => {
    const list = a(0)
    const kind = l ? loopKind(l.param, args[0], cx, l.body) : null
    return { cx2: l ? withName(cx, l.param, { phrase: loopPhrase(l.param, kind, cx.used), kind }) : cx, list, kind }
  }
  const body = (c2: Cx): string => (l ? say(l.body, c2) : '')
  const wrap = (...parts: string[]) => (build: () => string): string => fit(parts, build, e)
  switch (fn) {
    // lists
    case 'count': {
      if (l) { const { cx2, list } = inLoop(); const b = body(cx2); if (isHand(b)) return HAND; return wrap(list, b)(() => `how many in ${list} where ${b}`) }
      const x = args[0]
      if (isNode(x) && x.op === 'ref' && x.name === 'players') return 'the number of players'
      const k = elemKind(x, cx)
      const inner = a(0)
      return wrap(inner)(() => `the number of ${k === 'player' ? 'players' : k === 'space' ? 'spaces' : k === 'link' ? 'links' : k === 'piece' ? 'pieces' : 'items'} in ${inner}`)
    }
    case 'first': { const x = a(0); const place = isPlace(args[0], cx); return wrap(x)(() => (place ? `the bottom ${topNoun(args[0], cx)} of ${x}` : x === 'all players' ? 'the first player' : `the first of ${x}`)) }
    case 'last': { const x = a(0); const place = isPlace(args[0], cx); return wrap(x)(() => (place ? `the top ${topNoun(args[0], cx)} of ${x}` : x === 'all players' ? 'the last player' : `the last of ${x}`)) }
    case 'first': if (args.length === 1 && isPlace(args[0], cx)) { const x = a(0); return wrap(x)(() => `the first ${topNoun(args[0], cx)} in ${x}`) } break
    case 'at': {
      const x = a(0); const i = a(1)
      const nextIn = ringNext(args[0], args[1])
      if (nextIn) { const after = say(nextIn, cx); return wrap(x, after)(() => `the one after ${after} in ${x}, going round`) }
      if (args[1] === 0) return wrap(x)(() => (x === 'all players' ? 'the first player' : `the first of ${x}`))
      const nth = typeof args[1] === 'number' ? ['first', 'second', 'third', 'fourth'][args[1]] : undefined
      if (nth !== undefined && x === 'all players') return `the ${nth} player`
      return wrap(x, i)(() => `the item at position ${i} of ${x}`)
    }
    case 'indexOf': { const x = a(0); const i = a(1); return wrap(x, i)(() => `the position of ${i} in ${x}`) }
    case 'contains': { const x = a(0); const i = a(1); return wrap(x, i)(() => `${x} includes ${i}`) }
    case 'flatten': { const x = a(0); return wrap(x)(() => `all of ${x} joined into one list`) }
    case 'reverse': { const x = a(0); return wrap(x)(() => `${x} in the opposite order`) }
    case 'distinct': { const x = a(0); return wrap(x)(() => `${x} without repeats`) }
    case 'take': { const x = a(0); const n = a(1); return wrap(x, n)(() => `the first ${n} of ${x}`) }
    case 'drop': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x} without its first ${n}`) }
    case 'range': { const x = a(0); const n = a(1); return wrap(x, n)(() => `the numbers from ${x} to ${n}`) }
    case 'without': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x} without ${n}`) }
    case 'setAt': { const x = a(0); const i = a(1); const v = a(2); return wrap(x, i, v)(() => `${x} with position ${i} replaced by ${v}`) }
    case 'intersect': { const x = a(0); const n = a(1); return wrap(x, n)(() => `what ${x} and ${n} both have`) }
    case 'union': { const x = a(0); const n = a(1); return wrap(x, n)(() => `everything in ${x} or ${n}`) }
    case 'repeat': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x} repeated ${n} times`) }
    // queries
    case 'filter': {
      const { cx2, list, kind } = inLoop(); const b = body(cx2)
      if (isHand(b)) return HAND
      const uh = userHasTest(l)
      const named = isNode(args[0]) && readPattern(args[0])?.pattern.gives.startsWith('list:') === true
      if (uh && named) return wrap(list)(() => `${list} that ${hasPhrase(uh.fn, uh.some, true)}`)
      // "the spaces of Board that are empty": a test of nothing but the item itself reads as what the item is.
      const own = l && kind === 'space' ? ownTest(l, cx) : null
      if (own !== null && isNode(args[0]) && ROOMY.has(readPattern(args[0])?.pattern.id ?? '')) return withLimit(partLimit + 10, () => wrap(list)(() => `${list}, those that ${own}`))
      if (own !== null) return wrap(list)(() => `the ${PLURAL.space}${within(args[0], list)} that ${own}`)
      const r = rangeOf(args[0], cx)
      // The test may fill the whole allowance; the words leading into it (the spaces of Board where) do not count against it.
      return withLimit(partLimit + 6, () => wrap(list, b)(() => `${r ? `the numbers from ${r}` : named ? list : `${kind ? PLURAL[kind] : 'the ones'}${within(args[0], list)}`} where ${b}`))
    }
    case 'map': {
      if (!l) { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x}, each as ${n}`) }
      const { cx2, list } = inLoop(); const b = body(cx2)
      return wrap(list, b)(() => `${b}, for each one in ${list}`)
    }
    case 'any': case 'all': {
      // "every space in a line from that space going down has a disc": a test of nothing but the item, over a line of spaces.
      const line = isNode(args[0]) && args[0].op === 'call' && args[0].fn === 'ray' && args[0].args.length === 2 && !lam(args[0].args[1]) ? args[0] : null
      const own = l && line ? ownTest(l, cx) : null
      if (line && own !== null) {
        const ray = say(line as Arg, cx)
        const dir = (line.args[1] as Arg)
        const side = isNode(dir) && dir.op === 'lit' && typeof dir.value === 'string' ? SIDE_OF[dir.value] : undefined
        // A straight line is a side: "every space below Space has a disc".
        const where = side ? `${side} ${say(line.args[0] as Arg, cx)}` : ray.replace(/^the spaces /, '')
        return wrap(ray)(() => `${fn === 'any' ? 'some' : 'every'} space ${where} ${own.replace(/^are /, 'is ').replace(/^have /, 'has ')}`)
      }
      const quant = sayQuantUser(fn === 'any' ? 'any' : 'all', e, cx)
      if (quant !== null) return quant
      const { cx2, list, kind } = inLoop(); const b = body(cx2)
      if (isHand(b)) return HAND
      const some = fn === 'any'
      const who = kind ? NOUN[kind] : null
      const r = rangeOf(args[0], cx)
      return wrap(list, b)(() => `${some ? 'some' : 'every'} ${r ? `number from ${r}` : `${who ?? 'one'}${within(args[0], list)}`} where ${b}`)
    }
    case 'sum': {
      if (!l) { const x = a(0); return wrap(x)(() => `the total of ${x}`) }
      const { cx2, list } = inLoop(); const b = body(cx2); if (isHand(b)) return HAND; return wrap(list, b)(() => `the total of ${b} over ${list}`) }
    case 'maxBy': { const { cx2, list } = inLoop(); const b = body(cx2); if (isHand(b)) return HAND; return wrap(list, b)(() => `the one in ${list} with the most ${b}`) }
    case 'minBy': { const { cx2, list } = inLoop(); const b = body(cx2); if (isHand(b)) return HAND; return wrap(list, b)(() => `the one in ${list} with the least ${b}`) }
    case 'sortBy': { const { cx2, list } = inLoop(); const b = body(cx2); if (isHand(b)) return HAND; return wrap(list, b)(() => `${list} sorted by ${b}, smallest first`) }
    // zones and pieces
    case 'on': { const x = a(0); return wrap(x)(() => `what sits on ${x}`) }
    case 'holder': { const x = a(0); return wrap(x)(() => `the piece ${x} sits on`) }
    case 'allOn': { const x = a(0); return wrap(x)(() => `every piece on ${x}`) }
    case 'zoneOf': { const x = a(0); return wrap(x)(() => `the place ${x} is in`) }
    case 'owner': { const x = a(0); return wrap(x)(() => `the player whose place ${x} is in`) }
    case 'ask': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${n} of ${x}`) }
    case 'modified': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${n} after ${x} changes`) }
    // boards
    case 'spaces': { const x = a(0); return wrap(x)(() => `every space of ${x}`) }
    case 'beside': { const x = a(0); const k = args[1] === undefined ? '' : a(1); return wrap(x, k)(() => `the spaces beside ${x}${k ? ` (${k})` : ''}`) }
    case 'linksWithin': { const x = a(0); const k = args[1] === undefined ? '' : a(1); return wrap(x, k)(() => `the ${k ? `${k} ` : ''}links inside ${x}`) }
    case 'links': { const x = a(0); const k = args[1] === undefined ? '' : a(1); return wrap(x, k)(() => `every ${k ? `${k} ` : ''}link of ${x}`) }
    case 'space': {
      const board = a(0)
      if (args.length >= 3) { const r = a(1); const c = a(2); return wrap(board, r, c)(() => `the space of ${board} in row ${r} and column ${c}`) }
      const n = a(1); return wrap(board, n)(() => `space ${n} of ${board}`)
    }
    case 'link': { const x = a(0); const n = a(1); return wrap(x, n)(() => `link ${n} of ${x}`) }
    case 'linked': { const x = a(0); return wrap(x)(() => `the spaces next to ${x}`) }
    case 'ray': {
      const x = a(0)
      const t = lam(args[1])
      const k = args[1] === undefined || t ? '' : a(1)
      // A direction is "going down"; a list of directions worked out ("directions to move for Piece") is "in each of" them.
      const going = /^(the )?directions?\b/.test(k) ? ` in each of ${k.startsWith('the ') ? k : `the ${k}`}` : ` going ${k}`
      return wrap(x, k)(() => `the spaces in a line from ${x}${k ? going : t ? ' by a step of its own' : ''}`)
    }
    case 'turn': { const x = a(0); const d = a(1); const n = a(2); return wrap(x, d, n)(() => `${d} turned ${n} steps round on ${x}`) }
    case 'linksAt': { const x = a(0); const k = args[1] === undefined ? '' : a(1); return wrap(x, k)(() => `the ${k ? `${k} ` : ''}links touching ${x}`) }
    case 'ends': { const x = a(0); return wrap(x)(() => `the two spaces ${x} joins`) }
    case 'linksBetween': { const x = a(0); const n = a(1); return wrap(x, n)(() => `the links between ${x} and ${n}`) }
    case 'distance': {
      const x = a(0); const n = a(1)
      return wrap(x, n)(() => (lam(args[2]) ? `the cheapest route cost from ${x} to ${n}` : `the fewest steps from ${x} to ${n}`))
    }
    case 'reachable': {
      const x = a(0)
      const test = (i: number, kind: Kind): string => { const t = lam(args[i]); return t ? say(t.body, withName(cx, t.param, { phrase: localPhrase(t.param, kind, undefined, cx.used), kind })) : '' }
      const via = test(1, 'link'); const only = test(2, 'space')
      const along = !lam(args[1]) ? '' : isHand(via) ? ' along certain links' : ` along links where ${via}`
      const through = !lam(args[2]) ? '' : isHand(only) ? ' through certain spaces' : ` through spaces where ${only}`
      const full = wrap(x, isHand(via) ? '' : via, isHand(only) ? '' : only)(() => `the spaces reachable from ${x}${along}${through}`)
      return isHand(full) ? wrap(x)(() => `the spaces reachable from ${x}`) : full
    }
    case 'groups': { const x = a(0); return wrap(x)(() => `${x} split into connected groups`) }
    case 'longestTrail': { const x = a(0); return wrap(x)(() => `the longest unbroken trail through ${x}`) }
    case 'spaceOf': { const x = a(0); return wrap(x)(() => `the space ${x} is on`) }
    case 'trail': { const x = a(0); const n = a(1); return wrap(x, n)(() => `the spaces passed along ${n} from ${x}`) }
    case 'kindsOf': { const x = a(0); const n = a(1); return wrap(x, n)(() => `the kinds of ${x} by ${n}`) }
    case 'hasAmounts': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x} holds ${n}`) }
    case 'tally': { const x = a(0); return wrap(x)(() => `how many of each kind in ${x}`) }
    case 'rows': { const x = a(0); return wrap(x)(() => `the number of rows of ${x}`) }
    case 'cols': { const x = a(0); return wrap(x)(() => `the number of columns of ${x}`) }
    // players
    case 'next': { const x = a(0); return wrap(x)(() => (x === 'you' || x === 'the current player' ? `the next player` : `the player after ${x}`)) }
    case 'prev': { const x = a(0); return wrap(x)(() => (x === 'you' || x === 'the current player' ? `the previous player` : `the player before ${x}`)) }
    case 'seatColor': { const x = a(0); return wrap(x)(() => `the seat colour of ${x}`) }
    case 'opponents': { const x = a(0); return wrap(x)(() => (x === 'you' ? 'the other players' : `the opponents of ${x}`)) }
    case 'teammates': { const x = a(0); return wrap(x)(() => `the teammates of ${x}`) }
    // text, maths, maps, clocks, chance
    case 'length': { const x = a(0); return wrap(x)(() => `the length of ${x}`) }
    case 'lower': { const x = a(0); return wrap(x)(() => `${x} in lower case`) }
    case 'upper': { const x = a(0); return wrap(x)(() => `${x} in capitals`) }
    case 'letters': { const x = a(0); return wrap(x)(() => `the letters of ${x}`) }
    case 'join': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x} written out with ${n} between`) }
    case 'startsWith': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x} starts with ${n}`) }
    case 'endsWith': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x} ends with ${n}`) }
    case 'containsText': { const x = a(0); const n = a(1); return wrap(x, n)(() => `${x} has ${n} in it`) }
    case 'min': { const x = a(0); if (args.length === 1) return wrap(x)(() => `the smallest of ${x}`); const n = a(1); return wrap(x, n)(() => `the smaller of ${x} and ${n}`) }
    case 'max': { const x = a(0); if (args.length === 1) return wrap(x)(() => `the largest of ${x}`); const n = a(1); return wrap(x, n)(() => `the larger of ${x} and ${n}`) }
    case 'abs': { const x = a(0); return wrap(x)(() => `${x} without its sign`) }
    case 'str': { const x = a(0); return wrap(x)(() => `${x} as text`) }
    case 'put': { const x = a(0); const i = a(1); const v = a(2); return wrap(x, i, v)(() => `${x} with ${i} set to ${v}`) }
    case 'get': { const x = a(0); const i = a(1); return wrap(x, i)(() => `the value for ${i} in ${x}`) }
    case 'has': { const x = a(0); const i = a(1); return wrap(x, i)(() => `${x} has an entry for ${i}`) }
    case 'keys': { const x = a(0); return wrap(x)(() => `the keys of ${x}`) }
    case 'values': { const x = a(0); return wrap(x)(() => `the values of ${x}`) }
    case 'timeLeft': { const x = a(0); return wrap(x)(() => `the seconds left on the ${x} clock`) }
    case 'random': { const x = a(0); const n = a(1); return wrap(x, n)(() => `a random number from ${x} to ${n}`) }
  }
  // A call to something the game defines but with another number of inputs, or to something unknown: by its name.
  return sayUser(fn, args, cx, 'plain')
}

/** A condition in plain words (same as an expression; named for where it is used). */
export const sayCond = (e: Expr, env: Env): string => inNouns(cnd(e, newCx(env, e)), env.def)

// ── Steps ────────────────────────────────────────────────────────────────────

/** A stage named by a text literal, by its label ("the Lay a tile stage"); anything else as words. */
function stageWords(a: Arg | undefined, cx: Cx): string {
  const id = isNode(a) && a.op === 'lit' ? a.value : typeof a === 'string' ? a : null
  const ph = id === null ? undefined : cx.env.def.phases.find(p => p.id === id)
  if (ph) return `the ${q(labelOf(ph.label, ph.id))} stage`
  if (id !== null) return `the ${q(spaced(id))} stage`
  const w = say(a, cx)
  return isHand(w) ? 'the next stage' : w
}

/** `at + steps` clipped to the end of a track: `min(at + n, count(spaces(B)) - 1)`. */
function trackStep(target: Arg | undefined, dest: Arg | undefined, cx: Cx): string | null {
  if (!isNode(dest) || dest.op !== 'call' || dest.fn !== 'space' || dest.args.length !== 2) return null
  const board = dest.args[0]
  let idx: Arg | undefined = dest.args[1]
  if (isNode(idx) && idx.op === 'call' && idx.fn === 'str') idx = idx.args[0]
  if (!isNode(idx) || idx.op !== 'call' || idx.fn !== 'min' || idx.args.length !== 2) return null
  const sum = idx.args[0]
  const last = idx.args[1]
  if (!isNode(sum) || sum.op !== 'binary' || sum.operator !== '+') return null
  if (!isNode(last) || last.op !== 'binary' || last.operator !== '-' || last.right !== 1) return null
  const cnt = last.left
  if (!isNode(cnt) || cnt.op !== 'call' || cnt.fn !== 'count' || keyOf(cnt.args[0]) !== keyOf({ op: 'call', fn: 'spaces', args: [board] })) return null
  // The start is where the piece is now: either said directly or through a name made by an earlier step.
  const start = (n: Arg): Arg => (isNode(n) && n.op === 'ref' ? cx.names.get(n.name)?.value ?? n : n)
  const from = start(sum.left)
  const expect = { op: 'get', target: { op: 'call', fn: 'spaceOf', args: [target] }, prop: 'index' }
  if (keyOf(from) !== keyOf(expect)) return null
  const n = sum.right
  return `${say(target, cx)} forward ${typeof n === 'number' ? `${n} space${n === 1 ? '' : 's'}` : `by ${say(n, cx)}`} on ${say(board, cx)}`
}

/** A message cut to fit a summary: whole words, and a "…" where it stops. */
function clip(text: string, words: number): string {
  const w = text.split(/\s+/)
  return w.length <= words ? text : `${w.slice(0, words).join(' ').replace(/[,;:.\s]+$/, '')}\u2026`
}

function logWords(m: Arg | undefined, cx: Cx, brief: boolean): string {
  if (isNode(m) && m.op === 'binary' && m.operator === '+' && isTextish(m)) {
    const text = plusChain(m).map(p => (isNode(p) && p.op === 'lit' ? p.value : brief ? '\u2026' : `{${isNode(p) && p.op === 'call' && p.fn === 'str' ? say(p.args[0], cx) : say(p, cx)}}`)).join('')
    const flat = brief ? text.replace(/\u2026(?:[\s,.:;!]*\u2026)+/g, '\u2026') : text
    return `Write ${q(brief ? clip(flat, 7) : flat)} in the game log`
  }
  if (isNode(m) && m.op === 'lit') return `Write ${q(brief ? clip(m.value, 7) : m.value)} in the game log`
  return `Write ${brief ? 'a message' : say(m, cx)} in the game log`
}

function dealWords(deal: Deal, cx: Cx): string {
  const to = labelOf(zoneOf(cx.env.def, deal.hand)?.label, deal.hand)
  return `Deal ${say(deal.n, cx)} from ${say(deal.pile, cx)} to ${deal.shared ? '' : 'each '}${to}${deal.down ? ', face down' : ''}`
}

function doStep(s: Extract<Stmt, { op: 'do' }>, cx: Cx, brief: boolean): string {
  const a = s.args
  const x = (e: Arg | undefined): string => say(e, cx)
  switch (s.fn) {
    case 'move': {
      if (a[2] !== undefined) return `Move ${x(a[0])} to the ${a[2] === 'bottom' || (isNode(a[2]) && a[2].op === 'lit' && a[2].value === 'bottom') ? 'bottom' : 'top'} of ${x(a[1])}`
      const draw = readDraw(a as Expr[], cx.env.def)
      if (draw) {
        // A draw from a place of tokens is a take, said from the piece: "You take up to 2 tokens from Pile".
        const tokens = tokensIn(cx.env.def, draw.pile)
        const you = isNode(draw.who) && draw.who.op === 'ref' && draw.who.name === 'me'
        const verb = tokens ? 'take' : 'draw'
        const pick = isRef(draw.n) ? cx.env.params.find(q => q.name === (draw.n as { name: string }).name) : undefined
        const upTo = typeof pick?.max === 'string' ? /^min\((\d+),/.exec(pick.max)?.[1] : undefined
        const amount = tokens && upTo ? `up to ${upTo}` : tokens && isNode(draw.n) && draw.n.op === 'lit' ? String(draw.n.value) : x(draw.n)
        const noun = tokens ? ` ${amount === '1' ? singular(tokens) : tokens}` : ''
        return `${you ? `You ${verb}` : `${upperFirst(x(draw.who))} ${verb}s`} ${amount}${noun} from ${x(draw.pile)}`
      }
      const track = trackStep(a[0], a[1], cx)
      if (track) return `Move ${track}`
      // Among the start steps this is a deal, said as one.
      const dealt = cx.env.atStart ? readDealTo({ op: 'do', fn: 'move', args: a } as Stmt, cx.env.def, true) : null
      if (dealt) return dealWords(dealt, cx)
      const top = readTop(a[0])
      return top ? `Move the top ${top.n === 1 ? generalNoun(cx.env.def) : x(top.n)} of ${x(top.from)} to ${x(a[1])}` : isPlace(a[0], cx) ? `Move everything from ${x(a[0])} to ${x(a[1])}` : `Move ${x(a[0])} to ${x(a[1])}`
    }
    case 'reveal': return a[1] === 'nobody' ? `Hide ${x(a[0])} from everyone` : a[1] === 'place' ? `Show ${x(a[0])} as its place does again` : `Show ${x(a[0])} to ${x(a[1])}`
    case 'create': return `Make ${a[2] === undefined ? 'one' : x(a[2])} new ${x(a[0])} in ${x(a[1])}`
    case 'destroy': return `Take ${x(a[0])} out of the game`
    case 'run': return `Run ${x(a[1])} on ${x(a[0])}`
    case 'shuffle': return `Shuffle ${x(a[0])}`
    case 'moveAmounts': return `Move ${x(a[2])} from ${x(a[0])} to ${x(a[1])}`
    case 'goto': return `Go to ${stageWords(a[0], cx)}`
    case 'enter': return `Start ${stageWords(a[0], cx)} on top of this one`
    case 'prompt': return `Ask ${x(a[0])} a question`
    case 'hold': return `Ask ${x(a[0])} first, and carry on only if they agree`
    case 'resume': return 'Go ahead with the move'
    case 'cancel': return 'Cancel the move'
    case 'leave': return 'End this stage and go back to the one before'
    case 'log': return logWords(a[0], cx, brief)
    case 'endGame': {
      const w = a[0]
      if (isRef(w, 'players')) return 'End the game: everyone wins'
      if (isNode(w) && w.op === 'list') return w.items.length === 0 ? 'End the game as a draw' : w.items.length === 1 ? `End the game: ${x(w.items[0])} wins` : `End the game: ${x(w)} win`
      if (isNode(w) && readPattern(w)?.pattern.id === 'lineWinners') return 'End the game, they win'
      const who = x(w)
      return `End the game: ${who}${/\bwins?$/.test(who) ? '' : ' win'}`
    }
    case 'addSpace': return `Add the space ${x(a[1])} to ${x(a[0])}`
    case 'addLink': return `Join ${x(a[1])} to ${x(a[2])} on ${x(a[0])}`
    case 'removeSpace': return `Take ${x(a[0])} off its board`
    case 'removeLink': return `Take ${x(a[0])} off its board`
    case 'startTimer': return `Start the clock ${x(a[0])} for ${x(a[1])} seconds`
    case 'cancelTimer': return `Stop the clock ${x(a[0])}`
    default: {
      const name = spaced(s.fn)
      const withArgs = a.length > 0 && !brief ? ` with ${a.map(y => x(y)).join(' and ')}` : ''
      return `Run ${name}${withArgs}`
    }
  }
}

const sentenceCase = (t: string): string => (t.length > 0 ? t[0].toUpperCase() + t.slice(1) : t)

function assignStep(s: Extract<Stmt, { op: 'assign' }>, cx: Cx): string {
  const t = s.target
  const v = s.value
  const x = (e: Arg | undefined): string => say(e, cx)
  if (isNode(t) && t.op === 'get' && t.prop === 'done' && v === true) return `${sentenceCase(x(t.target))} ${x(t.target) === 'you' ? 'are' : 'is'} finished for this round`
  if (isNode(t) && t.op === 'ref' && t.name === 'order') {
    if (isNode(v) && v.op === 'call' && v.fn === 'without' && v.args.length === 2) return `${sentenceCase(x(v.args[1]))} ${x(v.args[1]) === 'you' ? 'leave' : 'leaves'} the turn order`
    if (isNode(v) && v.op === 'ref' && v.name === 'players') return 'Everyone is back in the turn order'
  }
  if (isNode(t) && t.op === 'ref' && t.name === 'current') { const who = x(v); return isHand(who) ? `Pass the turn to a player ${HAND}` : `Pass the turn to ${who}` }
  if (isNode(v) && v.op === 'binary' && (v.operator === '+' || v.operator === '-') && keyOf(v.left) === keyOf(t)) {
    return v.operator === '+' ? `Add ${x(v.right)} to ${x(t)}` : `Take ${x(v.right)} away from ${x(t)}`
  }
  if (v === null) return `Clear ${x(t)}`
  const die = rolledBy(cx.env.def, s)
  if (die) return `Roll the ${spaced(die.id)}`
  const val = x(v)
  const target = x(t)
  return `Set ${isHand(target) ? `something ${HAND}` : target} to ${val}`
}

/** One step in plain words, with the names made by the steps around it in scope. */
function step(s: Stmt, cx: Cx, brief: boolean): string {
  switch (s.op) {
    case 'var': {
      const val = say(s.value, cx)
      const phrase = localPhrase(s.name, valueKind(s.value, cx), s.value, cx.used)
      if (isNode(s.value) && s.value.op === 'call' && s.value.fn === 'random' && s.value.args[0] === 1 && !isHand(val)) {
        const sides = say(s.value.args[1], cx)
        return typeof s.value.args[1] === 'number' ? `Roll a ${sides}-sided die` : `Roll a die with ${sides} sides`
      }
      return isHand(val) ? `Work out ${phrase} by hand` : `Work out ${phrase} as ${val}`
    }
    case 'assign': return assignStep(s, cx)
    case 'foreach': {
      const die = rolledBy(cx.env.def, s)
      if (die) return `Roll the ${spaced(die.id)}`
      const up = readFaceUp(s)
      if (up) return `Turn every ${generalNoun(cx.env.def)} in ${say(up, cx)} face up`
      const deal = readDealTo(s, cx.env.def, cx.env.atStart)
      const painted = readPainted(s)
      const each = readEachPainted(s)
      if (each) {
        const b = isNode(each.board) && each.board.op === 'ref' ? (cx.env.def.boards ?? []).find(x => x.id === (each.board as { name: string }).name) : undefined
        const where = each.spaces.length === 1 ? (b?.spaces ?? []).find(sp => sp.id === each.spaces[0])?.label ?? `space ${Number(each.spaces[0]) + 1 || each.spaces[0]}` : say(each.board, cx)
        const n = each.all ? cx.env.def.components.find(c => c.zone === each.hand && c.scope === 'player')?.count ?? 1 : each.spaces.length
        return `Each player gets ${n} ${generalNoun(cx.env.def)}${n === 1 ? '' : 's'} on ${where}`
      }
      if (painted) {
        // Two painted boards are told apart by what they put down: "12 pieces from the first player's Supply".
        const src = isNode(painted.from) && painted.from.op === 'call' && painted.from.fn === 'last' ? painted.from.args[0] : painted.from
        const one = painted.spaces === 1 && isNode(s.in) && s.in.op === 'list' && isNode(s.in.items[0]) ? String((s.in.items[0] as { value: unknown }).value) : null
        const b = isNode(painted.board) && painted.board.op === 'ref' ? (cx.env.def.boards ?? []).find(x => x.id === (painted.board as { name: string }).name) : undefined
        const at = one === null ? say(painted.board, cx) : `${(b?.spaces ?? []).find(sp => sp.id === one)?.label ?? `space ${Number(one) + 1 || one}`} of ${say(painted.board, cx)}`
        const every = !(isNode(painted.from) && painted.from.op === 'call' && painted.from.fn === 'last')
        return `Put ${every ? 'every' : painted.spaces} ${generalNoun(cx.env.def)}${every || painted.spaces === 1 ? '' : 's'} from ${say(src, cx)} on ${at}`
      }
      if (deal) return dealWords(deal, cx)
      return `For ${eachPhrase(s, cx, true)}`
    }
    case 'if': return `Only if ${cnd(s.cond, cx)}`
    case 'do': return doStep(s, cx, brief)
  }
}

/** Every name a script makes with a "work out" step, anywhere in it, with what it was worked out from. */
function localsOf(steps: Stmt[], cx: Cx): Cx {
  let c = cx
  for (const s of steps) {
    if (s.op === 'var') c = withName(c, s.name, { phrase: localPhrase(s.name, valueKind(s.value, c), s.value, c.used), value: s.value, kind: valueKind(s.value, c) })
    else if (s.op === 'if') { c = localsOf(s.then, c); if (s.else) c = localsOf(s.else, c) }
    else if (s.op === 'foreach') c = localsOf(s.do, c)
  }
  return c
}

/** One step in plain words. A step that holds other steps (if, for each) is said by its first line only. */
export function sayStep(s: Stmt, env: Env): string {
  return inNouns(step(s, newCx(env, s), false), env.def)
}


/** The step that stands for a script in a one-line summary: the first that is not just "work out x". */
export function leadStep(steps: Stmt[]): Stmt | null {
  return steps.find(s => s.op !== 'var') ?? steps[0] ?? null
}

function cap(text: string, words = SUMMARY_WORDS): string {
  const w = text.split(/\s+/)
  return w.length <= words ? text : `${w.slice(0, words - 1).join(' ')}\u2026`
}

/** "each player" or "each token in the pile": what a "for each" loops over. */
function eachPhrase(s: Extract<Stmt, { op: 'foreach' }>, cx: Cx, withList: boolean): string {
  const kind = loopKind(s.var, s.in, cx, s.do)
  const tidy = spaced(s.var)
  const noun = kind && kind !== 'item' ? NOUN[kind] : tidy.length >= 3 ? tidy : 'one'
  const list = say(s.in, cx)
  const redundant = list === 'all players' || list === 'the players in turn order'
  return withList && !redundant && !isHand(list) && wordCount(list) <= 6 ? `each ${noun} in ${list}` : `each ${noun}`
}

/** A step said in parts, so a summary can drop the least important parts until it fits. */
interface Brief { each: Extract<Stmt, { op: 'foreach' }> | null; eachCx: Cx; conds: string[]; act: string; /** The loop's item as the action calls it, to fold the loop into the action. */ item?: string }

function briefParts(s: Stmt, cx: Cx): Brief {
  if (s.op === 'foreach' && (readDealTo(s, cx.env.def, cx.env.atStart) || readPainted(s) || readEachPainted(s) || readFaceUp(s))) return { each: null, eachCx: cx, conds: [], act: step(s, cx, true) }
  if (s.op === 'foreach') {
    const inner = leadStep(s.do)
    const local = loopLocal(s.var, s.in, cx, s.do)
    const c2 = withName(cx, s.var, local)
    const b: Brief = inner ? briefParts(inner, c2) : { each: null, eachCx: c2, conds: [], act: '' }
    return { ...b, each: b.each === null ? s : b.each, eachCx: b.each === null ? cx : b.eachCx, item: b.each === null ? local.phrase : b.item }
  }
  if (s.op === 'if') {
    const inner = leadStep(s.then)
    const b = inner ? briefParts(inner, cx) : { each: null, eachCx: cx, conds: [], act: '' }
    return { ...b, conds: [cnd(s.cond, cx), ...b.conds] }
  }
  return { each: null, eachCx: cx, conds: [], act: step(s, cx, true) }
}

/**
 * A loop around one action is said in the action: "Move each of your pieces on Board forward by the roll", not "For each piece in your pieces
 * on Board, move that piece forward by the roll". Only when the action names the item once and the list is short.
 */
function folded(b: Brief): string | null {
  if (b.each === null || b.item === undefined || b.conds.length > 0 || b.act === '') return null
  const at = b.act.split(b.item)
  if (at.length !== 2) return null
  const list = say(b.each.in, b.eachCx)
  // "your pieces on Board" already says where: the action does not say it again.
  const where = /\bon [^,]+$/.exec(list)?.[0]
  if (where !== undefined && at[1].endsWith(` ${where}`)) at[1] = at[1].slice(0, -where.length - 1)
  if (isHand(list) || wordCount(list) > 8) return null
  const each = list === 'all players' || list === 'the players in turn order' ? eachPhrase(b.each, b.eachCx, false) : `each of ${list}`
  return upperFirst(`${at[0]}${each}${at[1]}`)
}

function composeBrief(b: Brief, level: number): string {
  const fold = level === 0 ? folded(b) : null
  if (fold !== null) return fold
  const each = b.each === null ? '' : `For ${eachPhrase(b.each, b.eachCx, level === 0)}, `
  const conds = b.conds.length === 0 ? '' : level >= 2 ? '' : `if ${b.conds.join(' and ')}, `
  const sometimes = b.conds.length > 0 && level === 2 ? 'sometimes ' : ''
  const act = b.act === '' ? '' : each === '' && conds === '' && sometimes === '' ? b.act : lowerFirst(b.act)
  if (act === '') return upperFirst(`${each}${conds}`.replace(/, $/, ''))
  return upperFirst(`${each}${conds}${sometimes}${act}`)
}

/** A step for a one-line summary: a loop or a test says what it does inside, so it reads as one sentence of at most 14 words. */
function brief(s: Stmt, cx: Cx): string {
  if (s.op !== 'if' && s.op !== 'foreach') return withLimit(10, () => cap(step(s, cx, true)))
  return withLimit(10, () => {
    const parts = briefParts(s, cx)
    for (let level = 0; level < 3; level++) {
      const text = composeBrief(parts, level)
      if (wordCount(text) <= SUMMARY_WORDS) return text
    }
    return cap(composeBrief(parts, 3))
  })
}

export function sayStepBrief(s: Stmt, env: Env): string {
  return inNouns(brief(s, newCx(env, s)), env.def)
}

/** The one line that stands for a whole script: its first real step, with the names the script makes in scope. */
export function sayLead(steps: Stmt[], env: Env): string {
  const cx = localsOf(steps, newCx(env, steps))
  const lead = leadStep(steps)
  return lead ? inNouns(brief(lead, cx), env.def) : ''
}

/** The steps that matter in a script, each in a few words and the rest counted: working a thing out and writing to the log are left out. */
export function sayLeads(steps: Stmt[], env: Env, shown = 3): { steps: string[]; more: number } {
  const cx = localsOf(steps, newCx(env, steps))
  const real = steps.filter(s => s.op !== 'var' && !(s.op === 'do' && s.fn === 'log'))
  const said = real.map(s => inNouns(brief(s, cx), env.def))
  // A step that can only be "worked out by hand" is counted, not shown (unless it is all there is).
  const clear = said.filter(t => !t.includes(HAND))
  const list = (clear.length > 0 ? clear : said.slice(0, 1)).slice(0, shown)
  return { steps: list, more: Math.max(0, real.length - list.length) }
}

/** A condition for a one-line summary, at most about 14 words. */
export function sayCondBrief(e: Expr, env: Env): string {
  const t = inNouns(withLimit(10, () => cnd(e, newCx(env, e))), env.def)
  if (wordCount(t) <= SUMMARY_WORDS && !t.includes(HAND)) return t
  // "no piece has jump landings": a test of a calculation over every one of a list
  if (isNode(e)) {
    const neg = e.op === 'unary' && e.operator === '!'
    const q = neg ? (e as { operand: Arg }).operand : e
    if (isNode(q) && q.op === 'call' && q.fn === 'any' && isLambda(q.args[1])) {
      const r = readEmptiness((q.args[1] as Lambda).body)
      const pl = isNode(q.args[0]) && ((q.args[0] as { fn?: string }).fn === 'opponents' || (q.args[0] as { name?: string }).name === 'players')
      if (r && isNode(r.place) && r.place.op === 'call' && env.def.functions?.some(f => f.id === (r.place as { fn: string }).fn)) {
        const what = spaced((r.place as { fn: string }).fn)
        const some = !neg
        return `${some ? 'some' : 'no'} ${pl ? 'player' : generalNoun(env.def)} has ${r.empty ? 'no ' : ''}${what}`
      }
    }
  }
  // Columns the same as the top of a pile: "Card has the same rank or suit as the top card of Pile, or Pile is empty".
  const top = readMatchTop(e)
  if (top && top.cols.length > 0) {
    const cx = newCx(env, e)
    let text = inNouns(`${upperFirst(say(top.who, cx))} has the same ${top.cols.map(spaced).join(' or ')} as the ${top.end === 'first' ? `first ${generalNoun(env.def)} in` : `top ${generalNoun(env.def)} of`} ${say(top.place, cx)}`, env.def)
    // The other ways in follow while the line stays short; what does not fit is counted ("or 2 more").
    for (const [i, r] of top.rest.entries()) {
      const next = `${text}, or ${inNouns(cnd(r, cx), env.def)}`
      if (wordCount(next) > 2 * SUMMARY_WORDS) return `${text}, or ${top.rest.length - i} more`
      text = next
    }
    return text
  }
  // A long list of alternatives (or of requirements) is counted rather than given up on.
  if (isNode(e) && e.op === 'binary' && (e.operator === '||' || e.operator === '&&')) {
    const op = e.operator
    let n = 0
    const flat = (x: Arg): void => { if (isNode(x) && x.op === 'binary' && x.operator === op) { flat(x.left); flat(x.right) } else n++ }
    flat(e)
    return op === '||' ? `one of ${n} things is true` : `all ${n} things are true`
  }
  return HAND
}

/** "Move your pawn 3 spaces along Track, and 2 more steps" for a script. */
export function summarise(steps: Stmt[] | null, env: Env): string {
  if (steps === null) return 'Shown as code.'
  if (steps.length === 0) return 'Does nothing yet.'
  const more = steps.length - 1
  return `${sayLead(steps, env)}${more > 0 ? `, and ${more} more step${more === 1 ? '' : 's'}` : ''}`
}
