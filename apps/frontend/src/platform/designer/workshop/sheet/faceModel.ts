// How a piece type looks, driven by its columns: what the face shows, what colours it, which column holds a picture.
// All of it is written into `view.card` (label, color, image). With several piece types the expressions are told
// apart by type, through the same helpers the faces dialog uses.
import type { CardView, ComponentSet, GameDefinition, PropValue } from '../../../../engine/types'
import { evalExpr } from '../../evalExpr'
import { getSlot, literalOf, resolveImage, writeSlot } from '../art/artModel'
import { SUITS } from './sheetModel'

export const COLOURS = ['plain', 'red', 'dark', 'blue', 'green', 'gold', 'gray']

export type LabelState = { kind: 'none' } | { kind: 'cols'; cols: string[]; join: string } | { kind: 'custom'; expr: string }
export type ColourState = { kind: 'none' } | { kind: 'seat' } | { kind: 'by'; col: string; map: Record<string, string>; rest: string } | { kind: 'custom'; expr: string }

// What `withCardLook` writes when a deck of cards is added from the menu. Recognised so the controls can show and change it.
const LEGACY_LABEL = 'card.suit == null or card.rank == null ? null : card.rank + (card.suit == "hearts" ? "\u2665" : card.suit == "diamonds" ? "\u2666" : card.suit == "clubs" ? "\u2663" : "\u2660")'
const LEGACY_COLOR = 'card.suit == null ? null : (card.suit == "hearts" or card.suit == "diamonds" ? "red" : "dark")'

const glyph = (c: string): string => `(card.${c} == "hearts" ? "\u2665" : card.${c} == "diamonds" ? "\u2666" : card.${c} == "clubs" ? "\u2663" : "\u2660")`
const GLYPH = /^\(card\.(\w+) == "hearts" \? "\u2665" : card\.\1 == "diamonds" \? "\u2666" : card\.\1 == "clubs" \? "\u2663" : "\u2660"\)$/
const STR = /^str\(card\.(\w+)\)$/
const SEP = ' + " " + '

/** Does this column hold suits (so the face can draw them as symbols)? */
export function isSuitColumn(name: string, values: (PropValue | PropValue[] | undefined)[]): boolean {
  const flat = values.filter((v): v is PropValue => v !== undefined && !Array.isArray(v))
  return name === 'suit' && flat.length > 0 && flat.every(v => SUITS.includes(String(v)))
}

export function labelExpr(cols: string[], suitCols: string[]): string {
  return cols.map(c => (suitCols.includes(c) ? glyph(c) : `str(card.${c})`)).join(SEP)
}

export function readLabel(def: GameDefinition, setId: string): LabelState {
  const e = getSlot(def, 'label', setId)
  // The blank game's own `"card"` says nothing about this piece, so it counts as no label.
  if (e === undefined || e.trim() === '' || e.trim() === 'null' || e.trim() === '"card"') return { kind: 'none' }
  if (e === LEGACY_LABEL) return { kind: 'cols', cols: ['rank', 'suit'], join: '' }
  const parts = e.split(SEP)
  const cols: string[] = []
  for (const p of parts) {
    const m = STR.exec(p.trim()) ?? GLYPH.exec(p.trim())
    if (!m) return { kind: 'custom', expr: e }
    cols.push(m[1])
  }
  return { kind: 'cols', cols, join: ' ' }
}

export function writeLabel(def: GameDefinition, setId: string, cols: string[], suitCols: string[]): GameDefinition {
  return writeSlot(def, 'label', setId, cols.length === 0 ? undefined : labelExpr(cols, suitCols))
}

const COLOUR_HEAD = /^card\.(\w+) == "((?:[^"\\]|\\.)*)" \? "(\w+)" : /

/** Each player's pieces in that player's seat colour: what Four in a Row writes. */
export const SEAT_COLOUR = 'seatColor(card.owner)'

export function readColour(def: GameDefinition, setId: string): ColourState {
  const e = getSlot(def, 'color', setId)
  if (e === undefined || e.trim() === '' || e.trim() === 'null') return { kind: 'none' }
  if (e.trim() === SEAT_COLOUR) return { kind: 'seat' }
  if (e === LEGACY_COLOR) return { kind: 'by', col: 'suit', map: { hearts: 'red', diamonds: 'red' }, rest: 'dark' }
  let rest = e.trim()
  let col = ''
  const map: Record<string, string> = {}
  for (;;) {
    const m = COLOUR_HEAD.exec(rest)
    if (!m || (col !== '' && m[1] !== col)) break
    col = m[1]
    map[m[2].replace(/\\(.)/g, '$1')] = m[3]
    rest = rest.slice(m[0].length)
  }
  const last = /^"(\w+)"$/.exec(rest)
  if (col === '' || !last) return { kind: 'custom', expr: e }
  return { kind: 'by', col, map, rest: last[1] }
}

const q = (s: string): string => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

export function colourExpr(col: string, map: Record<string, string>, rest: string): string {
  return Object.entries(map).map(([v, c]) => `card.${col} == ${q(v)} ? ${q(c)} : `).join('') + q(rest)
}

