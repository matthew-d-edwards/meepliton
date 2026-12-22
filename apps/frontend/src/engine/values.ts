// Reading the one value declaration (format reference, 33.1): every thing lists its values in a `vars` list.
import type { BoardDef, ComponentSet, GameDefinition, ValueDef, VarDef, ValueVisibility, ZoneDef, ZoneScope, ZoneVisibility } from './types'

/** Names of the values on a piece type, a zone or a board (`on` narrows a board to its spaces or its links). */
export function valueIds(vars: readonly ValueDef[] | undefined, on?: 'space' | 'link'): string[] {
  return (vars ?? []).filter(v => on === undefined || (v.on === 'link') === (on === 'link')).map(v => v.id)
}

/** The value called `id`, if the thing has one. */
export function valueNamed(vars: readonly ValueDef[] | undefined, id: string): ValueDef | undefined {
  return (vars ?? []).find(v => v.id === id)
}

/** A yes/no value: declared as a toggle, or a bare value that starts as true or false. */
export const isToggleValue = (v: ValueDef): boolean => v.type === 'toggle' || (v.type === undefined && typeof v.initial === 'boolean')

/** A number value: declared as a number, or a bare value that starts as one. */
export const isNumberValue = (v: ValueDef): boolean => v.type === 'number' || (v.type === undefined && typeof v.initial === 'number')

/** Board values with the space values first, then those on links (the order the engine writes them). */
export function spacesThenLinks(vars: readonly ValueDef[]): ValueDef[] {
  return [...vars.filter(v => v.on !== 'link'), ...vars.filter(v => v.on === 'link')]
}

/** The thing a value list belongs to: a piece type, a zone (`place`), a board, or the game itself (`game`, whose `id` is `shared` or `player`). */
export interface ValueOwner { kind: 'piece' | 'place' | 'board' | 'game'; id: string }

type Holder = { id: string; vars?: ValueDef[] }
const holders = (def: GameDefinition, o: Exclude<ValueOwner, { kind: 'game' }>): Holder[] => (o.kind === 'piece' ? def.components : o.kind === 'place' ? def.zones : def.boards ?? [])

/** The values of one piece type, zone or board. */
export function valuesOf(def: GameDefinition, o: ValueOwner): ValueDef[] {
  if (o.kind === 'game') return def.vars.filter(v => v.scope === o.id) as ValueDef[]
  return holders(def, o).find(h => h.id === o.id)?.vars ?? []
}

/** The definition with that thing's values replaced; an empty list is left unwritten. A board keeps space values before link values. */
export function withValues(def: GameDefinition, o: ValueOwner, vars: ValueDef[]): GameDefinition {
  if (o.kind === 'game') {
    // The list keeps its place among the game's values; entries added after it go last.
    const mine = vars as VarDef[]
    let k = 0
    const kept = def.vars.flatMap(v => (v.scope !== o.id ? [v] : k < mine.length ? [mine[k++]] : []))
    return { ...def, vars: [...kept, ...mine.slice(k)].map(v => ({ ...v, scope: v.scope ?? (o.id as VarDef['scope']) })) }
  }
  const list = o.kind === 'board' ? spacesThenLinks(vars) : vars
  const put = <T extends Holder>(items: T[]): T[] => items.map(h => {
    if (h.id !== o.id) return h
    const n: Holder = { ...h, vars: list }
    if (list.length === 0) delete n.vars
    return n as typeof h
  })
  if (o.kind === 'piece') return { ...def, components: put(def.components) }
  if (o.kind === 'place') return { ...def, zones: put(def.zones) }
  return { ...def, boards: put(def.boards ?? []) }
}

/** Values a viewer-only setting cannot stay on once the owner is shared: "owner" has nobody to mean. */
export function valuesAfterWhose(vars: ValueDef[] | undefined, whose: 'shared' | 'player'): ValueDef[] | undefined {
  if (whose === 'player' || !vars?.some(v => v.visibility === 'owner')) return vars
  return vars.map(v => {
    if (v.visibility !== 'owner') return v
    const n = { ...v }
    delete n.visibility
    return n
  })
}

/** A zone with its who-sees settings tidied: public counts are left unwritten, and "owner" goes from its values where nobody owns it. */
export function withZoneWho(z: ZoneDef): ZoneDef {
  const n = { ...z }
  if (n.counts === 'public') delete n.counts
  const vars = valuesAfterWhose(n.vars, n.scope)
  if (vars) n.vars = vars
  return n
}

/** A board with its who-sees settings set; the defaults (shared, public, public) are left unwritten. */
export function withBoardWho(b: BoardDef, scope: ZoneScope, visibility: ZoneVisibility, counts: ValueVisibility): BoardDef {
  const n = { ...b }
  if (scope === 'shared') delete n.scope; else n.scope = scope
  if (visibility === 'public') delete n.visibility; else n.visibility = visibility
  if (counts === 'public') delete n.counts; else n.counts = counts
  const vars = valuesAfterWhose(n.vars, scope)
  if (vars) n.vars = vars
  return n
}

/** The columns of a piece type's sheet (its product keys and fixed properties): a changeable value of the same piece may not share a name with one. */
export function columnNamesOf(set: ComponentSet | undefined): string[] {
  return [...new Set([...Object.keys(set?.product ?? {}), ...Object.keys(set?.props ?? {}), ...(set?.items ?? []).flatMap(it => Object.keys(it.props ?? {}))])]
}
