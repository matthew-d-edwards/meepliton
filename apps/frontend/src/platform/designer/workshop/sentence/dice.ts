// Dice are pieces with a number of sides and a "face" value. Rolling a die sets its face; "the roll of the die" reads it back.
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { assign, call, get, isCall, isGet, isRef, lambda, ref } from './ast'

export const FACE = 'face'

/** `many`: the set is several dice, all rolled together and added up. */
export interface DieSet { id: string; zone: string; sides: number; many: boolean }

/** The sets that are dice: every piece of them has a number of sides. */
export function dieSets(def: Pick<GameDefinition, 'components'>): DieSet[] {
  return def.components.flatMap(c => {
    const sides = typeof c.props?.sides === 'number' ? c.props.sides : (c.items ?? []).length > 0 && (c.items ?? []).every(i => typeof i.props?.sides === 'number') ? Number(c.items?.[0].props?.sides) : 0
    return sides > 0 ? [{ id: c.id, zone: c.zone, sides, many: (c.items ?? []).length > 1 || Number(c.count ?? 1) > 1 }] : []
  })
}

const face = (of: string): Expr => get(ref(of), FACE)
/** What was rolled: the face of the die in its place, or all their faces added up. */
export const rollOf = (d: DieSet): Expr => (d.many ? call('sum', ref(d.zone), lambda('d', face('d'))) : get(call('last', ref(d.zone)), FACE))
/** The same, as it is written in text. */
export const rollText = (d: DieSet): string => (d.many ? `sum(${d.zone}, d => d.face)` : `last(${d.zone}).face`)
/** Roll: each die's face becomes a number from 1 to its sides. */
export const rollStep = (d: DieSet): Stmt => (d.many ? { op: 'foreach', var: 'd', in: ref(d.zone), do: [assign(face('d'), call('random', 1, d.sides))] } : assign(rollOf(d), call('random', 1, d.sides)))

const dieIn = (def: Pick<GameDefinition, 'components'>, place: unknown): DieSet | null => (isRef(place) ? dieSets(def).find(d => d.zone === (place as { name: string }).name) ?? null : null)

/** The die a node is the roll of, or null. */
export function dieOfRoll(def: Pick<GameDefinition, 'components'>, n: unknown): DieSet | null {
  if (isGet(n) && n.prop === FACE && isCall(n.target, 'last')) return dieIn(def, n.target.args[0])
  const sum = isCall(n, 'sum') ? (n as { args: unknown[] }).args : null
  const each = sum?.[1] as { body?: unknown } | undefined
  return sum && isGet(each?.body) && (each.body as { prop: string }).prop === FACE ? dieIn(def, sum[0]) : null
}

/** The die a step rolls, or null. */
export function rolledBy(def: Pick<GameDefinition, 'components'>, s: Stmt): DieSet | null {
  if (s.op === 'assign') return isCall(s.value, 'random') ? dieOfRoll(def, s.target) : null
  const one = s.op === 'foreach' && s.do.length === 1 ? s.do[0] : null
  return s.op === 'foreach' && one?.op === 'assign' && isCall(one.value, 'random') && isGet(one.target) && one.target.prop === FACE ? dieIn(def, s.in) : null
}
