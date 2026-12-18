// "Next" for one step: where play goes after it, read from the scripts (flowModel) and changed in the one place that is safe to change.
// It rewrites a literal `goto("x")` only when no other step shares it, or adds one to the step's start (no moves) or its only move.
import type { GameDefinition, PhaseDef, Script } from '../../../../engine/types'
import { phaseScript, withPhaseScript } from '../../../../engine/phaseRules'
import { FlowModel, buildFlow, rewrite, siteKey } from './flowModel'

export type NextRead =
  | { kind: 'one'; to: string; editable: boolean }
  | { kind: 'none' }
  | { kind: 'many'; to: string[] }
  | { kind: 'rule' }
  | { kind: 'end' }
  | { kind: 'back' }

/** Where a step goes, in plain kinds. Never guesses a worked-out target. */
export function readNext(def: GameDefinition, m: FlowModel, id: string): NextRead {
  const s = m.stages.find(x => x.id === id)
  if (!s) return { kind: 'none' }
  const gotos = s.out.filter(o => o.kind === 'goto')
  if (s.computedOut) return { kind: 'rule' }
  const to = [...new Set(gotos.map(o => o.to))]
  if (to.length > 1) return { kind: 'many', to }
  if (to.length === 1) {
    const edges = m.edges.filter(e => e.origin === 'stage' && e.from === id && e.kind === 'goto' && e.to === to[0])
    const keys = new Set(edges.map(e => (e.site ? siteKey(e.site) : '')))
    const alone = edges.every(e => e.site !== null) && !m.edges.some(e => e.site && keys.has(siteKey(e.site)) && !(e.origin === 'stage' && e.from === id))
    return { kind: 'one', to: to[0], editable: alone && !m.partial }
  }
  if (s.leaves) return { kind: 'back' }
  if (s.ends) return { kind: 'end' }
  // A step that only enters another one has a way on; it is shown, never rewritten.
  const enters = [...new Set(s.out.filter(o => o.kind === 'enter').map(o => o.to))]
  if (enters.length > 0) return { kind: 'many', to: enters }
  void def
  return { kind: 'none' }
}

const goto = (id: string): string => `goto(${JSON.stringify(id)});`
/** Add a `goto` after what a script already does, in the form it is written in. */
export function withGoto(script: Script | undefined, id: string): Script {
  if (Array.isArray(script)) return [...script, { op: 'do', fn: 'goto', args: [{ op: 'lit', value: id }] }]
  const t = (script ?? '').trimEnd()
  return t === '' ? goto(id) : `${t}\n${goto(id)}`
}

/** Can a step with no way on be given one from here? True when it has no moves (its start does it) or one move used by this step alone. */
export function canSetNext(def: GameDefinition, ph: PhaseDef): boolean {
  const acts = ph.actions ?? []
  if (acts.length === 0) return true
  if (acts.length !== 1) return false
  return def.phases.filter(p => (p.actions ?? []).includes(acts[0])).length === 1 && def.actions.some(a => a.id === acts[0])
}

/** The definition with `id` going on to `to`, or null when that cannot be done safely from here. */
export function setNext(def: GameDefinition, id: string, to: string): GameDefinition | null {
  const m = buildFlow(def)
  const ph = def.phases.find(p => p.id === id)
  if (!ph || m.partial || !def.phases.some(p => p.id === to)) return null
  const r = readNext(def, m, id)
  if (r.kind === 'one') {
    if (!r.editable) return null
    const sites = m.edges.filter(e => e.origin === 'stage' && e.from === id && e.kind === 'goto' && e.to === r.to).map(e => e.site).filter((x): x is NonNullable<typeof x> => x !== null)
    return rewrite(def, sites, to)
  }
  if (r.kind !== 'none') return null
  const acts = ph.actions ?? []
  if (acts.length === 0) return { ...def, phases: def.phases.map(p => (p.id === id ? withPhaseScript(p, 'entered', withGoto(phaseScript(p, 'entered'), to)) : p)) }
  if (!canSetNext(def, ph)) return null
  return { ...def, actions: def.actions.map(a => (a.id === acts[0] ? { ...a, effect: withGoto(a.effect, to) } : a)) }
}
