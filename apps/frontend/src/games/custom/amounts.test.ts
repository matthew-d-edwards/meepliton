import { describe, expect, it } from 'vitest'
import type { ActionInput } from '../../engine/types'
import { amountTotal, amountTotals, amountsProblem, amountsText, initialAmounts, roomFor, withAmount, amountKinds } from './amounts'
import { inputProblem, initialValue } from './useActionPicker'

// SPEC 30.3: wood has none to give, clay and reed up to two, and the total is exactly two.
const pay: ActionInput = {
  name: 'pay', label: 'Payment', kind: 'amounts', min: 2, max: 2,
  candidates: [{ value: 'wood', label: 'wood', min: 0, max: 0 }, { value: 'clay', label: 'clay', min: 0, max: 2 }, { value: 'reed', label: 'reed', min: 0, max: 2 }],
}
const [wood, clay, reed] = amountKinds(pay)

describe('amounts totals', () => {
  it('start at each kind\'s least and count only what is picked', () => {
    expect(initialValue(pay)).toEqual({})
    expect(initialAmounts({ ...pay, candidates: [{ value: 'a', label: 'a', min: 1, max: 3 }] })).toEqual({ a: 1 })
    expect(amountTotal({ clay: 1, reed: 1 })).toBe(2)
    expect(amountTotals(pay)).toEqual({ min: 2, max: 2 })
  })

  it('cap the total at what the kinds can give', () => {
    expect(amountTotals({ ...pay, max: 9 }).max).toBe(4)
    expect(amountTotals({ ...pay, min: undefined, max: undefined })).toEqual({ min: 0, max: 4 })
  })

  it('can be sent only when the total is within min and max', () => {
    expect(inputProblem(pay, {})).toBe('Payment: 0 of 2')
    expect(inputProblem(pay, { clay: 1 })).toBe('Payment: 1 of 2')
    expect(inputProblem(pay, { clay: 1, reed: 1 })).toBeNull()
    expect(inputProblem(pay, { clay: 2 })).toBeNull()
    expect(amountsProblem(pay, { clay: 2, reed: 1 })).toBe('Payment: at most 2')
    expect(amountsProblem({ ...pay, min: 1, max: 3 }, { clay: 1 })).toBeNull()
    expect(amountsProblem({ ...pay, min: 1, max: 3 }, {})).toBe('Payment: 0 of at least 1')
  })

  it('refuse an amount outside its own kind\'s range', () => {
    expect(amountsProblem(pay, { wood: 1, clay: 1 })).toBe('Payment: wood from 0 to 0')
  })

  it('set one kind within its range, dropping a kind set to 0', () => {
    expect(withAmount({ clay: 1 }, reed, 1)).toEqual({ clay: 1, reed: 1 })
    expect(withAmount({ clay: 1 }, clay, 0)).toEqual({})
    expect(withAmount({}, clay, 7)).toEqual({ clay: 2 })
    expect(withAmount({}, wood, 1)).toEqual({})
  })

  it('leave only the room the total has left', () => {
    expect(roomFor(pay, { clay: 1 }, clay)).toBe(1)
    expect(roomFor(pay, { clay: 1 }, reed)).toBe(1)
    expect(roomFor(pay, { clay: 2 }, reed)).toBe(0)
    expect(roomFor(pay, {}, wood)).toBe(0)
  })

  it('read back as words, from the stored map form as well', () => {
    expect(amountsText({ clay: 1, reed: 1 })).toBe('clay 1, reed 1')
    expect(amountsText({ $map: [['clay', 0], ['reed', 1], ['wood', 1]] })).toBe('reed 1, wood 1')
    expect(amountsText({ $map: [['clay', 0]] })).toBe('nothing')
    expect(amountsText('wood')).toBeNull()
  })
})
