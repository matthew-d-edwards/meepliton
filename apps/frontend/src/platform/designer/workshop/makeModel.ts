// What a tile asks when it is made, and what the answers write. Each answer is one thing the designer would otherwise have to find in a
// panel afterwards; what is written on top (a total for each place the pieces can reach) is named in the same message.
import type { ComponentSet, GameDefinition, VarDef } from '../../../engine/types'
import { startOn, startOns } from './boardEdit/placing'
import { uniqueId } from '../fields'
import { setPerPlayer } from './sheet/pieceFlags'
import { namesIn } from './blocks/movesOf'
import { dropWidgetsOf } from './grid/gridModel'
import * as C from './commands'
import { setLimit, setSeen, setWhose, tableAfterWho } from './drawer/placeModel'
import { dieSets, rollOf } from './sentence/dice'
import { readLabel, writeLabel } from './sheet/faceModel'
import type { DeckCards } from './sheet/DeckStart'
import { buildPreset } from './sheet/presets'
import { writeSlot } from './art/artModel'
import { pluralOf } from './sentence/picks'
import { addColumn, fillFrom, namingColumns, parseWorth, readSheet, writeSheet } from './sheet/sheetModel'
import { ORDER, findTotal, hasAlternatives } from './total'

/** The tiles that ask something when they are made. */
export const ASKING: readonly string[] = ['deck', 'hand', 'area', 'track', 'piece', 'dice', 'value']

export interface DeckAnswer {
  decks: number
  /** Cards count their number (a word card counts what is said for it); false leaves the cards without one. */
  number: boolean
  /** The number is a card order (column `strength`), not points: no totals. */
  order?: boolean
  /** What each word rank is worth ("10", "1 or 11"). */
  worth: Record<string, string>
  /** "Best total not over", used when a card can count as one of several numbers; blank for none. */
  limit?: number
  /** What the cards are, when not the standard 52. */
  cards?: DeckCards
}

/** The named preset "Standard 52, number cards count their number": what its words count, the best total, and where a dealer stops. */
export const STANDARD = { worth: { A: '1 or 11', J: '10', Q: '10', K: '10' } as Record<string, string>, limit: 21, stop: 17 }
export const ORDER_WORTH: Record<string, string> = { A: '14', J: '11', Q: '12', K: '13' }
export const DEFAULT_DECK: DeckAnswer = { decks: 1, number: false, worth: STANDARD.worth, limit: STANDARD.limit }

export type MadeAnswer = { kind: 'deck'; a: DeckAnswer } | { kind: 'place'; a: PlaceAnswer } | { kind: 'track'; a: TrackAnswer } | { kind: 'thing'; a: ThingAnswer }

/** Pieces, dice or a value: `n` is how many each gets, how many dice, or what the value starts at; `start` is a board, or '' for off the table. */
export interface ThingAnswer { name: string; whose: 'player' | 'shared'; n: number; sides: number; start: string }
/** A value by one of these names is what the die shows, not a second copy of it. */
const ROLL_NAME = /^(the |last |die |dice )*roll(ed)?( of the (die|dice))?$/i

