// Two decks stay two decks through every edit of the sheet (a card's points, a fill, a rename, a pasted cell): the count is data, not a view setting.
import { describe, expect, it } from 'vitest'
import { buildPreset } from './presets'
import type { SheetModel } from './sheetModel'
import { addColumn, clearCell, fillDown, fillFrom, namingColumns, pasteAt, readSheet, removeColumn, renameColumn, setText, writeSheet, addRow, removeRows, columnRefs } from './sheetModel'

const set = { id: 'cards', zone: 'deck' }
const two = (): SheetModel => ({ ...buildPreset('deck52').model, count: 2 })
const write = (m: SheetModel) => writeSheet(set, m, namingColumns(m, ['suit', 'rank']))

describe('the decks count survives every sheet edit', () => {
  const edits: [string, (m: SheetModel) => SheetModel][] = [
    ['add a column', m => addColumn(m, 'points')],
    ['fill it from the rank', m => fillFrom(addColumn(m, 'points'), 'points', 'rank', { A: [1, 11], J: 10, Q: 10, K: 10 })],
    ['rename it', m => renameColumn(fillFrom(addColumn(m, 'cost'), 'cost', 'rank', { A: 11, J: 10, Q: 10, K: 10 }), 'cost', 'points') ?? m],
    ['remove it', m => removeColumn(addColumn(m, 'points'), 'points')],
    ['type in one cell', m => setText(addColumn(m, 'points'), 0, { k: 'prop', name: 'points' }, '5')],
    ['clear a cell', m => clearCell(m, 0, { k: 'prop', name: 'rank' })],
    ['fill down', m => fillDown(addColumn(setText(addColumn(m, 'points'), 0, { k: 'prop', name: 'points' }, '5'), 'more'), [{ k: 'prop', name: 'points' }], 0, 51).model],
    ['paste a cell', m => pasteAt(m, columnRefs(m, false), 0, 2, [['7']]).model],
    ['add a row', m => addRow(m, 1)],
    ['remove a row', m => removeRows(m, 0, 0)],
  ]
  for (const [name, edit] of edits) {
    it(`after: ${name}`, () => {
      const out = write(edit(two()))
      expect(readSheet(out)?.count).toBe(2)
      // And once more, the way the sheet re-reads what it wrote.
      expect(readSheet(write(readSheet(out, namingColumns({ rows: out.items ?? [] }, ['suit', 'rank']))!))?.count).toBe(2)
    })
  }
})
