// The engine's problems in the designer's words: what a Studio game can produce is said plainly; the rest says where, with
// the engine's own text behind "Details".
import type { Diagnostic } from '../../../../engine/types'
import { kindName, rulesetName, whereIs, type Def, type ObjRef, type RulesetRef } from './objects'

export interface Problem { severity: Diagnostic['severity']; words: string; at: { object: ObjRef; ruleset?: RulesetRef } | null; detail?: string }

/** Where a problem is, in the designer's own names. */
function placeName(def: Def, at: NonNullable<Problem['at']>): string {
  const o = at.object
  const object = o.on === 'piece' ? kindName(def, o.id) : o.on === 'place' ? (def.zones.find(z => z.id === o.id)?.label ?? o.id) : o.on === 'game' ? 'Game' : 'Player'
  if (!at.ruleset) return object
  const name = rulesetName(def, at.ruleset)
  return name.startsWith(`${object} · `) ? name : `${object} · ${name}`
}

export function problems(def: Def, diagnostics: Diagnostic[]): Problem[] {
  const out = diagnostics.flatMap((d): Problem[] => {
    const at = whereIs(def, d.path)
    // An empty game has nothing wrong with it; a game without methods has only that.
    if (/has no actions/.test(d.message))
      return def.components.length || def.zones.length ? [{ severity: d.severity, words: 'Nothing for players to do yet', at: null }] : []
    const kind = at?.object.on === 'piece' ? def.components.find(c => c.id === (at.object as { id: string }).id) : undefined
    if (kind && !def.zones.some(z => z.id === kind.zone)) return [{ severity: d.severity, words: `${kindName(def, kind.id)} has no starting place`, at: { object: at!.object } }]
    return [{ severity: d.severity, words: at ? `Problem in ${placeName(def, at)}` : 'Problem in this game', at, detail: d.message }]
  })
  return out.filter((p, i) => out.findIndex(q => q.words === p.words && q.detail === p.detail) === i)
}
