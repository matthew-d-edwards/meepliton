// The one table of what a game's objects offer. Every rules menu starts from the objects the designer made (places, pieces, boards, values,
// players, stages, the game) and shows what each one can do (steps), be asked (tests) and raise (events). Nothing is listed that no object
// of the game provides; what the designer adds later (picks, remembered values, rules) extends the same lists.
// Docs: docs/ui-plans/rules-menu-audit.md section 5.
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import * as C from '../commands'
import type { MenuEntry } from '../menus'
import { addEventRule } from '../rules/addWhen'
import { EventChoice, eventPhrase, eventWords, lastSpaceOf, spaceProps } from '../rules/events'
import { valueIds } from '../../../../engine/values'
import { assign, bin, call, cmd, get, hasOneOfYours, isGet, isNothing, isRef, isSomething, keyOf, lambda, lit, not, orJoin, ref } from './ast'
import { HOOKS, dealFromTop, directionsOfBoard, faceUpStep, nextDealN, readDealTo, startPattern, writeDeal, writePattern, writeTrack } from './patterns'
import { amountKinds, generalNoun, itemsOf, pickClass, singular } from './picks'
import { Env, HIDDEN_COLUMNS, baseEnv, envForAction, noPlayerHere, freshName, isPiecePick, bestColumn, declaredChoices, describe, firstColumnValue, inputKindsOf, knownProps, rebindMe, withPiece, withPlayer, zoneLabel } from './env'
import { ORDER, findTotal, numberProps, preferredNumber, presetOf, readTotal } from '../total'
import { canFill } from '../blocks/mech/fill'
import type { Offer } from '../ask'
import { DONE, doneAdded, doneRuleOf, doneStep, ensureDone, passStep, withAlso } from '../blocks/turn'
import { sentenceCase, spaced } from './words'
import { FACE, dieSets, rollOf, rollStep, rolledBy } from './dice'
export { dieSets }
import { bindElem, elemKindOf, listChoices, typeOf, varType } from './slotTypes'
import { formulaCondition } from './Formula'
import { plainWords } from './plainText'
import { MOVE, pieceName, stepBoards, trackOf } from '../blocks/mech/move'
import { kindOf, kindsIn } from '../blocks/registry'
import { namesIn } from '../blocks/movesOf'
import type { Settings } from '../blocks/types'
import { addBlock, blockById, blocksOf, removeBlock, type ModelResult } from '../blocks/blockModel'
import { KEEP, ROUND, keepOf } from '../blocks/mech/keepRule'
import { OVER } from '../blocks/mech/over'
import { lineBoards } from '../blocks/mech/end'
import { placementsOf } from '../boardEdit/placing'

/** One entry of an "Add step" or "Add condition" menu: a whole, valid piece the designer then edits. */
export interface Starter<T> {
  id: string
  label: string
  description?: string
  /** Words that find it in a search, shown beside it. */
  detail?: string
  make?: () => T
  /** Picking it opens the value list of the new line straight away. */
  opensValue?: boolean
  /** A second level: the entry is an object, and its children are what it offers. */
  children?: Starter<T>[]
  /** The Picker's Here band shows it first. */
  here?: boolean
  /** What it opens is listed as it is, one row for each entry, with no kinds in between. */
  flat?: boolean
  /** A thing's "Players can…" list offers it, made into a move. */
  canDo?: boolean
  /** The kind heading a first-level object sits under. */
  heading?: string
  /** The step needs a pick of a space on this move; it is made first, then handed to `make`. */
  newPick?: { start: string; from: string }
  makeWith?: (pick: Expr) => T
  /** Steps that always go with this one (a new round also says who starts it). */
  follow?: Stmt[]
  /** What the game must also have for the step to work (a value, a rule): made when the step is picked. */
  ensure?: (d: GameDefinition) => GameDefinition
  /** A change to the game instead of a step (a standing rule): picking it runs this. */
  run?: (d: GameDefinition) => { def: GameDefinition; message: string } | null
  /** A verb the game cannot do yet: it is listed greyed, with what it needs; picking it adds that (a palette item) and the menu opens again. */
  adds?: string
}

export type ObjKind = 'this' | 'place' | 'piece' | 'board' | 'value' | 'die' | 'move' | 'player' | 'stage' | 'game' | 'space'
/** One object of the game as a menu shows it. */
export interface ObjectRow { kind: ObjKind; id: string; label: string; heading: string }

const sharedPlaces = (env: Env): string[] => env.def.zones.filter(z => z.scope === 'shared' && z.id).map(z => z.id)
const playerPlaces = (env: Env): string[] => env.def.zones.filter(z => z.scope === 'player' && z.id).map(z => z.id)

/** The place pieces start in, if that place is shared; else the first shared place. */
function stockPlace(env: Env): string | undefined {
  const fromSet = env.def.components.find(c => c.scope !== 'player' && env.def.zones.some(z => z.id === c.zone && z.scope === 'shared'))?.zone
  return fromSet ?? sharedPlaces(env)[0]
}
function somePlace(env: Env): Expr | undefined {
  const s = stockPlace(env); if (s) return ref(s)
  const p = playerPlaces(env)[0]; return p ? get(ref('me'), p) : undefined
}
export { freshName }

/** The pieces a rule can name: ones the player chose, and the one an event is about. */
function pieceNouns(env: Env): string[] {
  return [...env.params.filter(p => isPiecePick(p, env)).map(p => p.name), ...env.pieceVars]
}

// ── The objects ──────────────────────────────────────────────────────────────

/** Every object of the game a rule can act on, in the order the menus list them (what this move or event is about, then the game's own things). */
export function objectsOf(env: Env): ObjectRow[] {
  const out: ObjectRow[] = []
  if (env.actionId !== undefined || env.inPrompt) out.push({ kind: 'this', id: 'this', label: env.inPrompt ? 'This answer' : 'This move', heading: '' })
  else if (env.selfCalc !== undefined) {
    const typed = [...env.pieceVars, ...env.playerVars, ...(env.placeVars ?? [])].filter(n => env.inputVars?.includes(n))
    if (typed.length > 0) out.push({ kind: 'this', id: 'this', label: typed.length === 1 ? sentenceCase(spaced(typed[0])) : 'The inputs', heading: '' })
  } else if (env.events.length > 0 || env.pieceVars.length > 0) out.push({ kind: 'this', id: 'this', label: 'This event', heading: '' })
  for (const z of env.def.zones) if (z.id) out.push({ kind: 'place', id: z.id, label: z.label || spaced(z.id), heading: 'Places' })
  const dice = dieSets(env.def)
  for (const c of env.def.components) if (c.id && !dice.some(d => d.id === c.id)) out.push({ kind: 'piece', id: c.id, label: sentenceCase(spaced(c.id)), heading: 'Pieces' })
  for (const d of dice) out.push({ kind: 'die', id: d.id, label: sentenceCase(spaced(d.id)), heading: 'Dice' })
  for (const b of env.def.boards ?? []) if (b.id) out.push({ kind: 'board', id: b.id, label: b.label || spaced(b.id), heading: 'Boards' })
  for (const v of env.def.vars) if (v.id && v.id !== DONE && (v.compute === undefined || readTotal(env.def, v))) out.push({ kind: 'value', id: v.id, label: v.label || spaced(v.id), heading: 'Values' })
  for (const a of env.def.actions) if (a.id) out.push({ kind: 'move', id: a.id, label: a.label || spaced(a.id), heading: 'Moves' })
  out.push({ kind: 'player', id: 'players', label: 'Players', heading: 'Built in' })
  if (env.def.phases.length > 1) out.push({ kind: 'stage', id: 'stages', label: 'Stages', heading: 'Built in' })
  out.push({ kind: 'game', id: 'game', label: 'Game', heading: 'Built in' })
  return out
}

const mk = <T,>(f: () => T): (() => T) => f

/** The few things this move or rule already uses, as the Here band shows them (at most HERE_MAX with what the move is about). */
function usedHere(env: Env, objs: ObjectRow[]): Set<string> {
  const room = Math.max(0, 3 - objs.filter(o => o.kind === 'this').length)
  const named = new Set(env.used ?? [])
  // A die is named in a rule by the place it sits in.
  const dice = dieSets(env.def)
  const key = (o: ObjectRow): string => (o.kind === 'die' ? dice.find(d => d.id === o.id)?.zone ?? o.id : o.id)
  const used = objs.filter(o => o.kind !== 'this' && o.kind !== 'game' && o.kind !== 'player' && o.kind !== 'stage' && named.has(key(o)))
  return new Set(used.sort((a, b) => (env.used ?? []).indexOf(key(a)) - (env.used ?? []).indexOf(key(b))).slice(0, room).map(o => o.id))
}

/** A place that holds only dice is not shuffled, dealt or laid out onto: the die object rolls them. */
function diceOnly(env: Env, id: string): boolean {
  const dice = dieSets(env.def).map(d => d.id)
  const held = env.def.components.filter(c => c.zone === id)
  return held.length > 0 && held.every(c => dice.includes(c.id))
}

/** The place nobody owns (and no piece starts in) that the rule at hand speaks of, directly or through a total it reads. */
function sharedTarget(env: Env, others: string[]): string | undefined {
  const named = (env.used ?? []).flatMap(u => { const v = env.def.vars.find(x => x.id === u); const t = v ? readTotal(env.def, v) : null; return t ? [u, t.place] : [u] })
  return named.find(u => others.includes(u) && !env.def.components.some(c => c.zone === u))
}

