import { describe, expect, it } from 'vitest'
import type { WidgetDef } from '../../../engine/types'
import { resolveLayout } from './layout'
import type { Placed } from './order'
import { derivePhone, phoneOrder, phoneSize } from './phone'
import { problems, r, wd } from './testkit'

const wide = (list: WidgetDef[]): Placed[] => resolveLayout(list, 'wide').placed
const phoneOf = (list: WidgetDef[], preferred?: string[]) => derivePhone(wide(list), list, preferred)

describe('plan 6.2 steps 2-3: phone size', () => {
  it('width 4 when wide w <= 8 and h <= 3, else 8', () => {
    expect(phoneSize(wd('a', 'value', undefined), { w: 4, h: 2 }).w).toBe(4)
    expect(phoneSize(wd('a', 'title', undefined), { w: 8, h: 3 }).w).toBe(4)
    expect(phoneSize(wd('a', 'title', undefined), { w: 8, h: 4 }).w).toBe(8)
    expect(phoneSize(wd('a', 'turn', undefined), { w: 9, h: 2 }).w).toBe(8)
  })
  it('a pile-like zone (4 wide or less) is a width-4 widget with its own height; a strip board is not', () => {
    expect(phoneSize(wd('z', 'zone', undefined), { w: 4, h: 5 })).toEqual({ w: 4, h: 5 })
    expect(phoneSize(wd('z', 'zone', undefined), { w: 5, h: 5 })).toEqual({ w: 8, h: 4 })
    expect(phoneSize(wd('b', 'board', undefined), { w: 8, h: 3 })).toEqual({ w: 8, h: 4 })
    expect(phoneSize(wd('b', 'board', undefined), { w: 4, h: 2 })).toEqual({ w: 4, h: 2 })
  })
  it('width-4 widgets keep their height', () => {
    expect(phoneSize(wd('a', 'title', undefined), { w: 8, h: 3 })).toEqual({ w: 4, h: 3 })
    expect(phoneSize(wd('a', 'clock', undefined), { w: 4, h: 2 })).toEqual({ w: 4, h: 2 })
  })
  it('fit widgets keep their aspect: h = clamp(round(8 * h / w), 2, 40); a board keeps one more row for its zoom buttons', () => {
    expect(phoneSize(wd('b', 'board', undefined), { w: 16, h: 16 })).toEqual({ w: 8, h: 9 })
    expect(phoneSize(wd('b', 'board', undefined), { w: 24, h: 6 })).toEqual({ w: 8, h: 3 })
    expect(phoneSize(wd('b', 'board', undefined), { w: 9, h: 40 })).toEqual({ w: 8, h: 37 })
    expect(phoneSize(wd('b', 'board', undefined), { w: 9, h: 80 })).toEqual({ w: 8, h: 40 })
    expect(phoneSize(wd('p', 'picture', undefined), { w: 16, h: 16 })).toEqual({ w: 8, h: 8 })
  })
  it('scroll widgets are a little shorter on the phone: h = clamp(round(h * 0.75), 3, 8)', () => {
    expect(phoneSize(wd('z', 'zone', undefined), { w: 16, h: 5 })).toEqual({ w: 8, h: 4 })
    expect(phoneSize(wd('z', 'players', undefined), { w: 8, h: 10 })).toEqual({ w: 8, h: 8 })
    expect(phoneSize(wd('z', 'log', undefined), { w: 24, h: 1 })).toEqual({ w: 8, h: 3 })
  })
  it('the turn line is always the full width and four rows', () => {
    expect(phoneSize(wd('t', 'turn', undefined), { w: 4, h: 2 })).toEqual({ w: 8, h: 4 })
    expect(phoneSize(wd('t', 'turn', undefined), { w: 16, h: 3 })).toEqual({ w: 8, h: 4 })
  })
  it('an explicit fit overrides the type default', () => {
    expect(phoneSize(wd('z', 'zone', undefined, { fit: 'fit' }), { w: 16, h: 12 })).toEqual({ w: 8, h: 6 })
  })
})

