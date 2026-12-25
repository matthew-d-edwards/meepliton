import { describe, expect, it } from 'vitest'
import { travels } from './motion'

const box = (x: number, y: number, w = 100, h = 140) => ({ x, y, w, h })

describe('pieces travel', () => {
  it('a piece somewhere else slides from where it was, at the size it had', () => {
    const t = travels(new Map([['a', box(0, 0, 50, 70)]]), [], new Map([['a', box(200, 100)]]))
    expect(t.get('a')).toEqual({ dx: -200, dy: -100, scale: 0.5, turned: false })
  })
  it('a piece that has hardly moved stays put', () => {
    expect(travels(new Map([['a', box(0, 0)]]), [], new Map([['a', box(3, 2)]])).size).toBe(0)
  })
  it('a new piece comes from the nearest face-down pile, turning over', () => {
    const t = travels(new Map(), [box(1000, 0), box(0, 300)], new Map([['a', box(0, 0)]]))
    expect(t.get('a')).toEqual({ dx: 0, dy: 300, scale: 1, turned: true })
  })
  it('a new piece with no pile in reach just appears', () => {
    expect(travels(new Map(), [box(5000, 0)], new Map([['a', box(0, 0)]])).size).toBe(0)
  })
})
