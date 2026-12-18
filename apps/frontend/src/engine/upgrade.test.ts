import { describe, expect, it } from 'vitest'
import type { GameDefinition } from './types'
import { upgradeDefinition } from './upgrade'

const v1 = (extra: Record<string, unknown>): GameDefinition => ({ schemaVersion: 1, meta: { name: 'T' }, ...extra }) as unknown as GameDefinition

describe('upgradeDefinition', () => {
  it('respells a shared value and a per-player piece set, and the version', () => {
    const out = upgradeDefinition(v1({
      vars: [{ id: 'turns', scope: 'global', initial: 0 }, { id: 'score', scope: 'player', initial: 0 }],
      components: [{ id: 'pawn', zone: 'home', perPlayer: true, count: 1 }, { id: 'die', zone: 'bank', perPlayer: false }, { id: 'card', zone: 'deck' }],
    }))
    expect(out.schemaVersion).toBe(2)
    expect(out.vars.map(v => v.scope)).toEqual(['shared', 'player'])
    expect(out.components).toEqual([
      { id: 'pawn', zone: 'home', scope: 'player', count: 1 },
      { id: 'die', zone: 'bank' },
      { id: 'card', zone: 'deck' },
    ])
  })

  it('leaves a version 2 definition alone, the same object', () => {
    const d = { schemaVersion: 2, meta: { name: 'T' }, vars: [{ id: 'x', scope: 'global' }] } as unknown as GameDefinition
    expect(upgradeDefinition(d)).toBe(d)
  })

  it('does not touch the builder section or other keys, and does not change its input', () => {
    const d = v1({ builder: { vars: [{ scope: 'global', perPlayer: true }] }, zones: [{ id: 'z', scope: 'player' }], vars: [{ id: 'a', scope: 'global' }] })
    const before = JSON.stringify(d)
    const out = upgradeDefinition(d)
    expect(JSON.stringify(d)).toBe(before)
    expect((out as unknown as Record<string, unknown>).builder).toEqual({ vars: [{ scope: 'global', perPlayer: true }] })
    expect(out.zones).toEqual(d.zones)
  })

  it('keeps a version 1 definition without the two spellings valid as version 2 with only the number changed', () => {
    expect(upgradeDefinition(v1({ vars: [], components: [] }))).toEqual({ schemaVersion: 2, meta: { name: 'T' }, vars: [], components: [] })
  })
})
