import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { spacesThenLinks, valueIds, valuesAfterWhose, valuesOf, withBoardWho, withValues } from '../../../engine/values'
import { addDeclaredValue, setBoardWho } from './commands'

const def = {
  schemaVersion: 4, meta: { name: 'T' },
  components: [{ id: 'men', zone: 'home', vars: [{ id: 'king', initial: false }] }],
  zones: [{ id: 'home', scope: 'player', visibility: 'owner', vars: [{ id: 'heat', initial: 0, visibility: 'owner' }] }],
  boards: [{ id: 'sea', scope: 'player', vars: [{ id: 'shot', initial: 'none' }, { id: 'toll', on: 'link', initial: 2 }] }],
  vars: [],
} as unknown as GameDefinition

describe('values of one thing', () => {
  it('reads and writes a piece, a zone and a board; an empty list is not written', () => {
    expect(valueIds(valuesOf(def, { kind: 'piece', id: 'men' }))).toEqual(['king'])
    expect(valueIds(valuesOf(def, { kind: 'board', id: 'sea' }), 'link')).toEqual(['toll'])
    expect(valueIds(valuesOf(def, { kind: 'board', id: 'sea' }), 'space')).toEqual(['shot'])
    expect(withValues(def, { kind: 'piece', id: 'men' }, []).components[0]).toEqual({ id: 'men', zone: 'home' })
  })

  it('keeps a board\u2019s space values before its link values', () => {
    const out = spacesThenLinks([{ id: 'a', on: 'link' }, { id: 'b' }, { id: 'c', on: 'link' }, { id: 'd' }])
    expect(out.map(v => v.id)).toEqual(['b', 'd', 'a', 'c'])
  })
})

describe('adding a value', () => {
  it('appends a declared value with a name no other value on the thing has', () => {
    const r = addDeclaredValue(def, { kind: 'piece', id: 'men' }, 'toggle')
    const added = valuesOf(r!.def, { kind: 'piece', id: 'men' })
    expect(added.map(v => v.id)).toEqual(['king', 'flag'])
    expect(added[1]).toEqual({ id: 'flag', type: 'toggle', initial: false })
  })

  it('puts a link value on a board after its space values, and refuses one on anything else', () => {
    const r = addDeclaredValue(def, { kind: 'board', id: 'sea' }, 'number', 'link')
    expect(valuesOf(r!.def, { kind: 'board', id: 'sea' }).map(v => [v.id, v.on])).toEqual([['shot', undefined], ['toll', 'link'], ['level', 'link']])
    expect(addDeclaredValue(def, { kind: 'piece', id: 'men' }, 'number', 'link')).toBeNull()
  })
})

describe('who sees', () => {
  it('takes "owner" off values when nobody owns the thing', () => {
    expect(valuesAfterWhose([{ id: 'x', visibility: 'owner' }, { id: 'y', visibility: 'hidden' }], 'shared')).toEqual([{ id: 'x' }, { id: 'y', visibility: 'hidden' }])
    const v = [{ id: 'x', visibility: 'owner' as const }]
    expect(valuesAfterWhose(v, 'player')).toBe(v)
  })

  it('writes counts, leaves the default out, and turns a shared board\u2019s "owner" counts public', () => {
    const b = def.boards![0]
    expect(withBoardWho(b, 'player', 'owner', 'hidden').counts).toBe('hidden')
    expect('counts' in withBoardWho(b, 'player', 'owner', 'public')).toBe(false)
    const shared = setBoardWho({ ...def, boards: [{ ...b, vars: [{ id: 'x', visibility: 'owner' }] }] } as GameDefinition, 'sea', 'shared', 'public', 'owner')!.def.boards![0]
    expect(shared.counts).toBeUndefined()
    expect(shared.vars).toEqual([{ id: 'x' }])
  })
})

describe('the game\'s own values', () => {
  const g = { ...def, vars: [{ id: 'round', scope: 'shared', initial: 1, label: 'Round', show: true }, { id: 'score', scope: 'player', initial: 0 }, { id: 'turns', scope: 'shared', initial: 0 }] } as GameDefinition
  it('lists game and player values apart, in the one list', () => {
    expect(valueIds(valuesOf(g, { kind: 'game', id: 'shared' }))).toEqual(['round', 'turns'])
    expect(valueIds(valuesOf(g, { kind: 'game', id: 'player' }))).toEqual(['score'])
  })
  it('writes one scope back without touching the other', () => {
    const next = withValues(g, { kind: 'game', id: 'shared' }, [{ id: 'turns', initial: 0 }])
    expect(next.vars.map(v => [v.id, v.scope])).toEqual([['turns', 'shared'], ['score', 'player']])
  })
  it('adds a player value with its scope', () => {
    const r = addDeclaredValue(g, { kind: 'game', id: 'player' }, 'toggle')!
    expect(r.def.vars.at(-1)).toMatchObject({ scope: 'player', type: 'toggle', show: true })
  })
})
