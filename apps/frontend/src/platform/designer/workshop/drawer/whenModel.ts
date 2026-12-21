// The "When" row: a few tiles that each make the same rule the old menu item made, and a list of the rules a thing already has.
import type { GameDefinition } from '../../../../engine/types'
import { valueIds } from '../../../../engine/values'
import * as C from '../commands'
import { addEventRule } from '../rules/addWhen'
import { eventsOf } from '../sentence/objectMenu'
import { Thing, splitSpace, usesOf } from '../model'

export interface WhenTile {
  id: string
  label: string
  /** The whole sentence, shown as the tooltip. */
  title: string
  run: C.Cmd
}

/** The declared changeable values of a piece type, a place or a board. */
export function stateKeys(def: GameDefinition, t: Thing): string[] {
  const vars = t.kind === 'piece' ? def.components.find(x => x.id === t.id)?.vars
    : t.kind === 'place' ? def.zones.find(x => x.id === t.id)?.vars
    : t.kind === 'board' ? (def.boards ?? []).find(x => x.id === t.id)?.vars : undefined
  return valueIds(vars)
}

/** "Changes" for something with changeable values: the rule for one value. With none yet, it gives the thing a yes/no value first. */
export function whenChanges(def: GameDefinition, t: Thing, key?: string): C.CmdResult | null {
  let d = def
  let k = key ?? stateKeys(def, t)[0]
  if (!k) {
    const made = C.addDeclaredValue(def, t, 'toggle')
    if (!made) return null
    d = made.def
    k = stateKeys(d, t)[0]
    if (!k) return null
  }
  return addEventRule(d, { id: 'changes', of: `${t.id}.${k}` })
}

export function whenTiles(def: GameDefinition, t: Thing, stage?: string): WhenTile[] {
  const kind = t.kind === 'piece' || t.kind === 'place' || t.kind === 'space' || t.kind === 'value' ? t.kind : null
  if (!kind) return []
  return eventsOf(def, { kind, id: t.id }, stage).map(e => ({ id: e.id, label: e.label, title: e.phrase, run: e.run }))
}

/** Rules that mention a thing, so a rule made from a tile is found again from the thing. */
export function rulesOf(def: GameDefinition, t: Thing): { id: string }[] {
  if (t.kind === 'space') {
    const [b, s] = splitSpace(t.id)
    return (def.rules ?? []).filter(r => JSON.stringify(r).includes(`${b}@${s}`)).map(r => ({ id: r.id }))
  }
  const seen = new Set<string>()
  const out: { id: string }[] = []
  for (const u of usesOf(def, t)) {
    if (u.thing.kind !== 'rule' || seen.has(u.thing.id)) continue
    seen.add(u.thing.id)
    out.push({ id: u.thing.id })
  }
  return out
}