/** What a place does: shuffle, draw, deal, lay out, gather, send its top piece on. Each verb is one row; who, how many and where are chips in the sentence it makes. */
function placeActions(env: Env, id: string): Starter<Stmt>[] {
  const z = env.def.zones.find(x => x.id === id)
  if (!z) return []
  const out: Starter<Stmt>[] = []
  const me = !noPlayerHere(env)
  const label = (x: string): string => zoneLabel(env.def, x)
  const self: Expr = z.scope === 'shared' ? ref(id) : get(ref('me'), id)
  const mine = z.scope === 'player'
  if ((mine && !me) || diceOnly(env, id)) return []
  const noun = generalNoun(env.def)
  const others = sharedPlaces(env).filter(x => x !== id && !diceOnly(env, x))
  const hands = playerPlaces(env)
  if (!mine) {
    // A place that only takes pieces in (a dealer, a table) is dealt to: first, because it is what such a place is for.
    const holds = env.def.components.some(c => c.zone === id)
    const pile = holds ? undefined : others.find(x => env.def.components.some(c => c.zone === x))
    // Dealt INTO it, from the pile the cards are in.
    if (pile !== undefined) for (const down of [false, true]) out.push({ id: `deal${down ? 'Down' : 'Up'}-${id}`, label: `Deal 1 face ${down ? 'down' : 'up'} from ${label(pile)}`, make: mk(() => writeDeal({ v: 'p', pile: ref(pile), hand: id, n: 1, shared: true, ...(down ? { down } : {}) })) })
    out.push({ id: `shuffle-${id}`, label: 'Shuffle', canDo: true, make: mk(() => cmd('shuffle', ref(id))) })
    const hand = hands[0]
    // A rule that already speaks of a place nobody owns (its test reads that place's total) draws into THAT place, not into a hand.
    const into = sharedTarget(env, others)
    if (into !== undefined && pile === undefined) out.push({ id: `drawInto-${id}`, label: `Draw into ${label(into)}`, make: mk(() => dealFromTop(ref(id), ref(into), 1)) })
    // A rule that reacts to a move runs after the move's own steps: when those passed the turn, the player who played is the one before `current`.
    if (hand !== undefined && me) out.push({ id: `draw-${id}`, label: 'Draw', make: mk(() => dealFromTop(ref(id), get(env.noMe && env.turnPassed === 'yes' ? call('prev', ref('me')) : ref('me'), hand), 1)) })
    // Dealt OUT of a pile to each player; a game with no hand yet gets one with the line.
    if (pile === undefined && (hand !== undefined || holds)) {
      const added = hand === undefined ? C.addPlace(env.def, 'hand') : null
      const to = hand ?? added?.def.zones.find(x => !env.def.zones.some(y => y.id === x.id))?.id
      if (to !== undefined) out.push({ id: `deal-${id}`, label: added ? 'Deal (adds a Hand)' : 'Deal', make: mk(() => writeDeal({ v: freshName(env, 'p'), pile: ref(id), hand: to, n: nextDealN() })), ...(added ? { ensure: (d: GameDefinition) => C.addPlace(d, 'hand').def } : {}) })
    }
    if (others[0] !== undefined) out.push({ id: `layout-${id}`, label: 'Lay out', make: mk(() => dealFromTop(ref(id), ref(others[0]), 3)) })
    // A place that only takes pieces in (a dealer, a table) can have them turned over; a pile or a supply is dealt from.
    if (!env.def.components.some(c => c.zone === id)) out.push({ id: `faceUp-${id}`, label: `Turn every ${noun} face up`, make: mk(() => faceUpStep(ref(id))) })
    if (others[0] !== undefined) out.push({ id: `gather-${id}`, label: 'Gather into', make: mk(() => cmd('move', ref(others[0]), ref(id))) })
  }
  // The top piece goes on to another place: one row, starting at the first place (the new move's chip changes it).
  const top: Expr = call('last', self)
  const shared = others.map(t => ({ id: `top-${id}-${t}`, name: label(t), to: ref(t) as Expr }))
  const yours = me ? hands.filter(x => x !== id).map(h => ({ id: `top-${id}-me-${h}`, name: `your ${label(h)}`, to: get(ref('me'), h) as Expr })) : []
  const dests = [...shared, ...yours]
  if (dests.length > 0) out.push({ id: dests.length === 1 ? dests[0].id : `top-${id}${shared.length > 0 ? '' : '-me'}`, label: dests.length === 1 ? `Move the top ${noun} to ${dests[0].name}` : `Move the top ${noun} to\u2026`, make: mk(() => cmd('move', top, dests[0].to)) })
  return out
}

/** Where a piece can be sent: each shared place, each player's own place, and each space the move has a pick of. */
function destinations(env: Env, not1?: Expr): { node: Expr; label: string; id: string }[] {
  const out: { node: Expr; label: string; id: string }[] = []
  const me = !noPlayerHere(env)
  // The place a piece is picked from is not offered as the place to move it to (a pick's source may be written as text, "me.hand").
  const keep = (n: Expr): boolean => {
    if (not1 === undefined) return true
    if (typeof not1 === 'string') { const t = not1.trim(); return t !== keyOf(n) && !(isRef(n) && t === n.name) && !(isGet(n) && isRef(n.target, 'me') && t === `me.${n.prop}`) }
    return keyOf(n) !== keyOf(not1)
  }
  for (const z of env.def.zones) {
    if (!z.id) continue
    if (z.scope === 'shared') { if (keep(ref(z.id))) out.push({ node: ref(z.id), label: zoneLabel(env.def, z.id), id: z.id }) }
    else if (me) { const n = get(ref('me'), z.id); if (keep(n)) out.push({ node: n, label: `your ${zoneLabel(env.def, z.id)}`, id: `me-${z.id}` }) }
  }
  for (const p of env.params) if (pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, env.def) === 'space') out.push({ node: ref(p.name), label: describe(ref(p.name), env) ?? p.name, id: `pick-${p.name}` })
  return out
}

/** What this move or this event is about: the pieces and spaces it names, and what can be done with each. */
function thisActions(env: Env): Starter<Stmt>[] {
  const out: Starter<Stmt>[] = []
  const said = (x: Expr): string => describe(x, env) ?? 'it'
  for (const nm of pieceNouns(env)) {
    const p = ref(nm)
    const pick = env.params.find(x => x.name === nm)
    for (const d of destinations(env, pick?.from)) out.push({ id: `to-${nm}-${d.id}`, label: `Move ${said(p)} to ${d.label}`, make: mk(() => cmd('move', p, d.node)) })
    out.push({ id: `remove-${nm}`, label: `Remove ${said(p)}`, make: mk(() => cmd('destroy', p)) })
  }
  for (const p of env.params.filter(x => pickClass(x) === 'amounts')) {
    const from = playerPlaces(env)[0] && !noPlayerHere(env) ? get(ref('me'), playerPlaces(env)[0]) : somePlace(env)
    const dests = destinations(env, from).filter(d => !d.id.startsWith('pick-'))
    const by = amountKinds(p, env.def)?.by
    for (const d of dests) if (from) out.push({ id: `moveAmounts-${p.name}-${d.id}`, label: `Move ${said(ref(p.name))} to ${d.label}`, make: mk(() => cmd('moveAmounts', from, d.node, ref(p.name), ...(by ? [lit(by)] : []))) })
  }
  // A property of a piece the designer made (king): set by a step, so a later test can ask it.
  for (const nm of pieceNouns(env)) {
    for (const v of pieceProps(env.def)) {
      const target = get(ref(nm), v.id)
      const kind = varType(v as never)
      if (kind === 'number') { out.push({ id: `addp-${nm}-${v.id}`, label: `Add to ${said(ref(nm))}\u2019s ${spaced(v.id)}`, make: mk(() => assign(target, bin('+', target, 1))) }) }
      else out.push({ id: `setp-${nm}-${v.id}`, label: `Set ${said(ref(nm))}\u2019s ${spaced(v.id)} to ${kind === 'bool' ? 'yes' : '\u2026'}`, make: mk(() => assign(target, kind === 'bool' ? true : kind === 'text' ? lit('') : 0)) })
    }
  }
  // A space the move has a pick of: the piece standing on it goes out of the game.
  for (const sp of env.params.filter(x => pickClass(x) === 'one' && !x.numeric && itemsOf(x.from, env.def) === 'space')) {
    out.push({ id: `removeOn-${sp.name}`, label: `Remove the ${generalNoun(env.def)} on ${said(ref(sp.name))}`, make: mk(() => cmd('destroy', call('last', ref(sp.name)))) })
  }
  if (env.inPrompt) {
    out.push({ id: 'resume', label: 'Go ahead with the move the player was about to make', make: mk(() => cmd('resume')) })
    out.push({ id: 'cancel', label: 'Cancel the move the player was about to make', make: mk(() => cmd('cancel')) })
  }
  return out
}

/** The values pieces carry that the designer made (a king flag): one entry for each, whichever kind of piece has it. */
export function pieceProps(def: GameDefinition): { id: string; type?: string; initial?: unknown }[] {
  const seen = new Set<string>()
  const out: { id: string; type?: string; initial?: unknown }[] = []
  for (const c of def.components) for (const v of c.vars ?? []) if (v.id && !seen.has(v.id)) { seen.add(v.id); out.push(v as { id: string; type?: string; initial?: unknown }) }
  return out
}

/** The first of a value's declared choices as a step's value, or `fallback` when it has no choices. */
const firstValue = (def: GameDefinition, id: string, fallback: Expr): Expr => {
  const dc = declaredChoices(def, id)
  return dc ? (typeof dc.values[0] === 'number' ? dc.values[0] : lit(String(dc.values[0]))) : fallback
}

/** What a value does: add to it, take from it, set it. */
function valueActions(env: Env, id: string): Starter<Stmt>[] {
  const v = env.def.vars.find(x => x.id === id)
  if (!v || v.compute !== undefined) return []
  if (v.scope !== 'shared' && noPlayerHere(env)) return []
  const target: Expr = v.scope === 'shared' ? ref(v.id) : get(ref('me'), v.id)
  const kind = varType(v)
  const dc = declaredChoices(env.def, id)
  const out: Starter<Stmt>[] = []
  if (kind === 'piece') {
    for (const nm of pieceNouns(env)) out.push({ id: `setPiece-${id}-${nm}`, label: `Set ${sentenceCase(describe(target, env) ?? id).toLowerCase()} to ${describe(ref(nm), env) ?? nm}`, make: mk(() => assign(target, ref(nm))) })
    out.push({ id: `clear-${id}`, label: `Clear ${describe(target, env) ?? id}`, make: mk(() => assign(target, null)) })
    return out
  }
  if (kind === 'number') {
    out.push({ id: `add-${id}`, label: 'Add', make: mk(() => assign(target, bin('+', target, 1))) })
    out.push({ id: `sub-${id}`, label: 'Take away', make: mk(() => assign(target, bin('-', target, 1))) })
  }
  const first = firstValue(env.def, id, kind === 'bool' ? true : kind === 'text' ? lit('') : 0)
  out.push({ id: `set-${id}`, label: dc ? 'Set to one of its choices' : kind === 'bool' ? 'Set to yes or no' : kind === 'text' ? 'Set to some words' : 'Set to\u2026', make: mk(() => assign(target, first)) })
  return out
}

