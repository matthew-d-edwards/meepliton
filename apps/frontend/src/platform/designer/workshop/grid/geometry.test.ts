import { describe, expect, it } from 'vitest'
import { cellFromStage, neighbour, rectToPx, resizedBy } from './geometry'

const geo = { ox: 12, oy: 12, cw: 50, rh: 50, cols: 24 }

describe('geometry', () => {
  it('finds the cell under a point and pulls it into the grid', () => {
    expect(cellFromStage(geo, 'wide', 12, 12)).toEqual({ x: 1, y: 1 })
    expect(cellFromStage(geo, 'wide', 12 + 50 * 3 + 1, 12 + 50 * 2 + 1)).toEqual({ x: 4, y: 3 })
    expect(cellFromStage(geo, 'wide', -40, -40)).toEqual({ x: 1, y: 1 })
    expect(cellFromStage(geo, 'phone', 5000, 20)).toEqual({ x: 8, y: 1 })
  })
  it('turns a rect into pixels at a scale', () => {
    expect(rectToPx(geo, 0.5, { x: 2, y: 3, w: 4, h: 2 })).toEqual({ left: 31, top: 56, width: 100, height: 50 })
  })
  it('resizes from each side and keeps at least one cell', () => {
    const r = { x: 5, y: 5, w: 4, h: 3 }
    expect(resizedBy('se', r, { x: 12, y: 9 })).toEqual({ x: 5, y: 5, w: 8, h: 5 })
    expect(resizedBy('nw', r, { x: 3, y: 2 })).toEqual({ x: 3, y: 2, w: 6, h: 6 })
    expect(resizedBy('e', r, { x: 1, y: 7 })).toEqual({ x: 5, y: 5, w: 1, h: 3 })
    expect(resizedBy('w', r, { x: 20, y: 7 })).toEqual({ x: 8, y: 5, w: 1, h: 3 })
    expect(resizedBy('n', r, { x: 6, y: 99 })).toEqual({ x: 5, y: 7, w: 4, h: 1 })
  })
  it('picks the neighbour in a direction', () => {
    const items = [
      { id: 'a', rect: { x: 1, y: 1, w: 4, h: 4 } },
      { id: 'b', rect: { x: 6, y: 1, w: 4, h: 4 } },
      { id: 'c', rect: { x: 1, y: 6, w: 4, h: 4 } },
    ]
    expect(neighbour(items, 'a', 'right')).toBe('b')
    expect(neighbour(items, 'a', 'down')).toBe('c')
    expect(neighbour(items, 'a', 'left')).toBeNull()
    expect(neighbour(items, 'b', 'left')).toBe('a')
  })
})
