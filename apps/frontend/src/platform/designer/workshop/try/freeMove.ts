// Try it before there are rules: a piece dragged from one place to another is a designer-only move. It is a move like any other in the
// recorded list (so it replays with the same shuffle), written as a hidden action that exists only in the copy of the game sent to the
// preview. The saved game never holds it, and the table never lists it as something players can do.
import type { GameDefinition, Stmt } from '../../../../engine/types'
import { PreviewResponse, previewable } from '../previewApi'
import { addBlock, mainAction } from '../blocks/blockModel'
import { commitBlock } from '../blocks/commitBlock'
import * as C from '../commands'
import type { WorkshopCtx } from '../ctx'
import { GoesOnInfo, applyGoesOn, goesOnInfo } from '../goesOn'
import { withTotals } from '../makeModel'
import { addCmd, buildItem } from '../palette/items'
import { propsOf } from '../blocks/mech/kit'
import { valuesOf } from '../blocks/mech/verbs'
import { ORDER } from '../total'
import type { Offer } from '../ask'
import { passStep } from '../blocks/turn'
import { call, cmd, ref, bin, isRef } from '../sentence/ast'
import { seedVerb } from '../blocks/verbSeed'
import { singular } from '../sentence/picks'
import { spaced } from '../sentence/words'
import { setSeen } from '../drawer/placeModel'
import { addRefill, refillFor } from '../drawer/startWith'
import type { Settings } from '../blocks/types'
import { pieceName, readTrack, startSpace, trackDefaults, trackLine, trackOf } from '../blocks/mech/trackMove'
import { dieSets, rolledBy, type DieSet } from '../sentence/dice'

const FREE = 'free__'
export const freeType = (from: string, to: string): string => `${FREE}${from}__${to}`
const parseFree = (type: string): { from: string; to: string } | null => {
  const m = type.startsWith(FREE) ? type.slice(FREE.length).split('__') : []
  return m.length === 2 ? { from: m[0], to: m[1] } : null
}

/** The game as the preview needs it (a stage with no moves gets one that does nothing; a hidden "free move" for each one made, allowed in every stage), and the hidden moves that must not show. */
export function forPreview(def: GameDefinition, moves: { action: { type: string } }[]): { def: GameDefinition; hidden: string[] } {
  const types = [...new Set(moves.map(m => m.action.type).filter(t => t.startsWith(FREE)))]
  const place = (id: string): string => (id.includes('@') ? `space(${id.split('@')[0]}, ${JSON.stringify(id.split('@')[1])})` : def.zones.find(z => z.id === id)?.scope === 'player' ? `me.${id}` : id)
  const added = types.flatMap(type => {
    const f = parseFree(type)
    return f ? [{ id: type, label: 'Free move', params: [], require: [], effect: `move(take(reverse(${place(f.from)}), 1), ${place(f.to)});` }] : []
  })
  const ids = added.map(a => a.id)
  const base = previewable(def)
  return { def: added.length === 0 ? base : { ...base, actions: [...base.actions, ...added], phases: base.phases.map(p => (Array.isArray(p.actions) ? { ...p, actions: [...p.actions, ...ids] } : p)) }, hidden: ids }
}

/** The answer without the hidden moves: they are not buttons, not "what you can do", and not part of the story of the move. */
export function withoutHidden(r: PreviewResponse, hidden: string[]): PreviewResponse {
  if (hidden.length === 0) return r
  const views = Object.fromEntries(Object.entries(r.views).map(([k, v]) => [k, { ...v, legalActions: v.legalActions.filter(a => !hidden.includes(a.type)) }]))
  return { ...r, views, explain: r.explain?.filter(e => !hidden.includes(e.action)), trace: r.trace?.filter(t => !hidden.includes(t.ruleId ?? '')) }
}

const zoneName = (def: GameDefinition, id: string): string => def.zones.find(z => z.id === id)?.label || spaced(id)
const isHand = (def: GameDefinition, id: string): boolean => def.zones.find(z => z.id === id)?.scope === 'player'
export const pieceWord = (def: GameDefinition, zone: string): string => {
  const piece = (def.components.find(c => c.zone === zone) ?? (def.components.length === 1 ? def.components[0] : undefined))?.id
  return piece ? singular(spaced(piece)).toLowerCase() : 'piece'
}

