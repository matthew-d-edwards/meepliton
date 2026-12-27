import { describe, expect, it } from 'vitest'
import { addAsk, addKind, addMethod, addPlace, addProperty, blank, linesOf, removeAsk, setShare } from './model/objects'

describe('several pieces that share a property', () => {
  let def = addPlace(blank('g'), { name: 'Hand', each: true, sees: 'owner', layout: 'fan' })
  def = addKind(def, { name: 'Ticket' })
  def = addProperty(def, { kind: 'ticket', name: 'Colour', type: 'list', values: ['Red', 'Blue'] })
  def = addMethod(def, { on: { on: 'game' }, name: 'Pay', from: '' })
  def = addAsk(def, { method: 'pay', sort: 'several', kind: 'ticket', place: 'hand' })
  const name = def.actions[0]!.params![0]!.name
  const shared = setShare(def, { method: 'pay', name, prop: 'colour' })

  it('is a requirement of the method that is no line of it, and goes with the ask', () => {
    expect(shared.actions[0]!.require).toHaveLength(1)
    expect(shared.actions[0]!.require![0]!.message).toBe('They must share the same Colour')
    expect(linesOf(shared, 'actions.pay')).toEqual([])
    const gone = removeAsk(shared, { method: 'pay', name })
    expect('def' in gone && gone.def.actions[0]!.require).toEqual([])
    expect(setShare(shared, { method: 'pay', name, prop: '' }).actions[0]!.require).toEqual([])
  })
})
