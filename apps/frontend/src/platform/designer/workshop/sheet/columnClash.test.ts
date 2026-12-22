import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { columnNamesOf } from '../../../../engine/values'
import { addDeclaredValue } from '../commands'
import { addColumn, readSheet } from './sheetModel'

const game = { schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 4 }, zones: [{ id: 'deck', scope: 'shared', visibility: 'hidden' }], vars: [], actions: [], phases: [],
  components: [{ id: 'card', zone: 'deck', product: { rank: [1, 2], points: [1, 2] } }] } as unknown as GameDefinition

describe('a column and a value of one piece never share a name', () => {
  it('a new value is not named like a column', () => {
    expect(columnNamesOf(game.components[0])).toEqual(['rank', 'points'])
    const r = addDeclaredValue(game, { kind: 'piece', id: 'card' }, 'number')!
    const ids = (r.def.components[0].vars ?? []).map(v => v.id)
    expect(ids).toHaveLength(1)
    expect(columnNamesOf(game.components[0])).not.toContain(ids[0])
  })
  it('a new column is not named like a value', () => {
    const m = readSheet(game.components[0])!
    expect(addColumn(m, 'rank', ['points', 'level']).columns.slice(-1)[0]).not.toBe('rank')
    expect(addColumn({ ...m, columns: [] }, 'level', ['level']).columns[0]).not.toBe('level')
  })
})