/** A game with no hand yet gets one when the move goes into one. */
const withHand = (def: GameDefinition, o: Offer): GameDefinition =>
  (def.zones.some(z => z.scope === 'player') || (o.to && !isHand(def, o.to)) || isHand(def, o.from) ? def : addCmd('hand')(def)?.def ?? def)

/** What the move is made of: a block (a draw into a hand, a card played from one), or one step that moves the top piece on. */
type Plan = { kind: string; set: Settings; to: string | undefined } | { kind: 'step'; to: string }
function planFor(def: GameDefinition, o: Offer): Plan | null {
  const hand = o.to ? (isHand(def, o.to) ? o.to : null) : undefined
  if (isHand(def, o.from)) {
    const set = seedVerb(def, 'verb.play', { kind: 'place', id: o.from })
    if (typeof set !== 'string' && (!o.to || set.onto === o.to)) return { kind: 'verb.play', set, to: undefined }
    return o.to ? { kind: 'step', to: o.to } : null
  }
  if (hand === null) return o.to ? { kind: 'step', to: o.to } : null
  const set = seedVerb(def, 'verb.draw', { kind: 'place', id: o.from })
  if (typeof set === 'string') return null
  const to = hand ?? String(set.to)
  return { kind: 'verb.draw', set: { ...set, to }, to }
}

/** A piece moved along a track: asked from the piece or the track, or by trying to move a piece from where it waits or from a space. */
export function trackOffer(def: GameDefinition, o: Offer): { piece: string; board: string } | null {
  const at = (k: string | undefined): string | undefined => k?.split('@')[0]
  const board = (def.boards ?? []).find(b => trackOf(def, b.id) && (at(o.to) === b.id || at(o.from) === b.id)) ?? (o.to === undefined ? (def.boards ?? []).find(b => trackOf(def, b.id)) : undefined)
  const dice = dieSets(def).map(d => d.id)
  const piece = def.components.find(c => !dice.includes(c.id) && (o.piece ? c.id === o.piece : c.scope === 'player' && (c.zone === o.from || at(o.from) === board?.id)))
  return board && piece ? { piece: piece.id, board: board.id } : null
}

/** What the person says when the move is made: whether the turn passes after it, what the move is called, and what ends a go that carries on. */
export interface OfferAnswer {
  endsTurn: boolean; name: string; finish: string
  /** Who sees the hand this move makes when there is none: the same default as the Hand tile. */
  seen: 'public' | 'owner'
  /** A move that goes on also ends the go when the player's total goes over this; null leaves that out. */
  limit: number | null
  /** A card played from a hand: where to, and which cards may be played. */
  play?: PlayAnswer
  /** A move into a player's place: which card moves, and whether the shared place it left is topped up again. */
  which?: string
  refill?: boolean
  /** A piece moved along a track: which, how far, past the end, landing on another's. */
  track?: Settings
}
/** `onto` '' makes a new shared spot named `spot`; `match` empty lets any card be played. */
export interface PlayAnswer { onto: string; spot: string; match: string[]; at: 'first' | 'last'; ifCan: boolean }

/** Where a played card goes unless said: where it was dropped, else a shared spot nothing starts in, else a new one. Never the draw pile. */
export const playOnto = (def: GameDefinition, o: Offer): string =>
  (o.to && def.zones.some(z => z.id === o.to && z.scope === 'shared') ? o.to : def.zones.find(z => z.scope === 'shared' && z.id !== 'table' && !def.components.some(c => c.zone === z.id) && !boardZone(def, z.id))?.id ?? '')
const boardZone = (def: GameDefinition, id: string): boolean => (def.boards ?? []).some(b => b.id === id)

/** The piece a card played from `hand` is, and the columns a card can be matched by (suit, rank), the suit first. */
export function matchColumns(def: GameDefinition): string[] {
  const set = def.components.find(c => c.scope !== 'player' && propsOf(c).length > 0)
  const cols = propsOf(set).filter(p => p !== ORDER && p !== 'points' && valuesOf(set, p).length > 1)
  return cols.sort((a, b) => Number(!/suit|colou?r/i.test(a)) - Number(!/suit|colou?r/i.test(b)))
}
export const defaultPlay = (def: GameDefinition, o: Offer): PlayAnswer => ({ onto: playOnto(def, o), spot: 'Played', match: [], at: 'last', ifCan: false })
export const DEFAULT_ANSWER: OfferAnswer = { endsTurn: true, name: '', finish: '', seen: 'owner', limit: null }

