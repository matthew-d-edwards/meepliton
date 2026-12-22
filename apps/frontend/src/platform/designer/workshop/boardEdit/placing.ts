// Setup by placing, without any screen: which pieces start where, and every edit as a plain function (plan 2.2).
// Pieces put on spaces live in `place` blocks (blocks/mech/place.ts): one block per piece type, owner and board, owning one
// tagged setup statement. A piece put "into a place" is the piece type's start place (`components[i].zone`). Nothing here talks to the server.
import type { ComponentSet, GameDefinition, Stmt, ZoneDef } from '../../../../engine/types'
import { uniqueId } from '../../fields'
import { addBlock, blockById, blocksOf, changeSettings, removeBlock, statusOf, type ModelResult } from '../blocks/blockModel'
import { PlaceSet, readPlace, seatOf, seatOwner } from '../blocks/mech/place'
import * as C from '../commands'
import { hasComment, parseText } from '../sentence/ast'
import { parseScriptKeepingComments } from '../sentence/comments'
import { dieSets } from '../sentence/dice'
import { namesIn } from '../blocks/movesOf'
import { resolveSpaces } from './tools'

export { seatOwner }
export type Edit = { def: GameDefinition; message: string } | { error: string }

export interface Placement extends PlaceSet { blockId: string; /** False when the block was changed by hand: it is shown but left alone. */ editable: boolean }

export const placementsOf = (def: GameDefinition): Placement[] =>
  blocksOf(def).filter(b => b.kind === 'place').map(b => ({ ...readPlace(b.set), blockId: b.id, editable: statusOf(def, b) === 'ok' }))

// ── How many pieces a type has ───────────────────────────────────────────────

/** Pieces one set makes (for one player when it is a per-player set). */
export function pieceTotal(s: ComponentSet): number {
  const lengths = Object.values(s.product ?? {}).map(v => v.length)
  const combos = lengths.reduce((a, b) => a * b, 1)
  const items = (s.items ?? []).reduce((n, it) => n + Math.max(0, it.count ?? s.count ?? 1), 0)
  if (items > 0 && lengths.length === 0) return items
  return combos * Math.max(0, typeof s.count === 'number' ? s.count : 1) + items
}

/** True when the count is worked out from something else, so the tool cannot say how many there are. */
export const countIsComputed = (s: ComponentSet): boolean => s.count !== undefined && typeof s.count !== 'number'

/** How many of a piece type are put on spaces for one seat (null seat: the shared set). `each` counts for every seat. */
export function usedBy(def: GameDefinition, piece: string, seat: number | null, skip?: string): number {
  let n = 0
  for (const p of placementsOf(def)) {
    if (p.piece !== piece || p.blockId === skip) continue
    const s = seatOf(p.owner)
    if (p.owner === 'each' || p.owner === 'none' || (seat !== null && s === seat)) n += p.at.length
  }
  return n
}

/** The most one seat uses, for the "x of y" count. */
export function mostUsed(def: GameDefinition, piece: string, seats: number): number {
  const comp = def.components.find(c => c.id === piece)
  if (!comp) return 0
  if (comp.scope !== 'player') return usedBy(def, piece, null)
  let best = 0
  for (let k = 1; k <= seats; k++) best = Math.max(best, usedBy(def, piece, k))
  return best
}

// ── Tokens on spaces ─────────────────────────────────────────────────────────

export interface Token { piece: string; owner: string; blockId: string }

export function tokensOn(def: GameDefinition, boardId: string): Map<string, Token[]> {
  const out = new Map<string, Token[]>()
  for (const p of placementsOf(def)) {
    if (p.board !== boardId) continue
    for (const id of p.at) out.set(id, [...(out.get(id) ?? []), { piece: p.piece, owner: p.owner, blockId: p.blockId }])
  }
  return out
}

/** Start steps the table did not write: they run too, and stay editable in Rules. */
export function hasOtherSetup(def: GameDefinition): boolean {
  if (typeof def.setup === 'string') return def.setup.trim() !== ''
  return (def.setup ?? []).some(s => !(typeof s.id === 'string' && s.id.startsWith('bld:')))
}

// ── Text setup is read into steps once, when the first piece is placed ───────

/** The steps of a text setup (comments kept as notes), or null when they cannot be read faithfully. Blank text is no steps. */
export async function setupSteps(text: string): Promise<Stmt[] | null> {
  if (text.trim() === '') return []
  if (hasComment(text)) return parseScriptKeepingComments(text)
  const r = await parseText(text, 'script')
  return r.node !== null && Array.isArray(r.node) ? r.node : null
}

