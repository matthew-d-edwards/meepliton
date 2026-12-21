// A thing's declared values, and the rule "when one of them changes".
import type { GameDefinition } from '../../../../engine/types'
import { valueIds } from '../../../../engine/values'
import * as C from '../commands'
import { addEventRule } from '../rules/addWhen'
import type { Thing } from '../model'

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