/** For a move that takes into a player's place: which card unless said (one they choose when the cards lie face up), and what a refill would be. */
export function takeInfo(def: GameDefinition, o: Offer): { which: string; refill: { pile: string; n: number } | null } | null {
  if (o.moveId || trackOffer(def, o) || isHand(def, o.from)) return null
  const plan = planFor(withHand(def, o), o)
  if (plan?.kind !== 'verb.draw') return null
  const z = def.zones.find(x => x.id === o.from)
  return { which: z?.visibility === 'public' && z.layout !== 'pile' ? 'pick' : 'top', refill: refillFor(def, o.from) }
}

/** What the question will ask: whether it makes the player's hand, and what already ends a go. */
export function offerInfo(def: GameDefinition, o: Offer): GoesOnInfo & { hand: boolean } {
  if (!o.moveId && trackOffer(def, o)) return { ...goesOnInfo(def, undefined, undefined), hand: false }
  const cur = withHand(def, o)
  const plan = planFor(cur, o)
  return { ...goesOnInfo(cur, o.moveId, o.moveId ? o.to : plan?.kind === 'verb.draw' ? plan.to : undefined), hand: cur !== def }
}

/** A card played from a hand, as the question was answered: the spot (made if new), then the move. */
function playMove(d: GameDefinition, o: Offer, a: OfferAnswer): { def: GameDefinition; message: string; blockId: string; also: string[] } | { error: string } {
  const p = a.play ?? defaultPlay(d, o)
  const also: string[] = []
  let cur = d
  let onto = p.onto
  if (!onto) {
    const name = p.spot.trim() || 'Played'
    const r = buildItem(cur, 'row', {}, { kind: 'place', a: { whose: 'shared', seen: 'public', label: name } })
    if (!r.ok) return { error: r.message }
    cur = r.def
    onto = cur.zones.find(z => !d.zones.some(x => x.id === z.id))?.id ?? ''
    also.push(`${name}: a new shared row everyone sees`)
  }
  const seed = seedVerb(cur, 'verb.play', { kind: 'place', id: o.from })
  if (typeof seed === 'string') return { error: seed }
  const r = addBlock(cur, 'verb.play', { ...seed, onto, match: p.match, any: 'any', at: p.at, ifCan: p.ifCan, endsTurn: a.endsTurn, ...(a.name.trim() ? { name: a.name.trim() } : {}), ...(o.stage ? { stage: o.stage } : {}) })
  if ('error' in r) return r
  if (p.match.length > 0) also.push(`Only if it matches the ${p.match.join(' or ')} of the ${p.at} card in ${zoneName(r.def, onto)}${p.ifCan ? ', when they can' : ''}`)
  return { def: r.def, message: r.message, blockId: r.blockId ?? '', also }
}

/** For a button that only rolls this die: what else it does (not passing the turn), for the move's own roll to do. Else null. */
function besideRoll(def: GameDefinition, a: GameDefinition['actions'][number], die: DieSet): Stmt[] | null {
  if ((a.params ?? []).length > 0 || (a.require ?? []).length > 0) return null
  if (typeof a.effect === 'string') return new RegExp(`^last\\(${die.zone}\\)\\.face = random\\(1, \\d+\\);?$`).test(a.effect.trim()) ? [] : null
  const [s, ...more] = a.effect
  return s && rolledBy(def, s)?.id === die.id ? more.filter(x => !(x.op === 'assign' && isRef(x.target, 'current'))) : null
}
const without = (out: GameDefinition, ids: Set<string>): GameDefinition => ({ ...out, actions: out.actions.filter(a => !ids.has(a.id)), phases: out.phases.map(p => (Array.isArray(p.actions) ? { ...p, actions: p.actions.filter(x => !ids.has(x)) } : p)) })

