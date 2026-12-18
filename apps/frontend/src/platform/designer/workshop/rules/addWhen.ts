// "When..." in the Rules Add menu: a new rule that reacts to something moving, with a readable name, ready to fill in on the When, If, Do card.
// The rule is a `moved` rule, so If and Do can see the piece, where it came from and where it went. Never an `acted` rule.
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import { uniqueId } from '../../fields'
import type { CmdResult } from '../commands'
import { EventChoice, defaultPlace, pieceNoun, writeEvent } from './events'

const capital = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** An id written the way designers read it: "whenACardIsPlayed" shows as "When a card is played". Ids stay valid identifiers. */
export function humanName(id: string): string {
  const words = id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return id
  const text = words.map(w => w.toLowerCase()).join(' ')
  return capital(text)
}

/** The id a new "When..." rule starts with, from the event it starts as. */
export function whenId(noun: string, choice: EventChoice): string {
  const n = capital(noun)
  if (choice.id === 'arrives') return noun === 'card' ? 'whenACardIsPlayed' : `whenA${n}Arrives`
  return `whenA${n}Moves`
}

/** The event a new rule starts as: a card played onto the game's play place when it has one, else any piece moving. */
export function startEvent(def: GameDefinition): EventChoice {
  const place = defaultPlace(def)
  return place ? { id: 'arrives', place } : { id: 'moves' }
}

/** A blank `moved` rule. The designer then chooses what the card does and what happens. */
export function addWhenRule(def: GameDefinition): CmdResult {
  const noun = pieceNoun(def)
  const choice = startEvent(def)
  const id = uniqueId(whenId(noun, choice), (def.rules ?? []).map(r => r.id))
  const blank: RuleDef = { id, on: 'moved', do: [] }
  const rule = writeEvent(blank, choice, undefined)
  const index = (def.rules ?? []).length
  return {
    def: { ...def, rules: [...(def.rules ?? []), rule] },
    select: { kind: 'rule', id },
    focus: `rules[${index}].do`,
    message: `Added ${humanName(id)}. Choose what happens.`,
  }
}
