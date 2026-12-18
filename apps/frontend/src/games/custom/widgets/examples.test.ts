// All 19 example games, read from disk: derive the wide and phone layouts and check what must always hold.
import { describe, expect, it } from 'vitest'
import { checkers, clockView, crazyEights, euchre, withClocks } from '../__fixtures__/views'
import { loadExamples } from '../../../../scripts/exampleGames'
import type { WidgetDef } from '../../../engine/types'
import { deriveTable } from './derive'
import { resolveLayout } from './layout'
import { inventoryFromDefinition, inventoryFromView, timersSeen } from './inventory'
import { readingOrder } from './order'
import { problems } from './testkit'

const examples = loadExamples()
const line = (w: WidgetDef, r: { x: number; y: number; w: number; h: number }) =>
  `${w.id.padEnd(12)} ${w.type.padEnd(8)} ${(w.of ?? '').padEnd(12)} x${r.x} y${r.y} ${r.w}x${r.h}`

describe('the example games', () => {
  it('there are 19 (the expansion is resolved against its base: lists merged by id, table overlaid)', () => {
    expect(examples.size).toBe(20)
    expect(examples.get('pig-coin-rush')?.zones.map(z => z.id)).toEqual(['table', 'pot', 'purse'])
  })

  describe.each([...examples])('%s', (id, def) => {
    const inv = inventoryFromDefinition(def)
    const derived = deriveTable(inv)
    const opts = { phonePreferred: derived.phonePreferred }
    const wide = resolveLayout(derived.widgets, 'wide', opts)
    const phone = resolveLayout(derived.widgets, 'phone', opts)

    it('has no overlaps, every widget in its grid, valid unique ids (wide and phone)', () => {
      expect(problems(wide.placed, 'wide')).toEqual([])
      expect(problems(phone.placed, 'phone')).toEqual([])
    })
    it('is deterministic', () => {
      expect(deriveTable(inventoryFromDefinition(def))).toEqual(derived)
    })
    it('shows everything: every drawn board and shared zone is a widget (or in tabs), plus me, actions, turn, title, log', () => {
      const shown = new Set(derived.widgets.flatMap(w => [w.of, ...(w.show ?? [])]))
      for (const t of [...inv.boards, ...inv.zones]) expect(shown.has(t.id), `${id}: ${t.id}`).toBe(true)
      const types = new Set(derived.widgets.map(w => w.type))
      for (const t of ['me', 'actions', 'turn', 'title', 'log']) expect(types.has(t), t).toBe(true)
    })
    it('the phone layout shows every wide widget and reads in the order it is drawn', () => {
      expect(phone.placed.map(p => p.widget.id).sort()).toEqual(wide.placed.map(p => p.widget.id).sort())
      const ys = readingOrder(phone.placed).map(o => o.rect.y)
      expect(ys).toEqual([...ys].sort((a, b) => a - b))
    })
    it('phone reading order: header, shared things, me, actions, players, log (where those exist and no old phone list leads)', () => {
      if (derived.phonePreferred.length > 0) return
      const order = readingOrder(phone.placed).map(o => o.widget)
      const at = (f: (w: WidgetDef) => boolean) => order.findIndex(f)
      const lastShared = Math.max(...order.map((w, i) => (w.seat === undefined && ['board', 'zone', 'tabs'].includes(w.type) ? i : -1)))
      const idx = (t: string) => at(w => w.type === t)
      expect(idx('turn')).toBeLessThan(Math.max(at(w => w.type === 'board' || w.type === 'zone' || w.type === 'tabs'), 1))
      for (const [a, b] of [['me', 'actions'], ['actions', 'players'], ['players', 'log']] as const) if (idx(a) >= 0 && idx(b) >= 0) expect(idx(a), `${a} before ${b}`).toBeLessThan(idx(b))
      if (idx('me') >= 0) expect(lastShared).toBeLessThan(idx('me'))
    })
    it('case A: pile-like zones are a card wide, never a full-width slab', () => {
      if (def.table) return
      for (const z of inv.zones.filter(z => z.layout === 'pile' && z.display !== 'count')) {
        const w = derived.widgets.find(x => x.of === z.id)!
        expect(w.wide).toMatchObject({ w: 4, h: 5 })
      }
    })
    it('writes no phone keys (the phone layout stays derived)', () => {
      expect(derived.widgets.some(w => w.phone !== undefined)).toBe(false)
    })
    it('matches its snapshot', () => {
      const text = (p: typeof wide) => readingOrder(p.placed).map(o => line(o.widget, o.rect)).join('\n')
      expect(`WIDE\n${text(wide)}\n\nPHONE\n${text(phone)}`).toMatchSnapshot()
    })
  })
})