/** A piece along a track: the Move block with the answers, and the die when there is none to roll. */
function trackMove(d: GameDefinition, o: Offer, a: OfferAnswer, t: { piece: string; board: string }): Offered {
  const also: string[] = []
  let cur = d
  const set: Settings = { ...trackDefaults(d, t.piece, t.board), ...a.track, endsTurn: a.endsTurn, ...(a.name.trim() ? { name: a.name.trim() } : {}), ...(o.stage ? { stage: o.stage } : {}) }
  if (set.how === 'roll' && dieSets(cur).length === 0) {
    const r = buildItem(cur, 'dice', {})
    if (!r.ok) return { error: r.message }
    cur = r.def
    also.push('Die: one six-sided die')
  }
  if (!set.die) set.die = dieSets(cur)[0]?.id ?? ''
  const die = dieSets(cur).find(x => x.id === set.die)
  const shown = new Set((d.table?.widgets ?? []).map(w => w.of))
  const rollers = die && set.how === 'roll' && set.rollFirst !== false ? d.actions.flatMap(x => { const beside = shown.has(x.id) ? null : besideRoll(d, x, die); return beside ? [{ a: x, beside }] : [] }) : []
  set.rollAlso = rollers.flatMap(x => x.beside) as unknown as Settings[string]
  const r = addBlock(cur, 'verb.move', set)
  if ('error' in r) return r
  const added = r.def.actions.filter(x => !d.actions.some(y => y.id === x.id))
  const moveId = mainAction(added)?.id ?? ''
  const word = pieceName(t.piece)
  also.push(trackLine(r.def, set))
  if (added.length > 1) also.push('Roll: a button to press before moving', ...(a.endsTurn ? [`If no ${word} can move, the turn passes`] : []))
  if (set.which !== 'only') also.push(`They click the ${word} to move`)
  // What is true of pieces that are off the track depends on where this game starts them.
  const start = startSpace(d, t.piece, t.board)
  if (start === undefined) { if (!d.components.find(c => c.id === t.piece)?.zone.includes('@')) also.push(`A ${word} off the track starts just before space 1`) }
  else if (readTrack(set).land === 'send') also.push(`A ${word} sent back returns to space ${Number(start) + 1}`)
  for (const x of rollers) also.push(`${x.a.label || x.a.id}: ${x.beside.length > 0 ? 'its other steps move into Roll' : 'this move rolls, so that button goes'}`)
  let out = without(r.def, new Set(rollers.map(x => x.a.id)))
  if (!a.endsTurn) { const g = applyGoesOn(out, moveId, r.blockId, undefined, a); out = g.def; also.push(...g.also) }
  return { def: out, message: `Added ${trackLine(out, set)}.`, blockId: r.blockId ?? '', also, moveId }
}

