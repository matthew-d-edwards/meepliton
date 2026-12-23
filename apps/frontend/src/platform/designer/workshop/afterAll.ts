// What happens when every player is finished for this round, asked once, where the designer is: does a shared place (a dealer, a bank, a market)
// play by itself first, then the game ends, and who wins. Nothing here is written until an answer is chosen, and the message names everything it wrote.
import type { GameDefinition } from '../../../engine/types'
import { addBlock, blocksOf, changeSettings, type ModelResult } from './blocks/blockModel'
import { NO_MORE } from './blocks/mech/move'
import { namesIn } from './blocks/movesOf'
import { kindOf } from './blocks/registry'
import { chooseWinner } from './blocks/tileFix'
import { zoneLabel } from './sentence/env'
import { addKeep, keepSettings, selfPlayers } from './sentence/objectMenu'
import { preferredNumber, readTotal, withLimit } from './total'
import { capOf, countedWords, totalLimit } from './blocks/mech/winner'
import { scores, wonPile } from './blocks/mech/fill'
import type { Settings } from './blocks/types'
import { numberColumns } from './makeModel'
import { FINISHED, withAlso } from './blocks/turn'

export { FINISHED, selfPlayers }

/** The place that was just given pieces at the start of the game (and could play by itself), if any: the moment to ask. */
export const askedAfter = (prev: GameDefinition, next: GameDefinition): string | null =>
  selfPlayers(next).find(p => namesIn(next.setup).has(p.id) && !namesIn(prev.setup).has(p.id))?.id ?? null

export interface WinChoice { kind: string; label: string; cap?: number; set?: Settings }
/** The ways to say who wins that this game can offer now; the first is "everyone who beats the shared total" when it has one, else the most of a score. */
export function winChoices(def: GameDefinition): WinChoice[] {
  const out: WinChoice[] = []
  // A game that ends with pieces still out is usually won by who has fewest (or most) left.
  const left = blocksOf(def).some(b => (b.kind === 'end.nobody' && b.set.again !== true) || b.kind === 'end.pile') ? kindOf('win.fewest')?.start(def) : undefined
  if (left && 'set' in left) {
    const what = countedWords(def, String(left.set.value))
    // Cards with a number on them may be won on their total instead.
    const total: WinChoice[] = preferredNumber(def) ? [{ kind: 'win.points', label: 'Highest total' }] : []
    return [{ kind: 'win.fewest', label: `Fewest ${what} wins`, set: left.set }, { kind: 'win.most', label: `Most ${what} wins`, set: left.set }, ...total, { kind: 'win.nobody', label: 'No winner' }]
  }
  const beats = kindOf('win.beats')?.start(def)
  if (beats && 'set' in beats) {
    const against = def.vars.find(v => v.id === beats.set.against)
    const place = against ? readTotal(def, against)?.place : undefined
    out.push({ kind: 'win.beats', label: `Everyone who beats ${place ? zoneLabel(def, place) : 'the game'}\u2019s total`, cap: capOf(def, beats.set) })
  }
  const most = scores(def).find(v => /score|point/i.test(v.id)) ?? scores(def)[0]
  if (most) out.push({ kind: 'win.most', label: `Most ${most.label || most.id}` })
  // Cards taken into a pile of their own are what is counted; else the highest total of a number on them.
  const won = wonPile(def)
  const points = numberColumns(def).length > 0 ? kindOf('win.points')?.start(def) : undefined
  if (won) out.unshift({ kind: 'win.points', label: `Most cards in ${zoneLabel(def, won)}`, set: { place: won, prop: '' } })
  else if (points && 'set' in points) out.push({ kind: 'win.points', label: 'Highest total' })
  out.push({ kind: 'win.nobody', label: 'No winner' })
  return out
}

/** "They can no longer draw": the draw stops being a move when its pile is empty, and the game ends when nobody can do anything. */
export function noMoreDraws(def: GameDefinition, draw: string): ModelResult {
  const block = blocksOf(def).find(b => b.id === draw)
  if (!block) return { error: 'That move is not here any more.' }
  const r = changeSettings(def, draw, { ...block.set, empty: NO_MORE })
  if ('error' in r || blocksOf(r.def).some(b => b.kind === 'end.nobody')) return r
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
  /** The winner block, or null to decide later. */
  win: string | null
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
      const e = addBlock(cur, 'end.hand', { place: a.hands, all: true })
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
        const e = blocksOf(cur).some(b => b.kind === 'end.done') ? { def: cur } : addBlock(cur, 'end.done', {})
        if ('error' in e) return e
        cur = e.def
        said = `The game ends when everyone is ${FINISHED}`
      }
    }
  }
  if (a.win) {
    const choice = winChoices(cur).find(c => c.kind === a.win)
    const label = choice?.label ?? kindOf(a.win)?.title ?? ''
    const start = kindOf(a.win)?.start(cur)
    // A limit typed here is the total's own "Best total not over", when the value is a total that has one.
    const own = a.win === 'win.beats' && a.cap !== undefined && start && 'set' in start ? String(start.set.value) : null
    if (own !== null && totalLimit(cur, own) !== undefined) cur = withLimit(cur, own, Math.trunc(a.cap as number))
    const w = chooseWinner(cur, a.win, own !== null && totalLimit(cur, own) === undefined ? { cap: Math.trunc(a.cap as number) } : choice?.set)
    if ('error' in w) return w
    cur = w.def
    also.push(`Winner: ${label}`)
  }
  return { def: cur, message: said ? withAlso(`Added: ${said}`, also) : `${also[0] ?? 'Nothing changed'}.` }
}