function playerActions(env: Env): Starter<Stmt>[] {
  const out: Starter<Stmt>[] = []
  if (!noPlayerHere(env)) out.push({ id: 'pass', label: 'End their turn', make: mk(passStep) })
  // Finished for this round (stand, bust, fold, pass, out): the player is marked done, and the game's one rule takes them out of the turn order, so the turn skips them.
  const who: Expr = env.playerVars.includes('player') ? ref('player') : ref(noPlayerHere(env) ? 'current' : 'me')
  out.push({ id: 'done', label: `${noPlayerHere(env) || !isRef(who, 'me') ? sentenceCase(describe(who, env) ?? 'the player') : 'You'} ${isRef(who, 'me') ? 'are' : 'is'} finished for this round`, make: mk(() => doneStep(who)), ensure: ensureDone })
  out.push(...questionStarters(env))
  return out
}

function stageActions(env: Env): Starter<Stmt>[] {
  return env.def.phases.filter(p => p.id).map(p => ({ id: `goto-${p.id}`, label: `Go to ${p.label || spaced(p.id)}`, make: mk(() => cmd('goto', lit(p.id))) }))
}

function gameActions(env: Env): Starter<Stmt>[] {
  return [
    { id: 'end', label: 'End the game', description: 'You win. Change who wins afterwards.', make: mk(() => cmd('endGame', { op: 'list', items: [noPlayerHere(env) ? call('first', ref('players')) : ref('me')] })) },
    { id: 'log', label: 'Write in the log', make: mk(() => cmd('log', lit('Something happened.'))) },
    ...env.procedures.map(p => ({ id: `proc-${p.id}`, label: `Run ${spaced(p.id)}`, make: mk(() => cmd(p.id, ...p.params.map(() => 0 as Expr))) }) as Starter<Stmt>),
  ]
}

/** A die: roll it. The number that comes up is the die's face, which later steps read as "the roll". */
function dieActions(env: Env, id: string): Starter<Stmt>[] {
  const die = dieSets(env.def).find(d => d.id === id)
  if (!die) return []
  return [{ id: `roll-${id}`, label: `Roll ${sentenceCase(spaced(id))}`, canDo: true, make: mk(() => rollStep(die)) }]
}

/** A board: put a piece on one of its spaces. The space is picked on the move, made here when the move has none. */
function boardActions(env: Env, id: string): Starter<Stmt>[] {
  const out: Starter<Stmt>[] = []
  const space = env.params.find(p => pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, env.def) === 'space')
  const noun = generalNoun(env.def)
  const target = (put: (to: Expr) => Stmt): Pick<Starter<Stmt>, 'make' | 'makeWith' | 'newPick'> => (space
    ? { make: mk(() => put(ref(space.name))) }
    : env.actionId !== undefined ? { newPick: { start: 'Space', from: `spaces(${id})` }, makeWith: (n: Expr) => put(n) } : {})
  if (noPlayerHere(env) && env.actionId === undefined) return out
  for (const nm of pieceNouns(env)) {
    const p = ref(nm)
    const t = target(to => cmd('move', p, to))
    if (t.make || t.makeWith) out.push({ id: `put-${nm}-${id}`, label: `Put ${describe(p, env) ?? nm} on a space`, ...t })
  }
  // A track: a piece goes forward by the last number rolled (else 1), stopping at the end.
  const b = (env.def.boards ?? []).find(x => x.id === id)
  if (b && (b.generate?.kind === 'track' || (b.spaces ?? []).some(sp => sp.props?.index !== undefined))) {
    const die = dieSets(env.def)[0]
    const n: Expr = die ? rollOf(die) : env.numberVars.length > 0 ? ref(env.numberVars[env.numberVars.length - 1]) : 1
    const how = die ? 'forward by the roll along' : env.numberVars.length > 0 ? 'that many spaces along' : 'one space along'
    for (const nm of pieceNouns(env)) out.push({ id: `along-${nm}-${id}`, label: `Move ${describe(ref(nm), env) ?? nm} ${how} ${b.label || spaced(id)}`, make: mk(() => writeTrack({ piece: ref(nm), n, board: ref(id) })) })
    // The pieces a player has on it: one step for each own piece, so no pick is needed. (A whole move is asked: `along` below.)
    if (!noPlayerHere(env)) {
      for (const c of env.def.components.filter(x => x.scope === 'player' && x.id)) {
        out.push({ id: `alongOwn-${c.id}-${id}`, label: `Move your ${sentenceCase(spaced(c.id)).toLowerCase()} ${how} ${b.label || spaced(id)}`, make: mk(() => { const p = freshName(env, 'p'); return { op: 'foreach', var: p, in: writePattern('piecesOn', { who: ref('me'), board: ref(id) }, env), do: [writeTrack({ piece: ref(p), n, board: ref(id) })] } as Stmt }) })
      }
    }
  }
  const supplies = playerPlaces(env).filter(h => env.def.components.some(c => c.zone === h))
  for (const h of supplies) {
    if (noPlayerHere(env)) continue
    const t = target(to => dealFromTop(get(ref('me'), h), to, 1))
    if (t.make || t.makeWith) out.push({ id: `putTop-${h}-${id}`, label: `Put the top ${noun} of ${zoneLabel(env.def, h)} on a space`, ...t })
  }
  return out
}

/** The actions of one object. */
export function actionsOf(env: Env, obj: ObjectRow): Starter<Stmt>[] {
  switch (obj.kind) {
    case 'this': return thisActions(env)
    case 'place': return placeActions(env, obj.id)
    case 'board': return boardActions(env, obj.id)
    case 'die': return dieActions(env, obj.id)
    case 'value': return valueActions(env, obj.id)
    case 'player': return playerActions(env)
    case 'stage': return stageActions(env)
    case 'game': return gameActions(env)
    default: return []
  }
}

const leafLabels = (list: Starter<Stmt>[]): string[] => list.flatMap(s => (s.children ? leafLabels(s.children) : [s.label]))

/** Every verb the object table knows stays findable: one the game lacks the thing for is listed greyed with what it needs, and picking it adds that thing. */
const VERBS: { id: string; word: string; seen: RegExp; needs: (env: Env) => { text: string; adds?: string } }[] = [
  { id: 'move', word: 'Move', seen: /^(move|put)\b/i, needs: env => ((env.def.boards ?? []).length === 0 ? { text: 'needs a track', adds: 'track' } : env.def.components.filter(c => !dieSets(env.def).some(d => d.id === c.id)).length === 0 ? { text: 'needs a piece', adds: 'piece' } : { text: 'needs a piece of yours' }) },
  { id: 'roll', word: 'Roll', seen: /^roll\b/i, needs: () => ({ text: 'needs a die', adds: 'dice' }) },
  { id: 'draw', word: 'Draw or deal', seen: /^(draw|deal)\b/i, needs: env => (playerPlaces(env).length === 0 ? { text: 'needs a hand', adds: 'hand' } : { text: 'needs a deck', adds: 'deck' }) },
  { id: 'shuffle', word: 'Shuffle', seen: /^shuffle\b/i, needs: () => ({ text: 'needs a pile', adds: 'deck' }) },
  { id: 'set', word: 'Set or add', seen: /^(set|add)\b/i, needs: () => ({ text: 'needs a value', adds: 'value' }) },
]

export function missingVerbs(env: Env, labels: string[]): Starter<Stmt>[] {
  return VERBS.filter(v => !labels.some(l => v.seen.test(l))).map(v => {
    const n = v.needs(env)
    return { id: `need-${v.id}`, label: `${v.word} \u2014 ${n.text}`, heading: 'Make', ...(n.adds ? { adds: n.adds } : {}) }
  })
}

/** The "Add step" menu: the objects this game has, each with what it can do; then the steps that are not about one object. */
export function stepMenu(env: Env): Starter<Stmt>[] {
  const out: Starter<Stmt>[] = []
  const objs = objectsOf(env)
  const here = usedHere(env, objs)
  for (const o of objs) {
    if (o.kind === 'place' && diceOnly(env, o.id)) continue
    const kids = actionsOf(env, o)
    // After a roll, the track that takes the roll is offered first: the step that follows is the one the move is for.
    const next = o.kind === 'board' && dieSets(env.def).some(d => env.used?.includes(d.zone)) && kids.some(k => k.id.startsWith('along'))
    if (kids.length > 0) out.push({ id: `obj-${o.kind}-${o.id}`, label: o.label, heading: o.heading, here: here.has(o.id) || next || undefined, children: kids })
  }
  out.push(...missingVerbs(env, leafLabels(out)))
  const a = somePlace(env)
  // The first test is chosen when the step is made, from the same menu "Add condition" has: there is no placeholder test to rewrite.
  const wrapIf = (c: Starter<Expr>): Starter<Stmt> => ({ ...c, makeWith: undefined, make: c.make ? mk(() => ({ op: 'if', cond: (c.make as () => Expr)(), then: [] } as Stmt)) : undefined, children: c.children?.map(wrapIf) })
  const tests = conditionMenu(env)
  out.push(tests.length > 0
    ? { id: 'if', label: 'If\u2026', flat: true, children: tests.map(wrapIf) }
    : { id: 'if', label: 'If\u2026', make: mk(() => ({ op: 'if', cond: defaultCondition(env), then: [] } as Stmt)) })
  out.push({
    id: 'foreach', label: 'Repeat for each\u2026', heading: 'Steps',
    children: [
      { id: 'foreachPlayer', label: 'Player', make: mk(() => ({ op: 'foreach', var: freshName(env, 'p'), in: ref('players'), do: [] } as Stmt)) },
      ...(a ? [{ id: 'foreachMatch', label: sentenceCase(generalNoun(env.def)), make: mk(() => { const nm = freshName(env, 'c'); const e2 = withPiece(env, nm); return { op: 'foreach', var: nm, in: call('filter', a, lambda(nm, defaultCondition(e2))), do: [] } as Stmt }) } as Starter<Stmt>] : []),
    ],
  })
  // "Keep doing this until": the same standing rule "Keeps drawing" writes on the place, found here by what a step list calls it.
  const keeps = env.def.zones.flatMap(z => { const k = keepEntry(env.def, z); return k ? [{ zone: z.id, id: `keep-${z.id}`, label: `Keep drawing into ${z.label || spaced(z.id)} until its total is\u2026`, run: k.run }] : [] })
  // After a step that names the place (the dealer's own), the entry is in the Here band: where the designer is looking.
  const usedKeep = keeps.find(k => env.used?.includes(k.zone))
  if (keeps.length > 0) out.push({ id: usedKeep ? `obj-keep-${usedKeep.zone}` : 'keepUntil', label: 'Keep doing this until\u2026', heading: 'Steps', detail: 'repeat, keep drawing', here: usedKeep ? true : undefined, children: keeps.map(({ zone: _z, ...k }) => k) })
  out.push({ id: 'remember', label: 'Remember\u2026', heading: 'Steps', description: 'Work something out once, give it a name, and use the name later.', make: mk(() => ({ op: 'var', name: freshName(env, 'total'), value: 0 } as Stmt)) })
  return out
}

