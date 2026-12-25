import { describe, expect, it } from 'vitest'
import type { WidgetDef, WidgetRect } from '../../../engine/types'
import { nameOf, settle } from './arrange'
import { overlaps } from './grid'
import { inv } from './testkit'

const at = (id: string, x: number, y: number, w: number, h: number, more: Partial<WidgetDef> = {}) => ({ widget: { id, type: 'zone', ...more } as WidgetDef, rect: { x, y, w, h } })
const clear = (rects: Map<string, WidgetRect>) => { const all = [...rects.values()]; return all.every((a, i) => all.every((b, j) => i === j || !overlaps(a, b))) }

describe('arranging the table by hand', () => {
  const table = [at('strip', 1, 1, 24, 1), at('board', 1, 2, 14, 8), at('seats', 15, 2, 10, 4), at('log', 15, 6, 10, 4), at('hand', 1, 10, 24, 4)]

  it('a widget dropped on free cells moves there and nothing else moves', () => {
    const out = settle([at('a', 1, 1, 4, 2), at('b', 10, 1, 4, 2)], 'a', { x: 5, y: 1, w: 4, h: 2 }, 'wide')
    expect(out.get('a')).toEqual({ x: 5, y: 1, w: 4, h: 2 })
    expect(out.get('b')).toEqual({ x: 10, y: 1, w: 4, h: 2 })
  })
  it('what it lands on moves straight down, and pushes what is under it', () => {
    const out = settle(table, 'log', { x: 1, y: 2, w: 10, h: 4 }, 'wide')
    expect(out.get('log')).toEqual({ x: 1, y: 2, w: 10, h: 4 })
    expect(out.get('board')).toEqual({ x: 1, y: 6, w: 14, h: 8 })
    expect(out.get('hand')).toEqual({ x: 1, y: 14, w: 24, h: 4 })
    expect(out.get('seats')).toEqual({ x: 15, y: 2, w: 10, h: 4 })
    expect(clear(out)).toBe(true)
  })
  it('dropped on the neighbour below, the two swap', () => {
    const out = settle(table, 'seats', { x: 15, y: 6, w: 10, h: 4 }, 'wide')
    expect(out.get('seats')).toEqual({ x: 15, y: 6, w: 10, h: 4 })
    expect(out.get('log')).toEqual({ x: 15, y: 2, w: 10, h: 4 })
    expect(clear(out)).toBe(true)
  })
  it('growing a widget pushes its neighbours the same way', () => {
    const out = settle(table, 'board', { x: 1, y: 2, w: 20, h: 10 }, 'wide')
    expect(clear(out)).toBe(true)
    expect(out.get('seats')!.y).toBe(12)
  })
  it('keeps the widget inside the grid of the screen it is arranged for', () => {
    expect(settle(table, 'log', { x: 22, y: 0, w: 10, h: 4 }, 'wide').get('log')).toEqual({ x: 15, y: 1, w: 10, h: 4 })
    expect(settle([at('a', 1, 1, 8, 2)], 'a', { x: 5, y: 3, w: 12, h: 0 }, 'phone').get('a')).toEqual({ x: 1, y: 3, w: 8, h: 1 })
  })
  it('a widget on another layer lies over the rest and pushes nothing', () => {
    const out = settle([...table, at('note', 20, 1, 2, 1, { layer: 'front' })], 'note', { x: 2, y: 3, w: 2, h: 1 }, 'wide')
    expect(out.get('board')).toEqual({ x: 1, y: 2, w: 14, h: 8 })
  })
  it('names a widget by what it shows and whose it is', () => {
    const i = inv({ zones: [{ id: 'deck', label: 'Draw pile', layout: 'pile', display: 'pieces' }] })
    const labels = new Map([['hand', 'Hand']])
    expect(nameOf({ id: 'a', type: 'zone', of: 'deck' }, i, labels)).toBe('Draw pile')
    expect(nameOf({ id: 'b', type: 'zone', of: 'hand', seat: 'me' }, i, labels)).toBe('Hand (mine)')
    expect(nameOf({ id: 'c', type: 'zone', of: 'hand', seat: 'others' }, i, labels)).toBe("Hand (others')")
    expect(nameOf({ id: 'd', type: 'actions' }, i, labels)).toBe('Moves')
    expect(nameOf({ id: 'e', type: 'log', label: 'History' }, i, labels)).toBe('History')
  })
})