/** `def` with its setup as steps: `steps` are what the text was read into (they must be for this very text). */
function withSteps(def: GameDefinition, steps: Stmt[] | null): GameDefinition | null {
  if (typeof def.setup !== 'string') return def
  if (def.setup.trim() === '') return { ...def, setup: [] }
  return steps ? { ...def, setup: steps } : null
}

/** No steps left: the setup goes back to being blank text, as a new game has it. */
const tidy = (def: GameDefinition): GameDefinition => (Array.isArray(def.setup) && def.setup.length === 0 ? { ...def, setup: '' } : def)

// ── Start places ─────────────────────────────────────────────────────────────

const takenNames = (d: GameDefinition): string[] => [...d.zones.map(z => z.id), ...d.vars.map(v => v.id), ...(d.functions ?? []).map(f => f.id), ...(d.boards ?? []).map(b => b.id)]

/** Does another piece type start in the same place? Pieces are taken from the top of that place, so a shared one would mix them. */
export const sharesStart = (def: GameDefinition, piece: string): boolean => {
  const me = def.components.find(c => c.id === piece)
  return !!me && def.components.some(c => c.id !== piece && c.zone === me.zone)
}

/** Put the piece type in a place of its own (the same kind of place as before; one for each player when the piece is), so placing takes the right pieces. */
function ownSupply(def: GameDefinition, piece: string): GameDefinition {
  const me = def.components.find(c => c.id === piece)
  if (!me) return def
  const old = def.zones.find(z => z.id === me.zone)
  const id = uniqueId(`${piece}Supply`, takenNames(def))
  const zone: ZoneDef = { id, label: `${piece} supply`, scope: me.scope === 'player' ? 'player' : old?.scope ?? 'shared', visibility: 'public', layout: 'pile' }
  return { ...def, zones: [...def.zones, zone], components: def.components.map(c => (c.id === piece ? { ...c, zone: id } : c)) }
}

/** After a start place changes, make the statements again so they take pieces from the right place. */
export function reconcilePlacing(def: GameDefinition): GameDefinition {
  let cur = def
  for (const b of blocksOf(def)) {
    if (b.kind !== 'place') continue
    const now = blockById(cur, b.id)
    if (!now || statusOf(cur, now) !== 'ok') continue
    const r: ModelResult = changeSettings(cur, b.id, now.set)
    if (!('error' in r)) cur = r.def
  }
  return cur
}

/**
 * After a piece's start place or "per player" changes: the spaces it was given follow it. Each owner is made to fit (a shared piece's spaces
 * are nobody's, a per-player piece's are each player's) and the statements are made again, so none still takes from the place it left.
 */
export function settlePlacing(def: GameDefinition, piece: string): GameDefinition {
  let cur = def
  const comp = def.components.find(c => c.id === piece)
  for (const p of placementsOf(def)) {
    if (p.piece !== piece || !p.editable || !comp) continue
    const fits = comp.scope === 'player' ? p.owner !== 'none' : p.owner === 'none'
    if (fits) continue
    const owner = comp.scope === 'player' ? 'each' : 'none'
    const twin = placementsOf(cur).find(q => q.blockId !== p.blockId && q.piece === piece && q.board === p.board && q.owner === owner)
    const r: ModelResult = twin ? removeBlock(cur, p.blockId) : changeSettings(cur, p.blockId, { piece, owner, board: p.board, at: p.at })
    if (!('error' in r)) cur = r.def
  }
  return reconcilePlacing(cur)
}

/** "Start in this place": the piece type begins the game in a place. Spaces already given to it follow it. */
export function startIn(def: GameDefinition, piece: string, placeId: string): Edit {
  const r = C.startHere(def, piece, placeId)
  if (!r) return { error: 'That cannot be a start place.' }
  return { def: settlePlacing(r.def, piece), message: r.message }
}

// ── Placing ──────────────────────────────────────────────────────────────────

export interface PlaceArgs { piece: string; owner: string; board: string; ids: string[]; steps?: Stmt[] | null }

