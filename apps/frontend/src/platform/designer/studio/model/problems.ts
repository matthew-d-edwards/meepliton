// The engine's problems in the designer's words: what a Studio game can produce is said plainly; the rest says where, with
// the engine's own text behind "Details".
import type { Diagnostic } from '../../../../engine/types'
import { places, startPlace } from './boards'
import { namedEvents } from './events'
import { kindName, objectName, rulesetName, whereIs, type Def, type ObjRef, type RulesetRef } from './objects'

export interface Problem { severity: Diagnostic['severity']; words: string; at: { object: ObjRef; ruleset?: RulesetRef } | null; detail?: string }

/** The engine's own account in the words the editor uses. */
export const plain = (said: string): string => said.replace(/\bphase/g, 'stage').replace(/\bPhase/g, 'Stage').replace(/'resolved' rule/g, '“everyone has chosen” event').replace(/\bsubmi(ssions?)\b/g, 'choice')

/** Where a problem is, in the designer's own names. */
function placeName(def: Def, at: NonNullable<Problem['at']>): string {
  const object = objectName(def, at.object)
  if (!at.ruleset) return object
  const name = rulesetName(def, at.ruleset)
  return name.startsWith(`${object} · `) ? name : `${object} · ${name}`
}

/** A method takes from a place that starts empty and that no move goes to: said before anyone is stuck. */
function unfilled(def: Def): Problem[] {
  const to: string[] = []
  // Where every move in the game goes.
  JSON.stringify(def, (_, v: { fn?: string; args?: unknown[] } | null) => { if (v?.fn === 'move') to.push(JSON.stringify(v.args?.[1])); return v })
  return def.zones.filter(z => !def.components.some(c => startPlace(c) === z.id) && !to.some(m => m.includes(`"${z.id}"`))
    && def.actions.some(a => a.params?.[0]?.name === 'this' && JSON.stringify(a.params[0].from).includes(`"${z.id}"`)))
    .map(z => ({ severity: 'warning', words: `${z.label ?? z.id} is empty — deal in Game › Game starts`, at: { object: { on: 'game' }, ruleset: 'setup' } }))
}

export function problems(def: Def, diagnostics: Diagnostic[]): Problem[] {
  const out = diagnostics.map((d): Problem => {
    const at = whereIs(def, d.path)
    // A ruleset that, through what it runs or raises, ends up running itself.
    const again = /'([\w.]+)' calls itself/.exec(d.message)?.[1]
    if (again) {
      const event = namedEvents(def).find(e => e.id === again)
      const words = at?.ruleset?.startsWith('worked.') ? `“${rulesetName(def, at.ruleset)}” is worked out from itself`
        : event ? `“${event.name}” ends up raising itself` : `“${rulesetName(def, `procedures.${again}`)}” ends up running itself`
      return { severity: d.severity, words, at, detail: plain(d.message) }
    }
    const kind = at?.object.on === 'piece' ? def.components.find(c => c.id === (at.object as { id: string }).id) : undefined
    if (kind && !places(def).some(z => z.id === startPlace(kind))) return { severity: d.severity, words: `${kindName(def, kind.id)} has no starting place — choose one under ${kindName(def, kind.id)}`, at: { object: at!.object } }
    return { severity: d.severity, words: at ? `Problem in ${placeName(def, at)}` : 'Problem in this game', at, detail: plain(d.message) }
  })
  return [...unfilled(def), ...out.filter((p, i) => out.findIndex(q => q.words === p.words && q.detail === p.detail) === i)]
}
