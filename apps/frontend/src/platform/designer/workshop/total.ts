// A running total: what a player (or the game) keeps in a place, added up (or counted). One shape, however it is made:
// a Value's kind, a place's "Total of", or the "Highest total" winner. It is a worked-out value, so no rule ever changes it.
import type { GameDefinition, VarDef } from '../../../engine/types'
import { isNumberValue } from '../../../engine/values'

/** The pieces in `place`, added up by `prop` (a number on each piece); no `prop` counts them. */
export interface Total { place: string; prop: string }

/** Piece properties with a number in them, across every piece type. */
export function numberProps(d: GameDefinition): string[] {
  const out = new Set<string>()
  const scan = (o: Record<string, unknown> | undefined): void => { for (const [k, v] of Object.entries(o ?? {})) if (typeof v === 'number' || (Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number'))) out.add(k) }
  for (const c of d.components) {
    scan(c.props)
    scan(c.product as Record<string, unknown> | undefined)
    for (const it of c.items ?? []) scan(it.props as Record<string, unknown> | undefined)
    for (const v of c.vars ?? []) if (isNumberValue(v)) out.add(v.id)
  }
  return [...out]
}

const where = (d: GameDefinition, place: string): string => `${d.zones.find(z => z.id === place)?.scope === 'player' ? 'player.' : ''}${place}`

/** How the total is worked out, written the way the engine reads it. */
export const totalCompute = (d: GameDefinition, t: Total): string => (t.prop === '' ? `count(${where(d, t.place)})` : `sum(${where(d, t.place)}, c => c.${t.prop})`)

/** The place and number a value adds up, or null when it is anything else. */
export function readTotal(d: GameDefinition, v: Pick<VarDef, 'scope' | 'compute'>): Total | null {
  if (typeof v.compute !== 'string') return null
  const m = /^(?:count\(([\w.]+)\)|sum\(([\w.]+), c => c\.(\w+)\))$/.exec(v.compute)
  if (!m) return null
  const [place, prop] = m[1] !== undefined ? [m[1], ''] : [m[2], m[3]]
  const t: Total = { place: place.replace(/^player\./, ''), prop }
  return totalCompute(d, t) === v.compute && d.zones.some(z => z.id === t.place && z.scope === v.scope) ? t : null
}

/** The value that already adds up exactly this, if there is one. */
export const findTotal = (d: GameDefinition, t: Total): VarDef | undefined => d.vars.find(v => v.compute === totalCompute(d, t) && readTotal(d, v) !== null)

/** The name of a total: "Total of points", with the place when another total already has that name. */
export function totalLabel(d: GameDefinition, t: Total): string {
  const base = t.prop === '' ? 'Pieces' : `Total of ${t.prop.replace(/_/g, ' ')}`
  return d.vars.some(v => v.label === base) ? `${base} in ${d.zones.find(z => z.id === t.place)?.label || t.place}` : base
}

/** A new total value, shown on the table. */
export function totalVar(d: GameDefinition, id: string, t: Total): VarDef {
  const z = d.zones.find(x => x.id === t.place)
  const scope = z?.scope ?? 'shared'
  // A total of what some players cannot see is not shown to them either: it is seen by whoever sees the pieces (the owner of a player's own place).
  const seen = z === undefined || z.visibility === 'public' ? undefined : scope === 'player' ? 'owner' : 'hidden'
  return { id, label: totalLabel(d, t), scope, compute: totalCompute(d, t), show: true, ...(seen ? { visibility: seen } : {}) }
}