describe('plan 6.2 step 1: phone order', () => {
  const ids = (list: WidgetDef[], preferred?: string[]) => phoneOrder(wide(list), preferred).map(w => w.id)

  it('within a group it is the wide reading order', () => {
    const list = [wd('b', 'zone', r(9, 1, 8, 4), { of: 'y' }), wd('a', 'board', r(1, 1, 8, 4), { of: 'x' }), wd('c', 'zone', r(1, 5, 8, 4), { of: 'z' })]
    expect(ids(list)).toEqual(['a', 'b', 'c'])
  })
  it('widgets hidden on wide are not in it', () => {
    expect(ids([wd('a', 'title', 'hide'), wd('b', 'log', r(1, 1, 8, 4))])).toEqual(['b'])
  })
  it('the moves first, the compact header, the others, every shared thing, own zone, me, log, then the rest', () => {
    const list = [
      wd('log', 'log', r(17, 20, 8, 8)),
      wd('players', 'players', r(17, 3, 8, 10)),
      wd('draw', 'button', r(17, 13, 4, 2), { of: 'draw' }),
      wd('act', 'actions', r(1, 14, 16, 4)),
      wd('me', 'me', r(1, 18, 16, 7)),
      wd('hand', 'zone', r(1, 8, 16, 6), { of: 'hand', seat: 'me' }),
      wd('others', 'zone', r(9, 3, 8, 5), { of: 'hand', seat: 'others' }),
      wd('pile', 'zone', r(5, 3, 4, 5), { of: 'pile' }),
      wd('deck', 'zone', r(1, 3, 4, 5), { of: 'deck' }),
      wd('suit', 'value', r(13, 1, 4, 2), { of: 'trump' }),
      wd('turn', 'turn', r(9, 1, 4, 2)),
      wd('title', 'title', r(1, 1, 8, 2)),
      wd('score', 'value', r(17, 15, 8, 3), { of: 'score', seat: 'all' }),
    ]
    expect(ids(list)).toEqual(['act', 'title', 'turn', 'suit', 'others', 'players', 'deck', 'pile', 'hand', 'me', 'log', 'draw', 'score'])
  })
  it('the clock pairs with the title, then turn, then values', () => {
    const list = [
      wd('turn', 'turn', r(9, 1, 12, 2)), wd('title', 'title', r(1, 1, 8, 2)), wd('clock', 'clock', r(21, 1, 4, 2)),
      wd('values', 'values', r(1, 3, 24, 2)), wd('z', 'zone', r(1, 5, 16, 5), { of: 'z' }),
    ]
    expect(ids(list)).toEqual(['title', 'clock', 'turn', 'values', 'z'])
    const p = phoneOf(list)
    expect(p['title']).toEqual({ x: 1, y: 1, w: 4, h: 2 })
    expect(p['clock']).toEqual({ x: 5, y: 1, w: 4, h: 2 })
  })
  it('tabs count as a shared thing; a seat "others" zone goes with the other players, before the table', () => {
    const list = [
      wd('o', 'zone', r(1, 1, 8, 4), { of: 'h', seat: 'others' }),
      wd('tabs', 'tabs', r(1, 5, 8, 8), { show: ['a'] }),
      wd('log', 'log', r(1, 13, 8, 4)),
      wd('me', 'me', r(1, 17, 8, 4)),
    ]
    expect(ids(list)).toEqual(['o', 'tabs', 'me', 'log'])
  })
  it('the viewer and the log sit in the same relative order with or without shared things', () => {
    const list = [wd('a', 'log', r(1, 1, 8, 4)), wd('me', 'me', r(1, 5, 8, 4)), wd('z', 'players', r(1, 9, 8, 4))]
    expect(ids(list)).toEqual(['z', 'me', 'a'])
  })
  it('a front value stays out of the header (it sits on something else)', () => {
    const list = [wd('b', 'board', r(1, 1, 12, 12), { of: 'b' }), wd('s', 'value', r(10, 2, 3, 2), { layer: 'front' }), wd('t', 'turn', r(13, 1, 8, 2))]
    expect(ids(list)).toEqual(['t', 'b', 's'])
  })
  it('a preferred list (old table.phone) leads and is not rearranged; the rest follows the rule', () => {
    const list = [
      wd('t', 'turn', r(1, 1, 12, 2)), wd('bd', 'board', r(1, 3, 12, 12), { of: 'b' }),
      wd('log', 'log', r(13, 3, 8, 8)), wd('me', 'me', r(1, 15, 12, 7)), wd('p', 'players', r(13, 11, 8, 8)),
    ]
    expect(ids(list, ['log', 'bd'])).toEqual(['log', 'bd', 't', 'p', 'me'])
    expect(ids(list, ['nope', 'log'])).toEqual(['log', 't', 'p', 'bd', 'me'])
  })
})

