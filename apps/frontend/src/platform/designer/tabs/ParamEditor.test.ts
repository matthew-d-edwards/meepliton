import { describe, expect, it } from 'vitest'
import { PARAM_KINDS, changeKind, isWalk, setWalk } from './ParamEditor'

describe('changeKind', () => {
  it('keeps what the new kind shares and drops the rest', () => {
    const many = { name: 'p', kind: 'pickMany' as const, from: 'me.hand', min: '1', max: '3' }
    expect(changeKind(many, 'amounts')).toEqual({ name: 'p', kind: 'amounts', from: 'me.hand', min: '1', max: '3' })
    expect(changeKind(many, 'text')).toEqual({ name: 'p', kind: 'text', maxLength: 40 })
    expect(changeKind(many, 'pick')).toEqual({ name: 'p', from: 'me.hand' })
  })
  it('drops the walk when the order becomes a list kind, and gives amounts nothing stale', () => {
    const walk = { name: 'w', kind: 'order' as const, start: 'x', via: 'l => l.built', revisit: true, max: '3' }
    expect(changeKind(walk, 'order')).toEqual(walk)
    expect(changeKind(walk, 'pickMany')).toEqual({ name: 'w', kind: 'pickMany', from: '', max: '3' })
    const amounts = { name: 'a', kind: 'amounts' as const, from: '["a"]', each: { min: '0', max: '2' }, max: '3' }
    expect(changeKind(amounts, 'order')).toEqual({ name: 'a', kind: 'order', from: '["a"]', max: '3' })
  })
})

describe('setWalk', () => {
  it('swaps from for the walk and back', () => {
    const list = { name: 'o', kind: 'order' as const, from: 'me.hand', min: '2' }
    const w = setWalk(list, true)
    expect(w).toEqual({ name: 'o', kind: 'order', start: '', min: '2' })
    expect(isWalk(w)).toBe(true)
    expect(setWalk({ ...w, via: 'l => true', stop: 's => true' }, false)).toEqual({ name: 'o', kind: 'order', from: '', min: '2' })
  })
})

describe('the kinds of thing a player gives', () => {
  it('are six plain words with no explaining prose beside them', () => {
    expect(PARAM_KINDS.map(k => k.label)).toEqual(['One thing', 'Several things', 'Things in an order', 'A number', 'Amounts', 'Some text'])
    expect(PARAM_KINDS.every(k => Object.keys(k).length === 2)).toBe(true)
  })
})
