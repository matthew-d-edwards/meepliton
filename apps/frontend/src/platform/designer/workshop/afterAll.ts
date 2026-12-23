// What happens when every player is finished for this round, asked once, where the designer is: does a shared place (a dealer, a bank, a market)
// play by itself first, then the game ends, and who wins. Nothing here is written until an answer is chosen, and the message names everything it wrote.
import type { GameDefinition } from '../../../engine/types'
import { addBlock, blocksOf, changeSettings, type ModelResult } from './blocks/blockModel'
import { NO_MORE } from './blocks/mech/move'
import { namesIn } from './blocks/movesOf'
import { chooseWinner } from './blocks/tileFix'
import { zoneLabel } from './sentence/env'
import { addKeep, keepSettings, selfPlayers } from './sentence/objectMenu'
import { withLimit } from './total'
import { totalLimit, type WinAnswer } from './blocks/mech/winner'
import { FINISHED, withAlso } from './blocks/turn'

export { FINISHED, selfPlayers }

/** The place that was just given pieces at the start of the game (and could play by itself), if any: the moment to ask. */
export const askedAfter = (prev: GameDefinition, next: GameDefinition): string | null =>
  selfPlayers(next).find(p => namesIn(next.setup).has(p.id) && !namesIn(prev.setup).has(p.id))?.id ?? null

/** "They can no longer draw": the draw stops being a move when its pile is empty, and the game ends when nobody can do anything. */
export function noMoreDraws(def: GameDefinition, draw: string): ModelResult {
  const block = blocksOf(def).find(b => b.id === draw)
  if (!block) return { error: 'That move is not here any more.' }
  const r = changeSettings(def, draw, { ...block.set, empty: NO_MORE })
  if ('error' in r || blocksOf(r.def).some(b => b.kind === 'end.nobody' || b.kind === 'round')) return r
  const e = addBlock(r.def, 'end.nobody')
  return 'error' in e ? e : { def: e.def, message: `${zoneLabel(def, String(block.set.from))}: they can no longer draw once it is empty. The game ends when nobody can do anything.` }
}

export interface EndAnswer {
  /** The game ends when every player's `hands` place is empty (not when everyone is finished for the round). */
  hands?: string
  /** The place that plays by itself first (turns its cards up, then keeps drawing), or null: the game ends when everyone is finished. */
  place: string | null
  /** Draws until its total is at least this (only with a `place`). */
  n: number
  /** How the game ends: false only when the end is already there and the question is who wins. */
  end: boolean
  /** Who wins (one of `winAnswers`), or null to decide later. */
  win: WinAnswer | null
  /** The limit for "beats": not over this. */
  cap?: number
}

/** Write the answer: the place's turn-up and draw, the end, the winner. One result (one Undo), the message says each part. */
export function applyEnd(def: GameDefinition, a: EndAnswer): ModelResult {
  let cur = def
  const also: string[] = []
  let said = ''
  if (a.end) {
    if (a.hands) {
      const e = addBlock(cur, 'end.empty', { place: a.hands, all: true })
      if ('error' in e) return e
      cur = e.def
      said = `The game ends when every ${zoneLabel(cur, a.hands)} is empty`
    } else {
      const z = a.place ? cur.zones.find(x => x.id === a.place) : undefined
      if (z) {
        const set = keepSettings(cur, z, a.n, true)
        if (!set) return { error: 'That place cannot play by itself.' }
        const e = addKeep(cur, set, true)
        if ('error' in e) return e
        cur = e.def
        said = `${zoneLabel(cur, z.id)} turns its cards face up, then keeps drawing until its total is at least ${a.n}`
        also.push(`The game ends when ${zoneLabel(cur, z.id)} stops`)
      } else {
        const e = blocksOf(cur).some(b => b.kind === 'end.finished') ? { def: cur } : addBlock(cur, 'end.finished', {})
        if ('error' in e) return e
        cur = e.def
        said = `The game ends when everyone is ${FINISHED}`
      }
    }
  }
  if (a.win) {
    // A limit typed here is the total's own "Best total not over", when the value is a total that has one.
    const beats = a.win.set.who === 'beats' && a.cap !== undefined ? Math.trunc(a.cap) : null
    const of = String(a.win.set.of ?? '')
    const own = beats !== null && totalLimit(cur, of) !== undefined
    if (own) cur = withLimit(cur, of, beats)
    const w = chooseWinner(cur, beats !== null && !own ? { ...a.win.set, cap: beats } : a.win.set)
    if ('error' in w) return w
    cur = w.def
    also.push(`Winner: ${a.win.label}`)
  }
  return { def: cur, message: said ? withAlso(`Added: ${said}`, also) : `${also[0] ?? 'Nothing changed'}.` }
}