/** "Ask a player a question": one entry for each question the game has. */
function questionStarters(env: Env): Starter<Stmt>[] {
  const prompts = env.def.prompts ?? []
  const piece: Expr | undefined = pieceNouns(env)[0] ? ref(pieceNouns(env)[0]) : undefined
  const given = (n: number): Expr[] => Array.from({ length: n }, () => piece ?? 0)
  const said = (p: { id: string; text: Expr }): string => {
    const w = plainWords(p.text)
    return w ? `\u201C${w.length > 50 ? `${w.slice(0, 47)}...` : w}\u201D` : p.id
  }
  return [
    ...prompts.filter(p => p.id).map(p => ({ id: `ask-${p.id}`, label: `Ask ${said(p)}`, make: () => cmd('prompt', ref('me'), lit(p.id), ...given((p.params ?? []).length)) } as Starter<Stmt>)),
    ...(env.canHold ? prompts.filter(p => p.id).map(p => ({
      id: `hold-${p.id}`, label: `First ask ${said(p)}, then carry on`, description: 'Holds this move until the player answers. It goes first.',
      make: () => cmd('hold', lit(p.id), ...given((p.params ?? []).length)),
    } as Starter<Stmt>)) : []),
  ]
}

/** A first test to edit: the first piece in hand is a first value of its best column, else the first place is not empty, else a value is at least 1. */
function defaultConditionRaw(env: Env): Expr {
  const noun = pieceNouns(env)[0]
  const col = bestColumn(env.def)
  if (noun && col) return bin('==', get(ref(noun), col), firstColumnValue(env.def, col))
  const a = somePlace(env)
  if (a) return isSomething(a)
  const v = env.def.vars.find(x => x.compute === undefined)
  if (v) return bin('>=', v.scope === 'shared' ? ref(v.id) : get(ref('me'), v.id), 1)
  return bin('==', 1, 1)
}

/** Piece columns that tell pieces apart (two or more values), the most telling first. */
function tellingColumns(def: Env['def']): string[] {
  return [...knownProps(def)].filter(([k, vs]) => vs.length > 1 && !HIDDEN_COLUMNS.has(k)).sort((a, b) => b[1].length - a[1].length).map(([k]) => k)
}

/**
 * The tests "Add condition" offers, each a whole "subject, test, value" sentence in the game's own words, typed to what the rule is about:
 * a rule about a piece (a card played, a card chosen) offers that piece's columns first, a rule about a changed value offers the new value first.
 * Past `CONDITION_CAP` the rest go behind "More\u2026".
 */
/** The tests a walk can ask of one link or one space: each value it has. */
function subjectStarters(env: Env): Starter<Expr>[] {
  const out: Starter<Expr>[] = []
  for (const [nm, sub] of Object.entries(env.subjects ?? {})) {
    const who = sentenceCase(sub.word)
    for (const col of sub.cols) {
      const bv = (env.def.boards ?? []).flatMap(b => b.vars ?? []).find(v => v.id === col)
      const first = firstValue(env.def, col, bv?.type === 'toggle' || typeof bv?.initial === 'boolean' ? true : bv?.type === 'number' || typeof bv?.initial === 'number' ? 1 : lit(''))
      out.push({ id: `is-${nm}-${col}`, label: `${who}\u2019s ${spaced(col)} is\u2026`, opensValue: true, make: () => bin('==', get(ref(nm), col), first) })
    }
  }
  return out
}

/** For every space a rule can name (a pick of a space, the item of "only those that", a walk's space): it is empty, it has a piece, it has one of yours (when pieces can belong to a player). */
function spaceStarters(env: Env): Starter<Expr>[] {
  const mine = env.def.components.some(c => c.scope === 'player')
  const noun = generalNoun(env.def)
  const names: { name: string; who: string }[] = [
    ...env.params.filter(p => pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, env.def) === 'space').map(p => ({ name: p.name, who: sentenceCase(describe(ref(p.name), env) ?? p.name) })),
    ...(env.placeVars ?? []).map(nm => ({ name: nm, who: sentenceCase(describe(ref(nm), env) ?? nm) })),
    ...Object.entries(env.subjects ?? {}).filter(([, sub]) => sub.kind === 'space').map(([nm, sub]) => ({ name: nm, who: sentenceCase(sub.word) })),
  ]
  return names.flatMap(({ name, who }) => [
    { id: `spaceEmpty-${name}`, label: `${who} is empty`, make: () => isNothing(ref(name)) },
    { id: `spaceHas-${name}`, label: `${who} has a ${noun}`, make: () => isSomething(ref(name)) },
    ...(mine ? [{ id: `spaceMine-${name}`, label: `${who} has one of yours`, make: () => hasOneOfYours(ref(name)) }] : []),
  ] as Starter<Expr>[])
}

/** "Any of a list…", "Every one of a list…", "None of a list…": a test over the spaces of the board (else the first list in reach), to change to the list and test wanted. */
function quantifierStarters(env: Env): Starter<Expr>[] {
  const board = (env.def.boards ?? []).find(b => b.id && b.scope !== 'player')
  const L = board ? call('spaces', ref(board.id)) : listChoices(env)[0]?.node
  if (L === undefined) return []
  const make = (quant: 'any' | 'all' | 'none') => (): Expr => {
    const nm = freshName(env, 'x')
    const ek = elemKindOf(L, env)
    const c = call(quant === 'all' ? 'all' : 'any', L, lambda(nm, formulaCondition(bindElem(env, nm, ek))))
    return quant === 'none' ? not(c) : c
  }
  return [{ id: 'anyOf', label: 'Any of a list\u2026', make: make('any') }, { id: 'allOf', label: 'Every one of a list\u2026', make: make('all') }, { id: 'noneOf', label: 'None of a list\u2026', make: make('none') }]
}

/** What a board can be asked once it holds pieces: it is full, and (with pieces that belong to players) a player has a line of them. */
function boardStarters(env: Env, id: string): Starter<Expr>[] {
  const b = (env.def.boards ?? []).find(x => x.id === id && x.scope !== 'player')
  if (!b) return []
  const board = ref(b.id)
  const name = b.label || spaced(b.id)
  const out: Starter<Expr>[] = [{ id: `boardFull-${id}`, label: `${sentenceCase(name)} is full`, make: () => writePattern('full', { board }, env) }]
  if (env.def.components.some(c => c.scope === 'player') && directionsOfBoard(env.def, b.id).length > 0) {
    if (!noPlayerHere(env)) out.push({ id: `line-${id}`, label: `${env.noMe ? 'The current player' : 'You'} ${env.noMe ? 'has' : 'have'} 3 in a row on ${name}`, make: () => writePattern('line', { who: ref(env.noMe ? 'current' : 'me'), n: 3, board }, env) })
    out.push({ id: `anyLine-${id}`, label: `Someone gets 3 in a row on ${name}`, make: () => writePattern('anyLine', { n: 3, board }, env) })
    out.push({ id: `foe-${id}`, label: 'Another player\u2019s piece lies between two spaces', opensValue: true, make: () => startPattern('foeBetween', env, 0) })
  }
  return out
}

/** "<place> holds the amounts chosen": one for each place that can pay, for each pick of amounts. */
function amountStarters(env: Env): Starter<Expr>[] {
  const out: Starter<Expr>[] = []
  const places = [playerPlaces(env)[0] ? get(ref('me'), playerPlaces(env)[0]) : undefined, stockPlace(env) ? ref(stockPlace(env) as string) : undefined].filter((x): x is Expr => x !== undefined)
  for (const p of env.params.filter(x => pickClass(x) === 'amounts')) {
    const by = amountKinds(p, env.def)?.by
    for (const pl of places) out.push({ id: `holds-${p.name}-${keyOf(pl)}`, label: `${sentenceCase(describe(pl, env) ?? 'it')} holds ${describe(ref(p.name), env) ?? p.name}`, make: () => call('hasAmounts', pl, ref(p.name), ...(by ? [lit(by)] : [])) })
  }
  return out
}