describe('plan 6.2 step 4: placing in order', () => {
  it('a width-4 widget joins the previous width-4 widget at x5; otherwise x1 under everything', () => {
    const list = [
      wd('a', 'value', r(1, 1, 4, 2)), wd('b', 'value', r(5, 1, 4, 2)), wd('c', 'value', r(9, 1, 4, 2)),
      wd('d', 'log', r(1, 3, 12, 6)), wd('e', 'button', r(1, 9, 4, 2)),
    ]
    expect(phoneOf(list)).toEqual({
      a: { x: 1, y: 1, w: 4, h: 2 }, b: { x: 5, y: 1, w: 4, h: 2 }, c: { x: 1, y: 3, w: 4, h: 2 },
      d: { x: 1, y: 5, w: 8, h: 5 }, e: { x: 1, y: 10, w: 4, h: 2 },
    })
  })
  it('two piles sit side by side on one phone row', () => {
    const list = [wd('deck', 'zone', r(1, 3, 4, 5), { of: 'd' }), wd('pile', 'zone', r(5, 3, 4, 5), { of: 'p' }), wd('me', 'me', r(1, 8, 16, 7))]
    const p = phoneOf(list)
    expect(p['deck']).toEqual({ x: 1, y: 1, w: 4, h: 5 })
    expect(p['pile']).toEqual({ x: 5, y: 1, w: 4, h: 5 })
    expect(p['me']).toMatchObject({ x: 1, y: 6 })
  })
  it('a pair of unequal heights: the next row starts under the taller one', () => {
    const list = [wd('a', 'title', r(1, 1, 8, 3)), wd('b', 'value', r(9, 1, 4, 2)), wd('c', 'log', r(1, 4, 12, 4))]
    const p = phoneOf(list)
    expect(p['b']).toEqual({ x: 5, y: 1, w: 4, h: 2 })
    expect(p['c']).toEqual({ x: 1, y: 4, w: 8, h: 3 })
  })
  it('three width-4 in a row: the third starts a new row (the previous one sits at x5)', () => {
    const list = [wd('a', 'value', r(1, 1, 4, 2)), wd('b', 'value', r(5, 1, 4, 2)), wd('c', 'value', r(9, 1, 4, 2))]
    expect(phoneOf(list)['c']).toEqual({ x: 1, y: 3, w: 4, h: 2 })
  })
  it('hidden on wide and back-layer widgets are hidden on the phone', () => {
    const list = [wd('a', 'title', 'hide'), wd('f', 'picture', r(1, 1, 24, 10), { layer: 'back', image: 'f', alt: '' }), wd('b', 'log', r(1, 1, 8, 4))]
    expect(phoneOf(list)).toEqual({ a: 'hide', f: 'hide', b: { x: 1, y: 1, w: 8, h: 3 } })
  })
  it('a front widget is an ordinary row on the phone', () => {
    const list = [wd('b', 'board', r(1, 1, 12, 12), { of: 'b' }), wd('s', 'value', r(10, 2, 3, 2), { layer: 'front' })]
    expect(phoneOf(list)['s']).toMatchObject({ x: 1, w: 4 })
  })
  it('never overlaps, stays in the 8-column grid, is deterministic', () => {
    const list = [
      wd('a', 'title', r(1, 1, 8, 2)), wd('b', 'turn', r(9, 1, 16, 2)), wd('c', 'board', r(1, 3, 16, 16), { of: 'x' }),
      wd('d', 'players', r(17, 3, 8, 10)), wd('e', 'value', r(17, 13, 4, 2)), wd('f', 'value', r(21, 13, 4, 2)),
      wd('g', 'me', r(1, 19, 16, 7)), wd('h', 'actions', r(1, 26, 16, 4)), wd('i', 'log', r(17, 15, 8, 8)),
    ]
    const p = phoneOf(list)
    const placed = list.flatMap(widget => { const rect = p[widget.id]; return typeof rect === 'object' ? [{ widget, rect }] : [] })
    expect(problems(placed, 'phone')).toEqual([])
    expect(phoneOf(list)).toEqual(p)
  })
})
