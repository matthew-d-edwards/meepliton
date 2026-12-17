// All 18 example games, read from disk: derive the wide and phone layouts and check what must always hold.
import { describe, expect, it } from 'vitest'
import { checkers, crazyEights, euchre } from '../__fixtures__/views'
import { loadExamples } from '../../../../scripts/exampleGames'
import type { WidgetDef } from '../../../engine/types'
import { deriveTable } from './derive'
import { resolveLayout } from './layout'
import { inventoryFromDefinition, inventoryFromView } from './inventory'
import { readingOrder } from './order'
import { problems } from './testkit'

const examples = loadExamples()
const line = (w: WidgetDef, r: { x: number; y: number; w: number; h: number }) =>
  `${w.id.padEnd(12)} ${w.type.padEnd(8)} ${(w.of ?? '').padEnd(12)} x${r.x} y${r.y} ${r.w}x${r.h}`

describe('the example games', () => {
  it('there are 18 (the expansion is resolved against its base: lists merged by id, table overlaid)', () => {
    expect(examples.size).toBe(18)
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
