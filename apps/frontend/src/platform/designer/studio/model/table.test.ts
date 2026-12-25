import { describe, expect, it } from 'vitest'
import type { WidgetDef } from '../../../../engine/types'
import tally from '../__built__/tally.json'
import type { Def } from './objects'
import { addOthers, arranged, automatic, hiddenOn, isArranged, othersToAdd, shown, written } from './table'

const def = tally as unknown as Def
const drawn: WidgetDef[] = [
  { id: 'actions', type: 'actions', wide: { x: 1, y: 1, w: 24, h: 1 } },
  { id: 'auto:deck', type: 'zone', of: 'deck', wide: { x: 1, y: 2, w: 4, h: 6 } },
  { id: 'log', type: 'log', wide: { x: 5, y: 2, w: 8, h: 6 } },
]

describe('the Table view writes the arrangement into table.widgets', () => {
  it('a game arranges itself until a widget is moved; then what the table drew is written, with ids the format allows', () => {
    expect(written(def)).toBeUndefined()
    expect(isArranged(def, 'wide')).toBe(false)
    const next = arranged(def, 'wide', drawn)
    expect(written(next)!.map(w => w.id)).toEqual(['actions', 'auto-deck', 'log'])
    expect(isArranged(next, 'wide')).toBe(true)
    expect(isArranged(next, 'phone')).toBe(false)
  })
  it('after that only the places on the screen being arranged change; everything else about a widget is kept', () => {
    const first = arranged(def, 'wide', [{ ...drawn[0]!, label: 'Go' }, drawn[2]!])
    const moved = arranged(first, 'phone', [{ id: 'actions', type: 'actions', phone: { x: 1, y: 1, w: 8, h: 2 } }, { id: 'log', type: 'log', phone: 'hide' }])
    expect(written(moved)).toEqual([
      { id: 'actions', type: 'actions', label: 'Go', wide: { x: 1, y: 1, w: 24, h: 1 }, phone: { x: 1, y: 1, w: 8, h: 2 } },
      { id: 'log', type: 'log', wide: { x: 5, y: 2, w: 8, h: 6 }, phone: 'hide' },
    ])
    expect(hiddenOn(moved, 'phone').map(w => w.id)).toEqual(['log'])
    expect(written(shown(moved, 'phone', 'log'))![1]!.phone).toEqual({ x: 1, y: 3, w: 8, h: 3 })
  })
  it('Automatic gives up the phone places alone, or on the wide screen the whole written arrangement', () => {
    const both = arranged(arranged(def, 'wide', drawn), 'phone', drawn.map(w => ({ ...w, phone: { x: 1, y: 1, w: 8, h: 2 } })))
    const phone = automatic(both, 'phone')
    expect(written(phone)!.every(w => w.phone === undefined && w.wide !== undefined)).toBe(true)
    expect(automatic(both, 'wide').table).toBeUndefined()
    expect(automatic(def, 'wide')).toBe(def)
  })
  it('the other players\' copies of a place can be put on the table as a widget of their own, once', () => {
    const place = othersToAdd(def)[0]!
    const next = addOthers(def, place.id)
    const added = written(next)!.at(-1)!
    expect(added).toMatchObject({ type: 'zone', of: place.id, seat: 'others' })
    expect(written(next)!.length).toBeGreaterThan(3)
    expect(othersToAdd(next).some(p => p.id === place.id)).toBe(false)
  })
})
