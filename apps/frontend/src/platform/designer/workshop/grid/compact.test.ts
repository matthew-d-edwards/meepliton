import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition, WidgetDef, WidgetRect } from '../../../../engine/types'
import { deriveTable } from '../../../../games/custom/widgets/derive'
import { inventoryFromDefinition } from '../../../../games/custom/widgets/inventory'
import { resolveLayout } from '../../../../games/custom/widgets/layout'
import { problems } from '../../../../games/custom/widgets/testkit'
import { compactWide, gridPreview, layoutOf, materialise, move } from './gridModel'

const examples = loadExamples()
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T
const example = (id: string): GameDefinition => clone(examples.get(id)!)
const derived = (def: GameDefinition): WidgetDef[] => deriveTable(inventoryFromDefinition(def)).widgets
const wide = (w: WidgetDef | undefined): WidgetRect => w!.wide as WidgetRect
const byType = (ws: WidgetDef[], type: string): WidgetDef | undefined => ws.find(w => w.type === type)

describe('compactWide: the tidy grid shown before the first edit and written at it', () => {
  it('cuts the text-only parts to about what they hold', () => {
    const def = example('checkers')
    const raw = derived(def)
    const out = compactWide(def, raw)
    expect(wide(byType(out, 'turn')).h).toBeLessThanOrEqual(2)
    expect(wide(byType(out, 'actions')).h).toBeLessThanOrEqual(3)
    expect(wide(byType(out, 'me')).h).toBeLessThan(wide(byType(raw, 'me')).h + 1)
    expect(wide(byType(out, 'players')).h).toBeLessThan(wide(byType(raw, 'players')).h)
  })

  it('sizes a player panel by what the per-player places are: a count is a line, a hand is a row of cards', () => {
    const def = example('crazy-eights')
    const counted = clone(def)
    counted.zones = counted.zones.map(z => (z.scope === 'player' ? { ...z, display: 'count' as const } : z))
    const full = compactWide(def, derived(def))
    const slim = compactWide(counted, derived(counted))
    expect(wide(byType(slim, 'me')).h).toBeLessThan(wide(byType(full, 'me')).h)
    expect(wide(byType(slim, 'players')).h).toBeLessThan(wide(byType(full, 'players')).h)
  })

  it('a two-player game gets one panel of room, not a stack for six', () => {
    const def = example('checkers')
    const two = { ...def, meta: { ...def.meta, maxPlayers: 2 } }
    const six = { ...def, meta: { ...def.meta, maxPlayers: 6 } }
    expect(wide(byType(compactWide(two, derived(two)), 'players')).h).toBeLessThan(wide(byType(compactWide(six, derived(six)), 'players')).h)
  })

  it('packs upward: nothing floats under an empty band, and nothing overlaps', () => {
    for (const [id, def] of examples) {
      const out = compactWide(def, derived(def))
      const placed = resolveLayout(out, 'wide').placed
      expect(problems(placed, 'wide'), id).toEqual([])
      for (const p of placed) {
        if (p.rect.y === 1) continue
        // Something ends on the row above (or the widget rests on a neighbour in its columns).
        const rests = placed.some(o => o !== p && o.rect.y + o.rect.h === p.rect.y && o.rect.x < p.rect.x + p.rect.w && p.rect.x < o.rect.x + o.rect.w)
        expect(rests, `${id}: ${p.widget.id} at row ${p.rect.y} floats`).toBe(true)
      }
    }
  })

  it('the log fills the lane beside a tall board, up to a limit, and never under or over anything', () => {
    const def = example('checkers')
    const out = compactWide(def, derived(def))
    const log = wide(byType(out, 'log'))
    const board = wide(byType(out, 'board'))
    expect(log.h).toBeGreaterThanOrEqual(5)
    expect(log.h).toBeLessThanOrEqual(12)
    expect(log.y + log.h - 1).toBeLessThanOrEqual(board.y + board.h - 1)
  })

  it('is stable: tidying a tidy grid changes nothing', () => {
    for (const [id, def] of examples) {
      const once = compactWide(def, derived(def))
      expect(compactWide(def, once), id).toEqual(once)
    }
  })

  it('the preview and the first edit use the same compaction', () => {
    for (const [id, def] of examples) {
      // A game that already lays its table out in widgets has no first edit to compare with: its widgets are what the preview shows.
      if (Array.isArray(def.table?.widgets)) continue
      const shown = gridPreview(def).table?.widgets?.map(w => [w.id, w.wide])
      const m = materialise(def)
      expect(m.ok, id).toBe(true)
      if (m.ok) expect(m.def.table?.widgets?.map(w => [w.id, w.wide]), id).toEqual(shown)
    }
  })
})

describe('the automatic phone layout is tightened the same way on screen and when written', () => {
  it('the turn line is three rows at most and nothing overlaps or floats', () => {
    for (const [id, def] of examples) {
      const placed = layoutOf(def, 'phone')
      expect(problems(placed, 'phone'), id).toEqual([])
      const turn = placed.find(p => p.widget.type === 'turn')
      if (turn) expect(turn.rect.h, id).toBeLessThanOrEqual(3)
    }
  })

  it('a phone edit writes the rects that were on show', () => {
    const def = example('checkers')
    const shown = layoutOf(def, 'phone').map(p => [p.widget.id, p.rect])
    const r = move(def, 'turn', 'phone', { x: 1, y: 1 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const wrote = new Map((r.def.table?.widgets ?? []).map(w => [w.id, w.phone]))
    for (const [id, rect] of shown) {
      if (id === 'turn') continue
      // A neighbour may have been pushed by the move; the ones that were not keep the rect they showed.
      const now = wrote.get(id as string)
      if (typeof now === 'object' && now.y === (rect as WidgetRect).y) expect(now).toEqual(rect)
    }
    expect(wrote.size).toBe(shown.length)
  })
})
