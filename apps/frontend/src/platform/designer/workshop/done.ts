// "Done for this round": a player value, and the one rule that takes a player who is done out of the turn order. A move or a rule only says
// "you are done" (`me.done = true`); everything about who goes next follows from this rule, so a game has it once.
import type { GameDefinition, RuleDef } from '../../../engine/types'
import { assign, bin, call, get, ref } from './sentence/ast'
import { ruleIdFor } from './rules/events'

export const DONE = 'done'

const isDoneRule = (r: RuleDef): boolean => r.on === 'changed' && r.of === `player.${DONE}`

/** The rule that takes a finished player out of the turn order: its being there means players can be done for the round. */
export const doneRuleOf = (def: GameDefinition): RuleDef | undefined => (def.rules ?? []).find(isDoneRule)

/** The game with a player value "Done" and the rule that takes a player who is done out of the turn order, each made once. */
export function ensureDone(def: GameDefinition): GameDefinition {
  let d = def
  if (!d.vars.some(v => v.id === DONE && v.scope === 'player')) d = { ...d, vars: [...d.vars, { id: DONE, label: 'Done', scope: 'player', initial: false, show: false }] }
  if (doneRuleOf(d)) return d
  const id = ruleIdFor(d, { id: 'changes', of: `player.${DONE}` })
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
