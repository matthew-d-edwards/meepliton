// Try it before there are rules: a piece dragged from one place to another is a designer-only move. It is a move like any other in the
// recorded list (so it replays with the same shuffle), written as a hidden action that exists only in the copy of the game sent to the
// preview. The saved game never holds it, and the table never lists it as something players can do.
import type { GameDefinition, Json } from '../../../../engine/types'
import { PreviewResponse, previewable } from '../previewApi'
import { ModelResult, addBlock, blocksOf, changeSettings } from '../blocks/blockModel'
import { commitBlock } from '../blocks/commitBlock'
import type { WorkshopCtx } from '../ctx'
import { addCmd } from '../palette/items'
import { CanEntry, canDoOf, eventsOf } from '../sentence/objectMenu'
import { singular } from '../sentence/picks'
import { spaced } from '../sentence/words'
import * as C from '../commands'
import { FINISHED, doneAdded, doneStep, ensureDone } from '../done'
import { withTotals } from '../makeModel'
import { bin, get, ref } from '../sentence/ast'
import { setSeen } from '../drawer/placeModel'
import { DEFAULT_LIMIT, readTotal, withLimit } from '../total'

const FREE = 'free__'
export const freeType = (from: string, to: string): string => `${FREE}${from}__${to}`
const parseFree = (type: string): { from: string; to: string } | null => {
  const m = type.startsWith(FREE) ? type.slice(FREE.length).split('__') : []
  return m.length === 2 ? { from: m[0], to: m[1] } : null
}

