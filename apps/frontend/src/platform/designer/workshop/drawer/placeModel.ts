// What the place and piece drawers read and write for the switches that used to be menu items: limit, shuffle at start, hidden from others.
// Each "on" is the very command the old menu item ran, so the saved game is identical; each "off" takes out exactly what that command added.
import type { GameDefinition, RuleDef, Script, ZoneVisibility } from '../../../../engine/types'
import * as C from '../commands'
import * as G from '../grid/gridModel'
import { withZoneWho } from '../../../../engine/values'
import { countsAfterWhose, seenAfterWhose } from './WhoSees'

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// ── How many fit ─────────────────────────────────────────────────────────────

export interface Limit { ruleId: string; max: number }

/** The "holds at most N" check rule of a place, or null. */
export function limitOf(def: GameDefinition, placeId: string): Limit | null {
  const re = new RegExp(`^\\s*count\\(${escape(placeId)}\\)\\s*>=\\s*(\\d+)\\s*(?:and contains\\(\\[.*\\], action\\)\\s*)?$`)
  for (const r of def.rules ?? []) {
    if (r.on !== 'check' || typeof r.if !== 'string') continue
    const m = re.exec(r.if)
    if (m) return { ruleId: r.id, max: Number(m[1]) }
  }
  return null
}

export function setLimit(def: GameDefinition, placeId: string, max: number | null): GameDefinition {
  const had = limitOf(def, placeId)
  if (max === null) return had ? { ...def, rules: (def.rules ?? []).filter(r => r.id !== had.ruleId) } : def
  if (!had) return C.limitPlace(def, placeId, Math.max(1, max)).def
  const n = Math.max(1, Math.min(999, Math.round(max)))
  return { ...def, rules: (def.rules ?? []).map((r: RuleDef) => (r.id === had.ruleId ? { ...r, if: String(r.if).replace(/>=\s*\d+/, `>= ${n}`) } : r)) }
}

/** Whether a move puts something into a place: the place (or a player's) is where one of its `move` steps lands. */
function addsTo(effect: Script | undefined, place: string): boolean {
  if (typeof effect === 'string') return new RegExp(`\\bmove\\([^;\\n]*,\\s*(?:\\w+\\.)?${escape(place)}\\s*\\)\\s*;`).test(effect)
  const walk = (x: unknown): boolean => {
    if (!x || typeof x !== 'object') return false
    const o = x as { fn?: string; args?: unknown[] }
    return (o.fn === 'move' && JSON.stringify(o.args?.[1] ?? null).includes(`"${place}"`)) || Object.values(x).some(walk)
  }
  return walk(effect)
}

/** A limit refuses only the moves that add to its place (never, say, the move that takes from it). Kept true after every change. */
export function scopeLimits(def: GameDefinition): GameDefinition {
  let changed = false
  const rules = (def.rules ?? []).map(r => {
    const z = def.zones.find(x => r.id === `${x.id}Limit`)
    const max = z && limitOf({ ...def, rules: [r] }, z.id)?.max
    if (!z || max === undefined) return r
    const ids = def.actions.filter(a => addsTo(a.effect, z.id)).map(a => JSON.stringify(a.id))
    const next: RuleDef = { ...r, if: `count(${z.id}) >= ${max} and contains([${ids.join(', ')}], action)`, deny: `${z.label || z.id} is full.` }
    delete next.action
    if (next.if === r.if && next.deny === r.deny && !r.action) return r
    changed = true
    return next
  })
  return changed ? { ...def, rules } : def
}

// ── Shuffle when the game starts ─────────────────────────────────────────────

export const isShuffleStmt = (s: unknown, id: string): boolean => {
  const o = s as { op?: string; fn?: string; args?: { op?: string; name?: string }[] }
  return o.op === 'do' && o.fn === 'shuffle' && o.args?.length === 1 && o.args[0].op === 'ref' && o.args[0].name === id
}

export function shuffleAtStart(def: GameDefinition, placeId: string): boolean {
  const s = def.setup
  if (s === undefined) return false
  if (typeof s === 'string') return s.split('\n').some(l => l.trim() === `shuffle(${placeId});`)
  return s.some(x => isShuffleStmt(x, placeId))
}

export function setShuffle(def: GameDefinition, placeId: string, on: boolean): GameDefinition {
  if (on) return shuffleAtStart(def, placeId) ? def : C.shuffleAtStart(def, placeId).def
  const s = def.setup
  if (s === undefined) return def
  let next: Script
  if (typeof s === 'string') next = s.split('\n').filter(l => l.trim() !== `shuffle(${placeId});`).join('\n')
  else next = s.filter(x => !isShuffleStmt(x, placeId))
  return { ...def, setup: next }
}

// ── Piece: hidden from other players once it moves ───────────────────────────

/** The rule "Hide it from other players" added for a piece type, or null. */
export function hiddenRuleOf(def: GameDefinition, pieceId: string): RuleDef | null {
  return (def.rules ?? []).find(r => r.on === 'moved' && r.if === `piece.kind == "${pieceId}" and to != null` && typeof r.do === 'string' && r.do.startsWith('reveal(piece, "nobody");')) ?? null
}

export function setPieceHidden(def: GameDefinition, pieceId: string, on: boolean): GameDefinition {
  const had = hiddenRuleOf(def, pieceId)
  if (on) return had ? def : C.hidePiece(def, pieceId).def
  return had ? { ...def, rules: (def.rules ?? []).filter(r => r.id !== had.id) } : def
}

// ── Seen by ──────────────────────────────────────────────────────────────────

export type Seen = ZoneVisibility

/** Show only the top piece also lays the place out as a pile, exactly as the old menu item did. */
export function setSeen(def: GameDefinition, placeId: string, seen: Seen): GameDefinition {
  const patch = seen === 'top' ? { visibility: 'top' as const, layout: 'pile' as const } : { visibility: seen }
  return C.setPlace(def, placeId, patch, '')?.def ?? def
}

// ── Where a place shows on the table ─────────────────────────────────────────

/**
 * A place or value each player has is drawn inside each player's own panel, so it has no box of its own on the table; a shared one has one.
 * When it changes hands, its box goes (or comes) with it, so a player's supply or score is never left in a box apart from their panel.
 */
export function tableAfterWho(def: GameDefinition, zoneId: string, scope: 'shared' | 'player', type: 'zone' | 'value' = 'zone'): GameDefinition {
  const widgets = def.table?.widgets
  if (!Array.isArray(widgets)) return def
  const boxes = widgets.filter(w => w.type === type && w.of === zoneId)
  if (scope === 'player') {
    let out = def
    for (const w of boxes) { const r = G.deleteWidget(out, w.id); if (r.ok) out = r.def }
    return G.growPanels(out)
  }
  if (boxes.length > 0) return def
  const r = G.addWidget(def, { type, of: zoneId })
  return r.ok ? r.def : def
}

/** A place changes hands: who sees it and its counts follow ("owner" has no meaning when shared), and its box on the table comes or goes with it. */
export function setWhose(def: GameDefinition, zoneId: string, scope: 'shared' | 'player'): GameDefinition {
  return tableAfterWho({ ...def, zones: def.zones.map(x => (x.id === zoneId ? withZoneWho({ ...x, scope, visibility: seenAfterWhose(scope, x.visibility), counts: countsAfterWhose(scope, x.counts ?? 'public') }) : x)) }, zoneId, scope)
}
