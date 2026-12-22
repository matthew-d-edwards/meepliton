// Dice are pieces with a number of sides and a "face" value. Rolling a die sets its face; "the roll of the die" reads it back.
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { assign, call, get, isCall, isGet, isRef, ref } from './ast'

export const FACE = 'face'

export interface DieSet { id: string; zone: string; sides: number }

/** The sets that are dice: every piece of them has a number of sides. */
export function dieSets(def: Pick<GameDefinition, 'components'>): DieSet[] {
  return def.components.flatMap(c => {
    const sides = typeof c.props?.sides === 'number' ? c.props.sides : (c.items ?? []).length > 0 && (c.items ?? []).every(i => typeof i.props?.sides === 'number') ? Number(c.items?.[0].props?.sides) : 0
    return sides > 0 ? [{ id: c.id, zone: c.zone, sides }] : []
  })
}

/** What was rolled: the face of the die on top of its place. */
export const rollOf = (d: DieSet): Expr => get(call('last', ref(d.zone)), FACE)
/** Roll it: its face becomes a number from 1 to its sides. */
export const rollStep = (d: DieSet): Stmt => assign(rollOf(d), call('random', 1, d.sides))

/** The die a node is the roll of, or null. */
export function dieOfRoll(def: Pick<GameDefinition, 'components'>, n: unknown): DieSet | null {
  if (!isGet(n) || n.prop !== FACE || !isCall(n.target, 'last') || !isRef(n.target.args[0])) return null
  const zone = (n.target.args[0] as { name: string }).name
  return dieSets(def).find(d => d.zone === zone) ?? null
}
