import { describe, expect, it } from 'vitest'
import type { CardView, CustomView, ZoneView } from '../../engine/types'
import { saysTheChange, viewChanges } from './viewChanges'

const card = (id: string, label: string): CardView => ({ id, label, color: 'blue', image: null, outline: 'rect', aspect: 70, rotation: 0, props: {} })
const zone = (id: string, cards: CardView[] | null, count: number, owner: string | null = null): ZoneView =>
  ({ key: id, id, label: id, owner, layout: 'row', visibility: 'public', count, cards })
const view = (...zones: ZoneView[]): CustomView => ({ players: [{ id: 'p1', name: 'Ada', seat: 0, team: null, vars: [] }], zones, boards: [] } as unknown as CustomView)

describe('what changed between two views', () => {
  it('says a move, a reveal and a count of what cannot be seen', () => {
    const before = view(zone('Bag', null, 5), zone('Middle', [card('c1', 'King')], 1), zone('Hand', null, 2, 'p1'))
    const after = view(zone('Bag', null, 6), zone('Middle', [], 0), zone('Hand', [card('c2', 'Queen')], 2, 'p1'))
    expect(viewChanges(before, after)).toEqual(["Queen shown in Ada's Hand", 'Bag: 6 pieces', 'Middle: empty'])
    expect(viewChanges(view(zone('Bag', [card('c1', 'King')], 1), zone('Middle', [], 0)), view(zone('Bag', [], 0), zone('Middle', [card('c1', 'King')], 1))))
      .toEqual(['King moved to Middle', 'Bag: empty'])
    expect(viewChanges(before, before)).toEqual([])
  })
})

describe('a line the server read off this table', () => {
  it('is not said a second time', () => {
    expect(saysTheChange(['Ada: Pawn, Path 1 \u2192 Path 4'], ['Ada'])).toBe(true)
    expect(saysTheChange(['Time ran out: King \u2192 Middle'], ['Ada'])).toBe(true)
    expect(saysTheChange(['Everyone chose: King \u2192 Middle'], ['Ada'])).toBe(true)
    expect(saysTheChange(['Everyone chose'], ['Ada'])).toBe(false)
    // One's own line says what was chosen, not all that came of it; a line without a change says none.
    expect(saysTheChange(['Bo: Place Pawn \u2192 Path 4'], ['Ada'])).toBe(false)
    expect(saysTheChange(['Ada acted', 'Ada took back a move'], ['Ada'])).toBe(false)
  })
})
