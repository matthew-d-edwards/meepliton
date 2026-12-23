// Whose turn it is, in one place: handing it on, telling whether a script does, "finished for this round" (and nobody left to act), and a turn
// in two steps. A move or a rule only says "pass the turn" or "you are done" (`me.done = true`); who goes next follows from that.
import type { GameDefinition, RuleDef, Stmt } from '../../../../engine/types'
import { appendAfter } from '../flow/flowModel'
import { assign, bin, call, get, isRef, ref, uniqueId } from '../sentence/ast'

/** `current = next(me)`, as a step and as text. */
export const passStep = (): Stmt => assign(ref('current'), call('next', ref('me')))
export const PASS_TURN = 'current = next(me);'

const STAGE_MOVES = /^(goto|enter|leave|advance|finish|endTurnNow)$/
function hands(n: unknown, stages: boolean): boolean {
  if (typeof n === 'string') return /(^|[^\w.])current\s*=(?!=)|\.done\s*=\s*true/.test(n) || (stages && /\b(goto|enter|leave|advance|finish|endTurnNow)\s*\(/.test(n))
  if (Array.isArray(n)) return n.some(x => hands(x, stages))
  if (n === null || typeof n !== 'object') return false
  const o = n as Record<string, unknown>
  if (o['op'] === 'assign' && (isRef(o['target'], 'current') || (o['target'] as { prop?: unknown } | undefined)?.prop === DONE)) return true
  if (stages && (o['op'] === 'do' || o['op'] === 'call') && typeof o['fn'] === 'string' && STAGE_MOVES.test(o['fn'])) return true
  return Object.values(o).some(x => hands(x, stages))
}
/** Does this script (text or steps) end the turn: say whose it is now, or that someone is finished for the round? */
export const endsTurn = (script: unknown): boolean => hands(script, false)
/** Does it end the turn or move the game on to another stage? */
export const changesTurn = (script: unknown): boolean => hands(script, true)

/** Nobody is left to act: every player is done. */
export const nobodyActs = (): ReturnType<typeof bin> => bin('==', ref('current'), null)

// ── Finished for this round ──────────────────────────────────────────────────

export const DONE = 'done'
/** The one plain phrase for the state: a player who has stood, gone out, folded or passed for this round. */
export const FINISHED = 'finished for this round'

const isDoneRule = (r: RuleDef): boolean => r.on === 'changed' && r.of === `player.${DONE}`

/** The rule that takes a finished player out of the turn order: its being there means players can be done for the round. */
export const doneRuleOf = (def: GameDefinition): RuleDef | undefined => (def.rules ?? []).find(isDoneRule)

/** The game with a player value "Done" and the rule that takes a player who is done out of the turn order, each made once. */
export function ensureDone(def: GameDefinition): GameDefinition {
  let d = def
  if (!d.vars.some(v => v.id === DONE && v.scope === 'player')) d = { ...d, vars: [...d.vars, { id: DONE, label: 'Finished for this round', scope: 'player', initial: false, show: false }] }
  if (doneRuleOf(d)) return d
  const id = uniqueId('whenAPlayerIsFinishedForThisRound', (d.rules ?? []).map(r => r.id))
  const out: RuleDef = {
    id, on: 'changed', of: `player.${DONE}`, if: bin('==', ref('new'), true),
    do: [
      assign(ref('order'), call('without', ref('order'), ref('player'))),
      { op: 'if', cond: bin('==', ref('current'), ref('player')), then: [assign(ref('current'), call('next', ref('player')))] },
    ],
  }
  return { ...d, rules: [...(d.rules ?? []), out] }
}

/** `who.done = true`: the step a move or a rule uses to say someone is done. */
export const doneStep = (who: Parameters<typeof get>[0]) => assign(get(who, DONE), true)

/** What `ensureDone` wrote that the game did not have, said for a toast ("Also: ..."): the value and the rule are visible on the Rules page and can be deleted there. */
export function doneAdded(before: GameDefinition, after: GameDefinition): string[] {
  return !doneRuleOf(before) && doneRuleOf(after) ? ['Skips anyone finished for this round'] : []
}

/** A message with what else was written, as "Also: a \u00B7 b." (the message alone when nothing was). */
export const withAlso = (message: string, also: string[]): string => (also.length > 0 ? `${message.replace(/\.$/, '')}. Also: ${also.join(' \u00B7 ')}.` : message)

// ── A turn in two steps ──────────────────────────────────────────────────────

/** The rules that move a turn from one step to the next run before any other rule, so what they read is what the move did, not what a later rule did. */
export const afterTurnSteps = (rules: RuleDef[], more: RuleDef[]): RuleDef[] => {
  const at = rules.findIndex(r => !r.id.startsWith('after_'))
  const i = at < 0 ? rules.length : at
  return [...rules.slice(0, i), ...more, ...rules.slice(i)]
}

/**
 * A second step of the turn: what would end the turn after the first step keeps it and moves on, and what ends it after the second goes
 * back. Two rules of their own, so no move is changed. Someone who finished in the first step is out of the order and takes no second one.
 */
export function thenStep(def: GameDefinition, firstId: string): { def: GameDefinition; stageId: string; message: string } | null {
  const added = appendAfter(def, firstId)
  if (!added.ok) return null
  const on = (from: string, to: string, keep: string, test: string): RuleDef => ({ id: uniqueId(`after_${from}`, (def.rules ?? []).map(r => r.id)), on: 'acted', if: `phase == ${JSON.stringify(from)}${test}`, do: `${keep}goto(${JSON.stringify(to)});` })
  // A first step with only buttons that keep the turn (a roll) moves on after any of them.
  const passes = def.actions.some(a => def.phases.find(p => p.id === firstId)?.actions?.includes(a.id) && endsTurn(a.effect))
  const rules = [on(firstId, added.stageId, 'current = me;\n', `${passes ? ' and current != me' : ''} and contains(order, me)`), on(added.stageId, firstId, '', ' and current != me'), ...(added.def.rules ?? [])]
  return { def: { ...added.def, phases: added.def.phases.map(p => (p.id === added.stageId ? { ...p, label: 'Then' } : p)), rules }, stageId: added.stageId, message: 'The turn now has two steps.' }
}
