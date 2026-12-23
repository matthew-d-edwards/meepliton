// The one question about a move: what it is asked with, and what its answers write. Every door ends here: the offer is turned into a move
// block's settings (seedMove, then the answers) and the block is added, with what goes beside it (a row, a die, a refill, what ends a go).
import type { GameDefinition, Stmt } from '../../../../engine/types'
import { type Offer, openAfterAll } from '../ask'
import type { WorkshopCtx } from '../ctx'
import { setSeen } from '../drawer/placeModel'
import { refillFor } from '../drawer/startWith'
import { GoesOnInfo, applyGoesOn, goesOnInfo } from '../goesOn'
import { withTotals } from '../makeModel'
import { addCmd, addItem, buildItem } from '../palette/items'
import { isRef } from '../sentence/ast'
import { dieSets, rolledBy, type DieSet } from '../sentence/dice'
import { singular } from '../sentence/picks'
import { spaced } from '../sentence/words'
import { addBlock, blocksOf, mainAction, ownerOf, removeBlock, statusOf, winnerUnset } from './blockModel'
import { commitBlock } from './commitBlock'
import { namesIn } from './movesOf'
import type { Thing } from '../model'
import { type Fx, type Turn, fxLines, fxOfSettings } from './mech/effects'
import { KEEP } from './mech/keepRule'
import { propsOf } from './mech/kit'
import { PRESS, pressLines, rollAsk } from './mech/press'
import { MOVE, isPlayer, pieceName, readMove, seedMove, spotsOf, startSpace, trackLine, trackOf, whereWords } from './mech/move'
import type { Settings } from './types'

/** What the person said when the move is made. `set` is what they answered of the move's own settings (and the name of a new row). */
export interface OfferAnswer {
  turn: Turn; name: string; finish: string
  /** Who sees the hand this move makes when there is none: the same default as the Hand tile. */
  seen: 'public' | 'owner'
  /** A move that goes on also ends the go when the player's total goes over this; null leaves that out. */
  limit: number | null
  /** Whether the shared place a piece is taken from is topped up again. */
  refill?: boolean
  set?: Settings
}
export const DEFAULT_ANSWER: OfferAnswer = { turn: 'ends', name: '', finish: '', seen: 'owner', limit: null }

const zoneName = (def: GameDefinition, id: string): string => def.zones.find(z => z.id === id)?.label || spaced(id)
export const pieceWord = (def: GameDefinition, zone: string): string => {
  const piece = (def.components.find(c => c.zone === zone) ?? (def.components.length === 1 ? def.components[0] : undefined))?.id
  return piece ? singular(spaced(piece)).toLowerCase() : 'piece'
}

/** A game with no hand yet gets one when the move goes into one, or comes out of one that is not there. */
const withHand = (def: GameDefinition, o: Offer): GameDefinition =>
  (def.zones.some(z => z.scope === 'player') || (o.to && def.zones.some(z => z.id === o.from)) ? def : addCmd('hand')(def)?.def ?? def)

/** A move of this piece from here to there the game has already (a move's, or steps on a turn or a button): a second is not added beside it. */
export function movedAlready(d: GameDefinition, o: Offer, from: string, to: string, piece: string): { name: string; thing: Thing } | null {
  const track = !!trackOf(d, to)
  const made = blocksOf(d).find(b => b.kind === MOVE && b.set.to === to && (track ? b.set.piece === piece : b.set.from === from) && (b.set.stage ?? d.phases[0]?.id) === (o.stage ?? d.phases[0]?.id))
  const move = made && d.actions.find(a => made.owns.actions?.includes(a.id) && a.input !== undefined)
  if (move) return { name: move.label || move.id, thing: { kind: 'action', id: move.id } }
  if (!track) return null
  const moves = (script: unknown): boolean => ['move', to].every(n => namesIn(script).has(n))
  const stage = d.phases.find(p => p.rules?.some(r => r.on === 'entered' && moves(r.do)))
  if (stage) return { name: `the steps of ${stage.label || stage.id}`, thing: { kind: 'stage', id: stage.id } }
  const own = d.actions.find(a => !ownerOf(d, 'actions', a.id) && moves(a.effect))
  return own ? { name: own.label || own.id, thing: { kind: 'action', id: own.id } } : null
}

