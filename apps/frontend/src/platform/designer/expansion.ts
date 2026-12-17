import type { GameDefinition } from '../../engine/types'

interface HasId { id: string }

function merge<T extends HasId>(section: string, own: T[] | undefined, base: T[] | undefined, removed: Set<string>): T[] {
  const mine = own ?? []
  return [...(base ?? []).filter(b => !removed.has(`${section}/${b.id}`) && !mine.some(o => o.id === b.id)), ...mine]
}

/**
 * Section 16.3 in miniature: the lists the editor offers names from (zones to start in, actions
 * to allow, values to watch) include the base game's elements that this expansion keeps.
 * It is only used for choosing names; the platform does the real merge when a table is created.
 */
export function mergeForNames(def: GameDefinition, base: GameDefinition | null): GameDefinition {
  if (!def.extends || !base) return def
  const removed = new Set(def.remove ?? [])
  const out: GameDefinition = {
    ...def,
    components: merge('components', def.components, base.components, removed),
    zones: merge('zones', def.zones, base.zones, removed),
    vars: merge('vars', def.vars, base.vars, removed),
    phases: merge('phases', def.phases, base.phases, removed),
    actions: merge('actions', def.actions, base.actions, removed),
  }
  if (def.boards || base.boards) out.boards = merge('boards', def.boards, base.boards, removed)
  if (def.functions || base.functions) out.functions = merge('functions', def.functions, base.functions, removed)
  if (def.procedures || base.procedures) out.procedures = merge('procedures', def.procedures, base.procedures, removed)
  if (def.rules || base.rules) out.rules = merge('rules', def.rules, base.rules, removed)
  return out
}
