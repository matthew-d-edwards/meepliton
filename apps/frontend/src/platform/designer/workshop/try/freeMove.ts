// Try it before there are rules: a piece dragged from one place to another is a designer-only move. It is a move like any other in the
// recorded list (so it replays with the same shuffle), written as a hidden action that exists only in the copy of the game sent to the
// preview. The saved game never holds it, and the table never lists it as something players can do.
import type { GameDefinition } from '../../../../engine/types'
import { PreviewResponse, previewable } from '../previewApi'

const FREE = 'free__'
// A board's space has characters a move's name may not have, written as their codes.
const code = (id: string): string => id.replace(/[^A-Za-z0-9_]/g, c => `Z${c.charCodeAt(0)}Z`)
const uncode = (id: string): string => id.replace(/Z(\d+)Z/g, (_, n: string) => String.fromCharCode(Number(n)))
export const freeType = (from: string, to: string): string => `${FREE}${code(from)}__${code(to)}`
const parseFree = (type: string): { from: string; to: string } | null => {
  const m = type.startsWith(FREE) ? type.slice(FREE.length).split('__').map(uncode) : []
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
  const views = Object.fromEntries(Object.entries(r.views).map(([k, v]) => [k, { ...v, legalActions: v.legalActions.filter(a => !hidden.includes(a.type)), refusedActions: v.refusedActions?.filter(a => !hidden.includes(a.type)) }]))
  return { ...r, views, explain: r.explain?.filter(e => !hidden.includes(e.action)), trace: r.trace?.filter(t => !hidden.includes(t.ruleId ?? '')) }
}
