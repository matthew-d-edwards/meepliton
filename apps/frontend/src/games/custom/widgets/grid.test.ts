import { describe, expect, it } from 'vitest'
import { bottomOf, cellSize, clampRect, inGrid, layoutForStage, overlaps } from './grid'

describe('plan 4.1: choosing the layout and the cell size', () => {
  it('phone layout below 43.75rem (700 px at 16 px), wide from 700 up', () => {
    expect(layoutForStage(699)).toBe('phone')
    expect(layoutForStage(700)).toBe('wide')
    expect(layoutForStage(768)).toBe('wide')
    expect(layoutForStage(834)).toBe('wide')
  })
  it('the line is in rem: 200% text on a 1280 laptop is a phone layout', () => {
    expect(layoutForStage(1280, 16)).toBe('wide')
    expect(layoutForStage(1280, 32)).toBe('phone')
  })
  it('wide cell = min(stage, 1400) / 24; phone cell = stage / 8; cells are square', () => {
    expect(cellSize('wide', 1200)).toBe(50)
    expect(cellSize('wide', 2000)).toBeCloseTo(1400 / 24)
    expect(cellSize('phone', 400)).toBe(50)
  })
})

describe('plan 3.1: the two grids', () => {
  it('wide is 24 columns, phone 8; widths and rows are bounded', () => {
    expect(inGrid({ x: 1, y: 1, w: 24, h: 80 }, 'wide')).toBe(true)
    expect(inGrid({ x: 2, y: 1, w: 24, h: 1 }, 'wide')).toBe(false)
    expect(inGrid({ x: 1, y: 401, w: 1, h: 1 }, 'wide')).toBe(false)
    expect(inGrid({ x: 1, y: 1, w: 1, h: 81 }, 'wide')).toBe(false)
    expect(inGrid({ x: 1, y: 600, w: 8, h: 1 }, 'phone')).toBe(true)
    expect(inGrid({ x: 2, y: 1, w: 8, h: 1 }, 'phone')).toBe(false)
    expect(inGrid({ x: 1, y: 601, w: 1, h: 1 }, 'phone')).toBe(false)
    expect(inGrid({ x: 0, y: 1, w: 1, h: 1 }, 'wide')).toBe(false)
    expect(inGrid({ x: 1.5, y: 1, w: 1, h: 1 }, 'wide')).toBe(false)
  })
  it('clampRect pulls any rect into the grid', () => {
    expect(clampRect({ x: 30, y: 0, w: 40, h: 200 }, 'wide')).toEqual({ x: 1, y: 1, w: 24, h: 80 })
    expect(clampRect({ x: 7, y: 2, w: 4, h: 2 }, 'phone')).toEqual({ x: 5, y: 2, w: 4, h: 2 })
    expect(inGrid(clampRect({ x: NaN, y: -3, w: 2.4, h: 0 }, 'phone'), 'phone')).toBe(true)
  })
  it('overlap is by cells', () => {
    expect(overlaps({ x: 1, y: 1, w: 4, h: 2 }, { x: 5, y: 1, w: 4, h: 2 })).toBe(false)
    expect(overlaps({ x: 1, y: 1, w: 4, h: 2 }, { x: 4, y: 2, w: 4, h: 2 })).toBe(true)
    expect(bottomOf({ x: 1, y: 3, w: 1, h: 4 })).toBe(6)
  })
})
