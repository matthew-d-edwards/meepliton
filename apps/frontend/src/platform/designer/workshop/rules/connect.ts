// "Connect": a step that nothing leads to gets a way in, by making the step before it go on to it. It writes a literal `goto("x")`, the same
// form flowModel.ts reads and rewrites, so the arrow shows at once. A step before it with no moves goes on as soon as it starts; one with moves
// goes on after any of them. Nothing else is touched.
import type { GameDefinition, Script, Stmt } from '../../../../engine/types'
import { type EditResult, buildFlow } from '../flow/flowModel'

const gotoStmt = (id: string): Stmt => ({ op: 'do', fn: 'goto', args: [{ op: 'lit', value: id }] })

/** The script with `goto("id")` as its last step, in the form the script already has. */
export function withGoto(script: Script | undefined, id: string): Script {
  const call = `goto(${JSON.stringify(id)});`
  if (script === undefined || script === '') return call
  if (typeof script === 'string') return `${script.trimEnd()}\n${call}`
  return [...script, gotoStmt(id)]
}

/** The step that should lead to `id`: the one before it in the turn's order. */
export function connectFrom(def: GameDefinition, id: string): string | null {
  const m = buildFlow(def)
  const at = m.order.indexOf(id)
  const before = at > 0 ? m.order[at - 1] : null
  return before && before !== id ? before : null
}

export function connectStage(def: GameDefinition, id: string): EditResult {
  const m = buildFlow(def)
  const to = m.stages.find(s => s.id === id)
  if (!to) return { ok: false, reason: 'That step is not in the game.' }
  const fromId = connectFrom(def, id)
  const from = m.stages.find(s => s.id === fromId)
  if (!from) return { ok: false, reason: 'There is no step before it to lead here.' }
  if (m.partial) return { ok: false, reason: 'This add-on builds on another game, so only part of its steps are here.' }
  const phase = def.phases.find(p => p.id === from.id)
  if (!phase) return { ok: false, reason: 'That step is not in the game.' }
  const owned = (phase.actions ?? []).filter((a, i, all) => all.indexOf(a) === i && def.actions.some(x => x.id === a))
  let next: GameDefinition
  if (owned.length === 0) {
    next = { ...def, phases: def.phases.map(p => (p.id === from.id ? { ...p, onEnter: withGoto(p.onEnter, id) } : p)) }
  } else {
    next = { ...def, actions: def.actions.map(a => (owned.includes(a.id) ? { ...a, effect: withGoto(a.effect, id) } : a)) }
  }
  return { ok: true, def: next, stageId: id, message: `${from.name} now goes on to ${to.name}.` }
}
