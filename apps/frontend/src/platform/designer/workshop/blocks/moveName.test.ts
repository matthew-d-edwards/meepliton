import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { addItem } from '../palette/items'
import { addBlock, blocksOf, changeSettings, statusOf } from './blockModel'

const blank = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
const add = (d: GameDefinition, id: string): GameDefinition => { const r = addItem(d, id); if (!r.ok) throw new Error(r.message); return r.def }

describe('a move made by a block can be renamed', () => {
  const cards = ['deck', 'hand'].reduce(add, blank)
  const draw = (): GameDefinition => { const r = addBlock(cards, 'verb.draw'); if ('error' in r) throw new Error(r.error); return r.def }
  const labels = (d: GameDefinition): string[] => d.actions.map(a => a.label)

  it('keeps its new name when its other settings change', () => {
    const d = draw()
    expect(labels(d)).toEqual(['Draw'])
    const b = blocksOf(d)[0]
    const named = changeSettings(d, b.id, { ...b.set, name: 'Hit' })
    if ('error' in named) throw new Error(named.error)
    expect(labels(named.def)).toEqual(['Hit'])
    expect(statusOf(named.def, blocksOf(named.def)[0])).toBe('ok')
    const b2 = blocksOf(named.def)[0]
    const later = changeSettings(named.def, b2.id, { ...b2.set, endsTurn: false })
    if ('error' in later) throw new Error(later.error)
    expect(labels(later.def)).toEqual(['Hit'])
  })
})