/** A piece moved along a track: asked from the piece or the track, or by trying to move a piece from where it waits or from a space. */
export function trackOffer(def: GameDefinition, o: Offer): { piece: string; board: string } | null {
  const at = (k: string | undefined): string | undefined => k?.split('@')[0]
  const board = (def.boards ?? []).find(b => trackOf(def, b.id) && (at(o.to) === b.id || at(o.from) === b.id)) ?? (o.to === undefined ? (def.boards ?? []).find(b => trackOf(def, b.id)) : undefined)
  const dice = dieSets(def).map(d => d.id)
  const piece = def.components.find(c => !dice.includes(c.id) && (o.piece ? c.id === o.piece : c.scope === 'player' && (c.zone === o.from || at(o.from) === board?.id)))
  return board && piece ? { piece: piece.id, board: board.id } : null
}

/** What the question will ask: whether it makes the player's hand, and what already ends a go. */
export function offerInfo(def: GameDefinition, o: Offer, set: Settings): GoesOnInfo & { hand: boolean } {
  if (!o.moveId && trackOffer(def, o)) return { ...goesOnInfo(def, undefined, undefined), hand: false }
  const cur = withHand(def, o)
  const m = readMove(cur, { ...seedMove(cur, o), ...set })
  return { ...goesOnInfo(cur, o.moveId, o.moveId ? o.to : isPlayer(cur, m.from) ? undefined : m.to), hand: cur !== def }
}

/**
 * For a button that only rolls this die: what else it does, for the move's own Roll to do. A button the Workshop made is its block, with its
 * rows (not passing the turn); one written by hand is its steps. Else null: the button stays.
 */
function besideRoll(def: GameDefinition, a: GameDefinition['actions'][number], die: DieSet): { block?: string; fx: Fx[]; steps: Stmt[] } | null {
  const made = ownerOf(def, 'actions', a.id)
  if (made?.kind === PRESS) return made.set.die === die.id && statusOf(def, made) === 'ok' ? { block: made.id, fx: fxOfSettings(made.set), steps: [] } : null
  if ((a.params ?? []).length > 0 || (a.require ?? []).length > 0) return null
  if (typeof a.effect === 'string') return new RegExp(`^last\\(${die.zone}\\)\\.face = random\\(1, \\d+\\);?$`).test(a.effect.trim()) ? { fx: [], steps: [] } : null
  const [s, ...more] = a.effect
  return s && rolledBy(def, s)?.id === die.id ? { fx: [], steps: more.filter(x => !(x.op === 'assign' && isRef(x.target, 'current'))) } : null
}
const without = (out: GameDefinition, ids: Set<string>): GameDefinition => ({ ...out, actions: out.actions.filter(a => !ids.has(a.id)), phases: out.phases.map(p => (Array.isArray(p.actions) ? { ...p, actions: p.actions.filter(x => !ids.has(x)) } : p)) })

/** The move (or, for a move already there, just what ends a go), with the answers, and each thing written beside it in words. */
export type Offered = { error: string } | { def: GameDefinition; message: string; blockId: string; also: string[]; moveId: string }
/** The die a roll is asked about: the question came from the place it lies in. */
export const dieAsked = (d: GameDefinition, o: Offer): DieSet | undefined => (o.to === undefined && !o.button ? dieSets(d).find(x => x.zone === o.from) : undefined)

/** A button or a roll: its block, and the button on the table it was asked from. `set.of` puts a move that is there already (or take back) on the button. */
function pressed(d: GameDefinition, o: Offer, set: Settings): Offered {
  const die = dieAsked(d, o)
  const of = String(set.of ?? '')
  const r = of ? { def: d, blockId: '' } : addBlock(d, PRESS, { ...set, ...(die ? { die: die.id } : {}), ...(o.stage ? { stage: o.stage } : {}) })
  if ('error' in r) return r
  const made = r.def.actions.find(x => !d.actions.some(y => y.id === x.id))
  const where = typeof o.button === 'object' ? o.button : null
  const item = where ? addItem(r.def, 'button', { ...where, of: of || made?.id }) : null
  if (item && !item.ok) return { error: item.message }
  return { def: item?.def ?? r.def, message: made ? `Added ${made.label}.` : 'Added a button.', blockId: r.blockId ?? '', also: of ? [] : pressLines(r.def, set.die || !die ? set : { ...set, die: die.id }), moveId: made?.id ?? of }
}

