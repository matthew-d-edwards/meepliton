// Small helpers the library mechanics share: reading settings, listing places and columns. Nothing here writes to a definition.
import type { ComponentSet, GameDefinition, Json, ZoneDef } from '../../../../../engine/types'
import type { Question } from '../../recipes'
import type { Settings } from '../types'
import { propsOf } from './verbs'

export const str = (s: Settings, k: string, d = ''): string => (typeof s[k] === 'string' ? (s[k] as string) : d)
export const bool = (s: Settings, k: string, d: boolean): boolean => (typeof s[k] === 'boolean' ? (s[k] as boolean) : d)
export const int = (s: Settings, k: string, d: number): number => { const v = Number(s[k]); return Number.isFinite(v) ? Math.trunc(v) : d }
export const strs = (s: Settings, k: string): string[] => (Array.isArray(s[k]) ? (s[k] as Json[]).filter((x): x is string => typeof x === 'string') : [])
export const opts = (list: { id: string; label?: string }[]): { value: string; label: string }[] => list.map(x => ({ value: x.id, label: x.label || x.id }))
export const text = (s: string): string => JSON.stringify(s)

export const shared = (d: GameDefinition): ZoneDef[] => (d.zones ?? []).filter(z => z.scope === 'shared')
export const mine = (d: GameDefinition): ZoneDef[] => (d.zones ?? []).filter(z => z.scope === 'player')
export const hasZone = (d: GameDefinition, id: string, scope: 'shared' | 'player'): boolean => (d.zones ?? []).some(z => z.id === id && z.scope === scope)
export const pickZone = (list: ZoneDef[], pref: RegExp, not = ''): string => (list.find(z => z.id !== not && pref.test(z.id)) ?? list.find(z => z.id !== not) ?? list[0])?.id ?? ''
export const labelOf = (list: { id: string; label?: string }[], id: string): string => list.find(x => x.id === id)?.label || id

/** Every property name a piece type carries (suit, rank...), across all piece types. */
export function columnsOf(d: GameDefinition): string[] {
  const out: string[] = []
  for (const c of d.components ?? []) for (const k of propsOf(c)) if (!out.includes(k)) out.push(k)
  return out
}

/** The values a column takes, in the order the sheet lists them, as they are stored (numbers stay numbers). */
export function rawValues(d: GameDefinition, prop: string): Json[] {
  const out: Json[] = []
  const add = (v: unknown): void => { if (v !== undefined && v !== null && !Array.isArray(v) && typeof v !== 'object' && !out.includes(v as Json)) out.push(v as Json) }
  for (const c of d.components ?? []) {
    const set: ComponentSet = c
    for (const v of set.product?.[prop] ?? []) add(v)
    for (const it of set.items ?? []) add(it.props?.[prop])
    add(set.props?.[prop])
  }
  return out
}

export const choice = (id: string, label: string, options: { value: string; label: string }[], def: string): Question => ({ id, label, kind: 'choice', options, default: def })
export const number = (id: string, label: string, min: number, max: number, def: number): Question => ({ id, label, kind: 'number', min, max, default: def })
export const yesno = (id: string, label: string, def: boolean): Question => ({ id, label, kind: 'yesno', default: def })
