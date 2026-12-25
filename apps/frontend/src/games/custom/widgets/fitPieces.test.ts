import { describe, expect, it } from 'vitest'
import { fitPieces, SMALLEST, TALLEST } from './fitPieces'

// Pieces measured 70 wide and 100 tall at a probe height of 100.
const fit = (layout: string, n: number, w: number, h: number) => fitPieces(layout, n, 70, 100, 100, { w, h }, 8)

describe('pieces scale to the room their place has', () => {
  it('a heap is as tall as its room, up to the tallest a piece is drawn', () => {
    expect(fit('pile', 1, 300, 180)).toEqual({ size: 180, overlap: 0 })
    expect(fit('pile', 1, 600, 600).size).toBe(TALLEST)
  })
  it('a row shrinks to fit across, and wraps onto more lines when that draws the pieces bigger', () => {
    expect(fit('row', 4, 400, 200).size).toBe(134)
    expect(fit('row', 12, 400, 330).size).toBe(104) // three lines of four
    expect(fit('row', 12, 400, 330).size).toBeGreaterThan(fitPieces('pile', 12, 70, 100, 100, { w: 400, h: 330 }, 8).size)
  })
  it('a fan keeps its height and overlaps; it shrinks only when a card would be covered by more than half', () => {
    expect(fit('fan', 3, 600, 200)).toEqual({ size: 200, overlap: 0 })
    const tight = fit('fan', 6, 600, 200)
    expect(tight.size).toBe(200)
    expect(tight.overlap).toBeGreaterThan(0)
    const crowded = fit('fan', 30, 400, 200)
    expect(crowded.size).toBeLessThan(200)
    expect(crowded.overlap).toBeGreaterThan(0)
  })
  it('never smaller than the smallest size, and nothing to do for an empty place', () => {
    expect(fit('row', 60, 120, 40).size).toBe(SMALLEST)
    expect(fit('row', 0, 120, 40)).toEqual({ size: 100, overlap: 0 })
  })
})