export function offered(o: Offer, a: OfferAnswer): (d: GameDefinition) => Offered {
  return d => {
    if (o.button || dieAsked(d, o)) return pressed(d, o, a.set ?? {})
    const also: string[] = []
    const said = (out: GameDefinition, message: string, moveId: string, blockId: string | undefined): Offered =>
      ({ def: out, message: also.length > 0 ? `${message} Also: ${also.join(' \u00B7 ')}.` : message, blockId: blockId ?? '', also, moveId })
    if (o.moveId) {
      const block = d.builder?.blocks?.find(b => b.owns.actions?.includes(o.moveId as string))
      const g = applyGoesOn(d, o.moveId, block?.id, o.to, a)
      also.push(...g.also)
      return said(g.def, `Changed ${d.actions.find(x => x.id === o.moveId)?.label || o.moveId}.`, o.moveId, block?.id)
    }
    const onto = trackOffer(d, o)
    const cur = onto ? d : withHand(d, o)
    const { spot, ends, ...answered } = a.set ?? {}
    const set: Settings = {
      ...seedMove(cur, onto ? { to: onto.board, piece: onto.piece } : { ...o, to: String(answered.to ?? o.to ?? '') }), ...answered,
      turn: a.turn, ...(a.name.trim() ? { name: a.name.trim() } : {}), ...(o.stage ? { stage: o.stage } : {}),
    }
    const { from, to, piece } = readMove(cur, set)
    const held = isPlayer(cur, from)
    let built = cur
    // A piece leaving a player's place may go to a shared row that is not there yet.
    if (!to) {
      const name = String(spot ?? '').trim() || 'Played'
      const r = buildItem(built, 'row', {}, { kind: 'place', a: { whose: 'shared', seen: 'public', label: name } })
      if (!r.ok) return { error: r.message }
      built = r.def
      set.to = built.zones.find(z => !cur.zones.some(x => x.id === z.id))?.id ?? ''
      also.push(`${name}: a new shared row everyone sees`)
    }
    // Moving by a roll needs a die, and a button that only rolls it becomes part of the move's own Roll.
    const track = trackOf(built, to)
    let rollers: ({ a: GameDefinition['actions'][number] } & NonNullable<ReturnType<typeof besideRoll>>)[] = []
    if (track && readMove(built, set).how === 'roll') {
      if (dieSets(built).length === 0) {
        const r = buildItem(built, 'dice', {})
        if (!r.ok) return { error: r.message }
        built = r.def
        also.push('Die: one six-sided die')
      }
      if (!set.die) set.die = dieSets(built)[0]?.id ?? ''
      const die = dieSets(built).find(x => x.id === set.die)
      const shown = new Set((d.table?.widgets ?? []).map(w => w.of))
      if (die && readMove(built, set).rollFirst) rollers = d.actions.flatMap(x => { const beside = shown.has(x.id) ? null : besideRoll(d, x, die); return beside ? [{ a: x, ...beside }] : [] })
      set.rollAlso = rollers.flatMap(x => x.steps) as unknown as Settings[string]
      if (rollers.some(x => x.fx.length > 0)) set.rollFx = [...readMove(built, set).rollFx, ...rollers.flatMap(x => x.fx)] as unknown as Settings[string]
      // The buttons go first, so the move's Roll takes their place (and a block's goes with its block).
      for (const x of rollers) {
        const gone = x.block ? removeBlock(built, x.block) : { def: without(built, new Set([x.a.id])) }
        if ('error' in gone) return gone
        built = gone.def
      }
    }
    const r = addBlock(built, MOVE, set)
    if ('error' in r) return r
    const added = r.def.actions.filter(x => !built.actions.some(y => y.id === x.id))
    const made = mainAction(added)
    const moveId = made?.id ?? ''
    const m = readMove(r.def, set)
    let out = r.def
    if (track) {
      const word = pieceName(piece)
      also.push(trackLine(r.def, set))
      if (added.length > 1) also.push('Roll: a button to press before moving', ...(a.turn === 'on' ? [] : [`If no ${word} can move, the turn passes`]))
      if (m.which === 'choose') also.push(`They click the ${word} to move`)
      // What is true of pieces that are off the track depends on where this game starts them.
      const start = startSpace(d, piece, to)
      if (start === undefined) { if (!from.includes('@')) also.push(`A ${word} off the track starts just before space 1`) }
      else if (m.land === 'send') also.push(`A ${word} sent back returns to space ${Number(start) + 1}`)
      also.push(...fxLines(out, [...m.rollFx.filter(f => f.shows !== undefined), ...m.fx]))
      if (ends) {
        const e = addBlock(out, 'end.all', { piece, place: to, one: true, all: true })
        if ('error' in e) return e
        out = e.def
        also.push(`The game ends when a ${word} reaches the last space`)
      }
      for (const x of rollers) also.push(`${x.a.label || x.a.id}: ${x.steps.length + x.fx.length > 0 ? 'its other steps move into Roll' : 'this move rolls, so that button goes'}`)
    } else {
      const refill = held ? null : refillFor(d, from)
      if (refill && a.refill !== false) {
        const kept = addBlock(out, KEEP, { from: refill.pile, to: from, prop: '', n: refill.n, when: 'leaves' })
        if ('error' in kept) return kept
        out = kept.def
        also.push(`When a card leaves ${zoneName(out, from)}: filled back to ${refill.n} from ${zoneName(out, refill.pile)}`)
      }
      const spots = spotsOf(out, set)
      if (spots) also.push(`On ${whereWords(m.where, m.one)} of ${spots.label || spots.id}`)
      also.push(...fxLines(out, m.fx))
      if (m.match.length > 0) also.push(`Only if it matches the ${m.match.join(' or ')} of the ${m.at} card in ${zoneName(out, m.to)}${m.ifCan ? ', when they can' : ''}`)
    }
    if (cur !== d && cur.zones.length > d.zones.length) {
      const hand = cur.zones[cur.zones.length - 1]
      if (a.seen !== 'owner') out = setSeen(out, hand.id, a.seen)
      also.push(`${hand.label || 'A hand'} for each player, seen by ${a.seen === 'public' ? 'everyone' : 'only them'}`)
    }
    if (a.turn === 'on') {
      // A take that keeps the turn may not be from an empty place: the Workshop writes that test, and says so.
      const taking = !track && !held
      if (taking) also.push(`Only while ${zoneName(out, from)} is not empty`)
      const g = applyGoesOn(out, moveId, r.blockId, taking && isPlayer(out, m.to) ? m.to : undefined, a)
      out = g.def; also.push(...g.also)
    }
    const t = withTotals(out)
    out = t.def; also.push(...t.added)
    return said(out, `Added ${track ? trackLine(out, set) : made?.label || 'a move'}.`, moveId, r.blockId)
  }
}