/** Put a piece type on these spaces. A space holds one of a piece type at a time, so it replaces the other owner's. */
export function placeOn(def: GameDefinition, a: PlaceArgs): Edit {
  const comp = def.components.find(c => c.id === a.piece)
  if (!comp) return { error: 'That piece is not here any more.' }
  const target = (def.boards ?? []).find(b => b.id === a.board)
  if (!target) return { error: 'That board is not here any more.' }
  if (target.scope === 'player' && comp.scope !== 'player') return { error: 'Use a piece each player has.' }
  const read = withSteps(def, a.steps ?? null)
  if (!read) return { error: 'The start steps are written in a way the table cannot add to. They stay as they are; change them in Rules.' }
  let cur: GameDefinition = read
  if (sharesStart(cur, a.piece)) cur = reconcilePlacing(ownSupply(cur, a.piece))

  const seat = seatOf(a.owner)
  const mine = placementsOf(cur).find(p => p.piece === a.piece && p.owner === a.owner && p.board === a.board)
  if (mine && !mine.editable) return { error: 'This part of the start was changed by hand in Rules, so the table leaves it alone.' }
  // The other owner's pieces of this type give way on these spaces.
  for (const p of placementsOf(cur)) {
    if (p.piece !== a.piece || p.owner === a.owner || p.board !== a.board || !p.editable || target.scope === 'player') continue
    if (!p.at.some(id => a.ids.includes(id))) continue
    const left = p.at.filter(id => !a.ids.includes(id))
    const r: ModelResult = left.length === 0 ? removeBlock(cur, p.blockId) : changeSettings(cur, p.blockId, { piece: p.piece, owner: p.owner, board: p.board, at: left })
    if ('error' in r) return r
    cur = r.def
  }
  const have = mine?.at ?? []
  const fresh = a.ids.filter(id => !have.includes(id))
  const room = countIsComputed(comp) ? Infinity : Math.max(0, pieceTotal(comp) - usedBy(cur, a.piece, seat, mine?.blockId))
  const at = [...have, ...fresh].slice(0, Math.max(have.length, room))
  const added = at.length - have.length
  if (fresh.length > 0 && added === 0) return { error: `All ${pieceTotal(comp)} ${a.piece} are already on the table.` }
  if (fresh.length === 0 && have.length > 0) return { def, message: 'Already there.' }
  const set = { piece: a.piece, owner: a.owner, board: a.board, at }
  const r: ModelResult = mine ? changeSettings(cur, mine.blockId, set) : addBlock(cur, 'place', set)
  if ('error' in r) return r
  const short = fresh.length - added
  return {
    def: tidy(r.def),
    message: `Put ${added} ${a.piece} on the board${short > 0 ? `; only ${pieceTotal(comp)} exist, so ${short} could not be placed` : ''}.`,
  }
}

/** Take whatever the table put on these spaces away (optionally only one piece type). */
export function takeOff(def: GameDefinition, board: string, ids: string[], piece?: string): Edit {
  let cur = def
  let n = 0
  for (const p of placementsOf(def)) {
    if (p.board !== board || !p.editable || (piece !== undefined && p.piece !== piece)) continue
    const left = p.at.filter(id => !ids.includes(id))
    if (left.length === p.at.length) continue
    n += p.at.length - left.length
    const r: ModelResult = left.length === 0 ? removeBlock(cur, p.blockId) : changeSettings(cur, p.blockId, { piece: p.piece, owner: p.owner, board: p.board, at: left })
    if ('error' in r) return r
    cur = r.def
  }
  if (n === 0) return { def, message: 'Nothing to take off.' }
  return { def: tidy(cur), message: `Took ${n} ${n === 1 ? 'piece' : 'pieces'} off the board.` }
}

/** Does the text setup need reading into steps before this piece can be placed? */
export const needsSteps = (def: GameDefinition): boolean => typeof def.setup === 'string' && def.setup.trim() !== ''

// ── Drops from the Things list ───────────────────────────────────────────────

/** The owner a piece gets when none is chosen: the first seat for a per-player piece, nobody for a shared one. */
export const defaultOwner = (def: GameDefinition, piece: string): string => (def.components.find(c => c.id === piece)?.scope === 'player' ? seatOwner(1) : 'none')

/** "Start in this place" as a command (the Things list drops use it). */
export function startInCmd(def: GameDefinition, piece: string, placeId: string): C.CmdResult | null {
  const r = startIn(def, piece, placeId)
  return 'error' in r ? null : { def: r.def, message: r.message, select: { kind: 'piece', id: piece } }
}

/** A piece dropped on one space: it starts there (the first seat's, when it is a per-player piece). Start steps written as text wait for the table. */
export function putOnSpaceCmd(def: GameDefinition, piece: string, spaceThing: string): C.CmdResult | null {
  const at = spaceThing.indexOf('@')
  if (at < 0 || needsSteps(def)) return null
  const r = placeOn(def, { piece, owner: defaultOwner(def, piece), board: spaceThing.slice(0, at), ids: [spaceThing.slice(at + 1)] })
  return 'error' in r ? null : { def: r.def, message: r.message, select: { kind: 'piece', id: piece } }
}

