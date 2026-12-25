import { describe, expect, it } from 'vitest'
import type { WidgetRect } from '../../../engine/types'
import { deriveTable, deriveWidgets, SCREEN_ROWS } from './derive'
import { resolveLayout } from './layout'
import { readingOrder } from './order'
import type { Inventory, InvBoard, InvZone } from './inventory'
import { inv, problems } from './testkit'

const board = (id: string, aspect = 1, display: InvBoard['display'] = 'pieces'): InvBoard => ({ id, label: id, aspect, display })
const zone = (id: string, display: InvZone['display'] = 'pieces'): InvZone => ({ id, label: id, layout: 'pile', display })
const rowZone = (id: string): InvZone => ({ id, label: id, layout: 'row', display: 'pieces' })
const rects = (i: Inventory): Record<string, WidgetRect> => Object.fromEntries(deriveWidgets(i).map(w => [w.id, w.wide as WidgetRect]))

describe('the automatic arrangement (case A: no table at all)', () => {
  const place = (id: string, layout: 'pile' | 'row' | 'fan' = 'fan', open = false) => ({ id, layout, open })
  const bottom = (i: Inventory) => Math.max(...Object.values(rects(i)).map(r => r.y + r.h - 1))

  it('one strip across the top holds the turn and the moves; there is no separate title or turn line', () => {
    const w = deriveWidgets(inv())
    expect(rects(inv())['actions']).toEqual({ x: 1, y: 1, w: 24, h: 1 })
    expect(w.some(x => x.type === 'turn' || x.type === 'title')).toBe(false)
  })
  it('timers: the strip leaves four columns for the clock', () => {
    const r = rects(inv({ timers: true }))
    expect(r['actions']).toEqual({ x: 1, y: 1, w: 20, h: 1 })
    expect(r['clock']).toEqual({ x: 21, y: 1, w: 4, h: 1 })
  })
  it('fills a screenful of rows and no more, when it can', () => {
    expect(bottom(inv())).toBe(SCREEN_ROWS)
    expect(bottom(inv({ boards: [board('b')], zones: [zone('deck')], playerPlaces: [place('hand')] }))).toBe(SCREEN_ROWS)
    expect(bottom(inv({ zones: [zone('deck'), rowZone('market')], playerPlaces: [place('hand')], maxPlayers: 4 }))).toBe(SCREEN_ROWS)
  })
  it('a board takes the left and all the height; the column beside it starts where a board of that shape ends', () => {
    const square = rects(inv({ boards: [board('b', 1)] }))
    // 14 for the board and 8 beside it: the pair is centred in the 24.
    expect(square['b']).toEqual({ x: 2, y: 2, w: 14, h: 13 })
    expect(square['me']).toMatchObject({ x: 16, y: 2, w: 8 })
    expect(square['players']).toMatchObject({ x: 16, w: 8 })
    const wide = rects(inv({ boards: [board('b', 2)] }))
    expect(wide['b']).toEqual({ x: 1, y: 2, w: 18, h: 13 })
    expect(wide['log']).toMatchObject({ x: 19, w: 6 })
  })
  it('with a board: shared rows lie under it, my own places along the bottom edge, heaps in the column', () => {
    const r = rects(inv({ boards: [board('b', 1)], zones: [zone('deck'), rowZone('market')], playerPlaces: [place('hand')], playerZones: ['hand'] }))
    expect(r['b']).toMatchObject({ y: 2, h: 8 })
    expect(r['market']).toMatchObject({ x: r['b']!.x, y: 10, h: 2 })
    expect(r['hand']).toMatchObject({ x: r['b']!.x, y: 12, h: 3 })
    expect(r['deck']!.x).toBeGreaterThan(r['b']!.x + r['b']!.w - 1)
  })
  it('without a board: the others across the top, shared places centred in the middle, mine between my seat and the log', () => {
    const r = rects(inv({ zones: [zone('deck'), rowZone('market'), zone('bin')], playerPlaces: [place('hand')], playerZones: ['hand'] }))
    expect(r['players']).toEqual({ x: 1, y: 2, w: 24, h: 2 })
    expect(r['deck']).toEqual({ x: 2, y: 4, w: 4, h: 7 })
    expect(r['market']).toEqual({ x: 6, y: 4, w: 14, h: 7 })
    expect(r['bin']).toEqual({ x: 20, y: 4, w: 4, h: 7 })
    expect(r['me']).toEqual({ x: 1, y: 11, w: 6, h: 4 })
    expect(r['hand']).toEqual({ x: 7, y: 11, w: 12, h: 4 })
    expect(r['log']).toEqual({ x: 19, y: 11, w: 6, h: 4 })
  })
  it('each of my own places is a widget of its own (a fan or row three times as wide as a heap); the others\' stay in their seats', () => {
    const w = deriveWidgets(inv({ playerPlaces: [place('hand'), place('won', 'pile', true)], playerZones: ['hand', 'won'] }))
    const own = w.filter(x => x.type === 'zone')
    expect(own.map(x => [x.of, x.seat])).toEqual([['hand', 'me'], ['won', 'me']])
    expect((own[0].wide as WidgetRect).w).toBeGreaterThan((own[1].wide as WidgetRect).w * 2)
  })
  it('shared values and counted things stand over the log', () => {
    const r = rects(inv({ globals: ['round'], zones: [zone('deck'), zone('bag', 'count')] }))
    expect(r['values']).toMatchObject({ x: 19, w: 6, h: 1 })
    expect(r['bag']).toMatchObject({ x: 19, h: 1 })
    expect(r['log']!.y).toBe(r['bag']!.y + 1)
  })
  it('more players make the seats taller, never overlapping', () => {
    for (const n of [1, 2, 3, 4, 6]) {
      const i = inv({ maxPlayers: n, boards: [board('b')], zones: [zone('deck')], playerPlaces: [place('hand', 'fan', true)], seatLines: 2 })
      expect(problems(resolveLayout(deriveWidgets(i), 'wide').placed, 'wide')).toEqual([])
      const j = inv({ maxPlayers: n, zones: [zone('deck'), rowZone('m')], playerPlaces: [place('hand', 'fan', true)], seatLines: 3 })
      expect(problems(resolveLayout(deriveWidgets(j), 'wide').placed, 'wide')).toEqual([])
    }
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
      turn: { x: 17, y: 3, w: 8, h: 3 },
      deck: { x: 17, y: 6, w: 8, h: 5 },
      me: { x: 1, y: 12, w: 16, h: 7 },
      actions: { x: 1, y: 19, w: 16, h: 4 },
      players: { x: 17, y: 11, w: 8, h: 10 },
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
    // The turn line is three rows in a narrow column; the values wrap one to a line in it (one value: still two rows).
    expect([r['title'], r['turn'], r['values'], r['clock']]).toEqual([
      { x: 17, y: 1, w: 8, h: 2 }, { x: 17, y: 3, w: 8, h: 3 }, { x: 17, y: 6, w: 8, h: 2 }, { x: 17, y: 8, w: 8, h: 2 },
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