/** The words Try it asks with after a move on the table, or null when nothing can be made for it or a move like it is there already. */
export function askFor(def: GameDefinition, o: Offer): string | null {
  const die = dieAsked(def, o)
  if (die) return (def.builder?.blocks ?? []).some(x => x.set.die === die.id) ? null : rollAsk(die)
  const t = trackOffer(def, o)
  const has = (def.builder?.blocks ?? []).some(x => (t ? x.set.piece === t.piece && x.set.to === t.board : x.set.from === o.from && (!o.to || x.set.to === o.to || (Array.isArray(x.set.also) && x.set.also.includes(o.to)))))
  if (has) return null
  if (!t && o.to && !isPlayer(withHand(def, o), o.from)) {
    const z = def.zones.find(x => x.id === o.from)
    // Pieces lying face up side by side are chosen, not taken from the top.
    return `${z?.visibility === 'public' && z.layout !== 'pile' ? 'A' : 'Top'} ${pieceWord(def, o.from)} of ${zoneName(def, o.from)} \u2192 ${zoneName(def, o.to)}. Players can do this on their turn?`
  }
  return offerText(def, o)
}

export function offerText(def: GameDefinition, o: Offer): string {
  const t = trackOffer(def, o)
  if (t) return `Let players move a ${pieceName(t.piece)} along ${(def.boards ?? []).find(b => b.id === t.board)?.label || t.board}?`
  if (o.pick) return `Let players move a ${pieceWord(def, o.from)}?`
  const board = (def.boards ?? []).find(b => b.id === o.to)
  if (board) return `Let players put a ${pieceWord(def, o.from)} from ${isPlayer(def, o.from) ? 'their ' : ''}${zoneName(def, o.from)} on ${board.label || spaced(board.id)}?`
  if (!isPlayer(def, o.from)) return `Let players draw from ${zoneName(def, o.from)}?`
  // Pieces with nothing written on them are moved, not played.
  const word = pieceWord(def, o.from)
  return propsOf(def.components.find(c => c.id === seedMove(def, { from: o.from }).piece)).length > 0 ? `Let players play a ${word} from ${zoneName(def, o.from)}?` : `Let players move a ${word} from their ${zoneName(def, o.from)}${o.to ? ` to ${zoneName(def, o.to)}` : ''}?`
}

/** Make the offered move (one undo step). Says the move made and whether it is a plain button (one that needs no choice and can be played at once), or null when none was made. */
export function makeOffered(ws: Pick<WorkshopCtx, 'commit' | 'announce' | 'def'>, o: Offer, a: OfferAnswer = DEFAULT_ANSWER): { id: string; plain: boolean } | null {
  const r = offered(o, a)(ws.def)
  if ('error' in r) { ws.announce(r.error); return null }
  const made = r.def.actions.find(x => x.id === r.moveId)
  if (!made || !commitBlock(ws, o.moveId ? 'What ends a turn' : 'Add a move', offered(o, a))) return null
  if (a.set?.ends && winnerUnset(r.def)) openAfterAll('wins')
  return { id: made.id, plain: (made.params ?? []).length === 0 && (made.require ?? []).length === 0 }
}