// ── Starting on a board ──────────────────────────────────────────────────────

/** The first space of a board, where pieces start by default. */
export const firstSpace = (def: GameDefinition, board: string): string | undefined => {
  const b = (def.boards ?? []).find(x => x.id === board)
  return b ? resolveSpaces(b).spaces.find(s => !s.off)?.id : undefined
}

export interface StartOn { piece: string; board: string; space: string }

/** The ways a piece can start on a board: its first space, for each piece (or just `piece`) not yet put on it. One table for the Game start list, a piece's At start list and the to-do. */
export function startOns(def: GameDefinition, piece?: string): StartOn[] {
  const dice = dieSets(def).map(d => d.id)
  const out: StartOn[] = []
  for (const c of def.components) {
    if (!c.id || dice.includes(c.id) || (piece !== undefined && c.id !== piece)) continue
    for (const b of def.boards ?? []) {
      const space = b.id ? firstSpace(def, b.id) : undefined
      if (space === undefined || (b.scope === 'player' && c.scope !== 'player')) continue
      if (placementsOf(def).some(p => p.piece === c.id && p.board === b.id)) continue
      out.push({ piece: c.id, board: b.id, space })
    }
  }
  return out
}

/** Put a piece on a board's first space: each player's own when the piece is per player. */
export const startOn = (def: GameDefinition, s: StartOn): Edit =>
  placeOn(def, { piece: s.piece, owner: defaultOwner(def, s.piece) === 'none' ? 'none' : 'each', board: s.board, ids: [s.space] })

/** A new per-player piece, in a game with exactly one board, starts on that board's first space. */
export function startOnSoleBoard(def: GameDefinition, piece: string): GameDefinition {
  const c = def.components.find(x => x.id === piece)
  if ((def.boards ?? []).length !== 1 || c?.scope !== 'player') return def
  const s = startOns(def, piece)[0]
  const r = s && !needsSteps(def) ? startOn(def, s) : null
  return r && !('error' in r) ? r.def : def
}

/** Pieces that a move or rule takes "from your pieces on a board" while nothing ever puts a piece there: the piece to put on it, and where. */
export function neverOnBoard(def: GameDefinition): StartOn[] {
  const units: unknown[] = [
    ...(def.actions ?? []).map(a => [a.params?.map(p => p.from), a.effect]),
    ...(def.rules ?? []).map(r => r.do),
    ...(def.procedures ?? []).map(p => p.body),
    ...(def.phases ?? []).flatMap(p => (p.rules ?? []).map(r => r.do)),
  ]
  const setup: unknown[] = Array.isArray(def.setup) ? def.setup : [def.setup]
  const sets = [...units, ...setup].map(u => namesIn(u))
  const movesFrom = (n: Set<string>, b: string): boolean => n.has(b) && n.has('move') && n.has('spaces') && n.has('flatten')
  const out: StartOn[] = []
  for (const b of def.boards ?? []) {
    if (!b.id || !sets.some(n => movesFrom(n, b.id))) continue
    if (placementsOf(def).some(p => p.board === b.id) || sets.some(n => !movesFrom(n, b.id) && n.has(b.id) && n.has('move'))) continue
    const all = startOns(def).filter(s => s.board === b.id)
    const s = all.find(x => def.components.find(c => c.id === x.piece)?.scope === 'player') ?? all[0]
    if (s) out.push(s)
  }
  return out
}

/** "Starts in" a place: the piece's spaces on boards go, since it now begins in that place. */
export function startInPlace(def: GameDefinition, piece: string, zone: string): GameDefinition {
  let cur = def
  for (const p of placementsOf(def)) {
    if (p.piece !== piece || !p.editable) continue
    const r: ModelResult = removeBlock(cur, p.blockId)
    if (!('error' in r)) cur = r.def
  }
  return tidy({ ...cur, components: cur.components.map(c => (c.id === piece ? { ...c, zone } : c)) })
}

/** Cards that are never taken from their pile: the pile holds a deck and nothing moves from it. */
export function neverDealt(def: GameDefinition): string[] {
  const units: unknown[] = [...def.actions.map(a => a.effect), ...(def.rules ?? []).map(r => r.do), ...(def.procedures ?? []).map(p => p.body), ...def.phases.flatMap(p => (p.rules ?? []).map(r => r.do)), def.setup]
  const sets = units.map(u => namesIn(u))
  return def.zones.filter(z => z.scope === 'shared' && def.components.some(c => c.zone === z.id && c.product !== undefined) && !sets.some(n => n.has(z.id) && n.has('move'))).map(z => z.id)
}