export function thingMade(d: GameDefinition, kind: string, id: string, a: ThingAnswer): { def: GameDefinition; id: string; also: string[] } {
  const die = dieSets(d)[0]
  if (dieSets(d).some(x => x.id === id)) return { def: { ...d, components: d.components.map(c => (c.id === id ? { ...c, items: Array.from({ length: Math.max(1, a.n) }, (_, i) => ({ id: `die${i + 1}`, props: { sides: a.sides } })) } : c)) }, id, also: [] }
  const name = a.name.trim()
  const slug = name.replace(/[^A-Za-z0-9]+/g, '')
  const to = /^[A-Za-z]/.test(slug) && slug !== id ? uniqueId(slug, [...d.components, ...d.vars].map(x => x.id)) : id
  if (kind === 'value') {
    const rolls = die !== undefined && ROLL_NAME.test(name)
    const vars = d.vars.map((v): VarDef => (v.id !== id ? v : rolls
      ? { id: to, label: name, scope: 'shared', show: true, compute: rollOf(die) } as VarDef
      : { ...v, id: to, label: name || v.label, scope: a.whose, initial: a.n }))
    const def = { ...d, vars, table: d.table && { ...d.table, widgets: d.table.widgets?.map(w => (w.type === 'value' && w.of === id ? { ...w, of: to } : w)) } }
    return { def: !rolls && a.whose === 'player' ? tableAfterWho(def, to, 'player', 'value') : def, id: to, also: rolls ? ['It shows the roll of the die'] : [] }
  }
  // "In front of each player": a place of their own, named after the pieces.
  const own = a.start === '$mine' && a.whose === 'player' ? { id: uniqueId(pluralOf(to).toLowerCase(), [...d.zones, ...d.vars, ...d.components].map(x => x.id)), label: pluralOf(name || to).replace(/^./, c => c.toUpperCase()), scope: 'player' as const, visibility: 'public' as const, layout: 'row' as const } : null
  let out = setPerPlayer({ ...d, zones: own ? [...d.zones, own] : d.zones, components: d.components.map(c => (c.id === id ? { ...c, id: to, count: Math.max(1, a.n), ...(own ? { zone: own.id } : {}) } : c)) }, to, a.whose === 'player')
  // Named pieces are called by their name on the table and in the log.
  if (name) out = writeSlot(out, 'label', to, JSON.stringify(name))
  const on = startOns(out, to).find(s => s.board === a.start)
  const placed = on && startOn(out, on)
  if (placed && !('error' in placed)) out = placed.def
  // The holding place for loose pieces (only the Workshop makes "table") goes once these have a place of their own.
  if (d.components.find(c => c.id === id)?.zone === 'table' && !out.components.some(c => c.zone === 'table') && !namesIn([out.actions, out.rules, out.functions, out.setup]).has('table')) {
    out = dropWidgetsOf({ ...out, zones: out.zones.filter(z => z.id !== 'table') }, 'zone', 'table')
  }
  const zone = out.zones.find(z => z.id === out.components.find(c => c.id === to)?.zone)
  const where = on ? `on ${out.boards?.find(b => b.id === on.board)?.label || on.board}, first space` : own ? `in front of them, in ${own.label}` : `off the table, in ${zone?.label || zone?.id}`
  return { def: out, id: to, also: [`${Math.max(1, a.n)} ${name || to}${a.n > 1 && !/s$/i.test(name || to) ? 's' : ''}${a.whose === 'player' ? ' for each player' : ', shared'}, ${where}`] }
}

/** `perRow` 0 is one line. */
export interface TrackAnswer { count: number; perRow: number; loop: boolean }
export const trackMade = (d: GameDefinition, id: string, a: TrackAnswer): GameDefinition => ({ ...d, boards: (d.boards ?? []).map(b => (b.id === id ? { ...b, generate: { kind: 'track' as const, count: a.count, perRow: a.perRow || a.count, ...(a.loop ? { loop: true } : {}) } } : b)) })

export interface PlaceAnswer { whose: 'player' | 'shared'; seen: 'public' | 'owner' | 'hidden'; label: string; fits?: number }

/** Where the pieces of a number column start: their totals are not shown there (a draw pile's total is not what anyone wants). */
const startZones = (d: GameDefinition, prop: string): Set<string> =>
  new Set(d.components.filter(c => c.product?.[prop] !== undefined || (c.items ?? []).some(it => it.props?.[prop] !== undefined)).map(c => c.zone))

