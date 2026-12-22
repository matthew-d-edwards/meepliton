// A new rule that reacts to an event chosen from an object's When list. A rule about a piece moving is a `moved` rule, so If and Do can see
// the piece, where it came from and where it went; never an `acted` rule.
import type { Expr, GameDefinition, RuleDef } from '../../../../engine/types'
import { uniqueId } from '../../fields'
import type { CmdResult } from '../commands'
import { EventChoice, ruleIdFor, writeEvent } from './events'
import { humanName } from '../humanName'

export { humanName }

/** A new rule that reacts to an event, titled from it ("When a card is played onto Pile"), ready to fill in on the When, If, Do card. */
export function addEventRule(def: GameDefinition, choice: EventChoice, rest?: Expr, message?: string, phrase?: string): CmdResult {
  const id = uniqueId(ruleIdFor(def, choice, phrase), (def.rules ?? []).map(r => r.id))
  const blank: RuleDef = { id, on: 'moved', do: [] }
  const rule = writeEvent(blank, choice, rest, def)
  if (rule.on === 'check') delete (rule as { do?: unknown }).do
  const index = (def.rules ?? []).length
  return {
    def: { ...def, rules: [...(def.rules ?? []), rule] },
    select: { kind: 'rule', id },
    focus: `rules[${index}].${rule.on === 'check' ? 'if' : 'do'}`,
    message: message ?? `Added ${humanName(id)}. Choose what happens.`,
  }
}
