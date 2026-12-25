// What counts as a use: through another player, and through a setting chosen before play.
import { describe, expect, it } from 'vitest'
import { readWhen, writeWhen, type WhenChoice } from '../../options'
import pairs from '../__built__/pairs.json'
import { bin, call, get, lit, ref } from './ast'
import { addAsk, addKind, addMethod, addPlace, addProperty, blank, isTop, setFrom, setPick, remove, renameValue, removeValue, setPlayers, setTeams, uses, valuesOf, type Def } from './objects'
import { addOption, setOption, setWhen, whenOf } from './settings'

const partner = call('first', call('teammates', ref('me')))

function game(): Def {
  let d = addProperty(blank('G'), { on: 'player', name: 'Mood', type: 'list', values: ['Calm', 'Angry'], start: 'Angry' })
  d = addMethod(d, { on: { on: 'game' }, name: 'Soothe' })
  d = { ...d, actions: d.actions.map(a => ({ ...a, effect: [{ op: 'assign' as const, target: get(partner, 'mood'), value: lit('Calm') }] })) }
  return addOption(d, { name: 'Length', kind: 'choice' })
}

describe('used through another player', () => {
  it('a place of my partner cannot be deleted', () => {
    const d = pairs as unknown as Def
    expect(uses(d, { on: 'place', id: 'pile' })).not.toEqual([])
    expect(remove(d, { target: { on: 'place', id: 'pile' } })).toHaveProperty('uses')
  })
  it('a word set on my partner is renamed with the list, and refused removal', () => {
    const d = game()
    expect(uses(d, { on: 'property', id: 'mood' })).toEqual(['Soothe'])
    expect(JSON.stringify(renameValue(d, { target: { on: 'property', id: 'mood' }, from: 'Calm', to: 'Still' }).actions)).toContain('"Still"')
    expect(removeValue(d, { target: { on: 'property', id: 'mood' }, value: 'Calm' })).toEqual({ uses: ['Soothe'] })
  })
})

describe('settings', () => {
  const length = { on: 'option' as const, id: 'length' }
  const is = (word: string): WhenChoice => ({ kind: 'choice', option: 'length', value: word })

  it('only-when is written in the form it is read back from', () => {
    const d = addOption(addOption(game(), { name: 'Long', kind: 'toggle' }), { name: 'Size', kind: 'number' })
    const choices: WhenChoice[] = [{ kind: 'toggle', option: 'long', on: true }, { kind: 'toggle', option: 'long', on: false }, is('Value 1'), { kind: 'atLeast', option: 'size', n: 3 }]
    for (const c of choices) {
      expect(readWhen(writeWhen(c), d.options!)).toEqual(c)
      expect(whenOf(setWhen(d, { on: 'method', id: d.actions[0]!.id }, c), { on: 'method', id: d.actions[0]!.id })).toEqual(c)
    }
  })

  it('a setting in use cannot be removed, wherever it is read', () => {
    const gated = setWhen(game(), { on: 'method', id: game().actions[0]!.id }, is('Value 1'))
    expect(remove(gated, { target: length })).toEqual({ uses: ['Soothe'] })
    let worked = addProperty(game(), { on: 'player', name: 'Bonus', type: 'number', worked: true })
    worked = { ...worked, vars: worked.vars.map(v => (v.id === 'bonus' ? { ...v, compute: { op: 'cond', if: bin('==', get(ref('option'), 'length'), lit('Value 1')), then: 5, else: 0 } } : v)) as Def['vars'] }
    expect(remove(worked, { target: length })).toHaveProperty('uses')
    expect(remove(game(), { target: length })).toHaveProperty('def')
  })

  it('a word of a setting is renamed with the rules, and refused removal while read', () => {
    let d = setOption(game(), 'length', { choices: [{ value: 'Short', label: 'Short' }, { value: 'Long', label: 'Long' }] })
    d = setWhen(d, { on: 'method', id: d.actions[0]!.id }, is('Long'))
    const renamed = renameValue(d, { target: length, from: 'Long', to: 'Lengthy' })
    expect(valuesOf(renamed, length)).toEqual(['Short', 'Lengthy'])
    expect(whenOf(renamed, { on: 'method', id: d.actions[0]!.id })).toEqual(is('Lengthy'))
    expect(removeValue(d, { target: length, value: 'Long' })).toEqual({ uses: ['Soothe'] })
    expect(removeValue(d, { target: length, value: 'Short' })).toHaveProperty('def')
  })
})

describe('partners', () => {
  it('fixes the table at four', () => {
    const d = setTeams(blank('G'), true)
    expect([d.meta.minPlayers, d.meta.maxPlayers]).toEqual([4, 4])
    const more = setPlayers(d, { min: 5, max: 8 })
    expect([more.meta.minPlayers, more.meta.maxPlayers]).toEqual([4, 4])
  })
})

describe('a property that remembers a kind', () => {
  it('is a use of the kind wherever it is kept', () => {
    let d = addKind(blank('G'), { name: 'Card' })
    d = addPlace(d, { name: 'Box', each: false, sees: 'nobody' })
    d = addProperty(d, { kind: 'box', name: 'Last', type: 'piece', of: 'card' })
    expect(uses(d, { on: 'piece', id: 'card' })).toContain('Last remembers one')
  })
})

describe('which piece of a place a method takes', () => {
  it('starts as the top of a face-down pile, any one once chosen, and stays chosen', () => {
    let d = addKind(blank('G'), { name: 'Seed' })
    d = addPlace(d, { name: 'Bag', each: false, sees: 'nobody', startsWith: 'seed' })
    d = addMethod(d, { on: { on: 'game' }, name: 'Plant' })
    d = (setPick(d, { method: 'plant', pick: 'this', place: 'bag', kind: 'seed' }) as { def: Def }).def
    const from = (x: Def) => x.actions[0]!.params![0]!.from
    expect(isTop(from(d))).toBe(true)
    const any = setFrom(d, { method: 'plant', name: 'this', place: 'bag', top: false })
    expect(isTop(from(any))).toBe(false)
    const second = addAsk(any, { method: 'plant', sort: 'piece', kind: 'seed', place: 'bag' }).actions[0]!.params![1]!
    expect(isTop(second.from)).toBe(true)
  })
})
