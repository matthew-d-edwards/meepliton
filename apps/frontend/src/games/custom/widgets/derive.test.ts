import { describe, expect, it } from 'vitest'
import type { WidgetRect } from '../../../engine/types'
import { deriveTable, deriveWidgets } from './derive'
import { resolveLayout } from './layout'
import { readingOrder } from './order'
import type { Inventory, InvBoard, InvZone } from './inventory'
import { inv, problems } from './testkit'

const board = (id: string, aspect = 1, display: InvBoard['display'] = 'pieces'): InvBoard => ({ id, label: id, aspect, display })
const zone = (id: string, display: InvZone['display'] = 'pieces'): InvZone => ({ id, label: id, layout: 'pile', display })
const rowZone = (id: string): InvZone => ({ id, label: id, layout: 'row', display: 'pieces' })
const rects = (i: Inventory): Record<string, WidgetRect> => Object.fromEntries(deriveWidgets(i).map(w => [w.id, w.wide as WidgetRect]))

describe('plan 6.1 case A: no table at all', () => {
  it('the bare game: title and turn on top, me and actions left, players and log right', () => {
    expect(rects(inv())).toEqual({
      title: { x: 1, y: 1, w: 8, h: 2 }, turn: { x: 9, y: 1, w: 16, h: 2 },
      me: { x: 1, y: 3, w: 16, h: 13 }, actions: { x: 1, y: 16, w: 16, h: 4 }, // me takes the 6 extra rows it may
      players: { x: 17, y: 3, w: 8, h: 10 }, log: { x: 17, y: 13, w: 8, h: 8 },
    })
  })
  it('timers: turn is 12 wide and a clock sits at x21', () => {
    const r = rects(inv({ timers: true }))
    expect(r['turn']).toEqual({ x: 9, y: 1, w: 12, h: 2 })
    expect(r['clock']).toEqual({ x: 21, y: 1, w: 4, h: 2 })
  })
  it('shown shared values: a full-width values widget at y3 and the main band starts at 5', () => {
    const r = rects(inv({ globals: ['score'] }))
    expect(r['values']).toEqual({ x: 1, y: 3, w: 24, h: 2 })
    expect(r['me']).toMatchObject({ y: 5 })
    expect(r['players']).toMatchObject({ y: 5 })
  })
  it('board height = clamp(round(16 / aspect), 3, 24): a strip of a board stays a strip', () => {
    expect(rects(inv({ boards: [board('b', 1)] }))['b']).toEqual({ x: 1, y: 3, w: 16, h: 16 })
    expect(rects(inv({ boards: [board('b', 2)] }))['b']).toMatchObject({ h: 8 })
    expect(rects(inv({ boards: [board('b', 4)] }))['b']).toMatchObject({ h: 4 })
    expect(rects(inv({ boards: [board('b', 16)] }))['b']).toMatchObject({ h: 3 })
    expect(rects(inv({ boards: [board('b', 0.5)] }))['b']).toMatchObject({ h: 24 })
    expect(rects(inv({ boards: [board('b', 1.5)] }))['b']).toMatchObject({ h: 11 })
  })
  it('left column: boards, then zones (piles in a row, rows and fans full width), then me, then actions, no gaps', () => {
    const r = rects(inv({ boards: [board('b', 1)], zones: [zone('deck'), zone('discard'), rowZone('hand'), zone('p')] }))
    expect(r['b']).toEqual({ x: 1, y: 3, w: 16, h: 16 })
    expect(r['deck']).toEqual({ x: 1, y: 19, w: 4, h: 5 })
    expect(r['discard']).toEqual({ x: 5, y: 19, w: 4, h: 5 })
    expect(r['hand']).toEqual({ x: 9, y: 19, w: 8, h: 5 }) // beside the two piles, in what they leave
    expect(r['p']).toEqual({ x: 1, y: 24, w: 4, h: 5 })
    expect(r['actions']).toEqual({ x: 5, y: 24, w: 12, h: 5 }) // the last piles leave room: actions sits beside them
    expect(r['me']).toMatchObject({ x: 1, y: 29, w: 16 })
  })
  it('actions goes under me, full width, when no piles end the zones (or they leave under 8 columns)', () => {
    const r = rects(inv({ zones: [rowZone('hand')] }))
    expect(r['actions']).toMatchObject({ x: 1, w: 16, h: 4 })
    expect(r['me']!.y + r['me']!.h).toBe(r['actions']!.y)
    const full = rects(inv({ zones: [zone('a'), zone('b'), zone('c')] }))
    expect(full['actions']).toMatchObject({ x: 1, w: 16, h: 4 })
    const beside = rects(inv({ zones: [zone('a'), zone('b')] }))
    expect(beside['actions']).toEqual({ x: 9, y: 3, w: 8, h: 5 })
    expect(beside['me']).toMatchObject({ x: 1, y: 8, w: 16 })
  })
  it('pile-like zones: one card wide, four to a row, then the next row', () => {
    const r = rects(inv({ zones: ['a', 'b', 'c', 'd', 'e'].map(id => zone(id)) }))
    expect(['a', 'b', 'c', 'd'].map(id => r[id]!.x)).toEqual([1, 5, 9, 13])
    expect(['a', 'b', 'c', 'd'].map(id => r[id]!.y)).toEqual([3, 3, 3, 3])
    expect(r['e']).toEqual({ x: 1, y: 8, w: 4, h: 5 })
    expect(r['me']).toMatchObject({ y: 13 })
  })
  it('a row of pieces after a pile fills the rest of the row; after four piles it starts a new full row', () => {
    const one = rects(inv({ zones: [zone('deck'), rowZone('r')] }))
    expect(one['deck']).toEqual({ x: 1, y: 3, w: 4, h: 5 })
    expect(one['r']).toEqual({ x: 5, y: 3, w: 12, h: 5 })
    const four = rects(inv({ zones: [zone('a'), zone('b'), zone('c'), zone('d'), rowZone('r')] }))
    expect(four['r']).toEqual({ x: 1, y: 8, w: 16, h: 5 })
    const three = rects(inv({ zones: [zone('a'), zone('b'), zone('c'), rowZone('r')] }))
    expect(three['r']).toEqual({ x: 1, y: 8, w: 16, h: 5 }) // 4 columns left is not enough
  })
  it('a row, a fan or a grid of pieces stays wide', () => {
    const r = rects(inv({ zones: [rowZone('r'), { ...zone('f'), layout: 'fan' }] }))
    expect(r['r']).toMatchObject({ w: 16, h: 5 })
    expect(r['f']).toMatchObject({ w: 16, h: 5 })
  })
  it('the two columns end on the same row: the log (or me) takes the difference', () => {
    const longLeft = rects(inv({ boards: [board('b', 2)] }))
    expect(longLeft['log']!.y + longLeft['log']!.h).toBe(longLeft['actions']!.y + longLeft['actions']!.h)
    const longRight = rects(inv({ zones: [zone('d')] }))
    expect(longRight['me']!.y + longRight['me']!.h).toBe(longRight['log']!.y + longRight['log']!.h)
    const huge = rects(inv({ boards: [board('b', 0.5)] }))
    expect(huge['log']!.h).toBe(16) // at most 8 more rows
    expect(rects(inv())['me']!.h).toBe(13) // at most 6 more rows
  })
  it('right column: count things two to a row (4x2 each), then players, then log', () => {
    const r = rects(inv({ zones: [zone('a', 'count'), zone('b', 'count'), zone('c', 'count')], boards: [board('bb', 1, 'count')] }))
    expect(r['bb']).toEqual({ x: 17, y: 3, w: 4, h: 2 })
    expect(r['a']).toEqual({ x: 21, y: 3, w: 4, h: 2 })
    expect(r['b']).toEqual({ x: 17, y: 5, w: 4, h: 2 })
    expect(r['c']).toEqual({ x: 21, y: 5, w: 4, h: 2 })
    expect(r['players']).toEqual({ x: 17, y: 7, w: 8, h: 10 })
    expect(r['log']).toEqual({ x: 17, y: 17, w: 8, h: 8 })
  })
  it('an odd number of counts leaves the last row half full', () => {
    const r = rects(inv({ zones: [zone('a', 'count'), zone('b', 'count'), zone('c', 'count')] }))
    expect(r['c']).toEqual({ x: 17, y: 5, w: 4, h: 2 })
    expect(r['players']).toMatchObject({ y: 7 })
  })
  it('a one-player game has no players widget', () => {
    expect(Object.keys(rects(inv({ maxPlayers: 1 })))).not.toContain('players')
  })
  it('widgets are 24x? rects with no phone key (the phone layout stays derived)', () => {
    for (const w of deriveWidgets(inv({ boards: [board('b')], zones: [zone('z')] }))) expect(w.phone).toBeUndefined()
  })
  it('ids are valid and unique even when things are named like built-ins or have odd characters', () => {
    const w = deriveWidgets(inv({ zones: [zone('log'), zone('me'), zone('a b.c'), zone('x'.repeat(60))] }))
    expect(problems(resolveLayout(w, 'wide').placed, 'wide')).toEqual([])
    expect(w.find(x => x.of === 'log')?.id).toBe('log-2')
    expect(w.find(x => x.of === 'a b.c')?.id).toBe('a_b_c')
    expect(w.find(x => x.of === 'x'.repeat(60))?.of).toBe('x'.repeat(60))
  })
})

