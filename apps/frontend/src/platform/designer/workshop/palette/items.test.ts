import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import { layoutOf } from '../grid/gridModel'
import { PALETTE_ITEMS, SINGLE, addItem } from './items'

const examples = loadExamples()
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T
const example = (id: string): GameDefinition => clone(examples.get(id)!)

describe('palette items', () => {
  it('every tile has a one-word name and a tooltip', () => {
    for (const i of PALETTE_ITEMS) {
      expect(i.label, i.id).toMatch(/^\S+$/)
      expect(i.hint.length, i.id).toBeGreaterThan(5)
    }
    for (const w of ['Title', 'Turn', 'Players', 'You', 'Log', 'Actions', 'Clock', 'Scoreboard', 'Button', 'Text', 'Picture', 'Tabs', 'Board', 'Track', 'Deck', 'Hand', 'Pile', 'Row', 'Pieces', 'Dice', 'Value']) {
      expect(PALETTE_ITEMS.map(i => i.label), w).toContain(w)
    }
  })

  it('Track adds a track board and its widget in one edit', () => {
    const r = addItem({ ...example('crazy-eights'), boards: [] }, 'track')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.def.boards?.[0].generate?.kind).toBe('track')
    expect((r.def.table?.widgets ?? []).some(w => w.type === 'board' && w.of === r.def.boards?.[0].id)).toBe(true)
  })

  it('a Hand nothing uses is selected, not added again, even when the saved game has its keys in another order', () => {
    const one = addItem(example('crazy-eights'), 'hand')
    expect(one.ok).toBe(true)
    if (!one.ok) return
    const reordered = (v: unknown): unknown => Array.isArray(v) ? v.map(reordered) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reordered(x)])) : v
    const saved = reordered(one.def) as GameDefinition
    const again = addItem(saved, 'hand')
    expect(again.ok).toBe(true)
    if (again.ok) expect(again.def.zones.length).toBe(saved.zones.length)
  })

  it('Deck, Tokens, Pieces and Dice that nothing uses yet are selected, not added again', () => {
    const blank = { ...example('crazy-eights'), components: [], zones: [], boards: [], vars: [], actions: [], rules: [], phases: [], setup: [] } as unknown as GameDefinition
    for (const id of ['deck', 'tokens', 'piece', 'dice']) {
      const one = addItem(blank, id)
      expect(one.ok, id).toBe(true)
      if (!one.ok) continue
      const again = addItem(one.def, id)
      expect(again.ok, id).toBe(true)
      if (again.ok) expect(again.def.components.length, id).toBe(one.def.components.length)
    }
  })

  it('a part there is one of, already on the table, is selected instead of added again', () => {
    const def = example('crazy-eights')
    for (const id of SINGLE) {
      const first = addItem(def, id)
      if (!first.ok) continue
      const twice = addItem(first.def, id)
      expect(twice.ok, id).toBe(true)
      if (twice.ok) expect(layoutOf(twice.def, 'wide').filter(p => p.widget.type === id).length, id).toBeLessThanOrEqual(1)
    }
  })

  it('Tabs gathers the places nothing shows, or else the shared places already on the table, and nothing is drawn twice', () => {
    const def = example('crazy-eights')
    const r = addItem(def, 'tabs')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const widgets = r.def.table?.widgets ?? []
    const tabs = widgets.filter(w => w.type === 'tabs')
    expect(tabs).toHaveLength(1)
    expect((tabs[0].show ?? []).length).toBeGreaterThanOrEqual(2)
    for (const id of tabs[0].show ?? []) expect(widgets.some(w => w.type === 'zone' && w.of === id), id).toBe(false)
    // A second Tabs has nothing left to take.
    expect(addItem(r.def, 'tabs').ok).toBe(false)
  })

  it('Tabs says so when there is nothing to put in it', () => {
    const def = example('pig')
    const r = addItem(def, 'tabs')
    expect(r.ok).toBe(false)
  })

  it('Dice adds one die that shows what it rolled, and a piece added after it does not start among the dice', () => {
    const blank = { schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }], rules: [], zones: [], components: [], actions: [] } as unknown as GameDefinition
    const r = addItem(blank, 'dice')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const die = r.def.components[0]
    expect(die.items).toHaveLength(1)
    expect(die.vars?.map(v => v.id)).toEqual(['face'])
    expect(r.def.view?.card?.label).toBe('str(card.face)')
    const p = addItem(r.def, 'piece')
    expect(p.ok).toBe(true)
    if (p.ok) expect(p.def.components[1].zone).not.toBe(die.zone)
  })
})