/** What each object can be asked, as whole "subject, test, value" sentences in the game's own words. */
export function testsOf(env: Env, obj: ObjectRow): Starter<Expr>[] {
  const out: Starter<Expr>[] = []
  const selfName = env.noMe ? 'current' : 'me'
  const self = (): Expr => ref(selfName)
  const said = (n: Expr): string => describe(n, env) ?? 'it'
  const hasMe = !noPlayerHere(env)
  switch (obj.kind) {
    case 'this': {
      const cols = tellingColumns(env.def)
      const first = env.watchName ? firstValue(env.def, env.watchName, 0) : 0
      if (env.events.includes('new')) out.push({ id: 'newIs', label: 'The new value is\u2026', opensValue: true, make: () => bin('==', ref('new'), first) })
      for (const nm of pieceNouns(env).slice(0, 2)) for (const col of cols.slice(0, 3)) out.push({ id: `is-${nm}-${col}`, label: `${sentenceCase(said(ref(nm)))}\u2019s ${spaced(col)} is\u2026`, opensValue: true, make: () => bin('==', get(ref(nm), col), firstColumnValue(env.def, col)) })
      // Whose a piece is: "belongs to…" starts as the first player (or you).
      if (env.def.components.some(c => c.scope === 'player')) for (const nm of pieceNouns(env).slice(0, 2)) {
        out.push({ id: `owner-${nm}`, label: `${sentenceCase(said(ref(nm)))} belongs to\u2026`, opensValue: true, make: () => bin('==', get(ref(nm), 'owner'), hasMe && env.selfCalc === undefined ? ref(selfName) : call('first', ref('players'))) })
      }
      for (const v of env.def.vars.filter(x => x.compute === undefined && varType(x) === 'piece' && (x.scope === 'shared' || hasMe))) {
        const sv: Expr = v.scope === 'shared' ? ref(v.id) : get(self(), v.id)
        for (const nm of pieceNouns(env).slice(0, 2)) out.push({ id: `same-${nm}-${v.id}`, label: `${sentenceCase(said(ref(nm)))} is ${said(sv)}`, make: () => bin('==', ref(nm), sv) })
      }
      // Where on the board a piece stands: "is on row 8" (rows count from the top, from 1)
      if ((env.def.boards ?? []).some(b => b.generate?.kind === 'grid')) for (const nm of pieceNouns(env).slice(0, 1)) {
        out.push({ id: `row-${nm}`, label: `${sentenceCase(said(ref(nm)))} is on row\u2026`, opensValue: true, make: () => writePattern('onRow', { piece: ref(nm), row: 1 }, env) })
      }
      // A calculation of the game's own that takes the piece and answers with a list: "has jump landings" / "has no jump landings".
      for (const f of env.def.functions ?? []) {
        if (f.id === env.selfCalc || f.params.length !== 1 || inputKindsOf(env.def, f.id)[f.params[0]] !== 'piece') continue
        for (const nm of pieceNouns(env).slice(0, 1)) {
          const c = call(f.id, ref(nm))
          if (!typeOf(c, env).startsWith('list')) continue
          const what = spaced(f.id)
          out.push({ id: `calcSome-${nm}-${f.id}`, label: `${sentenceCase(said(ref(nm)))} has ${what}`, make: () => isSomething(c) }, { id: `calcNone-${nm}-${f.id}`, label: `${sentenceCase(said(ref(nm)))} has no ${what}`, make: () => isNothing(c) })
        }
      }
      out.push(...spaceStarters(env), ...amountStarters(env))
      break
    }
    case 'place': {
      const z = env.def.zones.find(x => x.id === obj.id)
      if (!z || (z.scope === 'player' && !hasMe) || diceOnly(env, obj.id)) break
      const place: Expr = z.scope === 'shared' ? ref(z.id) : get(self(), z.id)
      const cols = tellingColumns(env.def)
      out.push({ id: `empty-${z.id}`, label: `${sentenceCase(said(place))} is empty`, make: () => isNothing(place) }, { id: `notEmpty-${z.id}`, label: `${sentenceCase(said(place))} is not empty`, make: () => isSomething(place) }, { id: `count-${z.id}`, label: `The number of ${generalNoun(env.def)}s in ${said(place)} is at least\u2026`, opensValue: true, make: () => bin('>=', call('count', place), 2) })
      // A number column added up here, worked out where it is asked: no value is made by choosing a test. (One that is there is listed with the values.)
      for (const prop of numberProps(env.def)) {
        if (findTotal(env.def, { place: z.id, prop }) || z.vars?.some(x => x.id === prop)) continue
        out.push({ id: `total-${z.id}-${prop}`, label: `Total of ${prop.replace(/_/g, ' ')} in ${said(place)} is at least\u2026`, opensValue: true, make: () => bin('>=', call('sum', place, lambda('c', get(ref('c'), prop))), 1) })
      }
      // The top (last) card there, and the first (the card that was led).
      const ends = [{ fn: 'last', id: '', words: `top ${generalNoun(env.def)} of` }, { fn: 'first', id: 'First', words: `first ${generalNoun(env.def)} in` }]
      for (const e of ends) for (const nm of pieceNouns(env).slice(0, 2)) for (const col of cols) out.push({ id: `match${e.id}-${nm}-${col}-${z.id}`, label: `${sentenceCase(said(ref(nm)))} has the same ${spaced(col)} as the ${e.words} ${said(place)}`, make: () => bin('==', get(ref(nm), col), get(call(e.fn, place), col)) })
      // Either of the two columns that tell pieces apart (a card's suit or rank), in the order the pieces name them.
      const pair = [...knownProps(env.def).keys()].filter(k => cols.slice(0, 2).includes(k))
      if (pair.length === 2) for (const nm of pieceNouns(env).slice(0, 2)) out.push({ id: `matchEither-${nm}-${z.id}`, label: `${sentenceCase(said(ref(nm)))} has the same ${spaced(pair[0])} or ${spaced(pair[1])} as the top ${generalNoun(env.def)} of ${said(place)}`, make: () => orJoin(pair.map(col => bin('==', get(ref(nm), col), get(call('last', place), col)))) })
      break
    }
    case 'board': out.push(...boardStarters(env, obj.id)); break
    case 'die': {
      const die = dieSets(env.def).find(d => d.id === obj.id)
      if (die) for (const [op, words] of [['==', 'shows'], ['>=', 'is at least'], ['<=', 'is at most']] as const) out.push({ id: `face${op}-${die.id}`, label: `${sentenceCase(spaced(die.id))} ${words}\u2026`, opensValue: true, make: () => bin(op, rollOf(die), 1) })
      break
    }
    case 'value': {
      const v = env.def.vars.find(x => x.id === obj.id)
      if (!v || (v.compute !== undefined && !readTotal(env.def, v)) || (v.scope !== 'shared' && !hasMe)) break
      const sv: Expr = v.scope === 'shared' ? ref(v.id) : get(self(), v.id)
      if (varType(v) === 'piece') { out.push({ id: `nothing-${v.id}`, label: `${sentenceCase(said(sv))} ${/^(they|you)$/i.test(said(sv)) ? 'are' : 'is'} nothing`, make: () => bin('==', sv, null) }, { id: `something-${v.id}`, label: `${sentenceCase(said(sv))} ${/^(they|you)$/i.test(said(sv)) ? 'are' : 'is'} a piece`, make: () => bin('!=', sv, null) }); break }
      if (varType(v) !== 'number') break
      out.push({ id: `atLeast-${v.id}`, label: `${sentenceCase(said(sv))} is at least\u2026`, make: () => bin('>=', sv, 1) })
      out.push({ id: `under-${v.id}`, label: `${sentenceCase(said(sv))} is under\u2026`, make: () => bin('<', sv, (readTotal(env.def, v)?.limit ?? 0) + 1) })
      break
    }
    case 'player':
      for (const pz of playerPlaces(env)) out.push({ id: `anyEmpty-${pz}`, label: `Any player has an empty ${zoneLabel(env.def, pz)}`, make: () => { const nm = freshName(env, 'p'); return call('any', ref('players'), lambda(nm, isNothing(get(ref(nm), pz)))) } })
      break
    default: break
  }
  return out
}

/** The "Add condition" menu: the objects of the game, each with what can be asked of it, then the ways to ask about a list. */
function conditionMenu(env: Env): Starter<Expr>[] {
  // Inside a walk the test is about one link or space: no objects, just what it has.
  if (env.subjects) return [...subjectStarters(env), ...spaceStarters(env)]
  const out: Starter<Expr>[] = []
  const objs = objectsOf(env)
  const here = usedHere(env, objs)
  const top: Starter<Expr>[] = []
  for (const o of objs) {
    let kids = testsOf(env, o)
    // The test a move that puts a piece on a space nearly always needs is offered first, not one level down.
    if (o.kind === 'this') { top.push(...kids.filter(k => k.id.startsWith('spaceEmpty-')).slice(0, 1)); kids = kids.filter(k => !top.includes(k)) }
    if (kids.length > 0) out.push({ id: `obj-${o.kind}-${o.id}`, label: o.label, heading: o.heading, here: here.has(o.id) || undefined, children: kids })
  }
  out.unshift(...top)
  out.push(...quantifierStarters(env).map(q => ({ ...q, heading: 'Work out' })))
  return out
}

function rebindStarters<T>(list: Starter<T>[]): Starter<T>[] {
  return list.map(s => ({ ...s, ...(s.make ? { make: (): T => rebindMe((s.make as () => T)()) } : {}), ...(s.children ? { children: rebindStarters(s.children) } : {}) }))
}
export const stepStarters = (env: Env): Starter<Stmt>[] => (env.noMe ? rebindStarters(stepMenu(env)) : stepMenu(env))
export const conditionStarters = (env: Env): Starter<Expr>[] => conditionMenu(env)
export const defaultCondition = (env: Env): Expr => (env.noMe ? rebindMe(defaultConditionRaw(env)) : defaultConditionRaw(env))

HOOKS.defaultCondition = defaultCondition

export { withPiece, withPlayer }

// ── What objects raise: the When menus ───────────────────────────────────────

/** One thing an object raises: the same entry makes a new rule from the Rules menu, the object panel's When tile, and the command palette's line. */
export interface WhenEntry {
  id: string
  /** Short, for a tile ("Arrives"). */
  label: string
  /** A whole sentence in the game's words, for a menu ("A card is played onto Pile"). */
  phrase: string
  /** The event it is, so a rule's When row can switch to it; absent for entries that make something other than a rule. */
  choice?: EventChoice
  rest?: Expr
  /** A whole rule that ends the game: what happens after it, for a When menu ("they win"). */
  then?: string
  run: C.Cmd
}

