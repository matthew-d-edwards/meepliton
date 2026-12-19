// The shape of a question a block asks, and what makes a game "blank".
import type { GameDefinition } from '../../../engine/types'

export type Question =
  | { id: string; label: string; kind: 'choice'; options: { value: string; label: string }[]; default: string; hint?: string }
  | { id: string; label: string; kind: 'number'; min: number; max: number; default: number; hint?: string }
  | { id: string; label: string; kind: 'multi'; options: { value: string; label: string }[]; default: string[]; hint?: string }
  | { id: string; label: string; kind: 'yesno'; default: boolean; hint?: string }

/** True for the untouched game the list page makes for "New game": nothing in it. */
export function isBlankTemplate(def: GameDefinition): boolean {
  return def.actions.length === 0 && def.components.length === 0 && (def.zones ?? []).length === 0 && def.phases.every(p => (p.actions ?? []).length === 0) && !(def.meta.description ?? '').trim() && !def.extends
}
