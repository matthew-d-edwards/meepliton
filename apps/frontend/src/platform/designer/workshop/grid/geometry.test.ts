import { describe, expect, it } from 'vitest'
import { TOOLBAR_GAP, cellFromStage, neighbour, placeToolbar, rectToPx, resizedBy, smallestAt } from './geometry'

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

describe('placeToolbar', () => {
  const bar = { width: 300, height: 40 }
  const canvas = { width: 1000, height: 1200 }
  const view = { top: 0, bottom: 700 }
  it('goes above the frame, clear of its handles', () => {
    const p = placeToolbar({ left: 100, top: 200, width: 300, height: 200 }, bar, canvas, view)
    expect(p.inside).toBe(false)
    expect(p.top + bar.height).toBeLessThanOrEqual(200 - TOOLBAR_GAP)
  })
  it('goes below when there is no room above', () => {
    const p = placeToolbar({ left: 100, top: 10, width: 300, height: 200 }, bar, canvas, view)
    expect(p.top).toBeGreaterThanOrEqual(210 + TOOLBAR_GAP)
  })
  it('stays inside the canvas sideways', () => {
    expect(placeToolbar({ left: 900, top: 300, width: 100, height: 100 }, bar, canvas, view).left).toBe(700)
    expect(placeToolbar({ left: -20, top: 300, width: 100, height: 100 }, bar, canvas, view).left).toBe(0)
  })
  it('goes inside, in sight, for a widget that fills the view', () => {
    const p = placeToolbar({ left: 0, top: 0, width: 1000, height: 1200 }, bar, canvas, { top: 400, bottom: 1100 })
    expect(p.inside).toBe(true)
    expect(p.top).toBeGreaterThanOrEqual(400)
    expect(p.top + bar.height).toBeLessThanOrEqual(1100)
  })

  it('the smallest box under a point wins, not the topmost', () => {
    const big = { id: 'you', left: 0, right: 100, top: 0, bottom: 100 }
    const small = { id: 'pile', left: 10, right: 30, top: 60, bottom: 90 }
    expect(smallestAt([big, small], 20, 70)).toBe('pile')
    expect(smallestAt([small, big], 20, 70)).toBe('pile')
    expect(smallestAt([big, small], 80, 20)).toBe('you')
    expect(smallestAt([big, small], 200, 20)).toBeNull()
  })
})
