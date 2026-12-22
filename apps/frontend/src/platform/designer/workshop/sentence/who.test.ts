// Whose a thing is, and the column of a place's top, are chips in the sentence: the list holds each thing once.
import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import { call, get, ref } from './ast'
import { envForAction } from './env'
import { H, slotItems } from './slotTypes'
import { bareWords, directWho, whoOf, withWho } from './who'
import { fromSlotItems, levelRows } from '../pickerModel'

const examples = loadExamples()
const envOf = (game: string, move: string) => { const def = examples.get(game)!; return envForAction(def, def.actions.find(a => (a.label ?? '') === move) ?? def.actions[0]) }

describe('whose', () => {
  it('reads and changes the owner of a player\u2019s own thing, also under its top or count', () => {
    const mine = get(ref('me'), 'hand')
    expect(directWho(mine)).toBe('me')
    expect(withWho(mine, 'next')).toEqual(get(call('next', ref('me')), 'hand'))
    expect(whoOf(call('last', mine))).toBe('me')
    expect(withWho(call('count', mine), 'prev')).toEqual(call('count', get(call('prev', ref('me')), 'hand')))
    expect(whoOf(ref('bank'))).toBeNull()
  })
  it('says the thing without its owner when a chip says whose', () => {
    expect(bareWords('your goods')).toBe('Goods')
    expect(bareWords('the next player\u2019s Huts left')).toBe('Huts left')
    expect(bareWords('Bank')).toBe('Bank')
  })
})

describe('a list holds each thing once', () => {
  it('Fenlight place slot: a player\u2019s Goods once, none "the next player\u2019s"', () => {
    const items = slotItems(envOf('fenlight', 'Raise a hut'), 'place')
    expect(items.filter(i => i.node !== undefined && /goods/i.test(i.label))).toHaveLength(1)
    expect(items.some(i => /next player/.test(i.label))).toBe(false)
    expect(fromSlotItems(items).find(n => /goods/i.test(n.label))?.label).toBe('Goods')
  })
  it('Brownout number slot: the top of each place once, with its first column; no "next player" rows; ten rows at the top', () => {
    const items = slotItems(envOf('brownout', 'Put up for auction'), 'number')
    const tops = items.filter(i => i.group === H.top)
    expect(new Set(tops.map(t => t.short)).size).toBe(tops.length)
    expect(tops.length).toBeLessThanOrEqual(10)
    expect(items.some(i => /next player/.test(i.label))).toBe(false)
    expect(levelRows(fromSlotItems(items), true).length).toBeLessThanOrEqual(10)
  })
})
