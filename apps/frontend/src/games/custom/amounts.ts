// Amounts inputs (section 30.3): a whole number for each kind, within each kind's range and the total's.
import type { ActionInput, Json } from '../../engine/types'

export interface Kind { key: string; label: string; min: number; max: number }

export const isAmounts = (input: ActionInput): boolean => input.kind === 'amounts'

/** The kinds on offer, each with its own range. */
export function amountKinds(input: ActionInput): Kind[] {
  return (input.candidates ?? []).map(c => ({
    key: String(c.value),
    label: c.label,
    min: Math.max(0, Math.floor(c.min ?? 0)),
    max: Math.max(0, Math.floor(c.max ?? 0)),
  }))
}

/** What the amounts must add up to. */
export function amountTotals(input: ActionInput, kinds: readonly Kind[] = amountKinds(input)): { min: number; max: number } {
  const most = kinds.reduce((n, k) => n + k.max, 0)
  const max = Math.min(Math.floor(input.max ?? most), most)
  const min = Math.max(0, Math.floor(input.min ?? 0))
  return { min, max: Math.max(min, max) }
}

/** The amounts picked, kind by kind; kinds left out count as 0. Only whole numbers are read. */
export function amountValues(value: Json | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [k, v] of Object.entries(value)) if (typeof v === 'number' && Number.isInteger(v) && v > 0) out[k] = v
  return out
}

export const amountTotal = (value: Json | undefined): number => Object.values(amountValues(value)).reduce((n, v) => n + v, 0)

/** The amounts to start from: each kind's least. */
export function initialAmounts(input: ActionInput): Record<string, number> {
  const out: Record<string, number> = {}
  for (const k of amountKinds(input)) if (k.min > 0) out[k.key] = k.min
  return out
}

/** The value with one kind set (0 leaves it out), within that kind's range. */
export function withAmount(value: Json | undefined, kind: Kind, n: number): Record<string, number> {
  const next = amountValues(value)
  const c = Math.min(Math.max(Math.round(n), kind.min), kind.max)
  if (c > 0) next[kind.key] = c
  else delete next[kind.key]
  return next
}

/** How far a kind may still go up: its own most, and what the total has left. */
export function roomFor(input: ActionInput, value: Json | undefined, kind: Kind): number {
  const have = amountValues(value)[kind.key] ?? 0
  const left = amountTotals(input).max - amountTotal(value)
  return Math.max(0, Math.min(kind.max - have, left))
}

/** Why the amounts cannot be sent yet; null when they can. */
export function amountsProblem(input: ActionInput, value: Json | undefined): string | null {
  const total = amountTotal(value)
  const { min, max } = amountTotals(input)
  if (total < min) return `${input.label}: ${total} of ${min === max ? min : `at least ${min}`}`
  if (total > max) return `${input.label}: at most ${max}`
  const have = amountValues(value)
  for (const k of amountKinds(input)) {
    const n = have[k.key] ?? 0
    if (n < k.min || n > k.max) return `${input.label}: ${k.label} from ${k.min} to ${k.max}`
  }
  return null
}

/** Plain text for a value the game stores or sends back: a map (`{ "$map": [[kind, n], ...] }`) or an object of amounts. "clay 1, reed 1". */
export function amountsText(value: Json): string | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const entries: [string, Json][] = Array.isArray(value.$map)
    ? value.$map.flatMap(e => (Array.isArray(e) && e.length === 2 ? [[String(e[0]), e[1]] as [string, Json]] : []))
    : Object.entries(value)
  const parts = entries.filter(([, n]) => typeof n === 'number' && n > 0).map(([k, n]) => `${k} ${n}`)
  return parts.length > 0 ? parts.join(', ') : 'nothing'
}
