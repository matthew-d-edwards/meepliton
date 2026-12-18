// The only place in the frontend that knows version 1 of the definition format (engine-core-format.md, 32.1).
// A definition that is still version 1 (a saved game) is respelled once, on the way in; everything else reads version 2.
// It mirrors the engine's own in-memory step: `vars[i].scope: "global"` becomes `"shared"`, and `components[i].perPlayer: true`
// becomes `components[i].scope: "player"` (false drops out). `builder` and every other key are carried across untouched.
import type { GameDefinition } from './types'

type Entry = Record<string, unknown>
const isEntry = (v: unknown): v is Entry => typeof v === 'object' && v !== null && !Array.isArray(v)

function respellVar(v: unknown): unknown {
  return isEntry(v) && v.scope === 'global' ? { ...v, scope: 'shared' } : v
}

function respellComponent(c: unknown): unknown {
  if (!isEntry(c) || !('perPlayer' in c)) return c
  const { perPlayer, ...rest } = c
  if (perPlayer === true) return { ...rest, scope: 'player' }
  if (perPlayer === false || perPlayer === undefined) return rest
  return { ...rest, scope: perPlayer } // not true or false: left for the engine to say so, about `scope`
}

/** The definition at version 2 (the same object when it already is, or has no version 1 to upgrade). */
export function upgradeDefinition(def: GameDefinition): GameDefinition {
  const o = def as unknown as Entry
  if (o.schemaVersion !== 1) return def
  const out: Entry = { ...o, schemaVersion: 2 }
  if (Array.isArray(o.vars)) out.vars = o.vars.map(respellVar)
  if (Array.isArray(o.components)) out.components = o.components.map(respellComponent)
  return out as unknown as GameDefinition
}