const ofChoice = (def: GameDefinition, id: string, label: string, choice: EventChoice, rest?: Expr, message?: string, phrase: string = eventPhrase(def, choice)): WhenEntry => ({
  id, label, phrase, choice, rest, run: d => addEventRule(d, choice, rest, message, phrase),
})

/** "A value of it changes" for a piece, place or board with declared values: one entry per value. */
function changesOf(def: GameDefinition, obj: { kind: ObjKind; id: string }): WhenEntry[] {
  const vars = obj.kind === 'piece' ? def.components.find(x => x.id === obj.id)?.vars : obj.kind === 'place' ? def.zones.find(x => x.id === obj.id)?.vars : (def.boards ?? []).find(x => x.id === obj.id)?.vars
  return valueIds(vars).map(k => ofChoice(def, `changes:${k}`, 'A value changes', { id: 'changes', of: `${obj.id}.${k}` }))
}

/** Is the place dealt cards face down when the game starts? Steps or the text they were written as. */
export const dealtFaceDown = (def: GameDefinition, zone: string): boolean => typeof def.setup === 'string'
  ? new RegExp(`move\\(\\s*\\w+\\s*,\\s*${zone}\\s*\\)\\s*;\\s*reveal\\(\\s*\\w+\\s*,\\s*"nobody"`).test(def.setup)
  : (def.setup ?? []).some(s => { const d = readDealTo(s, def); return !!d?.down && d.hand === zone })

/** The settings of "keeps drawing" for a shared place that takes pieces from a pile by itself, or null when the place is not one (it holds pieces, or it already does). */
export function keepSettings(def: GameDefinition, z: GameDefinition['zones'][number], n?: number, reveal = dealtFaceDown(def, z.id)): Settings | null {
  const piles = def.zones.filter(x => x.scope === 'shared' && x.id !== z.id && def.components.some(c => c.zone === x.id))
  if (!(z.scope === 'shared' && piles.length > 0 && !def.components.some(c => c.zone === z.id) && !keepOf(def, z.id))) return null
  // A card order is not a total: there is nothing to draw up to.
  if (numberProps(def).length > 0 && numberProps(def).every(p => p === ORDER)) return null
  const from = (piles.find(x => /deck|draw|pile|stock/i.test(x.id)) ?? piles[0]).id
  const prop = preferredNumber(def)
  return { from, to: z.id, prop, n: n ?? presetOf(def, prop)?.stop ?? 1, when: 'done', ...(reveal ? { reveal: true } : {}) }
}

export interface Taker { id: string; label: string }
/**
 * Shared places that could take pieces by themselves once everyone is finished, and do not yet. Only where that can be true: some move lets a player
 * be finished for this round, and the place's total has a best total (without one there is nothing to play towards).
 */
export const selfPlayers = (def: GameDefinition): Taker[] => (!doneRuleOf(def) ? [] : def.zones.filter(z => {
  const set = keepSettings(def, z)
  if (!set) return false
  const t = findTotal(def, { place: z.id, prop: String(set.prop) })
  return (t ? readTotal(def, t)?.limit : presetOf(def, String(set.prop))?.limit) !== undefined
}).map(z => ({ id: z.id, label: zoneLabel(def, z.id) })))

/** "Keeps drawing": a shared place that takes pieces from a pile by itself, until its total is high enough. One standing rule, however it is asked for. */
export function keepEntry(def: GameDefinition, z: GameDefinition['zones'][number]): WhenEntry | null {
  const set = keepSettings(def, z)
  if (!set) return null
  // A place that was dealt cards face down shows them when everyone is finished, then draws: one entry writes both.
  const phrase = set.reveal
    ? `Everyone is finished for this round: turn its cards face up, then keep drawing until its total is at least ${set.n}`
    : `Keep drawing from ${zoneLabel(def, String(set.from))} to ${z.label || spaced(z.id)} until its total is ${set.n} or more`
  return { id: 'keep', label: 'Keeps drawing', phrase, run: d => {
    const e = addKeep(d, set, false)
    return 'error' in e ? null : { def: e.def, message: `Added: ${phrase}. Change the number if you like.` }
  } }
}

/**
 * A place made to draw by itself. "Everyone is finished: the game ends" would end it before the drawing, so that end goes and the game ends when
 * the place stops instead; `end` asks for that ending even where there was none.
 */
export function addKeep(def: GameDefinition, set: Settings, end: boolean): ModelResult {
  const old = blocksOf(def).find(b => b.kind === 'end.finished')
  const gone = old ? removeBlock(def, old.id) : null
  if (gone && 'error' in gone) return gone
  const k = addBlock(gone ? gone.def : def, KEEP, set)
  return 'error' in k || (!end && !old) ? k : addBlock(k.def, 'end.finished', { first: set.to })
}

/** The events of one object. Stage events live on the stage's own Add rule. */
export function eventsOf(def: GameDefinition, obj: { kind: ObjKind; id: string }): WhenEntry[] {
  const out: WhenEntry[] = []
  switch (obj.kind) {
    case 'place': {
      const z = def.zones.find(x => x.id === obj.id)
      if (!z) return out
      out.push(ofChoice(def, 'arrives', 'Arrives', { id: 'arrives', place: obj.id }), ofChoice(def, 'leaves', 'Leaves', { id: 'leaves', place: obj.id }))
      // A shared place that takes pieces from a pile by itself, until its total is high enough (a dealer, a market).
      const k = keepEntry(def, z)
      if (k) out.push(k)
      // A spot each player puts a card in (a trick): what happens when everyone has, asked by the same question the first play asks.
      if (canFill(def, obj.id)) out.push({ id: 'fills', label: 'Everyone has played', phrase: `Every player has put one card in ${z.label || spaced(z.id)}\u2026`, run: d => ({ def: d, message: '', ask: { mode: 'fill', place: obj.id } }) })
      if (z.scope === 'shared') out.push(ofChoice(def, 'empty', 'Becomes empty', { id: 'changes', of: `count(${obj.id})` }, bin('==', ref('new'), 0), undefined, `${z.label || spaced(z.id)} becomes empty`))
      // A player's own place: true as soon as any player has none left in it.
      else out.push(ofChoice(def, 'empty', 'Becomes empty', { id: 'done' }, call('any', ref('players'), lambda('p', bin('==', call('count', get(ref('p'), obj.id)), 0))), undefined, `A player has no ${generalNoun(def)}s in ${z.label || spaced(z.id)}`))
      break
    }
    case 'space': {
      const s = obj.id.split('@')[1]
      out.push(ofChoice(def, 'arrives', 'Lands on', { id: 'arrives', place: obj.id }, undefined, `Added rule: when a piece lands on ${s}. Choose what happens.`), ofChoice(def, 'leaves', 'Leaves', { id: 'leaves', place: obj.id }))
      break
    }
    case 'die': {
      // After the move that rolls it, where there is one: a change of face is not heard when the same number comes up twice.
      const zone = dieSets(def).find(d => d.id === obj.id)?.zone ?? ''
      const rollers = def.actions.filter(a => (typeof a.effect === 'string' ? a.effect.includes('face = random(') && new RegExp(`\\b${zone}\\b`).test(a.effect) : a.effect.some(s => rolledBy(def, s)?.id === obj.id)))
      out.push(ofChoice(def, 'rolled', 'Is rolled', rollers.length === 1 ? { id: 'done', action: rollers[0].id } : { id: 'changes', of: `${obj.id}.${FACE}` }, undefined, undefined, `${sentenceCase(spaced(obj.id))} is rolled`))
      break
    }
    case 'piece':
      out.push(ofChoice(def, 'moves', 'Moves', { id: 'moves', piece: obj.id }))
      out.push(...changesOf(def, obj))
      break
    case 'board':
      out.push(ofChoice(def, 'lands', 'Lands on', { id: 'lands', board: obj.id }))
      for (const prop of spaceProps(def)) out.push(ofChoice(def, `lands-${prop}`, `Lands on ${spaced(prop)}`, { id: 'lands', prop }))
      // The spaces somebody placed by name are reachable here too (a board painted as a grid has no names to list).
      for (const sp of ((def.boards ?? []).find(b => b.id === obj.id)?.spaces ?? [])) out.push(ofChoice(def, `space-${sp.id}`, `Lands on ${sp.label || sp.id}`, { id: 'arrives', place: `${obj.id}@${sp.id}` }))
      out.push(...changesOf(def, obj))
      break
    case 'value': {
      const v = def.vars.find(x => x.id === obj.id)
      if (!v) return out
      const of = v.scope === 'player' ? `player.${v.id}` : v.id
      out.push(ofChoice(def, 'changes', 'Changes', { id: 'changes', of }))
      // A player's running total passing a line: the player is done for the round. The number is the one in the rule's If.
      const limit = readTotal(def, v)?.limit
      if (v.scope === 'player' && limit !== undefined) {
        const choice: EventChoice = { id: 'changes', of }
        const rest = bin('>', ref('new'), limit)
        const words = eventWords(def, { ...choice, rest })
        out.push({ id: 'over', label: 'Goes over', phrase: words.phrase, choice, rest, run: d => {
          const base = ensureDone(d)
          const r = addBlock(base, OVER, { value: v.id })
          return 'error' in r ? null : { def: r.def, message: withAlso(`Added: when ${words.phrase}.`, doneAdded(d, base)) }
        } })
      }
      break
    }
    case 'move': {
      const a = obj.id ? obj.id : undefined
      out.push(ofChoice(def, 'done', 'Is done', { id: 'done', action: a ?? '' }), ofChoice(def, 'refuse', 'Is tried', { id: 'refuse', action: a ?? '' }))
      break
    }
    case 'player':
      out.push(ofChoice(def, 'turn', 'Turn starts', { id: 'turn' }))
      if (doneRuleOf(def)) out.push(ofChoice(def, 'oneDone', 'A player is finished for this round', { id: 'changes', of: 'player.done' }))
      // The turn passes to nobody when the last player is done.
      out.push(ofChoice(def, 'allDone', 'Everyone is finished for this round', { id: 'turn', none: true }))
      break
    case 'game':
      out.push(ofChoice(def, 'always', 'Becomes true', { id: 'always' }))
      if (namesIn([def.actions, def.rules, def.setup, def.phases, def.procedures, def.functions]).has('startTimer')) out.push(ofChoice(def, 'clock', 'A clock runs out', { id: 'clock', timer: '' }))
      break
    default: break
  }
  // Whole rules come first: one that ends the game ("then they win") is complete; the rest are rules to fill in. Game end's "+" lists the ends alone.
  const ends = endsOf(def, obj)
  // A value's menu starts with what the game already has: a total with a best-total limit offers "goes over" first, and a rule that ends the game for it comes last.
  if (obj.kind === 'value') {
    const v = def.vars.find(x => x.id === obj.id)
    const limited = !!v && readTotal(def, v)?.limit !== undefined
    const rank = (e: WhenEntry): number => (limited && e.id === 'over' ? 0 : 1)
    return [...[...out].sort((a, b) => rank(a) - rank(b)), ...ends.map(e => (e.choice ? e : { ...e, phrase: e.then ? `${e.phrase} \u2014 then ${e.then}` : e.phrase }))]
  }
  return [...ends.filter(e => !e.choice).map(e => ({ ...e, phrase: e.then ? `${e.phrase} \u2014 then ${e.then}` : e.phrase })), ...out, ...ends.filter(e => e.choice)]
}

