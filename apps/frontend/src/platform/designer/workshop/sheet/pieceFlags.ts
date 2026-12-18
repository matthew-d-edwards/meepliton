// Two small rules of the piece sheet's footer: the "Per player" tick (it needs a place of the right kind to start in), and yes/no values
// ("crowned", "revealed") that a piece type carries and rules can switch. A yes/no value is a declared `state` entry, so it is the same
// thing the Promote tile and rule cards already read.
import type { ComponentSet, GameDefinition } from '../../../../engine/types'
import { isToggleValue, valueIds } from '../../../../engine/values'
import { sanitizeProp } from './sheetModel'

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

const RESERVED = new Set(['owner', 'id', 'zone', 'count', 'name'])

/** The yes/no values of a piece type. */
export function flagsOf(set: ComponentSet): string[] {
  return (set.vars ?? []).filter(isToggleValue).map(v => v.id)
}

/** Adds a yes/no value that starts as "no". An error is a plain reason. */
export function addFlag(set: ComponentSet, text: string, columns: string[]): { set: ComponentSet } | { error: string } {
  const name = sanitizeProp(text)
  if (name === '') return { error: 'Give it a name' }
  if (RESERVED.has(name) || columns.includes(name) || valueIds(set.vars).includes(name)) return { error: 'That name is taken' }
  return { set: { ...set, vars: [...(set.vars ?? []), { id: name, type: 'toggle', initial: false }] } }
}

export function removeFlag(set: ComponentSet, name: string): ComponentSet {
  const vars = (set.vars ?? []).filter(v => v.id !== name)
  const n: ComponentSet = { ...set, vars }
  if (vars.length === 0) delete n.vars
  return n
}
