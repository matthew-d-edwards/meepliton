// Why a tile cannot be used, said under the tile, and the one click that makes it usable. The blocks say their reason in a
// sentence of their own ("Give a piece a number property first"); this turns each into "Needs a number column" and a named fix.
// Nothing here touches React.
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { readSheet, addColumn, uniqueColumn, writeSheet } from '../sheet/sheetModel'
import { setWinner, type ModelResult } from './blockModel'
import { kindOf } from './registry'
import type { Settings } from './types'

export type NeedKind = 'pile' | 'hand' | 'score' | 'column' | 'board' | 'piece' | 'toggle' | 'handAndPile'
export interface TileNeed { text: string; fix: { kind: NeedKind; label: string } | null }

const TABLE: { re: RegExp; text: string; kind: NeedKind; label: string }[] = [
  { re: /^Add a shared place first/i, text: 'Needs a pile', kind: 'pile', label: 'Add pile' },
  { re: /^Add a place for each player first/i, text: 'Needs a hand', kind: 'hand', label: 'Add hand' },
  { re: /^Add a value for each player first/i, text: 'Needs a score', kind: 'score', label: 'Add score' },
  { re: /^Give a piece a number property first/i, text: 'Needs a number column', kind: 'column', label: 'Add column' },
  { re: /^Add a grid or hex board first/i, text: 'Needs a board', kind: 'board', label: 'Add board' },
  { re: /^Add (a piece|pieces) first/i, text: 'Needs a piece', kind: 'piece', label: 'Add piece' },
  { re: /^Give a player piece a yes\/no value first/i, text: 'Needs a yes/no value', kind: 'toggle', label: 'Add value' },
  { re: /^Add a hand and a pile first/i, text: 'Needs a hand and a pile', kind: 'handAndPile', label: 'Add both' },
]

/** The words under a disabled tile. A reason nobody has met is shown as the block wrote it, with no fix. */
export function needOf(reason: string): TileNeed {
  const hit = TABLE.find(t => t.re.test(reason))
  return hit ? { text: hit.text, fix: { kind: hit.kind, label: hit.label } } : { text: reason.replace(/\s+first\.?$/i, '').replace(/^Add /, 'Needs '), fix: null }
}

/** Put a number column on the first piece type that is not per-player, as the piece sheet writes it. */
function addNumberColumn(def: GameDefinition): C.CmdResult | null {
  const i = Math.max(0, def.components.findIndex(c => c.scope !== 'player'))
  const set = def.components[i]
  if (!set) return null
  const m = readSheet(set)
  let next = set
  let name = 'points'
  if (m) {
    name = uniqueColumn(m, 'points')
    const withCol = addColumn(m, name)
    next = writeSheet(set, { ...withCol, rows: withCol.rows.map(r => ({ ...r, props: { ...(r.props ?? {}), [name]: 0 } })) })
  } else next = { ...set, props: { ...(set.props ?? {}), [name]: 0 } }
  return {
    def: { ...def, components: def.components.map((c, j) => (j === i ? next : c)) },
    select: { kind: 'piece', id: set.id },
    message: `Added a number column ${name} to ${set.id}. Fill it in on the piece sheet.`,
  }
}

/** The command a fix runs. Null when it no longer applies. */
export function applyNeed(def: GameDefinition, kind: NeedKind): C.CmdResult | null {
  switch (kind) {
    case 'pile': return C.addPlace(def, 'pile')
    case 'hand': return C.addPlace(def, 'hand')
    case 'score': return C.addValue(def, 'player', 'number')
    case 'column': return addNumberColumn(def)
    case 'board': return C.addPlace(def, 'grid')
    case 'piece': return C.addPiece(def, 'tokens')
    case 'toggle': {
      const piece = def.components.find(c => c.scope === 'player') ?? def.components[0]
      return piece ? C.addDeclaredValue(def, { kind: 'piece', id: piece.id }, 'toggle') : null
    }
    case 'handAndPile': {
      const hand = def.zones.some(z => z.scope === 'player') ? null : C.addPlace(def, 'hand')
      const d1 = hand ? hand.def : def
      return def.zones.some(z => z.scope === 'shared') ? hand : C.addPlace(d1, 'pile')
    }
    default: return null
  }
}

/** Choose the winner block (`over` changes its starting settings). What it needs and the game lacks (a score, a hand) is added first, in the same step, so one Undo takes both back. */
export function chooseWinner(def: GameDefinition, kind: string, over?: Settings): ModelResult {
  let cur = def
  const added: string[] = []
  for (let i = 0; i < 3; i++) {
    const s = kindOf(kind)?.start(cur)
    if (!s || !('reason' in s)) break
    const need = needOf(s.reason)
    const fixed = need.fix ? applyNeed(cur, need.fix.kind) : null
    if (!fixed) return { error: s.reason }
    cur = fixed.def
    added.push(fixed.message)
  }
  const r = setWinner(cur, kind, over)
  return 'error' in r ? r : { def: r.def, message: [...added, r.message].join(' ') }
}
