// Try it before there are rules: a piece dragged from one place to another is a designer-only move. It is a move like any other in the
// recorded list (so it replays with the same shuffle), written as a hidden action that exists only in the copy of the game sent to the
// preview. The saved game never holds it, and the table never lists it as something players can do.
import type { GameDefinition } from '../../../../engine/types'
import { PreviewResponse, previewable } from '../previewApi'
import { addBlock } from '../blocks/blockModel'
import { commitBlock } from '../blocks/commitBlock'
import * as C from '../commands'
import type { WorkshopCtx } from '../ctx'
import { GoesOnInfo, applyGoesOn, goesOnInfo } from '../goesOn'
import { withTotals } from '../makeModel'
import type { Offer } from '../offerOpen'
import { addCmd } from '../palette/items'
import { assign, call, cmd, ref, bin } from '../sentence/ast'
import { seedVerb } from '../blocks/verbSeed'
import { singular } from '../sentence/picks'
import { spaced } from '../sentence/words'
import { setSeen } from '../drawer/placeModel'
import type { Settings } from '../blocks/types'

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

/** What the person says when the move is made: whether the turn passes after it, what the move is called, and what ends a go that carries on. */
export interface OfferAnswer {
  endsTurn: boolean; name: string; finish: string
  /** Who sees the hand this move makes when there is none: the same default as the Hand tile. */
  seen: 'public' | 'owner'
  /** A move that goes on also ends the go when the player's total goes over this; null leaves that out. */
  limit: number | null
}
export const DEFAULT_ANSWER: OfferAnswer = { endsTurn: true, name: '', finish: '', seen: 'owner', limit: null }

/** What the question will ask: whether it makes the player's hand, and what already ends a go. */
export function offerInfo(def: GameDefinition, o: Offer): GoesOnInfo & { hand: boolean } {
  const cur = withHand(def, o)
  const plan = planFor(cur, o)
  return { ...goesOnInfo(cur, o.moveId, o.moveId ? o.to : plan?.kind === 'verb.draw' ? plan.to : undefined), hand: cur !== def }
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
    const cur = withHand(d, o)
    const plan = planFor(cur, o)
    if (!plan) return { error: 'No move starts there.' }
    let out: GameDefinition
    let message: string
    let blockId: string | undefined
    if ('set' in plan) {
      const set: Settings = { ...plan.set, ...('endsTurn' in plan.set ? { endsTurn: a.endsTurn } : {}), ...(a.name.trim() ? { name: a.name.trim() } : {}), ...(o.stage ? { stage: o.stage } : {}) }
      const r = addBlock(cur, plan.kind, set)
      if ('error' in r) return r
      out = r.def; message = r.message; blockId = r.blockId
    } else {
      const label = a.name.trim() || `Move to ${zoneName(cur, plan.to)}`
      const target = isHand(cur, plan.to) ? `me.${plan.to}` : plan.to
      const r = C.addMoveWith(cur, { label, make: () => cmd('move', call('last', ref(o.from)), ref(target)), ...(a.endsTurn ? { trail: [assign(ref('current'), call('next', ref('me')))] } : {}) }, o.stage)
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
  const plan = planFor(withHand(def, o), o)
  if (!plan || (def.builder?.blocks ?? []).some(b => b.set.from === o.from && (!o.to || b.set.to === o.to || b.set.onto === o.to))) return null
  if (o.to) return `Top ${pieceWord(def, o.from)} of ${zoneName(def, o.from)} \u2192 ${zoneName(def, o.to)}. Players can do this on their turn?`
  return offerText(def, o)
}

export function offerText(def: GameDefinition, o: Offer): string {
  if (o.pick) return `Let players move a ${pieceWord(def, o.from)}?`
  return isHand(def, o.from) ? `Let players play a ${pieceWord(def, o.from)} from ${zoneName(def, o.from)}?` : `Let players draw from ${zoneName(def, o.from)}?`
}

/** Make the offered move (one undo step). Says the move made and whether it is a plain button (one that needs no choice and can be played at once), or null when none was made. */
export function makeOffered(ws: Pick<WorkshopCtx, 'commit' | 'announce' | 'def'>, o: Offer, a: OfferAnswer = DEFAULT_ANSWER): { id: string; plain: boolean } | null {
  const r = offered(o, a)(ws.def)
  if ('error' in r) { ws.announce(r.error); return null }
  const made = r.def.actions.find(x => x.id === r.moveId)
  return made && commitBlock(ws, o.moveId ? 'What ends a go' : 'Add a move', offered(o, a)) ? { id: made.id, plain: (made.params ?? []).length === 0 } : null
}
