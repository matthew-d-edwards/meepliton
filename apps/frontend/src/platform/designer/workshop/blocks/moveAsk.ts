// What the prompt asks about a move, as questions (the same shape a block's card shows).
import type { Question } from './types'

/** Whether the turn passes after the move. */
export const turnQuestion: Question = { id: 'turn', label: 'then their turn', kind: 'choice', look: 'buttons', default: 'ends', options: [{ value: 'ends', label: 'ends', set: { endsTurn: true } }, { value: 'on', label: 'goes on', set: { endsTurn: false } }] }

/** Which cards of a hand may be played on `spot`: any, one that follows the first card in a column, or one that matches the last. */
export function matchQuestion(cols: string[], spot: string): Question {
  return {
    id: 'cards', label: 'Which cards may be played?', kind: 'choice', look: 'buttons', default: 'any',
    options: [
      { value: 'any', label: 'Any', set: { match: [], at: 'last', ifCan: false } },
      ...cols.map(c => ({ value: c, label: `Must match the ${c} of the first card in ${spot}, if they can`, set: { match: [c], at: 'first', ifCan: true } })),
      { value: 'last', label: `Must match the ${cols.slice(0, 2).join(' or ')} of the last card in ${spot}`, set: { match: cols.slice(0, 2), at: 'last', ifCan: false } },
    ],
  }
}
