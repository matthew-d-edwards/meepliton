import { describe, expect, it } from 'vitest'
import type { GameDefinition } from './types'
import { upgradeDefinition } from './upgrade'

const old = (schemaVersion: number, extra: Record<string, unknown>): GameDefinition => ({ schemaVersion, meta: { name: 'T' }, ...extra }) as unknown as GameDefinition
const v1 = (extra: Record<string, unknown>) => old(1, extra)
const v2 = (extra: Record<string, unknown>) => old(2, extra)
const asObj = (d: GameDefinition) => d as unknown as Record<string, unknown>

describe('upgradeDefinition, version 1', () => {
  it('respells a shared value and a per-player piece set, and the version', () => {
    const out = upgradeDefinition(v1({
      vars: [{ id: 'turns', scope: 'global', initial: 0 }, { id: 'score', scope: 'player', initial: 0 }],
      components: [{ id: 'pawn', zone: 'home', perPlayer: true, count: 1 }, { id: 'die', zone: 'bank', perPlayer: false }, { id: 'card', zone: 'deck' }],
    }))
    expect(out.schemaVersion).toBe(3)
    expect(out.vars.map(v => v.scope)).toEqual(['shared', 'player'])
    expect(out.components).toEqual([
      { id: 'pawn', zone: 'home', scope: 'player', count: 1 },
      { id: 'die', zone: 'bank' },
      { id: 'card', zone: 'deck' },
    ])
  })

  it('does not touch the builder section or other keys, and does not change its input', () => {
    const d = v1({ builder: { vars: [{ scope: 'global', perPlayer: true }] }, zones: [{ id: 'z', scope: 'player' }], vars: [{ id: 'a', scope: 'global' }] })
    const before = JSON.stringify(d)
    const out = upgradeDefinition(d)
    expect(JSON.stringify(d)).toBe(before)
    expect(asObj(out).builder).toEqual({ vars: [{ scope: 'global', perPlayer: true }] })
    expect(out.zones).toEqual(d.zones)
  })

  it('keeps a version 1 definition without old spellings valid as version 3 with only the number changed', () => {
    expect(upgradeDefinition(v1({ vars: [], components: [] }))).toEqual({ schemaVersion: 3, meta: { name: 'T' }, vars: [], components: [] })
  })

  it('runs the later step too: a version 1 piece with state ends with vars', () => {
    const out = upgradeDefinition(v1({ components: [{ id: 'p', zone: 'z', perPlayer: true, state: { king: false } }] }))
    expect(out.components).toEqual([{ id: 'p', zone: 'z', scope: 'player', vars: [{ id: 'king', initial: false }] }])
  })
})

describe('upgradeDefinition, version 2 to 3', () => {
  it('writes a piece, zone and board state as a vars list; a declaration keeps its keys', () => {
    const out = upgradeDefinition(v2({
      components: [{ id: 'pawn', zone: 'z', state: { king: false, hp: { type: 'number', max: 9 } } }],
      zones: [{ id: 'z', scope: 'shared', visibility: 'public', state: { heat: 0 } }],
      boards: [{ id: 'b', state: { owner: null } }],
    }))
    expect(out.schemaVersion).toBe(3)
    expect(out.components[0]).toEqual({ id: 'pawn', zone: 'z', vars: [{ id: 'king', initial: false }, { id: 'hp', type: 'number', max: 9 }] })
    expect(out.zones[0]).toEqual({ id: 'z', scope: 'shared', visibility: 'public', vars: [{ id: 'heat', initial: 0 }] })
    expect(out.boards?.[0]).toEqual({ id: 'b', vars: [{ id: 'owner', initial: null }] })
  })

  it('writes linkState as vars entries on a link, after the space values, and a place state as initial', () => {
    const out = upgradeDefinition(v2({
      boards: [{
        id: 'b', state: { shot: 'none' }, linkState: { toll: 2, kind: { type: 'choice', values: ['a', 'b'] } },
        spaces: [{ id: 'a', x: 0, y: 0, state: { shot: 'miss' } }, { id: 'b', x: 1, y: 0 }],
        links: [{ from: 'a', to: 'b', state: { toll: 5 } }],
      }],
    }))
    expect(out.boards?.[0]).toEqual({
      id: 'b',
      vars: [
        { id: 'shot', initial: 'none' },
        { id: 'toll', on: 'link', initial: 2 },
        { id: 'kind', on: 'link', type: 'choice', values: ['a', 'b'] },
      ],
      spaces: [{ id: 'a', x: 0, y: 0, initial: { shot: 'miss' } }, { id: 'b', x: 1, y: 0 }],
      links: [{ from: 'a', to: 'b', initial: { toll: 5 } }],
    })
  })

  it('leaves a version 3 definition alone, the same object, and rule text and builder untouched', () => {
    const d = { schemaVersion: 3, meta: { name: 'T' }, rules: [{ if: 'neighbors(s)' }] } as unknown as GameDefinition
    expect(upgradeDefinition(d)).toBe(d)
    const b = v2({ builder: { components: [{ state: { x: 1 } }] }, rules: [{ if: 'neighbors(s)' }] })
    const out = asObj(upgradeDefinition(b))
    expect(out.builder).toEqual({ components: [{ state: { x: 1 } }] })
    expect(out.rules).toEqual([{ if: 'neighbors(s)' }])
  })

  it('does not change its input', () => {
    const d = v2({ components: [{ id: 'p', zone: 'z', state: { a: 1 } }] })
    const before = JSON.stringify(d)
    upgradeDefinition(d)
    expect(JSON.stringify(d)).toBe(before)
  })
})
