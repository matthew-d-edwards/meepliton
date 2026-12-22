// Try it before there are rules: a piece dragged from one place to another is a designer-only move. It is a move like any other in the
// recorded list (so it replays with the same shuffle), written as a hidden action that exists only in the copy of the game sent to the
// preview. The saved game never holds it, and the table never lists it as something players can do.
import type { GameDefinition } from '../../../../engine/types'
import { PreviewResponse, previewable } from '../previewApi'
import { addBlock } from '../blocks/blockModel'
import { commitBlock } from '../blocks/commitBlock'
import type { WorkshopCtx } from '../ctx'
import { addCmd } from '../palette/items'
import { CanEntry, canDoOf } from '../sentence/objectMenu'
import { singular } from '../sentence/picks'
import { spaced } from '../sentence/words'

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
  const withFree: GameDefinition = added.length === 0 ? def : { ...def, actions: [...def.actions, ...added], phases: def.phases.map(p => (Array.isArray(p.actions) ? { ...p, actions: [...p.actions, ...ids] } : p)) }
  const sent = previewable(withFree)
  return { def: sent, hidden: ids }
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

/** "Top card of Draw pile → Hand" */
export function offerText(def: GameDefinition, o: Offer): string {
  const piece = def.components.find(c => c.zone === o.from)?.id
  const noun = piece ? singular(spaced(piece)).toLowerCase() : 'piece'
  return `Top ${noun} of ${zoneName(def, o.from)} \u2192 ${zoneName(def, o.to ?? '')}.`
}

/** The move players would make from this place (to that one): the same entry the "+ Move" list holds for it. */
function entryFor(def: GameDefinition, o: Offer): CanEntry | null {
  const entries = canDoOf(def, { kind: 'place', id: o.from }).filter(e => e.verb && e.verb.set.from === o.from)
  return entries.find(e => !o.to || e.verb?.set.to === o.to || e.verb?.set.onto === o.to) ?? null
}

/** Is there already a move that takes from this place (to that one)? */
export function hasMoveFrom(def: GameDefinition, o: Offer): boolean {
  return (def.builder?.blocks ?? []).some(b => b.set.from === o.from && (!o.to || b.set.to === o.to || b.set.onto === o.to))
}

/** Can a move be made for this offer (a game with no hand yet gets one)? */
export function canOffer(def: GameDefinition, o: Offer): boolean {
  return entryFor(def, o) !== null || (def.zones.every(z => z.scope !== 'player') && entryFor(addCmd('hand')(def)?.def ?? def, o) !== null)
}

/** Make the move through the same writer as "+ Move" (one undo step). A game with no hand yet gets one. */
export function makeOffered(ws: Pick<WorkshopCtx, 'commit' | 'announce' | 'def'>, o: Offer): boolean {
  return commitBlock(ws, 'Add a move', d => {
    let cur = d
    if (!entryFor(cur, o)) cur = addCmd('hand')(cur)?.def ?? cur
    const e = entryFor(cur, o)
    return e?.verb ? addBlock(cur, e.verb.kind, e.verb.set) : { error: 'No move starts there.' }
  })
}
