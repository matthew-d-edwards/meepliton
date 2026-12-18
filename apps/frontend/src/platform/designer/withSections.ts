// Add-on definitions (`extends`) leave out the lists a whole game must have. The editor reads them everywhere, so a definition is
// given empty lists on the way in (`withSections`) and the lists that were absent and are still empty are dropped again on the way
// out (`stripAbsent`), so opening an add-on changes nothing that is stored.
import type { GameDefinition } from '../../engine/types'

export type SectionKey = 'components' | 'zones' | 'vars' | 'phases' | 'actions'
export const SECTION_KEYS: readonly SectionKey[] = ['components', 'zones', 'vars', 'phases', 'actions']

/** The lists this definition does not carry. */
export function absentSections(d: GameDefinition): SectionKey[] {
  const o = d as unknown as Record<string, unknown>
  return SECTION_KEYS.filter(k => !Array.isArray(o[k]))
}

/** The same definition with every missing list set to `[]` (the same object when none is missing). */
export function withSections(d: GameDefinition): GameDefinition {
  const missing = absentSections(d)
  if (missing.length === 0) return d
  const out: Record<string, unknown> = { ...(d as unknown as Record<string, unknown>) }
  for (const k of missing) out[k] = []
  return out as unknown as GameDefinition
}

/** Drops the listed lists where they are empty, so a definition that was never touched is stored as it was loaded. */
export function stripAbsent(d: GameDefinition, absent: readonly SectionKey[]): GameDefinition {
  if (absent.length === 0) return d
  const o = d as unknown as Record<string, unknown>
  const drop = absent.filter(k => Array.isArray(o[k]) && (o[k] as unknown[]).length === 0)
  if (drop.length === 0) return d
  const out: Record<string, unknown> = { ...o }
  for (const k of drop) delete out[k]
  return out as unknown as GameDefinition
}
