// A small rule of the piece sheet's footer: the "Per player" tick (it needs a place of the right kind to start in).
import type { ComponentSet, GameDefinition } from '../../../../engine/types'

const zonesOf = (def: GameDefinition): { id: string; scope: string }[] => (def.zones ?? []).filter(z => z.id)

/** Why the Per player tick cannot be flipped, or null when it can. */
export function perPlayerBlock(def: GameDefinition, set: ComponentSet): string | null {
  const want = set.scope === 'player' ? 'shared' : 'player'
  if (zonesOf(def).some(z => z.scope === want)) return null
  return want === 'player' ? 'Add a place each player has first' : 'Add a shared place first'
}

/** A piece type that is per player must start in a place each player has (and a shared one in a shared place). One plain line, or null. */
export function startsWrong(def: GameDefinition, set: ComponentSet): string | null {
  const z = zonesOf(def).find(x => x.id === set.zone)
  if (!z) return null
  if (set.scope === 'player' && z.scope !== 'player') return 'Starts in a shared place: choose one each player has'
  if (set.scope !== 'player' && z.scope === 'player') return 'Starts in a place each player has: choose a shared one'
  return null
}
