// A small rule of the piece sheet's footer: the "Per player" tick (it needs a place of the right kind to start in).
import type { ComponentSet, GameDefinition } from '../../../../engine/types'
import { uniqueId, uniqueLabel } from '../../fields'
import { dropWidgetsOf } from '../grid/gridModel'
import { namesIn } from '../blocks/movesOf'

const zonesOf = (def: GameDefinition): { id: string; scope: string }[] => (def.zones ?? []).filter(z => z.id)

/**
 * The Per player tick: the set starts in a place of the new kind. When the game has none, one is made (a "Supply" each player has, or a
 * shared one), so the tick never needs a step of its own first.
 */
export function setPerPlayer(def: GameDefinition, setId: string, on: boolean): GameDefinition {
  const cur = (def.components ?? []).find(c => c.id === setId)
  if (!cur) return def
  const want = on ? 'player' : 'shared'
  let zones = def.zones ?? []
  let zone = zones.find(z => z.id === cur.zone && z.scope === want)?.id 
    // A hidden hand holds cards: other pieces are not put in it.
    ?? zones.find(z => z.scope === want && z.id && (z.visibility !== 'owner' || cur.product !== undefined || (cur.items ?? []).length > 0))?.id
  if (!zone) {
    // The place the set leaves is dropped when nothing else uses it, so the game does not keep an empty "Supply" next to the new one.
    const old = zones.find(z => z.id === cur.zone)
    const used = old && (def.components ?? []).some(c => c.id !== setId && c.zone === old.id)
    // Named as a quoted value (a drop target, a setting) or in a script or a rule's text (a place's limit).
    const named = old && (namesIn([def.actions, def.rules, def.functions, def.procedures, def.setup, def.phases]).has(old.id)
      || JSON.stringify({ ...def, zones: [], table: undefined, components: (def.components ?? []).filter(c => c.id !== setId) }).includes(`"${old.id}"`))
    if (old && !used && !named) { zones = zones.filter(z => z.id !== old.id); def = dropWidgetsOf(def, 'zone', old.id) }
    zone = uniqueId('supply', zones.map(z => z.id))
    zones = [...zones, { id: zone, label: uniqueLabel('Supply', zones.map(z => z.label)), scope: want, visibility: 'public', layout: on ? 'row' : 'pile' }]
  }
  return { ...def, zones, components: def.components.map(c => { if (c.id !== setId) return c; const n = { ...c, zone }; if (on) n.scope = 'player'; else delete n.scope; return n }) }
}

/** A piece type that is per player must start in a place each player has (and a shared one in a shared place). One plain line, or null. */
export function startsWrong(def: GameDefinition, set: ComponentSet): string | null {
  const z = zonesOf(def).find(x => x.id === set.zone)
  if (!z) return null
  if (set.scope === 'player' && z.scope !== 'player') return 'Starts in a shared place: choose one each player has'
  if (set.scope !== 'player' && z.scope === 'player') return 'Starts in a place each player has: choose a shared one'
  return null
}
