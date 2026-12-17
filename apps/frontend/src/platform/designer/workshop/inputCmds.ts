// Menu and palette commands for "How players do it" (format reference 21.3).
import type { ActionDef, ActionInputDef, GameDefinition } from '../../../engine/types'
import type { CmdResult } from './commands'
import { paramsOf } from '../tabs/ParamEditor'
import { keyProblem } from './InputMapping'

const picksOf = (a: ActionDef): string[] => paramsOf(a).filter(x => x.name && (x.kind === undefined || x.kind === 'pick')).map(x => x.name)

/** Why the action cannot be dragged or double-clicked yet, or undefined when it can. */
export function noPickReason(a: ActionDef | undefined): string | undefined {
  return a && picksOf(a).length > 0 ? undefined : 'Needs a choice that picks one thing first. Add one under Choices the player makes.'
}

function put(def: GameDefinition, actionId: string, patch: Partial<ActionInputDef>, message: string): CmdResult | null {
  const i = def.actions.findIndex(a => a.id === actionId)
  if (i < 0) return null
  const a = def.actions[i]
  const n: ActionInputDef = { ...(a.input ?? {}), ...patch }
  for (const k of Object.keys(n) as (keyof ActionInputDef)[]) if (n[k] === undefined) delete n[k]
  const out: ActionDef = { ...a }
  if (Object.keys(n).length === 0) delete out.input; else out.input = n
  return { def: { ...def, actions: def.actions.map((x, j) => (j === i ? out : x)) }, select: { kind: 'action', id: actionId }, focus: `actions[${i}].input`, message }
}

export function addDragInput(def: GameDefinition, actionId: string): CmdResult | null {
  const a = def.actions.find(x => x.id === actionId)
  const picks = a ? picksOf(a) : []
  if (!a || picks.length === 0) return null
  const to = picks[1] ?? def.zones.find(z => z.scope === 'shared')?.id ?? ''
  return put(def, actionId, { drag: { piece: picks[0], to } }, `Players can now drag a piece to do ${a.label || actionId}. Choose what it is dropped onto.`)
}

/** A first key to offer: the first letter of the button's words that nothing else in the game uses. */
export function suggestKey(def: GameDefinition, a: ActionDef): string {
  const used = new Set(def.actions.map(x => x.input?.key).filter((k): k is string => !!k))
  const letters = `${a.label || a.id}`.toLowerCase().replace(/[^a-z0-9]/g, '') + 'abcdefghijklmnopqrstuvwxy'
  for (const ch of letters) if (!used.has(ch) && keyProblem(ch) === null) return ch
  return 'k'
}

export function addKeyInput(def: GameDefinition, actionId: string, key?: string): CmdResult | null {
  const a = def.actions.find(x => x.id === actionId)
  if (!a) return null
  const k = key ?? suggestKey(def, a)
  return put(def, actionId, { key: k }, `Pressing ${k} now does ${a.label || actionId}. Change the key in the details if you like.`)
}

export function addGestureInput(def: GameDefinition, actionId: string, gesture: 'doubleClick' | 'longPress'): CmdResult | null {
  const a = def.actions.find(x => x.id === actionId)
  if (!a || picksOf(a).length === 0) return null
  return put(def, actionId, { gesture }, `${gesture === 'doubleClick' ? 'Double clicking' : 'Long pressing'} a piece now does ${a.label || actionId}.`)
}
