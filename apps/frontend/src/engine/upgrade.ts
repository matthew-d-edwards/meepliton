// The only place in the frontend that knows the older versions of the definition format (engine-core-format.md, 32.1).
// A definition of an older version (a saved game) is respelled once, on the way in; everything else reads version 3.
// It mirrors the engine's own in-memory steps (src/Meepliton.Engine/Model/SchemaUpgrade.cs):
//   1 -> 2  `vars[i].scope: "global"` becomes `"shared"`; `components[i].perPlayer: true` becomes `scope: "player"` (false drops out).
//   2 -> 3  `state` on a piece type, zone or board, and `linkState` on a board, become entries of a `vars` list (a declaration
//           object keeps its keys); a space's or link's own `state` becomes `initial`.
// `builder`, rule text and every other key are carried across untouched.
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

/** A `state` / `linkState` object as entries of a `vars` list, appended after any the thing already has. */
function declare(entry: unknown, key: 'state' | 'linkState'): unknown {
  if (!isEntry(entry) || !(key in entry)) return entry
  const { [key]: written, ...rest } = entry
  if (written === undefined || written === null) return rest
  if (!isEntry(written)) return { ...rest, vars: rest.vars ?? written } // not an object: left for the engine to say so, about `vars`
  const list = Array.isArray(rest.vars) ? [...rest.vars] : []
  for (const [id, value] of Object.entries(written)) {
    const declared: Entry = { id }
    if (key === 'linkState') declared.on = 'link'
    if (isEntry(value) && 'type' in value) {
      for (const [k, v] of Object.entries(value)) if (k !== 'id' && k !== 'on') declared[k] = v
    } else declared.initial = value
    list.push(declared)
  }
  return { ...rest, vars: list }
}

/** A space's or link's starting values were `state`; they are `initial` now. */
function starts(board: Entry, section: 'spaces' | 'links'): unknown {
  const list = board[section]
  if (!Array.isArray(list)) return list
  return list.map(p => {
    if (!isEntry(p) || !('state' in p)) return p
    const { state, ...rest } = p
    return { ...rest, initial: state }
  })
}

function respellBoard(b: unknown): unknown {
  if (!isEntry(b)) return b
  const out = declare(declare(b, 'state'), 'linkState') as Entry
  const next: Entry = { ...out }
  if ('spaces' in out) next.spaces = starts(out, 'spaces')
  if ('links' in out) next.links = starts(out, 'links')
  return next
}

/** The definition at version 3 (the same object when it already is, or has no version to upgrade). */
export function upgradeDefinition(def: GameDefinition): GameDefinition {
  const o = def as unknown as Entry
  const version = o.schemaVersion
  if (version !== 1 && version !== 2) return def
  const out: Entry = { ...o, schemaVersion: 3 }
  if (version === 1) {
    if (Array.isArray(o.vars)) out.vars = o.vars.map(respellVar)
    if (Array.isArray(o.components)) out.components = o.components.map(respellComponent)
  }
  if (Array.isArray(out.components)) out.components = out.components.map(c => declare(c, 'state'))
  if (Array.isArray(out.zones)) out.zones = out.zones.map(z => declare(z, 'state'))
  if (Array.isArray(out.boards)) out.boards = out.boards.map(respellBoard)
  return out as unknown as GameDefinition
}
