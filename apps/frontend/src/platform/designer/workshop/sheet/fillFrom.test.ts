import { describe, expect, it } from 'vitest'
import { buildPreset } from './presets'
import { addColumn, fillFrom, namingColumns, readSheet, rowName, wordsOf, writeSheet } from './sheetModel'

describe('a points column on a deck', () => {
  const deck = () => buildPreset('deck52').model
  it('is filled from the rank: numbers stay, each word is given its number', () => {
    const m = addColumn(deck(), 'points')
    expect(wordsOf(m, 'rank').map(w => w.word)).toEqual(['A', 'J', 'Q', 'K'])
    expect(wordsOf(m, 'rank')[0].start).toBe(10)
    const f = fillFrom(m, 'points', 'rank', { A: 1, J: 10, Q: 10, K: 10 })
    const get = (rank: string) => f.rows.find(r => r.props?.rank === rank)?.props?.points
    expect([get('A'), get('7'), get('K')].map(Number)).toEqual([1, 7, 10])
    expect(f.rows.filter(r => typeof r.props?.points === 'number')).toHaveLength(52)
  })
  it('does not change what a card is called', () => {
    const first = readSheet(writeSheet({ id: 'cards', zone: 'deck' }, deck()))!
    const m = fillFrom(addColumn(first, 'points'), 'points', 'rank', { A: 1, J: 10, Q: 10, K: 10 })
    const after = writeSheet({ id: 'cards', zone: 'deck' }, m, namingColumns(m, ['suit', 'rank'])).items?.map(i => i.id)
    expect(after?.slice(0, 3)).toEqual(['clubsA', 'clubs2', 'clubs3'])
    expect(after).toContain('spadesK')
    expect(new Set(after).size).toBe(52)
    expect(rowName(m, 0, namingColumns(m))).not.toMatch(/ \d+$/)
  })
})
