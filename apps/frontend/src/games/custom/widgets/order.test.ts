import { describe, expect, it } from 'vitest'
import { readingOrder } from './order'
import type { Placed } from './order'
import { r, wd } from './testkit'

const place = (id: string, type: Parameters<typeof wd>[1], rect: ReturnType<typeof r>, extra: Parameters<typeof wd>[3] = {}): Placed =>
  ({ widget: wd(id, type, rect, extra), rect })
const ids = (p: Placed[]) => readingOrder(p).map(o => o.widget.id)

describe('plan 4.5: reading and focus order', () => {
  it('top edge, then left edge, then id', () => {
    expect(ids([
      place('d', 'log', r(1, 5, 4, 2)), place('b', 'turn', r(9, 1, 4, 2)), place('c', 'title', r(1, 1, 4, 2)),
      place('a', 'text', r(1, 5, 4, 2)),
    ])).toEqual(['c', 'b', 'a', 'd'])
  })
  it('does not depend on the order of the input', () => {
    const list = [place('a', 'zone', r(1, 3, 4, 4)), place('b', 'zone', r(5, 3, 4, 4)), place('c', 'log', r(1, 1, 8, 2))]
    expect(ids(list)).toEqual(ids([...list].reverse()))
  })
  it('a front widget is read right after the normal widget under its top-left cell', () => {
    expect(ids([
      place('board', 'board', r(1, 1, 12, 12)),
      place('badge', 'value', r(10, 2, 3, 2), { layer: 'front' }),
      place('side', 'log', r(13, 1, 6, 6)),
      place('under', 'zone', r(1, 13, 6, 4)),
    ])).toEqual(['board', 'badge', 'side', 'under'])
  })
  it('a front widget over nothing sorts like any other', () => {
    expect(ids([place('f', 'value', r(1, 9, 2, 2), { layer: 'front' }), place('z', 'zone', r(1, 1, 4, 4))])).toEqual(['z', 'f'])
  })
  it('a back picture with empty alt is aria-hidden; with alt it is not', () => {
    const out = readingOrder([
      place('felt', 'picture', r(1, 1, 24, 10), { layer: 'back', alt: '' }),
      place('map', 'picture', r(1, 1, 6, 6), { layer: 'back', alt: 'A map' }),
      place('plain', 'picture', r(7, 1, 6, 6), { alt: '' }),
    ])
    const hidden = Object.fromEntries(out.map(o => [o.widget.id, o.ariaHidden]))
    expect(hidden).toEqual({ felt: true, map: false, plain: false })
  })
})
