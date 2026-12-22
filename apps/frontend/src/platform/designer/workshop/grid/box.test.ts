import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { addWidget, takeOff } from './gridModel'
import { boxChips, widgetName } from './box'

const base = (): GameDefinition => ({
  engine: 1, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [], zones: [
    { id: 'deck', label: 'Draw pile', scope: 'shared', visibility: 'hidden', layout: 'pile' },
    { id: 'hand', label: 'Hand', scope: 'player', visibility: 'owner', layout: 'fan' },
  ], components: [{ id: 'cards', zone: 'deck', count: 3 }], phases: [], actions: [], rules: [],
} as unknown as GameDefinition)

describe('boxChips', () => {
  it('a piece chip says how many: "3 cards"', () => {
    expect(boxChips(base(), 'wide').map(c => c.label)).toEqual(['3 cards'])
  })
  it('lists pieces always and a shared place only once it is off the table', () => {
    const d = base()
    expect(boxChips(d, 'wide').map(c => c.key)).toEqual(['p:cards'])
    const off = takeOff(d, 'deck', 'wide')
    expect(off.ok).toBe(true)
    if (off.ok) expect(boxChips(off.def, 'wide').map(c => c.key)).toEqual(['z:deck', 'p:cards'])
  })
  it('lists a widget hidden in this layout only', () => {
    const d = base()
    const hid = takeOff(d, 'title', 'phone')
    expect(hid.ok).toBe(true)
    if (hid.ok) {
      expect(boxChips(hid.def, 'phone').some(c => c.kind === 'widget' && c.id === 'title')).toBe(true)
      expect(boxChips(hid.def, 'wide').some(c => c.kind === 'widget')).toBe(false)
    }
  })
  it('lists a per-player place that no widget shows', () => {
    const d = base()
    const m = addWidget(d, { type: 'title' })
    expect(m.ok).toBe(true)
    if (m.ok) {
      const noMe = { ...m.def, table: { widgets: (m.def.table?.widgets ?? []).filter(w => w.type !== 'me' && w.type !== 'players') } }
      expect(boxChips(noMe, 'wide').some(c => c.key === 'z:hand')).toBe(true)
    }
  })
  it('names a widget by label, thing or type', () => {
    const d = base()
    expect(widgetName(d, { id: 'a', type: 'zone', of: 'deck' })).toBe('Draw pile')
    expect(widgetName(d, { id: 'b', type: 'log' })).toBe('Log')
    expect(widgetName(d, { id: 'c', type: 'log', label: 'Events' })).toBe('Events')
  })
})