export function writeColour(def: GameDefinition, setId: string, by: { col: string; map: Record<string, string>; rest: string } | undefined): GameDefinition {
  return writeSlot(def, 'color', setId, by ? colourExpr(by.col, by.map, by.rest) : undefined)
}

export const writeSeatColour = (def: GameDefinition, setId: string): GameDefinition => writeSlot(def, 'color', setId, SEAT_COLOUR)

/** A set of pieces each player has gets a colour for each player, unless the designer already chose how it is coloured; a shared set loses it. */
export function withSeatColour(def: GameDefinition, setId: string): GameDefinition {
  const set = def.components.find(c => c.id === setId)
  if (!set) return def
  const kind = readColour(def, setId).kind
  if (set.scope === 'player' && kind === 'none') return writeSeatColour(def, setId)
  if (set.scope !== 'player' && kind === 'seat') return writeColour(def, setId, undefined)
  return def
}

/** How pieces are drawn: a card, or a round disc with no text (what markers on a board want). One look for the whole table. */
export const readShape = (def: GameDefinition): 'card' | 'disc' => (def.view?.card?.outline === '"round"' ? 'disc' : 'card')
export function writeShape(def: GameDefinition, shape: 'card' | 'disc'): GameDefinition {
  const card = { ...(def.view?.card ?? {}) } as Record<string, unknown>
  if (shape === 'disc') { card.outline = '"round"'; card.aspect = '100'; if (card.label === undefined) card.label = '""' }
  else { delete card.outline; delete card.aspect; if (card.label === '""') delete card.label }
  return { ...def, view: { ...(def.view ?? {}), card } } as GameDefinition
}

/** The column a picture is read from, when the picture is `card.<column>`. */
export function readPictureColumn(def: GameDefinition, setId: string): string | null {
  const e = getSlot(def, 'image', setId)
  const m = e ? /^card\.(\w+)$/.exec(e.trim()) : null
  return m ? m[1] : null
}

export function writePictureColumn(def: GameDefinition, setId: string, col: string | null): GameDefinition {
  let d = writeSlot(def, 'image', setId, col === null ? undefined : `card.${col}`)
  if (col !== null && getSlot(d, 'face', setId) === undefined) d = writeSlot(d, 'face', setId, '"framed"')
  return d
}

/** A piece of this type, drawn from one row of the sheet. */
export function previewCard(def: GameDefinition, set: ComponentSet, name: string, props: Record<string, PropValue | PropValue[] | undefined>): CardView {
  const val = (c: string): string => { const v = props[c]; return v === undefined ? '' : Array.isArray(v) ? v.join(', ') : String(v) }
  const label = readLabel(def, set.id)
  const colour = readColour(def, set.id)
  const suitCols = Object.keys(props).filter(c => isSuitColumn(c, [props[c]]))
  let text = name || set.id
  if (label.kind === 'cols') {
    text = label.cols.map(c => (suitCols.includes(c) ? glyphOf(val(c)) : val(c))).filter(Boolean).join(label.join) || (name || set.id)
  }
  else if (label.kind === 'custom') {
    // A label written as a rule: show what it works out to, when this small reader can tell.
    try { const v = evalExpr(label.expr, { card: { ...clean0(props), id: name } }); if (typeof v === 'string' || typeof v === 'number') text = String(v) } catch { /* keep the name */ }
  }
  let color = 'plain'
  if (colour.kind === 'by') color = colour.map[val(colour.col)] ?? colour.rest
  else if (colour.kind === 'seat') color = 'red'
  else if (colour.kind === 'custom') {
    try { const v = evalExpr(colour.expr, { card: clean0(props) }); if (typeof v === 'string') color = v } catch { /* plain */ }
  }
  const picCol = readPictureColumn(def, set.id)
  const imageText = picCol ? val(picCol) : literalOf(getSlot(def, 'image', set.id)) ?? undefined
  const face = literalOf(getSlot(def, 'face', set.id))
  const faceKind = face === 'framed' || face === 'art' ? face : undefined
  const clean: Record<string, PropValue | PropValue[]> = {}
  for (const [k, v] of Object.entries(props)) if (v !== undefined) clean[k] = v
  return {
    id: 'sheet-preview', label: readShape(def) === 'disc' ? '' : text, color, image: resolveImage(def, imageText || undefined), ...(readShape(def) === 'disc' ? { outline: 'round' as const, aspect: 100 } : { outline: 'rect' as const, aspect: 70 }), rotation: 0,
    props: clean, ...(faceKind ? { face: faceKind } : {}),
  }
}

function clean0(props: Record<string, PropValue | PropValue[] | undefined>): Record<string, PropValue | PropValue[]> {
  const o: Record<string, PropValue | PropValue[]> = {}
  for (const [k, v] of Object.entries(props)) if (v !== undefined) o[k] = v
  return o
}

function glyphOf(suit: string): string {
  return suit === 'hearts' ? '\u2665' : suit === 'diamonds' ? '\u2666' : suit === 'clubs' ? '\u2663' : suit === 'spades' ? '\u2660' : suit
}