/** A line is looked for before a full board is, so a last move that fills the board and makes a line is a win. */
function beforeFull(def: GameDefinition, lineBlock: string | undefined): GameDefinition {
  const full = new Set(blocksOf(def).filter(b => b.kind === 'end.full').flatMap(b => b.owns.rules ?? []))
  const line = new Set(lineBlock ? blockById(def, lineBlock)?.owns.rules ?? [] : [])
  const rules = (def.rules ?? []).filter(r => !line.has(r.id))
  const at = rules.findIndex(r => full.has(r.id))
  if (at < 0) return def
  rules.splice(at, 0, ...(def.rules ?? []).filter(r => line.has(r.id)))
  return { ...def, rules }
}

/** What can end the game, for one object: the same list Game end's "+" and a thing's When "+" offer. Nothing is listed the game lacks the parts for. */
/** A game with a place that could play by itself asks first, in the one question the to-do uses; otherwise the end is written as picked. */
const everyoneDone = (def: GameDefinition, e: WhenEntry): WhenEntry => (selfPlayers(def).length > 0 ? { ...e, run: d => ({ def: d, message: '', ask: { mode: 'todo' } }) } : e)

export function endsOf(def: GameDefinition, obj: { kind: ObjKind; id: string }): WhenEntry[] {
  // A piece that sits on a board ends the game by reaching its last space: the board's entry, from the piece's panel.
  if (obj.kind === 'piece') {
    const c = def.components.find(x => x.id === obj.id)
    if (!c) return []
    const on = new Set([...placementsOf(def).filter(p => p.piece === c.id).map(p => p.board), ...(def.boards ?? []).filter(b => c.scope === 'player' && trackOf(def, b.id)).map(b => b.id)])
    return [...on].flatMap(id => endsOf(def, { kind: 'board', id }).filter(e => e.id === 'reaches-last' || e.id === `all-${c.id}`))
  }
  const blockEnd = (id: string, label: string, phrase: string, kind: string, set: Settings, then: string): WhenEntry => ({
    id, label, phrase, then,
    // An end that cannot say who wins takes you to Game end with the winner choice open.
    run: d => { const r = addBlock(d, kind, set); return 'error' in r ? null : { def: kind === 'end.line' ? beforeFull(r.def, r.blockId) : r.def, message: `Added: ${phrase}.`, ...(set.all === true || kindOf(kind)?.askWinner ? { ask: { mode: 'wins' as const } } : {}) } },
  })
  switch (obj.kind) {
    case 'board': {
      const out: WhenEntry[] = []
      const last = lastSpaceOf(def, obj.id)
      if (last !== undefined) {
        const choice: EventChoice = { id: 'arrives', place: `${obj.id}@${last}` }
        out.push({ id: 'reaches-last', label: 'Reaches the last space', phrase: eventPhrase(def, choice), choice, run: d => {
          const r = addEventRule(d, choice)
          const rule = r.def.rules?.[r.def.rules.length - 1]
          return rule ? { ...r, def: { ...r.def, rules: [...(r.def.rules ?? []).slice(0, -1), { ...rule, do: [cmd('endGame', { op: 'list', items: [get(ref('piece'), 'owner')] })] }] } } : r
        } })
      }
      const name = (def.boards ?? []).find(b => b.id === obj.id)?.label || spaced(obj.id)
      if (trackOf(def, obj.id) && last !== undefined) for (const c of def.components.filter(c => c.scope === 'player')) out.push(blockEnd(`all-${c.id}`, 'All get there', `All of a player\u2019s ${pieceName(c.id)}s are on the last space of ${name}`, 'end.all', { piece: c.id, place: obj.id }, 'they win'))
      if (lineBoards(def).some(b => b.id === obj.id)) {
        if (def.components.some(c => c.scope === 'player')) out.push(blockEnd('line', 'Gets in a row', `Someone gets 3 in a row on ${name}`, 'end.line', { board: obj.id, n: 3 }, ''))
        out.push(blockEnd('full', 'Is full', `${name} is full`, 'end.full', { board: obj.id }, ''))
      }
      return out
    }
    case 'place': {
      const z = def.zones.find(x => x.id === obj.id)
      // All of a player's pieces gathered in a shared place (a store, a home).
      const gathered = z?.scope === 'shared' && z.id !== 'table' && !diceOnly(baseEnv(def), z.id) ? def.components.filter(c => c.scope === 'player' && c.zone !== z.id).map(c => blockEnd(`all-${c.id}`, 'All get there', `All of a player\u2019s ${pieceName(c.id)}s are in ${z.label || spaced(z.id)}`, 'end.all', { piece: c.id, place: z.id }, 'they win')) : []
      // A place nothing starts in and no move or step uses (the empty Table), or only dice, cannot run out in a way that matters.
      const dice = dieSets(def).map(d => d.id)
      if (!z || !(def.components.some(c => c.zone === z.id && !dice.includes(c.id)) || (!dice.some(d => def.components.find(c => c.id === d)?.zone === z.id) && namesIn([def.actions, def.rules, def.setup]).has(z.id)))) return gathered
      const name = z.label || spaced(z.id)
      return z.scope === 'shared'
        ? [blockEnd('pile', 'Is empty', `${name} is empty`, 'end.empty', { place: z.id, all: true }, 'the game ends'), ...(keepOf(def, z.id)?.set.when === 'done' ? [blockEnd('stops', 'Stops drawing', `${name} stops drawing`, 'end.finished', { first: z.id }, 'the game ends')] : []), ...gathered]
        : [blockEnd('hand', 'Is empty', `A player\u2019s ${name} is empty`, 'end.empty', { place: z.id }, 'they win'), { id: 'hands', label: 'Every one is empty', phrase: `Every ${name} is empty`, then: 'the game ends', run: d => ({ def: d, message: '', ask: { mode: 'hands', place: z.id } }) }]
    }
    case 'value': {
      const v = def.vars.find(x => x.id === obj.id)
      return v && v.scope === 'player' && varType(v) === 'number' ? [blockEnd('reach', 'Reaches a number', `${v.label || spaced(v.id)} reaches 10`, 'end.reach', { value: v.id, n: 10 }, 'they win')] : []
    }
    case 'game': const rounds: WhenEntry = { id: 'rounds', label: 'After N rounds', phrase: 'A new round starts \u2014 the game ends after N rounds', run: d => {
      // A new round takes the place of "the game ends" for the same moment; the end is then "Round reaches N".
      const old = blocksOf(d).find(b => b.kind === 'end.nobody')
      const gone = old ? removeBlock(d, old.id) : { def: d }
      if ('error' in gone) return null
      const r = blocksOf(gone.def).some(b => b.kind === ROUND) ? { def: gone.def } : addBlock(gone.def, ROUND)
      if ('error' in r) return null
      const made = blocksOf(r.def).find(b => b.kind === ROUND)
      const e = addBlock(r.def, 'end.reach', { value: made?.owns.vars?.[0] ?? String(made?.set.counter), n: 4, all: true })
      return 'error' in e ? null : { def: e.def, message: 'Added: a new round when nobody can do anything. The game ends after round 4.', ask: { mode: 'wins' } }
    } }
    return [...(def.actions.length > 0 ? [blockEnd('nobody', 'Nobody can do anything', 'Nobody can do anything', 'end.nobody', {}, 'the game ends'), rounds] : []), ...(doneRuleOf(def) ? [everyoneDone(def, blockEnd('done', 'Everyone is finished for this round', 'Everyone is finished for this round', 'end.finished', {}, 'the game ends'))] : []), blockEnd('turns', 'After some turns', 'After 20 turns', 'end.turns', { n: 20 }, 'the game ends')]
    default: return []
  }
}

/** The "When\u2026 end the game" menu: each object that can end the game, with how. The same entries as in the When menu, only these. */
export function endMenu(def: GameDefinition): { entries: MenuEntry[]; byId: Map<string, WhenEntry> } {
  const byId = new Map<string, WhenEntry>()
  const rows = objectsOf(baseEnv(def)).filter(o => o.kind === 'board' || o.kind === 'place' || o.kind === 'value' || o.kind === 'game')
  const entries: MenuEntry[] = rows.flatMap(obj => {
    const list = endsOf(def, obj)
    return list.length === 0 ? [] : [{
      id: `${obj.kind}:${obj.id}`, label: obj.label, group: 'add' as const, heading: obj.heading,
      children: list.map(e => { const id = `${obj.kind}:${obj.id}:${e.id}`; byId.set(id, e); return { id, label: e.phrase, group: 'add' as const } }),
    }]
  })
  return { entries, byId }
}

