import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { gridPreview, resetWide, wideIsCustom, phoneIsCustom, move } from './gridModel'

const base = (): GameDefinition => ({
  engine: 1, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [], zones: [
    { id: 'deck', label: 'Deck', scope: 'shared', visibility: 'hidden', layout: 'pile' },
  ], components: [], phases: [], actions: [], rules: [],
} as unknown as GameDefinition)

describe('gridPreview and resetWide', () => {
  it('shows the grid the first edit will write, without changing the game', () => {
    const d = base()
    const p = gridPreview(d)
    expect(Array.isArray(p.table?.widgets)).toBe(true)
    expect(d.table).toBeUndefined()
    expect(wideIsCustom(d)).toBe(false)
  })
  it('the first edit produces the same wide rects the preview showed', () => {
    const d = base()
    const shown = gridPreview(d).table!.widgets!.map(w => [w.id, w.wide])
    const r = move(d, 'deck', 'wide', { x: 1, y: 1 })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(wideIsCustom(r.def)).toBe(true)
      const ids = r.def.table!.widgets!.map(w => w.id).sort()
      expect(ids).toEqual(shown.map(s => s[0]).sort())
    }
  })
  it('resets to automatic and is a no-op on an automatic game', () => {
    const d = base()
    expect(resetWide(d).ok).toBe(false)
    const r = move(d, 'deck', 'wide', { x: 1, y: 1 })
    if (!r.ok) throw new Error('move failed')
    const back = resetWide(r.def)
    expect(back.ok).toBe(true)
    if (back.ok) { expect(back.def.table).toBeUndefined(); expect(phoneIsCustom(back.def)).toBe(false) }
  })
})
