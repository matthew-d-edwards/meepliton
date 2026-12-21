// A move that picks a space: the conditions it offers, and how they read.
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { conditionStarters } from './defaults'
import { envForAction } from './env'
import { sayCond } from './words'

const def = {
  schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [], phases: [], rules: [],
  zones: [{ id: 'supply', label: 'Supply', scope: 'player', visibility: 'public', layout: 'row' }],
  components: [{ id: 'marker', zone: 'supply', scope: 'player', count: 5 }],
  boards: [{ id: 'grid', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3 } }],
  actions: [{ id: 'place', label: 'Place a marker', params: [{ name: 'spot', label: 'Space', from: 'spaces(grid)' }], require: [], effect: '' }],
} as unknown as GameDefinition

describe('a move that picks a space', () => {
  const env = envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
  const starters = conditionStarters(env)
  const labels = starters.map(s => s.label)
  it('offers is empty, has a piece and has one of yours', () => {
    expect(labels).toContain('Space is empty')
    expect(labels).toContain('Space has a piece')
    expect(labels).toContain('Space has one of yours')
  })
  it('says each of them the way the menu does', () => {
    for (const [label, say] of [['Space is empty', 'is empty'], ['Space has a piece', 'has a piece'], ['Space has one of yours', 'has one of yours']]) {
      const made = starters.find(s => s.label === label)?.make?.()
      expect(made).toBeTruthy()
      expect(sayCond(made as never, env).toLowerCase()).toContain(say)
    }
  })
})

describe('a test on each space of "only those that"', () => {
  it('offers is empty, has a piece and has one of yours for the item of a filter', () => {
    const e = { ...envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] }), placeVars: ['s'], params: [] }
    const labels = conditionStarters(e).map(s => s.label)
    expect(labels).toContain('That space is empty')
    expect(labels.some(l => /has one of yours$/.test(l))).toBe(true)
    expect(labels.some(l => /has a /.test(l))).toBe(true)
  })
  it('offers a board is full and any player has 3 in a line once there is a board', () => {
    const labels = conditionStarters(envForAction(def, def.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })).map(s => s.label)
    expect(labels.join('|')).toMatch(/Board is full/)
    expect(labels.join('|')).toMatch(/Any player has 3 in a line on Board/)
  })
})