/** The "When\u2026" menu: each object that raises something, with what it raises. Nothing is listed that cannot happen in this game. */
export function eventTree(def: GameDefinition): { obj: ObjectRow; entries: WhenEntry[] }[] {
  // Where dice lie is not a place anything arrives at: the die has its own row ("Die is rolled").
  const env = baseEnv(def)
  const rows = objectsOf(env).filter(o => o.kind !== 'this' && o.kind !== 'stage' && !(o.kind === 'place' && diceOnly(env, o.id)))
  // One row for "any move" comes first among the moves.
  const at = rows.findIndex(o => o.kind === 'move')
  if (at >= 0) rows.splice(at, 0, { kind: 'move', id: '', label: 'Any move', heading: 'Moves' })
  return rows.map(obj => ({ obj, entries: eventsOf(def, obj)})).filter(x => x.entries.length > 0)
}

/** The "When" menu as menu entries (object, then its events), and the way back from a picked entry to the event it stands for. */
export function whenMenu(def: GameDefinition): { entries: MenuEntry[]; byId: Map<string, WhenEntry> } {
  const byId = new Map<string, WhenEntry>()
  const entries: MenuEntry[] = eventTree(def).map(({ obj, entries: list }) => ({
    id: `${obj.kind}:${obj.id}`, label: obj.label, group: 'add' as const, heading: obj.heading,
    children: list.map(e => { const id = `${obj.kind}:${obj.id}:${e.id}`; byId.set(id, e); return { id, label: e.phrase, group: 'add' as const } }),
  }))
  return { entries, byId }
}


// ── What players can do with a thing: the "+" of a thing's Players can list ─────────────────────────────────────────────

/** What a thing can do when the game starts (shuffle, deal, lay out, set): its own steps, with no player acting. */
export const startOf = (def: GameDefinition, obj: { kind: ObjKind; id: string }): Starter<Stmt>[] => actionsOf(baseEnv(def), obj as ObjectRow)

/** One thing a player can do with an object. A verb block (Draw, Play, Move, Promote) or a ready-made step that becomes a move. */
export interface CanEntry {
  id: string
  label: string
  /** The move cannot be made yet: the game lacks this (a palette item); picking the row adds it. */
  adds?: string
  verb?: { kind: string; set: Settings }
  step?: Starter<Stmt>
  /** Picking it asks the one question about a move (OfferPrompt); nothing is written before Yes. */
  offer?: Offer
  detail?: string
  /** What would be written, so the same move reached from two things is one move. */
  same?: string
  /** The move starts from this thing (a card played from Hand, a draw from the Draw pile): it is also listed once at the top of the picker. */
  own?: boolean
}

const lowerFirst = (t: string): string => (t.length > 0 ? t[0].toLowerCase() + t.slice(1) : t)

/** Words that find drawing and moving in any list. */
export const TAKE_WORDS = 'draw, hit, take, deal, top, move'

/** The moves an object offers to start from itself: the verbs aimed at it, and its own steps made into a move. */
export function canDoOf(def: GameDefinition, obj: { kind: ObjKind; id: string }): CanEntry[] {
  const out: CanEntry[] = []
  /** The blocks of a grid or hex board (paint a move, promote), seeded with what they were asked from. */
  const verbs = (piece: string, board?: string, label: (title: string) => string = t => t): void => {
    for (const k of kindsIn('verb')) {
      const start = k.start(def, { piece, board })
      if ('set' in start) out.push({ id: `${k.kind}${board ? `-${piece}` : ''}`, label: label(k.title), verb: { kind: k.kind, set: start.set } })
    }
  }
  const env = envForAction(def, { id: '$new' })
  const steps = (keep: (s: Starter<Stmt>) => boolean, of: { kind: ObjKind; id: string } = obj): void => { for (const st of actionsOf(env, of as ObjectRow).filter(keep)) out.push({ id: st.id, label: st.label, step: st }) }
  const stocks = def.zones.filter(z => z.scope === 'shared' && !diceOnly(env, z.id) && def.components.some(c => c.zone === z.id)).map(z => z.id)
  const hasHand = playerPlaces(env).length > 0
  /** "Draw from X" and "Move a card from X to…": each opens the one question about the move (and makes a hand when there is none). */
  function asked(froms: string[], to?: string): void {
    for (const from of froms) {
      const name = zoneLabel(def, from)
      const own = obj.id === from
      const more = froms.length > 1 ? `-${from}` : ''
      // Pieces lying face up side by side are chosen, not drawn: "Move a\u2026" asks that.
      const row = def.zones.some(z => z.id === from && z.visibility === 'public' && z.layout === 'row')
      if (!row && (hasHand || stocks.includes(from))) out.push({ id: `verb.draw${more}`, label: `Draw from ${name}`, detail: TAKE_WORDS, offer: { from, ...(to ? { to } : {}) }, same: `draw:${from}`, ...(own ? { own } : {}) })
      out.push({ id: `offer-move${more}`, label: `Move a ${generalNoun(def)} from ${name} to\u2026`, detail: TAKE_WORDS, offer: { from, pick: true, ...(to ? { to } : {}) }, same: `move:${from}`, ...(own ? { own } : {}) })
    }
  }
  /** "Move a worker from their Supply to\u2026": the pieces that wait in a place each player has. */
  function theirs(zone: string): void {
    const c = def.components.find(x => x.zone === zone && !dieSets(def).some(d => d.id === x.id))
    if (!c || !def.zones.some(z => z.id === zone && z.scope === 'player')) return
    out.push({ id: `offer-theirs-${zone}`, label: `Move a ${singular(spaced(c.id)).toLowerCase()} from their ${zoneLabel(def, zone)} to\u2026`, detail: `${TAKE_WORDS}, place, put`, offer: { from: zone, pick: true }, same: `move:${zone}`, own: true })
  }
  /** "Move a pawn along Track": the same one question as a card played from a hand. A player's own pieces on a track. */
  function along(piece: string, board: string): void {
    const c = def.components.find(x => x.id === piece && x.scope === 'player')
    const b = (def.boards ?? []).find(x => x.id === board && x.generate?.kind === 'track')
    if (!c || !b || dieSets(def).some(d => d.id === c.id)) return
    out.push({ id: `track-${c.id}-${b.id}`, label: `Move a ${pieceName(c.id)} along ${b.label || spaced(b.id)}`, offer: { from: c.zone, to: b.id, piece: c.id }, same: `track:${c.id}:${b.id}`, own: true })
  }
  switch (obj.kind) {
    case 'piece':
      // A play or a draw belongs to the place it starts from, not to the kind of piece.
      verbs(obj.id)
      { const home = def.components.find(c => c.id === obj.id)?.zone; if (home && stocks.includes(home)) asked([home]); else if (home) theirs(home) }
      for (const b of def.boards ?? []) along(obj.id, b.id)
      break
    case 'place': {
      // Drawing and moving on are asked, never written bare: from a shared place, or into this one from a stock.
      const z = def.zones.find(x => x.id === obj.id)
      if (z?.scope === 'shared' && !diceOnly(env, obj.id)) asked([obj.id])
      theirs(obj.id)
      // A card played from a hand is asked too (where to, which cards): with no shared spot yet, the question makes one.
      if (z?.scope === 'player' && def.components.some(c => c.scope !== 'player' && !dieSets(def).some(d => d.id === c.id))) out.push({ id: 'verb.play', label: `Play a ${generalNoun(def)} from ${zoneLabel(def, z.id)}`, offer: { from: z.id }, same: `play:${z.id}`, own: true })
      // A play worded from the place's side, unless it is the place the pieces live in.
      const hand = (def.zones.find(x => x.scope === 'player' && /hand/i.test(x.id)) ?? def.zones.find(x => x.scope === 'player'))?.id
      const card = def.components.find(c => c.scope !== 'player' && !dieSets(def).some(d => d.id === c.id))
      if (z?.scope === 'shared' && hand && card && card.zone !== z.id && !diceOnly(env, z.id)) out.push({ id: MOVE, label: `Play a ${singular(spaced(card.id)).toLowerCase()} onto ${zoneLabel(def, z.id)}`, offer: { from: hand, to: z.id }, same: `play:${hand}:${z.id}` })
      if (z?.scope === 'player') {
        asked(stocks, obj.id)
        // A shared place the game deals into (a market row) is taken from too: the same move as from that place.
        const dealt = namesIn(def.setup)
        for (const s of def.zones) if (s.scope === 'shared' && !stocks.includes(s.id) && !diceOnly(env, s.id) && dealt.has(s.id)) out.push({ id: `take-${s.id}`, label: `Take a ${generalNoun(def)} from ${zoneLabel(def, s.id)}`, detail: TAKE_WORDS, offer: { from: s.id, to: obj.id, pick: true }, same: `move:${s.id}` })
      }
      steps(x => x.canDo === true)
      // Sending a piece on is listed last.
      out.sort((a, b) => Number(!!a.offer?.pick) - Number(!!b.offer?.pick))
      break
    }
    case 'board': {
      const pieces = def.components.filter(c => dieSets(def).every(d => d.id !== c.id))
      for (const c of pieces) along(c.id, obj.id)
      // Pieces that wait in a place are put onto a grid or hex board by the one question about a move.
      if (stepBoards(def).some(b => b.id === obj.id)) {
        for (const c of pieces) {
          const z = def.zones.find(x => x.id === c.zone && x.id !== 'table')
          if (z) out.push({ id: `offer-onto-${c.id}`, label: `Place a ${singular(spaced(c.id)).toLowerCase()} from ${z.scope === 'player' ? 'their ' : ''}${zoneLabel(def, z.id)} on ${def.boards?.find(b => b.id === obj.id)?.label || spaced(obj.id)}`, detail: `${TAKE_WORDS}, place, put`, offer: { from: z.id, to: obj.id }, same: `move:${z.id}` })
        }
      }
      // A track's move is the one above; the painted Move is for grid and hex boards.
      if (def.boards?.find(b => b.id === obj.id)?.generate?.kind !== 'track') for (const c of pieces) verbs(c.id, obj.id, t => (pieces.length > 1 ? `${t} ${lowerFirst(spaced(c.id))}` : t))
      steps(x => x.canDo === true)
      break
    }
    case 'die': { const d = dieSets(def).find(x => x.id === obj.id); if (d) out.push({ id: `roll-${d.id}`, label: `Roll ${sentenceCase(spaced(d.id))}`, offer: { from: d.zone }, same: `roll:${d.id}` }); break }
    case 'value': steps(() => true); break
    default: break
  }
  return out
}
