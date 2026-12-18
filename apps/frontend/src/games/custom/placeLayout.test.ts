import { describe, expect, it } from 'vitest'
import { MIN_CELL, placeLayout } from './placeLayout'

describe('placeLayout', () => {
  it('draws a lone piece alone', () => {
    expect(placeLayout(1, 1, 50, 50)).toEqual({ kind: 'one' })
    expect(placeLayout(0, 0, 50, 50)).toEqual({ kind: 'one' })
  })
  it('puts pieces side by side when each fits', () => {
    expect(placeLayout(3, 3, 48, 20)).toEqual({ kind: 'grid', cols: 3, cell: 16 })
    expect(placeLayout(4, 4, 60, 60)).toEqual({ kind: 'grid', cols: 2, cell: 30 })
  })
  it('falls back to a stack when a piece would be smaller than a dot', () => {
    const lay = placeLayout(6, 6, 30, 12)
    expect(lay.kind).toBe('stack')
    expect(MIN_CELL).toBeGreaterThan(0)
  })
  it('stacks when some pieces are hidden or there are very many', () => {
    expect(placeLayout(2, 5, 100, 100)).toEqual({ kind: 'stack' })
    expect(placeLayout(20, 20, 400, 400)).toEqual({ kind: 'stack' })
  })
  it('stacks before it has been measured', () => {
    expect(placeLayout(3, 3, 0, 0)).toEqual({ kind: 'stack' })
  })
})
