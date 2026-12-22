// What ends a go that carries on: a button they press, or a total going over its limit. One answer, written the same way whether the move is
// being made or its "Ends turn" was switched off later; and the moves that still need it asked.
import type { ActionDef, GameDefinition, Json, Script } from '../../../engine/types'
import { blockById, blocksOf, changeSettings } from './blocks/blockModel'
import * as C from './commands'
import { FINISHED, doneAdded, doneStep, ensureDone } from './done'
import { withTotals } from './makeModel'
import { bin, get, ref } from './sentence/ast'
import { eventsOf } from './sentence/objectMenu'
import { DEFAULT_LIMIT, readTotal, withLimit } from './total'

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

/** Does the script pass the turn or finish the player? */
function endsGo(s: Script | undefined): boolean {
  if (typeof s === 'string') return /\bcurrent\s*=[^=]|\.done\s*=\s*true/.test(s)
  const walk = (n: unknown): boolean => {
    if (Array.isArray(n)) return n.some(walk)
    if (n === null || typeof n !== 'object') return false
    const x = n as { op?: unknown; target?: { name?: unknown; prop?: unknown } }
    return (x.op === 'assign' && (x.target?.name === 'current' || x.target?.prop === 'done')) || Object.values(n).some(walk)
  }
  return walk(s)
}

/** `to` is the player place the move adds to; with none there is no total to watch. */
export function goesOnInfo(def: GameDefinition, moveId: string | undefined, to: string | undefined): GoesOnInfo {
  const sim = withTotals(def).def
  const v = to === undefined ? undefined : sim.vars.find(x => { const t = x.scope === 'player' ? readTotal(sim, x) : null; return t?.limit !== undefined && t.place === to })
  const enders = def.actions.filter(a => a.id !== moveId && endsGo(a.effect))
  const plain = (a: ActionDef): boolean => (a.params ?? []).length === 0
  const name = (a: ActionDef | undefined): string | null => (a ? a.label || a.id : null)
  return { button: name(enders.find(plain)), other: name(enders[0]), total: v ? { id: v.id, label: v.label || v.id, limit: readTotal(sim, v)?.limit ?? DEFAULT_LIMIT } : null }
}

const overRule = (def: GameDefinition, id: string): boolean => (def.rules ?? []).some(r => r.on === 'changed' && r.of === `player.${id}`)

/** The answer written for the move `moveId` (made by the block `blockId`, or plain rules), and what was written. */
export function applyGoesOn(def: GameDefinition, moveId: string, blockId: string | undefined, to: string | undefined, a: GoesOn): { def: GameDefinition; also: string[] } {
  const info = goesOnInfo(def, moveId, to)
  const also: string[] = []
  let out = def
  const finish = a.finish.trim() || (info.other ? '' : 'Finish')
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
  const set: Record<string, Json> = { ...(block?.set ?? {}), overAsked: total.id }
  if (a.limit !== null) {
    if (a.limit !== total.limit) out = withLimit(out, total.id, a.limit)
    const only = { when: bin('<', get(ref('me'), total.id), a.limit + 1), message: 'You cannot do that now.' }
    if (block) set.only = [...(Array.isArray(block.set.only) ? block.set.only : []), only as unknown as Json]
    else out = { ...out, actions: out.actions.map(x => (x.id === moveId ? { ...x, require: [...(x.require ?? []), only] } : x)) }
  }
  if (block) { const c = changeSettings(out, block.id, set); if (!('error' in c)) out = c.def }
  if (a.limit !== null) {
    if (!overRule(out, total.id)) out = eventsOf(out, { kind: 'value', id: total.id }).find(e => e.id === 'over')?.run(out)?.def ?? out
    const move = out.actions.find(x => x.id === moveId)
    also.push(`${move?.label || 'It'} only while ${total.label} is under ${a.limit + 1}`, `When ${total.label} goes over ${a.limit}: ${FINISHED}`)
  }
  return { def: out, also }
}

/** Draws that keep the turn and still have nothing (or not yet everything) that ends it: each is asked again from the to-do list and on its panel. */
export function neverStops(def: GameDefinition): { moveId: string; from: string; to: string }[] {
  return blocksOf(def).flatMap(b => {
    const moveId = b.owns.actions?.[0]
    const { from, to } = b.set
    if (b.kind !== 'verb.draw' || b.set.endsTurn !== false || b.set.onlyStuck === true || typeof from !== 'string' || typeof to !== 'string' || !moveId || !def.actions.some(a => a.id === moveId)) return []
    const info = goesOnInfo(def, moveId, to)
    const stopped = info.total !== null && overRule(def, info.total.id)
    const open = (info.total !== null && !stopped && b.set.overAsked !== info.total.id) || (!info.other && !stopped)
    return open ? [{ moveId, from, to }] : []
  })
}
