// Writing that needs more than one block: the answer to a question, turned into the pieces and places it needs and then its blocks. Nothing in
// `mech/` imports this, so a block never depends on the palette.
import type { GameDefinition } from '../../../../engine/types'
import { uniqueId } from '../../fields'
import { buildItem } from '../palette/items'
import { ORDER } from '../total'
import { addBlock, type ModelResult } from './blockModel'
import { FILL, scores } from './mech/fill'
import { labelOf, mine } from './mech/kit'
import { afterTurnSteps } from './turn'
import { validBlocks } from './blockRead'
import type { Settings } from './types'

/** `to`: where scored cards go; '' makes a new Discard. Taken cards go to the taker's own won pile. */
export type FillAnswer = { place: string; number: string; suit: string; gets: 'score' | 'take'; points: number; to: string; next: boolean }

/** The answer written: the score and discard pile, or each player's won pile, made if the game has none; then the one rule. Each thing is listed. */
export function applyFill(def: GameDefinition, a: FillAnswer): { def: GameDefinition; message: string; also: string[] } | { error: string } {
  let cur = def
  const also: string[] = []
  const label = (id: string): string => labelOf(cur.zones, id)
  const set: Settings = { ...a, value: '' }
  also.push(`The highest ${a.number === ORDER ? 'rank' : a.number}${a.suit ? ` of the first card\u2019s ${a.suit}` : ''} wins it (a tie: the first seat)`)
  /** A new pile of this name, or the reason it cannot be made. */
  const pile = (whose: 'shared' | 'player', name: string): string | { error: string } => {
    const r = buildItem(cur, 'pile', {}, { kind: 'place', a: { whose, seen: 'public', label: name } })
    if (!r.ok) return { error: r.message }
    const id = r.def.zones.find(z => !cur.zones.some(x => x.id === z.id))?.id ?? ''
    cur = r.def
    also.push(`${name}: a new ${whose === 'shared' ? 'shared pile' : 'pile for each player'}`)
    return id
  }
  if (a.gets === 'score') {
    let value = scores(cur).find(v => /score|point/i.test(v.id))?.id ?? scores(cur)[0]?.id
    if (!value) {
      value = uniqueId('score', [...cur.vars.map(v => v.id), ...cur.zones.map(z => z.id), ...(cur.functions ?? []).map(f => f.id)])
      cur = { ...cur, vars: [...cur.vars, { id: value, label: 'Score', scope: 'player', initial: 0, show: true }] }
      also.push('Score: a number for each player, shown')
    }
    set.value = value
    also.push(`Its player scores ${a.points}`)
    const to = a.to || pile('shared', 'Discard')
    if (typeof to !== 'string') return to
    set.to = to
    also.push(`The cards in ${label(a.place)} go to ${label(to)}`)
  } else {
    const to = mine(cur).find(z => /won|taken/i.test(z.id + (z.label ?? '')) && !cur.components.some(c => c.zone === z.id))?.id ?? pile('player', 'Won')
    if (typeof to !== 'string') return to
    set.to = to
    also.push(`Its player takes the cards into their ${label(to)}`)
  }
  if (a.next) also.push('They play next')
  const r: ModelResult = addBlock(cur, FILL, set)
  if ('error' in r) return r
  // It runs before any end rule written earlier, so the last card is counted before the game is over; a turn's own step rules stay first.
  const mineRules = new Set(validBlocks(r.def).find(b => b.id === r.blockId)?.owns.rules ?? [])
  const rules = r.def.rules ?? []
  const out = { ...r.def, rules: afterTurnSteps(rules.filter(x => !mineRules.has(x.id)), rules.filter(x => mineRules.has(x.id))) }
  return { def: out, also, message: `Added: when every player has put one card in ${label(a.place)}. Also: ${also.join(' \u00B7 ')}.` }
}