/** The game as the preview needs it (a stage with no moves gets one that does nothing; a hidden "free move" for each one made, allowed in every stage), and the hidden moves that must not show. */
export function forPreview(def: GameDefinition, moves: { action: { type: string } }[]): { def: GameDefinition; hidden: string[] } {
  const types = [...new Set(moves.map(m => m.action.type).filter(t => t.startsWith(FREE)))]
  const place = (id: string): string => (def.zones.find(z => z.id === id)?.scope === 'player' ? `me.${id}` : id)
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

/** What the person is asked after moving a piece (or pressing a pile) where no move allows it. */
export interface Offer { from: string; to?: string }

const zoneName = (def: GameDefinition, id: string): string => def.zones.find(z => z.id === id)?.label || spaced(id)

/** The move players would make from this place (to that one): the same entry the "+ Move" list holds for it. */
function entryFor(def: GameDefinition, o: Offer): CanEntry | null {
  const entries = canDoOf(def, { kind: 'place', id: o.from }).filter(e => e.verb && e.verb.set.from === o.from)
  return entries.find(e => !o.to || e.verb?.set.to === o.to || e.verb?.set.onto === o.to) ?? null
}

/** A game with no hand yet gets one, as the "+ Move" list does when "Draw or deal" is picked. */
const withHand = (def: GameDefinition, o: Offer): GameDefinition => (entryFor(def, o) || def.zones.some(z => z.scope === 'player') ? def : addCmd('hand')(def)?.def ?? def)

/** What the person says when the move is made: whether the turn passes after it, what the move is called, and the button that ends their go. */
export interface OfferAnswer {
  endsTurn: boolean; name: string; finish: string
  /** Who sees the hand this move makes when there is none: the same default as the Hand tile. */
  seen: 'public' | 'owner'
  /** A move that goes on also ends the go when the player's total goes over this (and may only be made while it is not); null leaves that out. */
  limit: number | null
}
export const DEFAULT_ANSWER: OfferAnswer = { endsTurn: true, name: '', finish: '', seen: 'owner', limit: null }

/** What the offer will also ask: whether it makes the player's hand, and the total (with a best-total limit) the cards will have. */
export interface OfferInfo { hand: boolean; total: { id: string; label: string; limit: number } | null }
export function offerInfo(def: GameDefinition, o: Offer): OfferInfo {
  const cur = withHand(def, o)
  const sim = withTotals(cur).def
  const v = sim.vars.find(x => x.scope === 'player' && readTotal(sim, x)?.limit !== undefined)
  return { hand: cur !== def, total: v ? { id: v.id, label: v.label || v.id, limit: readTotal(sim, v)?.limit ?? DEFAULT_LIMIT } : null }
}

/** The move, written by the same block writer as "+ Move" (a hand is added first when there is none), with the answers, and what it added said. */
const moveFor = (o: Offer, a: OfferAnswer = DEFAULT_ANSWER) => (d: GameDefinition): ModelResult => {
  const cur = withHand(d, o)
  const e = entryFor(cur, o)
  if (!e?.verb) return { error: 'No move starts there.' }
  const set: Record<string, Json> = { ...e.verb.set, ...('endsTurn' in e.verb.set ? { endsTurn: a.endsTurn } : {}), ...(a.name.trim() ? { name: a.name.trim() } : {}) }
  const r = addBlock(cur, e.verb.kind, set)
  if ('error' in r) return r
  const also: string[] = []
  let out = r.def
  if (cur !== d && cur.zones.length > d.zones.length) {
    const hand = cur.zones[cur.zones.length - 1]
    if (a.seen !== 'owner') out = setSeen(out, hand.id, a.seen)
    also.push(`${hand.label || 'a hand'} seen by ${a.seen === 'public' ? 'everyone' : 'only them'}`)
  }
  // A move that keeps the turn may not draw from an empty place: the Workshop writes that test, and says so.
  if (!a.endsTurn && e.verb.kind === 'verb.draw' && typeof set.from === 'string') also.push(`Only if ${zoneName(out, set.from)} is not empty`)
  if (!a.endsTurn) {
    const base = ensureDone(out)
    const b = C.addMoveWith(base, { label: a.finish.trim() || 'Finish', make: () => doneStep(ref('me')) })
    if (b) { also.push(`${a.finish.trim() || 'Finish'} button (finished for this round)`, ...doneAdded(out, base)); out = b.def }
  }
  const t = withTotals(out)
  out = t.def
  also.push(...t.added)
  // "...or their total goes over 21": the move is only allowed while it is not, and going over ends the go.
  const total = !a.endsTurn && a.limit !== null ? offerInfo(d, o).total : null
  if (total && a.limit !== null && r.blockId) {
    const tv = out.vars.find(v => v.scope === 'player' && v.id === total.id)
    if (tv) {
      if (a.limit !== total.limit) out = withLimit(out, tv.id, a.limit)
      const only = [{ when: bin('<', get(ref('me'), tv.id), a.limit + 1), message: 'You cannot do that now.' }]
      const c = changeSettings(out, r.blockId, { ...(blocksOf(out).find(b => b.id === r.blockId)?.set ?? set), only: only as unknown as Json })
      if (!('error' in c)) out = c.def
      const over = eventsOf(out, { kind: 'value', id: tv.id }).find(e => e.id === 'over')?.run(out)
      if (over) out = over.def
      also.push(`${a.name.trim() || 'It'} only while ${tv.label || tv.id} is under ${a.limit + 1}`, `When ${tv.label || tv.id} goes over ${a.limit}: ${FINISHED}`)
    }
  }
  return { ...r, def: out, message: also.length > 0 ? `${r.message} Also: ${also.join(' \u00B7 ')}.` : r.message }
}

/** The question for this offer, or null when nothing can be made for it or a move like it is there already. */
export function askFor(def: GameDefinition, o: Offer): string | null {
  const e = entryFor(withHand(def, o), o)
  if (!e || (def.builder?.blocks ?? []).some(b => b.set.from === o.from && (!o.to || b.set.to === o.to || b.set.onto === o.to))) return null
  if (!o.to) return `Let players ${e.label.charAt(0).toLowerCase()}${e.label.slice(1)}?`
  const piece = (def.components.find(c => c.zone === o.from) ?? (def.components.length === 1 ? def.components[0] : undefined))?.id
  return `Top ${piece ? singular(spaced(piece)).toLowerCase() : 'piece'} of ${zoneName(def, o.from)} \u2192 ${zoneName(def, o.to)}. Players can do this on their turn?`
}

/** Make the offered move (one undo step). Says the move made and whether it is a plain button (one that needs no choice and can be played at once), or null when none was made. */
export function makeOffered(ws: Pick<WorkshopCtx, 'commit' | 'announce' | 'def'>, o: Offer, a: OfferAnswer = DEFAULT_ANSWER): { id: string; plain: boolean } | null {
  const r = moveFor(o, a)(ws.def)
  if ('error' in r) { ws.announce(r.error); return null }
  const made = r.def.actions.find(x => !ws.def.actions.some(y => y.id === x.id))
  return made && commitBlock(ws, 'Add a move', moveFor(o, a)) ? { id: made.id, plain: (made.params ?? []).length === 0 } : null
}
