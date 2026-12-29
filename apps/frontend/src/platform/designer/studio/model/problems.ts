// The engine's problems in the designer's words: what a Studio game can produce is said plainly; the rest says where, with
// the engine's own text behind "Details".
import type { Diagnostic } from '../../../../engine/types'
import type { Expr } from '../../../../engine/types'
import { places, startPlace } from './boards'
import { namedEvents } from './events'
import { isElse } from './lines'
import { kindName, linesOf, objectName, properties, rowsOf, rulesetName, whereIs, type Def, type ObjRef, type RulesetRef } from './objects'
import { atFor } from './reach'
import { plural, say } from './words'

export interface Problem { severity: Diagnostic['severity']; words: string; at: { object: ObjRef; ruleset?: RulesetRef } | null; detail?: string; /** Goes there, where `at` cannot say how. */ go?: () => void }

/** The engine's own account in the words the editor uses. */
const CALLS: Record<string, string> = { max: 'highest', min: 'lowest', maxBy: 'highest', minBy: 'lowest', sum: 'total', sortBy: 'sorting', count: 'the number of', next: 'the next player', prev: 'the previous player', create: 'making a piece', destroy: 'removing', endGame: 'ending the game', eliminate: 'putting a player out' }
export const plain = (said: string): string => said.replace(/^Rule error: /, '').replace(/ Add a rule for when that happens .*end the game\./, ' Add a rule for when nobody can do anything, or end the game.')
  .replace(/'current' (was set to|must be a player, not) nothing( by \w+ '[^']*')?/g, 'nobody is next').replace(/'current'/g, 'the turn').replace(/'active'/g, 'list of who may act').replace(/\bThe max of\b/g, 'The most of').replace(/'max'/g, "'most'").replace(/max is smaller than min/, 'the highest number is below the lowest')
  .replace(/\b(\w+)\(\)/g, (_, call: string) => CALLS[call] ?? call).replace(/\b(null|undefined)\b/g, 'nothing').replace(/\bcomponent/g, 'piece').replace(/\bzone/g, 'place')
  .replace(/\bphase/g, 'stage').replace(/\bPhase/g, 'Stage').replace(/'resolved' rule/g, '“everyone has chosen” event').replace(/\bsubmi(ssions?)\b/g, 'choice')

/** "3 Cards have no Rank", for each property some pieces of a kind were never given. */
export const unfilledIn = (def: Def, kind: string): { prop: string; type: string; words: string }[] => properties(def, { on: 'piece', id: kind }).filter(p => p.fixed && /^(number|list)$/.test(p.type)).flatMap(p => {
    const n = rowsOf(def, kind).filter(r => r[p.id] === undefined || r[p.id] === '').length, name = kindName(def, kind)
    return n ? [{ prop: p.id, type: p.type, words: `${n} ${n === 1 ? `${name} has` : `${plural(name)} have`} no ${p.name}` }] : []
  })

/** A refused or broken move in the designer's words: which method or event, which line, and why. */
export function refused(def: Def, reason: string): string {
  const stuck = /set to nothing by (action|rule) '([^']+)'/.exec(reason), found = /\s*\((action|rule) '([^']+)', line (\d+)\)$/.exec(reason)
  const [, kind, id] = stuck ?? found ?? [], action = kind === 'action' ? def.actions.find(x => x.id === id) : undefined
  const list = (action?.effect ?? def.rules?.find(x => x.id === id)?.do ?? []) as unknown[]
  const n = found ? Number(found[3]) - 1 : list.findIndex(s => /"name":"current"/.test(JSON.stringify(s))), statement = list[n]
  if (!statement) return plain(reason)
  // The lines shown are the requirements, then one for each statement; an "Otherwise" belongs to the line of its If.
  const at = `${kind}s.${id}` as RulesetRef
  let left = n + 1 + (action?.require?.length ?? 0) // counting down the lines
  const no = linesOf(def, at).findIndex(l => !isElse(l) && --left === 0) + 1
  const blank = def.components.flatMap(c => unfilledIn(def, c.id)).filter(b => JSON.stringify(statement).includes(`"prop":"${b.prop}"`)).map(b => b.words)
  let value = (statement as { args?: Expr[] }).args?.[0] // what the line was to act on, or whose turn it was to be
  if (stuck) JSON.stringify(statement, (_, v: { target?: { name?: string }; value?: Expr } | null) => { if (v?.target?.name === 'current') value = v.value; return v })
  const said = value === undefined ? '' : say(def, value, atFor(def, at)), quoted = said && said !== 'Advanced' ? `“${said}”` : '', full = plain(found ? reason.slice(0, found.index) : reason)
  const why = blank.join(', ') || (stuck ? quoted && `there is no one for ${quoted}` : full.endsWith('not nothing.') && quoted ? `there is no ${quoted}` : full)
  return `${rulesetName(def, at)}, line ${no || n + 1}: ${stuck ? `nobody is next${why && ` — ${why}`}` : why}`
}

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
    const method = def.actions[Number(/^actions\[(\d+)\]/.exec(d.path)?.[1])]
    if (method && d.message.includes('is not listed in any phase')) return { severity: d.severity, words: `${method.label} is not allowed in any stage`, at: at && { object: { on: 'stage', id: def.phases[0]!.id }, ruleset: at.ruleset } }
    const said = plain(d.message.replace(/\b([Aa]ction) '([^']+)'/g, (all, _, id: string) => def.actions.find(x => x.id === id)?.label ?? all))
    return { severity: d.severity, words: `Problem in ${at ? placeName(def, at) : 'this game'}: ${said}`, at }
  })
  const read = JSON.stringify([def.actions, def.rules, def.procedures, def.functions])
  const blank = def.components.flatMap(c => unfilledIn(def, c.id).filter(b => b.type === 'number' && read.includes(`"prop":"${b.prop}"`)).map((b): Problem => ({ severity: 'warning', words: b.words, at: { object: { on: 'piece', id: c.id } } })))
  const idle = def.actions.flatMap((x, i): Problem[] => (x.effect?.length ? [] : [{ severity: 'warning', words: `${x.label} does nothing yet`, at: whereIs(def, `actions[${i}]`) }]))
  return [...unfilled(def), ...blank, ...out.filter((p, i) => out.findIndex(q => q.words === p.words && q.detail === p.detail) === i), ...idle]
}