/** The move (or, for a move already there, just what ends a go), with the answers, and each thing written beside it in words. */
export type Offered = { error: string } | { def: GameDefinition; message: string; blockId: string; also: string[]; moveId: string }
export function offered(o: Offer, a: OfferAnswer): (d: GameDefinition) => Offered {
  return d => {
    const also: string[] = []
    const said = (out: GameDefinition, message: string, moveId: string, blockId: string | undefined): Offered =>
      ({ def: out, message: also.length > 0 ? `${message} Also: ${also.join(' \u00B7 ')}.` : message, blockId: blockId ?? '', also, moveId })
    if (o.moveId) {
      const block = d.builder?.blocks?.find(b => b.owns.actions?.includes(o.moveId as string))
      const g = applyGoesOn(d, o.moveId, block?.id, o.to, a)
      also.push(...g.also)
      return said(g.def, `Changed ${d.actions.find(x => x.id === o.moveId)?.label || o.moveId}.`, o.moveId, block?.id)
    }
    const track = trackOffer(d, o)
    if (track) return trackMove(d, o, a, track)
    const cur = withHand(d, o)
    const played = isHand(cur, o.from) ? playMove(cur, o, a) : null
    if (played && 'error' in played) return played
    const plan: Plan | null = played ? { kind: 'verb.play', set: {}, to: undefined } : planFor(cur, o)
    if (!plan) return { error: 'No move starts there.' }
    let out: GameDefinition
    let message: string
    let blockId: string | undefined
    if (played) {
      out = played.def; message = played.message; blockId = played.blockId; also.push(...played.also)
    } else if ('set' in plan) {
      const take = takeInfo(d, o)
      const set: Settings = { ...plan.set, ...(take ? { which: a.which ?? take.which } : {}), ...('endsTurn' in plan.set ? { endsTurn: a.endsTurn } : {}), ...(a.name.trim() ? { name: a.name.trim() } : {}), ...(o.stage ? { stage: o.stage } : {}) }
      const r = addBlock(cur, plan.kind, set)
      if ('error' in r) return r
      out = r.def; message = r.message; blockId = r.blockId
      if (take?.refill && a.refill !== false) {
        out = addRefill(out, o.from)
        also.push(`When a card leaves ${zoneName(out, o.from)}: filled back to ${take.refill.n} from ${zoneName(out, take.refill.pile)}`)
      }
    } else {
      const label = a.name.trim() || `Move to ${zoneName(cur, plan.to)}`
      const target = isHand(cur, plan.to) ? `me.${plan.to}` : plan.to
      const r = C.addMoveWith(cur, { label, make: () => cmd('move', call('last', ref(o.from)), ref(target)), ...(a.endsTurn ? { trail: [passStep()] } : {}) }, o.stage)
      if (!r) return { error: 'No move starts there.' }
      const id = r.def.actions[r.def.actions.length - 1].id
      out = a.endsTurn ? r.def : { ...r.def, actions: r.def.actions.map(x => (x.id === id ? { ...x, require: [{ when: bin('>', call('count', ref(o.from)), 0), message: `${zoneName(cur, o.from)} is empty.` }] } : x)) }
      message = r.message
    }
    const moveId = out.actions.find(x => !d.actions.some(y => y.id === x.id))?.id ?? ''
    if (cur !== d && cur.zones.length > d.zones.length) {
      const hand = cur.zones[cur.zones.length - 1]
      if (a.seen !== 'owner') out = setSeen(out, hand.id, a.seen)
      also.push(`${hand.label || 'A hand'} for each player, seen by ${a.seen === 'public' ? 'everyone' : 'only them'}`)
    }
    // A move that keeps the turn may not take from an empty place: the Workshop writes that test, and says so.
    if (!a.endsTurn && plan.kind !== 'verb.play') also.push(`Only while ${zoneName(out, o.from)} is not empty`)
    if (!a.endsTurn) {
      const g = applyGoesOn(out, moveId, blockId, plan.kind === 'verb.draw' ? plan.to : undefined, a)
      out = g.def; also.push(...g.also)
    }
    const t = withTotals(out)
    out = t.def; also.push(...t.added)
    return said(out, message, moveId, blockId)
  }
}

/** The words Try it asks with after a move on the table, or null when nothing can be made for it or a move like it is there already. */
export function askFor(def: GameDefinition, o: Offer): string | null {
  const t = trackOffer(def, o)
  if (t) return (def.builder?.blocks ?? []).some(b => b.set.piece === t.piece && b.set.board === t.board) ? null : offerText(def, o)
  const plan = planFor(withHand(def, o), o)
  if (!plan || (def.builder?.blocks ?? []).some(b => b.set.from === o.from && (!o.to || b.set.to === o.to || b.set.onto === o.to))) return null
  if (o.to) return `Top ${pieceWord(def, o.from)} of ${zoneName(def, o.from)} \u2192 ${zoneName(def, o.to)}. Players can do this on their turn?`
  return offerText(def, o)
}

export function offerText(def: GameDefinition, o: Offer): string {
  const t = trackOffer(def, o)
  if (t) return `Let players move a ${pieceName(t.piece)} along ${(def.boards ?? []).find(b => b.id === t.board)?.label || t.board}?`
  if (o.pick) return `Let players move a ${pieceWord(def, o.from)}?`
  return isHand(def, o.from) ? `Let players play a ${pieceWord(def, o.from)} from ${zoneName(def, o.from)}?` : `Let players draw from ${zoneName(def, o.from)}?`
}

/** Make the offered move (one undo step). Says the move made and whether it is a plain button (one that needs no choice and can be played at once), or null when none was made. */
export function makeOffered(ws: Pick<WorkshopCtx, 'commit' | 'announce' | 'def'>, o: Offer, a: OfferAnswer = DEFAULT_ANSWER): { id: string; plain: boolean } | null {
  const r = offered(o, a)(ws.def)
  if ('error' in r) { ws.announce(r.error); return null }
  const made = r.def.actions.find(x => x.id === r.moveId)
  return made && commitBlock(ws, o.moveId ? 'What ends a go' : 'Add a move', offered(o, a)) ? { id: made.id, plain: (made.params ?? []).length === 0 && (made.require ?? []).length === 0 } : null
}
