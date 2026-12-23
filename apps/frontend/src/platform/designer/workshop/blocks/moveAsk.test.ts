// The prompt's questions, per door: a card-only control that reaches the prompt makes it grow without anyone noticing.
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { BLANK } from '../raceBuilt'
import type { MadeAnswer } from '../makeModel'
import { buildItem } from '../palette/items'
import { dealAtStart } from '../drawer/startWith'
import { moveQuestions, seedMove } from './mech/move'

const add = (d: GameDefinition, item: string, answer?: MadeAnswer): GameDefinition => {
  const r = buildItem(d, item, { layout: 'wide' }, answer)
  if (!r.ok) throw new Error(r.message)
  return r.def
}
const cards = (): GameDefinition => { const d = add(BLANK, 'deck', { kind: 'deck', a: { decks: 1, number: true, worth: {} } }); return dealAtStart(d)!.def }
const ids = (d: GameDefinition, from: string, to: string | undefined, when: 'card' | 'ask' | 'pick'): string[] => moveQuestions(d, seedMove(d, { from, to }), when).map(q => q.id)

describe('the prompt\u2019s questions', () => {
  it('asks only what applies to the two places', () => {
    const d = cards()
    const pile = d.components[0].zone
    const hand = d.zones.find(z => z.scope === 'player')!.id
    expect(ids(d, pile, undefined, 'ask')).toEqual(['which', 'name', 'turn'])
    expect(ids(d, pile, undefined, 'pick')).toEqual(['from', 'to', 'which', 'name', 'turn'])
    expect(ids(d, hand, undefined, 'ask')).toEqual(['to', 'spot', 'name', 'turn', 'cards'])
    expect(ids(d, pile, undefined, 'card')).toEqual(['from', 'to', 'which', 'many', 'empty', 'turn'])
  })
  it('along a track asks how far, and nothing about places', () => {
    let d = add(BLANK, 'track', { kind: 'track', a: { count: 10, perRow: 0, loop: false } })
    d = add(d, 'piece', { kind: 'thing', a: { name: '', whose: 'player', n: 2, sides: 6, start: '' } })
    expect(ids(d, d.components[0].zone, 'track', 'ask')).toEqual(['which', 'how', 'rollFirst', 'past', 'land', 'name', 'turn'])
    // What a face does is changed on the card: asked here it would show empty over the die's own button.
    d = add(d, 'dice')
    expect(ids(d, d.components[0].zone, 'track', 'card')).toContain('rollFx')
    expect(ids(d, d.components[0].zone, 'track', 'ask')).not.toContain('rollFx')
  })
  it('writes match, which card and "if they can" with one answer', () => {
    const d = cards()
    const q = moveQuestions(d, seedMove(d, { from: d.zones.find(z => z.scope === 'player')!.id }), 'ask').find(x => x.id === 'cards')!
    expect(q.kind === 'choice' && q.options[1]).toMatchObject({ label: 'Must match the suit of the first card in Played, if they can', set: { match: ['suit'], at: 'first', ifCan: true } })
  })
})