describe('a view gives the same layout as its definition', () => {
  it('crazy eights (no table): identical widgets', () => {
    expect(deriveTable(inventoryFromView(crazyEights)).widgets).toEqual(deriveTable(inventoryFromDefinition(examples.get('crazy-eights')!)).widgets)
  })
  // The checkers and euchre fixtures are cut-down views (not the real games), so only the invariants are compared.
  it.each([['checkers', checkers], ['euchre', euchre]])('%s fixture: a valid layout in both grids', (_n, view) => {
    const d = deriveTable(inventoryFromView(view))
    expect(problems(resolveLayout(d.widgets, 'wide').placed, 'wide')).toEqual([])
    expect(problems(resolveLayout(d.widgets, 'phone', { phonePreferred: d.phonePreferred }).placed, 'phone')).toEqual([])
  })
})

describe('a running timer never changes the layout', () => {
  it('a view with a running clock and the same view without give the same table', () => {
    const quiet = deriveTable(inventoryFromView(crazyEights))
    expect(inventoryFromView(clockView(90, 25)).timers).toBe(false)
    expect(deriveTable(inventoryFromView(withClocks(crazyEights, 30, 10)))).toEqual(quiet)
    expect(deriveTable(inventoryFromView(withClocks(crazyEights, null, null)))).toEqual(quiet)
  })
  it('a game that declares a timer has its clock from the definition, in every view', () => {
    const def = [...examples.values()].find(d => inventoryFromDefinition(d).timers)
    expect(def).toBeDefined()
    expect(deriveTable(inventoryFromDefinition(def!)).widgets.some(w => w.type === 'clock')).toBe(true)
  })
  it('a caller with only views latches it for the room: once seen, always on', () => {
    expect(timersSeen(false, crazyEights)).toBe(false)
    const seen = timersSeen(false, withClocks(crazyEights, 30, null))
    expect(seen).toBe(true)
    expect(timersSeen(seen, crazyEights)).toBe(true)
    const a = deriveTable(inventoryFromView(crazyEights, seen))
    expect(a.widgets.some(w => w.type === 'clock')).toBe(true)
  })
})

describe('small boards keep their shape', () => {
  it('honeycomb-hollow: the 3:1 fair board is not forced up to 8 rows', () => {
    const w = deriveTable(inventoryFromDefinition(examples.get('honeycomb-hollow')!)).widgets.find(x => x.of === 'fair')!
    expect(w.wide).toMatchObject({ w: 8, h: 3 })
  })
})

describe('fenlight: the first example whose table is written widget by widget', () => {
  const def = examples.get('fenlight')!
  const widgets = def.table?.widgets ?? []
  it('has both grids written out, every widget in the wide grid and in the phone grid or hidden on purpose', () => {
    expect(widgets.length).toBeGreaterThan(8)
    for (const w of widgets) expect(w.wide, w.id).toBeDefined()
    expect(widgets.filter(w => w.phone === undefined)).toEqual([])
  })
  it.each(['wide', 'phone'] as const)('has no overlaps and every widget inside the %s grid', grid => {
    const { placed } = resolveLayout(widgets, grid)
    expect(problems(placed, grid)).toEqual([])
  })
  it('shows the board, the hand, the turn, the actions, the players and the log', () => {
    const types = new Set(widgets.map(w => w.type))
    for (const t of ['board', 'me', 'turn', 'actions', 'players', 'log']) expect(types.has(t), t).toBe(true)
  })
})
