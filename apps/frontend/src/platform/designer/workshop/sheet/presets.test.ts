import { describe, expect, it } from 'vitest'
import { buildPreset, isStandardDeck, listValues } from './presets'
import { parseTsv } from './paste'
import { pasteTable, readSheet, setText, writeSheet } from './sheetModel'

describe('presets from a list', () => {
  it('Numbers from 1 to 10 is one column of the numbers 1 to 10', () => {
    const set = writeSheet({ id: 'cards', zone: 'deck' }, buildPreset('numbers', { from: 1, to: 10 }).model)
    expect(set.product).toEqual({ value: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] })
  })
  it('Numbers 1 to 10, two of each, is twenty pieces', () => {
    const m = buildPreset('numbers', { from: 1, to: 10, each: 2 }).model
    expect(m.rows).toHaveLength(10)
    expect(m.count).toBe(2)
  })
  it('keeps a backwards range to one number and caps a huge one', () => {
    expect(buildPreset('numbers', { from: 5, to: 2 }).model.rows).toHaveLength(1)
    expect(buildPreset('numbers', { from: 1, to: 1_000_000 }).model.rows).toHaveLength(500)
  })
  it('reads a typed list as numbers when all of it is numbers, else as words', () => {
    expect(listValues('3, 1,2')).toEqual([3, 1, 2])
    expect(listValues('red, green\nblue')).toEqual(['red', 'green', 'blue'])
    expect(buildPreset('list', { list: 'a, b' }).model.columns).toEqual(['value'])
  })
})

describe('paste', () => {
  const start = () => readSheet(writeSheet({ id: 'cards', zone: 'deck' }, buildPreset('deck52').model))!
  it('drops the header row when asked, and names the column from it', () => {
    const r = pasteTable(start(), parseTsv('value\n1\n2\n3'), true, true)
    expect(r.rows).toBe(3)
    expect(r.model.columns).toEqual(['value'])
    expect(writeSheet({ id: 'cards', zone: 'deck' }, r.model).product).toEqual({ value: [1, 2, 3] })
  })
  it('keeps the first row as a piece when the header box is off', () => {
    expect(pasteTable(start(), parseTsv('value\n1\n2'), false, true).rows).toBe(3)
  })
})

describe('a new deck', () => {
  it('is known as the standard 52 until something changes, whatever order its columns were saved in', () => {
    const m = buildPreset('deck52').model
    expect(isStandardDeck(m)).toBe(true)
    const saved = readSheet(writeSheet({ id: 'cards', zone: 'deck' }, m))
    expect(saved && isStandardDeck({ ...saved, columns: [...saved.columns].reverse() })).toBe(true)
    expect(isStandardDeck(setText(m, 0, { k: 'prop', name: 'rank' }, '2'))).toBe(false)
  })
  it('keeps names made up from the columns following them when a cell changes', () => {
    const edited = setText(buildPreset('deck24').model, 0, { k: 'prop', name: 'rank' }, '2')
    const set = writeSheet({ id: 'cards', zone: 'deck' }, edited)
    expect(set.items?.[0].id).toBe('clubs2')
    const back = readSheet(set)
    if (!back) throw new Error('unreadable')
    const again = writeSheet(set, setText(back, 0, { k: 'prop', name: 'rank' }, '5'))
    expect(again.items?.[0].id).toBe('clubs5')
  })
})
