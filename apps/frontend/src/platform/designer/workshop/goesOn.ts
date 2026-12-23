// What ends a go that carries on: a button they press, or a total going over its limit. One answer, written the same way whether the move is
// being made or its "Ends turn" was switched off later; and the moves that still need it asked.
import type { ActionDef, GameDefinition } from '../../../engine/types'
import { addBlock, blockById, blocksOf, changeSettings, moveOfBlock } from './blocks/blockModel'
import * as C from './commands'
import { FINISHED, doneAdded, doneStep, endsTurn, ensureDone } from './blocks/turn'
import { withTotals } from './makeModel'
import { ref } from './sentence/ast'
import { MOVE, isPlayer } from './blocks/mech/move'
import { OVER } from './blocks/mech/over'
import { readTotal, withLimit } from './total'

export interface GoesOn {
  /** The button that ends their go. */
  finish: string
  /** Going over this total also ends it (and the move is only allowed while it is not); null leaves that out. */
  limit: number | null
}

export interface GoesOnInfo {
  /** A button already there that ends their go. */
  button: string | null
  /** Another move already there that ends their go (a card played), so no button has to be made. */
  other: string | null
  /** The player's total with a best-total limit that this move adds to. */
  total: { id: string; label: string; limit: number } | null
}

/** `to` is the player place the move adds to; with none there is no total to watch. */
export function goesOnInfo(def: GameDefinition, moveId: string | undefined, to: string | undefined): GoesOnInfo {
  const sim = withTotals(def).def
  const v = to === undefined ? undefined : sim.vars.find(x => { const t = x.scope === 'player' ? readTotal(sim, x) : null; return t?.limit !== undefined && t.place === to })
  const enders = def.actions.filter(a => a.id !== moveId && endsTurn(a.effect))
  const plain = (a: ActionDef): boolean => (a.params ?? []).length === 0
  const name = (a: ActionDef | undefined): string | null => (a ? a.label || a.id : null)
  return { button: name(enders.find(plain)), other: name(enders[0]), total: v ? { id: v.id, label: v.label || v.id, limit: readTotal(sim, v)?.limit as number } : null }
}

const overRule = (def: GameDefinition, id: string): boolean => (def.rules ?? []).some(r => r.on === 'changed' && r.of === `player.${id}`)

/** The answer written for the move `moveId` (made by the block `blockId`, or plain rules), and what was written. */
export function applyGoesOn(def: GameDefinition, moveId: string, blockId: string | undefined, to: string | undefined, a: GoesOn): { def: GameDefinition; also: string[] } {
  const info = goesOnInfo(def, moveId, to)
  const also: string[] = []
  let out = def
  const finish = a.finish.trim() || (info.other ? '' : 'Done')
  if (!info.button && finish) {
    const base = ensureDone(out)
    const b = C.addMoveWith(base, { label: finish, make: () => doneStep(ref('me')) }, def.phases.find(p => p.actions?.includes(moveId))?.id)
    if (b) { also.push(`${finish} button (finished for this round)`, ...doneAdded(out, base)); out = b.def }
  }
  const t = withTotals(out)
  out = t.def
  also.push(...t.added)
  const total = info.total
  if (!total) return { def: out, also }
  const block = blockId ? blockById(out, blockId) : undefined
  if (a.limit !== null && a.limit !== total.limit) out = withLimit(out, total.id, a.limit)
  if (block) { const c = changeSettings(out, block.id, { ...block.set, overAsked: total.id }); if (!('error' in c)) out = c.def }
  if (a.limit !== null) {
    if (!overRule(out, total.id)) { const r = addBlock(ensureDone(out), OVER, { value: total.id }); if (!('error' in r)) out = r.def }
    also.push(`When ${total.label} goes over ${a.limit}: ${FINISHED}`)
  }
  return { def: out, also }
}

/** Takes that keep the turn and still have nothing (or not yet everything) that ends it: each is asked again from the to-do list and on its panel. */
export function neverStops(def: GameDefinition): { moveId: string; from: string; to: string }[] {
  return blocksOf(def).flatMap(b => {
    const moveId = moveOfBlock(def, b)?.id
    const { from, to } = b.set
    // A take that keeps the turn: from a shared place, one at a time (filling up stops by itself).
    if (b.kind !== MOVE || b.set.endsTurn !== false || b.set.onlyStuck === true || b.set.many === 'fill' || typeof from !== 'string' || typeof to !== 'string' || isPlayer(def, from) || !def.zones.some(z => z.id === to) || !moveId) return []
    const info = goesOnInfo(def, moveId, to)
    const stopped = info.total !== null && overRule(def, info.total.id)
    const open = (info.total !== null && !stopped && b.set.overAsked !== info.total.id) || (!info.other && !stopped)
    return open ? [{ moveId, from, to }] : []
  })
}
