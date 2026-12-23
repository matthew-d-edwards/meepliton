// A running total: what a player (or the game) keeps in a place, added up (or counted). One shape, however it is made:
// a Value's kind, a place's "Total of", or the "Highest total" winner. It is a worked-out value, so no rule ever changes it.
import type { GameDefinition, VarDef } from '../../../engine/types'
import { isNumberValue } from '../../../engine/values'

/** The pieces in `place`, added up by `prop` (a number on each piece); no `prop` counts them. */
export interface Total { place: string; prop: string; /** "Best total not over": a piece may count as one of several numbers, and the total is the largest that does not pass this. */ limit?: number }

/** The number column of a card order ("2 low … Ace high"): it ranks cards against each other, so nothing adds it up. */
export const ORDER = 'strength'

/** What the designer gave for a column with the cards, if anything. */
export const presetOf = (d: GameDefinition, prop: string): { limit: number; stop: number } | undefined => d.builder?.totals?.[prop]

/** Does any piece carry more than one number to count as in this column? */
export function hasAlternatives(d: GameDefinition, prop: string): boolean {
  const alt = (v: unknown): boolean => Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number')
  // A `product` list is one piece for each value; only a list inside it is one piece counting as several.
  return d.components.some(c => alt(c.props?.[prop]) || (c.product?.[prop] as unknown[] | undefined)?.some(alt) || (c.items ?? []).some(it => alt((it.props as Record<string, unknown> | undefined)?.[prop])))
}

/** Piece properties with a number in them, across every piece type: the one an existing total already adds up first, then columns, then values that change in play. */
export function numberProps(d: GameDefinition): string[] {
  const cols = new Set<string>()
  const vals = new Set<string>()
  const scan = (o: Record<string, unknown> | undefined): void => { for (const [k, v] of Object.entries(o ?? {})) if (typeof v === 'number' || (Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number'))) cols.add(k) }
  for (const c of d.components) {
    scan(c.props)
    scan(c.product as Record<string, unknown> | undefined)
    for (const it of c.items ?? []) scan(it.props as Record<string, unknown> | undefined)
    for (const v of c.vars ?? []) if (isNumberValue(v) && !cols.has(v.id)) vals.add(v.id)
  }
  for (const k of cols) vals.delete(k)
  const used = new Set((d.vars ?? []).map(v => readTotal(d, v)?.prop).filter((p): p is string => !!p))
  return [...[...cols, ...vals].filter(p => used.has(p)), ...cols, ...vals].filter((p, i, a) => a.indexOf(p) === i)
}

/** The number a new total should add up: one an existing total already uses, else one named like points, else the first. */
export function preferredNumber(d: GameDefinition): string {
  const list = numberProps(d).filter(p => p !== ORDER)
  const used = (d.vars ?? []).map(v => readTotal(d, v)?.prop).find((p): p is string => !!p && list.includes(p))
  return used ?? list.find(p => /point|score|value/i.test(p)) ?? list[0] ?? ''
}

const where = (d: GameDefinition, place: string): string => `${d.zones.find(z => z.id === place)?.scope === 'player' ? 'player.' : ''}${place}`

/** How the total is worked out, written the way the engine reads it. */
export const totalCompute = (d: GameDefinition, t: Total): string => (t.prop === '' ? `count(${where(d, t.place)})` : `sum(${where(d, t.place)}, c => c.${t.prop}${t.limit === undefined ? '' : `, ${t.limit}`})`)

/** The place and number a value adds up, or null when it is anything else. */
export function readTotal(d: GameDefinition, v: Pick<VarDef, 'scope' | 'compute'>): Total | null {
  if (typeof v.compute !== 'string') return null
  const m = /^(?:count\(([\w.]+)\)|sum\(([\w.]+), c => c\.(\w+)(?:, (-?\d+))?\))$/.exec(v.compute)
  if (!m) return null
  const [place, prop] = m[1] !== undefined ? [m[1], ''] : [m[2], m[3]]
  const t: Total = { place: place.replace(/^player\./, ''), prop, ...(m[4] !== undefined ? { limit: Number(m[4]) } : {}) }
  return totalCompute(d, t) === v.compute && d.zones.some(z => z.id === t.place && z.scope === v.scope) ? t : null
}

/** The total value `id` with "Best total not over" set (or cleared). */
export function withLimit(d: GameDefinition, id: string, limit: number | undefined): GameDefinition {
  return { ...d, vars: d.vars.map(v => { const t = v.id === id ? readTotal(d, v) : null; return t ? { ...v, compute: totalCompute(d, { ...t, limit }) } : v }) }
}

/** Totals over a column where some piece counts as one of several numbers, and nobody said what the best total may not pass. */
export function unlimitedTotals(d: GameDefinition): { id: string; index: number }[] {
  return d.vars.flatMap((v, index) => { const t = readTotal(d, v); return t && t.prop !== '' && t.limit === undefined && hasAlternatives(d, t.prop) ? [{ id: v.id, index }] : [] })
}

/** The value that already adds up exactly this, if there is one. */
export const findTotal = (d: GameDefinition, t: Total): VarDef | undefined => d.vars.find(v => { const r = readTotal(d, v); return r !== null && r.place === t.place && r.prop === t.prop && (t.limit === undefined || r.limit === t.limit) })

/** What is kept in a place, in the plural: the name of its kind of piece ("cards"), else "pieces". */
export const pieces = (d: GameDefinition, place: string): string => {
  const c = d.components.find(x => x.zone === place) ?? (d.components.length === 1 ? d.components[0] : undefined)
  return (c?.id ?? 'pieces').replace(/_/g, ' ').replace(/([^s])$/, '$1s')
}

/** The name of a total: "Total of points", with the place when another total already has that name. */
export function totalLabel(d: GameDefinition, t: Total): string {
  const many = pieces(d, t.place)
  const base = t.prop === '' ? many.charAt(0).toUpperCase() + many.slice(1) : `Total of ${t.prop.replace(/_/g, ' ')}`
  return d.vars.some(v => v.label === base) ? `${base} in ${d.zones.find(z => z.id === t.place)?.label || t.place}` : base
}

/** A new total value, shown on the table. */
export function totalVar(d: GameDefinition, id: string, given: Total): VarDef {
  const t: Total = { ...given, limit: given.limit ?? presetOf(d, given.prop)?.limit }
  const z = d.zones.find(x => x.id === t.place)
  const scope = z?.scope ?? 'shared'
  // A total of what some players cannot see is not shown to them either: it is seen by whoever sees the pieces (the owner of a player's own place).
  const seen = z === undefined || z.visibility === 'public' ? undefined : scope === 'player' ? 'owner' : 'hidden'
  return { id, label: totalLabel(d, t), scope, compute: totalCompute(d, t), show: true, ...(seen ? { visibility: seen } : {}) }
}

/** A place renamed: the totals named after it follow ("Total of points in Hand 2" is "\u2026 in Dealer"). */
export function relabelTotals(prev: GameDefinition, next: GameDefinition): GameDefinition {
  const renamed = next.zones.flatMap(z => { const was = prev.zones.find(x => x.id === z.id); return was && (was.label || was.id) !== (z.label || z.id) ? [{ from: ` in ${was.label || was.id}`, to: ` in ${z.label || z.id}` }] : [] })
  if (renamed.length === 0) return next
  const vars = next.vars.map(v => { const r = readTotal(next, v) ? renamed.find(x => v.label?.endsWith(x.from)) : undefined; return r && v.label ? { ...v, label: v.label.slice(0, -r.from.length) + r.to } : v })
  return vars.some((v, i) => v !== next.vars[i]) ? { ...next, vars } : next
}
