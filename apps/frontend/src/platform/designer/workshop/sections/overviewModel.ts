// What the Rules page lists, in the order it lists it: every move under the step that allows it (in the turn's order), the moves in no step,
// every When rule. One list of moves and rules, the same one a thing's panel filters.
import type { GameDefinition } from '../../../../engine/types'
import { buildFlow } from '../flow/flowModel'

export interface Overview {
  steps: { id: string; moves: string[] }[]
  loose: string[]
  rules: string[]
}

export function overviewOf(def: GameDefinition): Overview {
  const has = new Set(def.actions.map(a => a.id))
  const steps = buildFlow(def).order.flatMap(id => {
    const ph = def.phases.find(p => p.id === id)
    return ph ? [{ id, moves: (ph.actions ?? []).filter(a => has.has(a)) }] : []
  })
  const placed = new Set(def.phases.flatMap(p => p.actions ?? []))
  return { steps, loose: def.actions.filter(a => !placed.has(a.id)).map(a => a.id), rules: (def.rules ?? []).map(r => r.id) }
}
