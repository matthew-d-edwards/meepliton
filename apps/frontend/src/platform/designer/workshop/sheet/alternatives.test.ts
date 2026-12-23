import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { addTotal } from '../commands'
import { readTotal } from '../total'
import { buildPreset } from './presets'
import { addColumn, fillFrom, namingColumns, parseWorth, readSheet, writeSheet } from './sheetModel'

describe('many decks, and a piece worth one of several numbers', () => {
  const cards = () => {
    const m = fillFrom(addColumn(buildPreset('deck52').model, 'points'), 'points', 'rank', { A: [1, 11], J: 10, Q: 10, K: 10 })
    return writeSheet({ id: 'cards', zone: 'deck' }, { ...m, count: 2 }, namingColumns(m, ['suit', 'rank']))
  }
  it('keeps its count when it is written as one piece for each card', () => {
    const set = cards()
    expect(set.items).toHaveLength(52)
    expect(set.count).toBe(2)
    expect(readSheet(set)?.count).toBe(2)
  })
  it('lets a word be worth several numbers, typed as "1 or 11"', () => {
    expect(parseWorth('1 or 11')).toEqual([1, 11])
    expect(parseWorth('10')).toBe(10)
    expect(parseWorth('x')).toBeNull()
    expect(cards().items?.find(i => i.props?.rank === 'A')?.props?.points).toEqual([1, 11])
    expect(cards().items?.find(i => i.props?.rank === 'K')?.props?.points).toBe(10)
  })
  it('makes a total with "Best total not over" only for a column of alternatives', () => {
    const d = { zones: [{ id: 'hand', label: 'Hand', scope: 'player', visibility: 'public', layout: 'row' }], components: [cards()], vars: [] } as unknown as GameDefinition
    // No limit was given: none is made up.
    expect(addTotal(d, 'hand', 'points')!.def.vars[0].compute).toBe('sum(player.hand, c => c.points)')
    const r = addTotal({ ...d, builder: { v: 1, blocks: [], totals: { points: { limit: 21, stop: 17 } } } }, 'hand', 'points')!
    expect(r.def.vars[0].compute).toBe('sum(player.hand, c => c.points, 21)')
    expect(readTotal(r.def, r.def.vars[0])).toEqual({ place: 'hand', prop: 'points', limit: 21 })
    expect(addTotal(r.def, 'hand', 'points')!.def.vars).toHaveLength(1)
  })
})
