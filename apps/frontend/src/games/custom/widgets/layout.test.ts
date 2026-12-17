import { describe, expect, it } from 'vitest'
import { placeNewOnWide, resolveLayout } from './layout'
import { placeNewOnPhone } from './phone'
import { problems, r, wd } from './testkit'

describe('plan 3.1: derived versus customised phone', () => {
  const list = () => [wd('a', 'title', r(1, 1, 8, 2)), wd('b', 'log', r(1, 3, 8, 8))]

  it('no phone key anywhere: every rect is derived', () => {
    const out = resolveLayout(list(), 'phone')
    expect(out.custom).toBe(false)
    expect(out.placed.map(p => p.rect)).toEqual([{ x: 1, y: 1, w: 4, h: 2 }, { x: 1, y: 3, w: 8, h: 6 }])
  })
  it('one phone key makes it customised: other widgets use the new-widget rule, the written ones are kept', () => {
    const l = [wd('a', 'title', r(1, 1, 8, 2), { phone: r(1, 5, 8, 2) }), wd('b', 'log', r(1, 3, 8, 8))]
    const out = resolveLayout(l, 'phone')
    expect(out.custom).toBe(true)
    expect(out.placed.map(p => p.rect)).toEqual([{ x: 1, y: 5, w: 8, h: 2 }, { x: 1, y: 7, w: 8, h: 6 }])
  })
  it('"hide" counts as a phone key and hides only there', () => {
    const l = [wd('a', 'title', r(1, 1, 8, 2), { phone: 'hide' }), wd('b', 'log', r(1, 3, 8, 8))]
    const phone = resolveLayout(l, 'phone')
    expect(phone.custom).toBe(true)
    expect(phone.placed.map(p => p.widget.id)).toEqual(['b'])
    expect(resolveLayout(l, 'wide').placed.map(p => p.widget.id)).toEqual(['a', 'b'])
  })
  it('"hide" on wide hides the widget on wide only', () => {
    const l = [wd('a', 'title', 'hide', { phone: r(1, 1, 4, 2) }), wd('b', 'log', r(1, 1, 8, 4))]
    expect(resolveLayout(l, 'wide').placed.map(p => p.widget.id)).toEqual(['b'])
    expect(resolveLayout(l, 'phone').placed.map(p => p.widget.id)).toEqual(['a', 'b'])
  })
  it('"Reset phone" (removing every phone key) returns to the derived layout', () => {
    const custom = [wd('a', 'title', r(1, 1, 8, 2), { phone: r(1, 9, 8, 2) }), wd('b', 'log', r(1, 3, 8, 8))]
    const reset = custom.map(({ phone: _p, ...w }) => w)
    expect(resolveLayout(reset, 'phone')).toEqual(resolveLayout(list(), 'phone'))
  })
  it('out-of-grid rects are clamped into the grid', () => {
    const out = resolveLayout([wd('a', 'log', { x: 20, y: 0, w: 30, h: 5 })], 'wide')
    expect(problems(out.placed, 'wide')).toEqual([])
  })
})

describe('plan 6.3: a new widget in the other layout', () => {
  it('added on Desktop while Phone is custom: derived size, x1, under everything', () => {
    const existing = [{ x: 1, y: 1, w: 8, h: 4 }, { x: 1, y: 5, w: 4, h: 3 }]
    expect(placeNewOnPhone(wd('n', 'zone', undefined), { w: 16, h: 5 }, existing)).toEqual({ x: 1, y: 8, w: 8, h: 4 })
    expect(placeNewOnPhone(wd('n', 'value', undefined), { w: 4, h: 2 }, existing)).toEqual({ x: 1, y: 8, w: 4, h: 2 })
    expect(placeNewOnPhone(wd('n', 'log', undefined), { w: 8, h: 8 }, [])).toEqual({ x: 1, y: 1, w: 8, h: 6 })
  })
  it('a wide widget without a phone key in a custom layout gets that rule, in list order', () => {
    const l = [
      wd('a', 'title', r(1, 1, 8, 2), { phone: r(1, 1, 8, 2) }),
      wd('n1', 'zone', r(1, 3, 16, 5)), wd('n2', 'value', r(17, 3, 4, 2)),
    ]
    expect(resolveLayout(l, 'phone').placed.map(p => p.rect)).toEqual([
      { x: 1, y: 1, w: 8, h: 2 }, { x: 1, y: 3, w: 8, h: 4 }, { x: 1, y: 7, w: 4, h: 2 },
    ])
  })
  it('added on Phone: wide rect = default size at the first fit (y from 1, x from 1)', () => {
    const existing = [
      { widget: wd('a', 'board', r(1, 1, 14, 8)), rect: r(1, 1, 14, 8) },
      { widget: wd('b', 'log', r(15, 1, 8, 8)), rect: r(15, 1, 8, 8) },
    ]
    expect(placeNewOnWide({ w: 4, h: 2 }, existing)).toEqual({ x: 1, y: 9, w: 4, h: 2 })
    expect(placeNewOnWide({ w: 2, h: 2 }, existing)).toEqual({ x: 23, y: 1, w: 2, h: 2 })
  })
  it('first fit ignores back and front widgets, and goes to the bottom when nothing fits above', () => {
    const wall = [
      { widget: wd('felt', 'picture', r(1, 1, 24, 10), { layer: 'back' }), rect: r(1, 1, 24, 10) },
      { widget: wd('a', 'board', r(1, 3, 24, 4)), rect: r(1, 3, 24, 4) },
    ]
    expect(placeNewOnWide({ w: 6, h: 2 }, wall)).toEqual({ x: 1, y: 1, w: 6, h: 2 })
    expect(placeNewOnWide({ w: 6, h: 4 }, wall)).toEqual({ x: 1, y: 7, w: 6, h: 4 })
    expect(placeNewOnWide({ w: 6, h: 2 }, [])).toEqual({ x: 1, y: 1, w: 6, h: 2 })
  })
  it('any widget with no usable wide rect (hand-edited JSON) is placed by the same rule, without overlap', () => {
    const l = [wd('a', 'board', r(1, 1, 14, 8)), wd('b', 'log', undefined), wd('c', 'log', undefined)]
    const out = resolveLayout(l, 'wide')
    expect(problems(out.placed, 'wide')).toEqual([])
    expect(out.placed.map(p => p.widget.id)).toEqual(['a', 'b', 'c'])
    expect(out.placed[1].rect).toEqual({ x: 15, y: 1, w: 8, h: 8 })
  })
})
