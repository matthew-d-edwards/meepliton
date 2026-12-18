// A phase's own scripts are rules written on it (format 35.3): `{ on: "entered" | "left" | "resumed" | "resolved" | "timeout", if?, do }`.
import type { PhaseDef, PhaseEvent, PhaseRuleDef, Script } from './types'

export const PHASE_EVENTS: readonly PhaseEvent[] = ['entered', 'left', 'resumed', 'resolved', 'timeout']
export const isPhaseEvent = (on: unknown): on is PhaseEvent => PHASE_EVENTS.includes(on as PhaseEvent)

/** The script of the first rule a phase has for this event. */
export const phaseScript = (ph: PhaseDef | undefined, on: PhaseEvent): Script | undefined => ph?.rules?.find(r => r.on === on)?.do

/** The phase with the first rule for this event given this script (made when there was none); `undefined` takes the rule out. */
export function withPhaseScript(ph: PhaseDef, on: PhaseEvent, script: Script | undefined): PhaseDef {
  const rules = ph.rules ?? []
  const at = rules.findIndex(r => r.on === on)
  const next: PhaseRuleDef[] = script === undefined ? rules.filter((_, i) => i !== at) : at < 0 ? [...rules, { on, do: script }] : rules.map((r, i) => (i === at ? { ...r, do: script } : r))
  const out: PhaseDef = { ...ph, rules: next }
  if (next.length === 0) delete out.rules
  return out
}

/** The five events, as the builder names them. */
export const PHASE_EVENT_WORDS: Record<PhaseEvent, string> = {
  entered: 'The stage starts', left: 'The stage ends', resumed: 'The stage is back in play', resolved: 'Everyone has chosen', timeout: 'Time runs out',
}

/** The events a rule written on this phase may hear: `resolved` needs everyone choosing at once, `timeout` needs a time limit (35.3). */
export const phaseEventsFor = (ph: Pick<PhaseDef, 'mode' | 'timeLimit'>): PhaseEvent[] =>
  PHASE_EVENTS.filter(on => (on !== 'resolved' || ph.mode === 'simultaneous') && (on !== 'timeout' || ph.timeLimit !== undefined))
