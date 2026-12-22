// Ready-made tables. Each one is a whole sheet (rows and columns) plus how its pieces look.
import type { ItemDef, PropValue } from '../../../../engine/types'
import type { SheetModel } from './sheetModel'

export interface SheetPreset {
  id: string
  label: string
  /** What it asks for: how many, a from-to range, or a typed list (the last two also ask how many of each). */
  takes?: 'count' | 'range' | 'list'
}

export const SHEET_PRESETS: SheetPreset[] = [
  { id: 'deck52', label: 'Standard 52-card deck' },
  { id: 'deck24', label: '24-card deck (9 to A)' },
  { id: 'dominoes', label: 'Dominoes, double six' },
  { id: 'dice', label: 'Dice', takes: 'count' },
  { id: 'tokens', label: 'Tokens', takes: 'count' },
  { id: 'numbers', label: 'Numbers', takes: 'range' },
  { id: 'list', label: 'Your own list', takes: 'list' },
]

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const SUIT_LIST = ['clubs', 'diamonds', 'hearts', 'spades']

function product(cols: Record<string, PropValue[]>): SheetModel {
  const keys = Object.keys(cols)
  let out: Record<string, PropValue>[] = [{}]
  for (const k of keys) { const next: Record<string, PropValue>[] = []; for (const o of out) for (const v of cols[k]) next.push({ ...o, [k]: v }); out = next }
  return { origin: 'product', columns: keys, rows: out.map(props => ({ id: '', props })), count: 1 }
}

export interface PresetResult {
  model: SheetModel
  /** The face the preset asks for: columns shown, and a column that sets the colour. */
  face?: { shows: string[]; colourBy?: { col: string; map: Record<string, string>; rest: string } }
}

/** What the preset asks for: how many (dice, tokens), the ends of a range or a typed list, and how many of each. */
export interface PresetInput { n?: number; from?: number; to?: number; list?: string; each?: number }

const NUMBER = /^-?\d+(\.\d+)?$/
/** The items of a typed list: split on commas or lines, a number when all of them are. */
export function listValues(text: string): PropValue[] {
  const parts = text.split(/[,\n]/).map(x => x.trim()).filter(Boolean)
  return parts.every(x => NUMBER.test(x)) ? parts.map(Number) : parts
}

export function buildPreset(id: string, input: PresetInput = {}): PresetResult {
  const n = input.n ?? 10
  const each = Math.max(1, Math.min(Math.trunc(input.each ?? 1), 500))
  const cards = (ranks: string[]): PresetResult => ({
    model: product({ suit: SUIT_LIST, rank: ranks }),
    face: { shows: ['rank', 'suit'], colourBy: { col: 'suit', map: { hearts: 'red', diamonds: 'red' }, rest: 'dark' } },
  })
  switch (id) {
    case 'deck52': return cards(RANKS)
    case 'deck24': return cards(['9', '10', 'J', 'Q', 'K', 'A'])
    case 'dominoes': {
      const rows: ItemDef[] = []
      for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) rows.push({ id: `d${a}${b}`, props: { low: a, high: b } })
      return { model: { origin: 'items', columns: ['low', 'high'], rows, count: 1 }, face: { shows: ['low', 'high'] } }
    }
    case 'dice': {
      const k = Math.max(1, Math.min(n, 50))
      const rows: ItemDef[] = Array.from({ length: k }, (_, i) => ({ id: `die${i + 1}`, props: { sides: 6 } }))
      return { model: { origin: 'items', columns: ['sides'], rows, count: 1 }, face: { shows: ['face'] } }
    }
    case 'numbers': {
      const from = Math.trunc(input.from ?? 1)
      const to = Math.max(from, Math.min(Math.trunc(input.to ?? 10), from + 499))
      return { model: { ...product({ value: Array.from({ length: to - from + 1 }, (_, i) => from + i) }), count: each }, face: { shows: ['value'] } }
    }
    case 'list': {
      const values = listValues(input.list ?? '')
      return { model: { ...product({ value: values.length > 0 ? values : [''] }), count: each }, face: { shows: ['value'] } }
    }
    default:
      return { model: { origin: 'product', columns: [], rows: [{ id: '' }], count: Math.max(1, Math.min(n, 500)) } }
  }
}

/** Is this the standard 52 as it was added, with nothing changed? (Saved games may list the columns in another order.) */
export function isStandardDeck(m: SheetModel): boolean {
  const std = buildPreset('deck52').model
  const key = (r: ItemDef): string => `${r.props?.suit}|${r.props?.rank}`
  const have = new Set(m.rows.map(key))
  return m.count === 1 && m.rows.length === std.rows.length && [...m.columns].sort().join() === [...std.columns].sort().join()
    && m.rows.every(r => r.id === '' && r.count === undefined) && std.rows.every(r => have.has(key(r)))
}