describe('plan 6.1 case B: a section 18 table', () => {
  const table = (extra: Partial<NonNullable<Inventory['table']>> = {}): NonNullable<Inventory['table']> =>
    ({ areas: [], phone: null, playerPanel: null, groups: [], ...extra })
  const heavy = (t = table()) => inv({
    boards: [board('land', 1.5)], zones: [zone('deck')], table: {
      ...t,
      areas: t.areas.length > 0 ? t.areas : [
        { show: 'land', col: 1, row: 1, w: 8, h: 3 }, { show: 'status', col: 9, row: 1, w: 4, h: 1 },
        { show: 'deck', col: 9, row: 2, w: 4, h: 2 }, { show: 'me', col: 1, row: 4, w: 8, h: 2 },
        { show: 'players', col: 9, row: 4, w: 4, h: 1 }, { show: 'log', col: 1, row: 5, w: 12, h: 1 },
      ],
    },
  })

  it('columns double, rows are skyline packed, status becomes title+turn, actions goes under me and pushes the column down', () => {
    expect(rects(heavy())).toEqual({
      land: { x: 1, y: 1, w: 16, h: 11 },
      title: { x: 17, y: 1, w: 8, h: 2 },
      turn: { x: 17, y: 3, w: 8, h: 2 },
      deck: { x: 17, y: 5, w: 8, h: 5 },
      me: { x: 1, y: 12, w: 16, h: 7 },
      actions: { x: 1, y: 19, w: 16, h: 4 },
      players: { x: 17, y: 10, w: 8, h: 10 },
      log: { x: 1, y: 23, w: 24, h: 8 },
    })
  })
  it('legacy h is ignored: it only spanned automatic rows', () => {
    const a = rects(heavy())
    const b = rects(inv({ ...heavy(), table: { ...heavy().table!, areas: heavy().table!.areas.map(x => ({ ...x, h: 1 })) } }))
    expect(b).toEqual(a)
  })
  it('an actions area is kept where the designer put it and nothing is inserted', () => {
    const i = heavy(table({ areas: [
      { show: 'me', col: 1, row: 1, w: 8, h: 1 }, { show: 'actions', col: 9, row: 1, w: 4, h: 1 }, { show: 'land', col: 1, row: 2, w: 12, h: 1 },
    ] }))
    expect(rects(i)['actions']).toEqual({ x: 17, y: 1, w: 8, h: 4 })
    expect(deriveWidgets(i).filter(w => w.type === 'actions')).toHaveLength(1)
  })
  it('status expands to title, turn, values (if shared values) and clock (if timers), stacked in the cell columns', () => {
    const i = { ...heavy(), globals: ['g'], timers: true }
    const r = rects(i)
    expect([r['title'], r['turn'], r['values'], r['clock']]).toEqual([
      { x: 17, y: 1, w: 8, h: 2 }, { x: 17, y: 3, w: 8, h: 2 }, { x: 17, y: 5, w: 8, h: 2 }, { x: 17, y: 7, w: 8, h: 2 },
    ])
  })
  it('a group becomes a tabs widget with its members and the tabs flag', () => {
    const i = inv({
      zones: [zone('a'), zone('b')],
      table: table({ areas: [{ show: 'market', col: 1, row: 1, w: 6, h: 1 }], groups: [{ id: 'market', label: 'Market', show: ['a', 'b'], tabs: true }] }),
    })
    const w = deriveWidgets(i)
    expect(w.find(x => x.type === 'tabs')).toMatchObject({ id: 'market', show: ['a', 'b'], label: 'Market', wide: { x: 1, w: 12, h: 8 } })
    expect(w.some(x => x.of === 'a' || x.of === 'b')).toBe(false) // drawn once, inside the tabs
  })
  it('playerPanel becomes the show list of me and players', () => {
    const w = deriveWidgets(heavy(table({ playerPanel: ['hand', 'score'] })))
    expect(w.find(x => x.type === 'me')?.show).toEqual(['hand', 'score'])
    expect(w.find(x => x.type === 'players')?.show).toEqual(['hand', 'score'])
  })
  it('things the designer did not place still appear (nothing is lost)', () => {
    const i = inv({ zones: [zone('a'), zone('b')], table: table({ areas: [{ show: 'a', col: 1, row: 1, w: 6, h: 1 }] }) })
    const of = deriveWidgets(i).map(w => w.of)
    expect(of).toContain('a')
    expect(of).toContain('b')
  })
  it('the old phone list leads the phone order, with the added actions riding with me', () => {
    const d = deriveTable(heavy(table({ phone: ['log', 'me'] })))
    expect(d.phonePreferred).toEqual(['log', 'me', 'actions'])
    expect(readingOrder(resolveLayout(d.widgets, 'phone', { phonePreferred: d.phonePreferred }).placed).map(o => o.widget.id).slice(0, 3)).toEqual(['log', 'me', 'actions'])
  })
  it('without an old phone list nothing leads', () => {
    expect(deriveTable(heavy()).phonePreferred).toEqual([])
  })
})