/** The number columns of pieces (a number written in the piece's own sheet). */
export function numberColumns(d: GameDefinition): string[] {
  const cols: string[] = []
  const num = (v: unknown): boolean => typeof v === 'number' || (Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number'))
  // A die's number of sides is not something to add up.
  const dice = dieSets(d).map(x => x.id)
  for (const c of d.components.filter(x => !dice.includes(x.id))) for (const it of c.items ?? []) for (const [k, v] of Object.entries(it.props ?? {})) if (k !== ORDER && num(v) && !cols.includes(k)) cols.push(k)
  return cols
}

/**
 * Every place the pieces with a number can reach shows its total (a hand each player has, a place nobody owns), unless it has one already
 * (shown or hidden: a hidden one is a choice and stays hidden). Says which were added.
 */
export function withTotals(d: GameDefinition): { def: GameDefinition; added: string[] } {
  let out = d
  const added: string[] = []
  for (const prop of numberColumns(d)) {
    const skip = startZones(d, prop)
    for (const z of d.zones) {
      if (skip.has(z.id) || findTotal(out, { place: z.id, prop })) continue
      const r = C.addTotal(out, z.id, prop)
      if (!r) continue
      out = r.select?.kind === 'value' && z.scope === 'shared' ? tableAfterWho(r.def, r.select.id, 'shared', 'value') : r.def
      added.push(z.scope === 'player' ? `${r.def.vars.find(v => v.id === r.select?.id)?.label ?? prop} (each player)` : r.def.vars.find(v => v.id === r.select?.id)?.label ?? prop)
    }
  }
  return { def: out, added }
}

/** A deck made with its answers: how many decks, and the number each card counts (a column "points", filled from the rank). */
export function deckMade(d: GameDefinition, pieceId: string, a: DeckAnswer): { def: GameDefinition; added: string[] } {
  const i = d.components.findIndex(c => c.id === pieceId)
  if (i < 0) return { def: d, added: [] }
  let set: ComponentSet = d.components[i]
  if (a.cards && a.cards.id !== 'deck52') {
    const res = buildPreset(a.cards.id, a.cards.input)
    const made = { ...d, components: d.components.map((c, j) => (j === i ? writeSheet(set, res.model) : c)) }
    const t = withTotals(writeLabel(made, pieceId, res.face?.shows ?? [], []))
    return { def: t.def, added: t.added }
  }
  let model = readSheet(set, namingColumns({ rows: set.items ?? [] }, (() => { const l = readLabel(d, set.id); return l.kind === 'cols' ? l.cols : undefined })()))
  if (!model) return { def: d, added: [] }
  const added: string[] = []
  const column = a.order ? ORDER : 'points'
  if (a.number && !model.columns.includes(column)) {
    const withCol = addColumn(model, column)
    const col = withCol.columns[withCol.columns.length - 1]
    const said: Record<string, number | number[]> = {}
    for (const [w, t] of Object.entries(a.worth)) { const n = parseWorth(t); if (n !== null) said[w] = n }
    model = fillFrom(withCol, col, 'rank', said)
  }
  model = { ...model, count: Math.max(1, Math.min(500, Math.round(a.decks) || 1)) }
  set = writeSheet(set, model, namingColumns(model, (() => { const l = readLabel(d, set.id); return l.kind === 'cols' ? l.cols : undefined })()))
  let out: GameDefinition = { ...d, components: d.components.map((c, j) => (j === i ? set : c)) }
  if (a.number) {
    // Kept with the game, so a total made later (the hand does not exist yet) has it too.
    if (a.limit !== undefined && hasAlternatives(out, column)) out = { ...out, builder: { ...(out.builder ?? { v: 1, blocks: [] }), totals: { ...out.builder?.totals, [column]: { limit: a.limit, stop: STANDARD.stop } } } }
    const t = withTotals(out)
    out = t.def
    added.push(...t.added)
  }
  return { def: out, added }
}

/** A place made with its answers: whose it is, who sees it, and its name. */
export function placeMade(d: GameDefinition, placeId: string, a: PlaceAnswer): GameDefinition {
  let out = d
  const z = d.zones.find(x => x.id === placeId)
  if (!z) return d
  if (z.scope !== a.whose) out = setWhose(out, placeId, a.whose)
  out = setSeen(out, placeId, a.seen)
  if (a.fits) out = setLimit(out, placeId, a.fits)
  const name = a.label.trim()
  if (name !== '') out = { ...out, zones: out.zones.map(x => (x.id === placeId ? { ...x, label: name } : x)) }
  return out
}