describe('every derived layout', () => {
  // A small seeded generator so the "random" inventories are the same on every run.
  const rng = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
  const random = (n: number): Inventory => {
    const next = rng(n)
    const pick = <T,>(xs: T[]): T => xs[Math.floor(next() * xs.length)]
    const things = Math.floor(next() * 9)
    return inv({
      boards: Array.from({ length: Math.floor(next() * 3) }, (_, i) => board(`b${i}`, pick([0.3, 1, 1.5, 3, 9]), pick(['pieces', 'pieces', 'count'] as const))),
      zones: Array.from({ length: things }, (_, i) => zone(`z${i}`, pick(['pieces', 'pieces', 'count'] as const))),
      globals: next() < 0.5 ? ['g'] : [], timers: next() < 0.3, maxPlayers: 1 + Math.floor(next() * 5),
    })
  }
  it('case A: 200 random games have no overlaps, stay in both grids, and derive the same twice', () => {
    for (let n = 1; n <= 200; n++) {
      const i = random(n)
      const widgets = deriveWidgets(i)
      expect(problems(resolveLayout(widgets, 'wide').placed, 'wide'), `wide #${n}`).toEqual([])
      expect(problems(resolveLayout(widgets, 'phone').placed, 'phone'), `phone #${n}`).toEqual([])
      expect(deriveWidgets(i)).toEqual(widgets)
    }
  })
  it('case B: random areas on the 12-column grid also pack without overlap', () => {
    for (let n = 1; n <= 100; n++) {
      const next = rng(n * 7919)
      const base = random(n)
      const names = ['status', 'me', 'players', 'log', ...base.zones.map(z => z.id), ...base.boards.map(b => b.id)]
      const areas = names.filter(() => next() < 0.8).map(show => {
        const w = 1 + Math.floor(next() * 12)
        return { show, col: 1 + Math.floor(next() * (13 - w)), row: 1 + Math.floor(next() * 6), w, h: 1 + Math.floor(next() * 3) }
      })
      const i = { ...base, table: { areas, phone: null, playerPanel: null, groups: [] } }
      const widgets = deriveWidgets(i)
      expect(problems(resolveLayout(widgets, 'wide').placed, 'wide'), `wide #${n}`).toEqual([])
      expect(problems(resolveLayout(widgets, 'phone').placed, 'phone'), `phone #${n}`).toEqual([])
      expect(deriveWidgets(i)).toEqual(widgets)
    }
  })
})
