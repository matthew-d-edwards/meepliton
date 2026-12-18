import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { envForRule, movesCausing, turnPassedFor } from './env'

type Act = { id: string; effect: unknown }
const game = (actions: Act[]): GameDefinition => ({
  schemaVersion: 3, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [],
  zones: [{ id: 'stock', scope: 'shared' }, { id: 'discard', scope: 'shared' }, { id: 'hand', scope: 'player' }],
  vars: [], phases: [], actions: actions.map(a => ({ id: a.id, label: a.id, params: [], require: [], effect: a.effect })),
}) as unknown as GameDefinition

describe('turnPassedFor', () => {
  it('is yes for steps that move a piece and set current, written as steps', () => {
    const d = game([{ id: 'play', effect: [{ op: 'do', fn: 'move', args: [{ op: 'ref', name: 'discard' }] }, { op: 'assign', target: { op: 'ref', name: 'current' }, value: { op: 'lit', value: 1 } }] }])
    expect(turnPassedFor(d, 'to == discard')).toBe('yes')
  })
  it('does not take a comparison with current, or another name that ends in current, as setting it', () => {
    expect(turnPassedFor(game([{ id: 'a', effect: 'move(c, discard); if (current == 1) { log("x"); }' }]), 'to == discard')).toBe('no')
    expect(turnPassedFor(game([{ id: 'a', effect: 'move(c, discard); me.current = 3;' }]), 'to == discard')).toBe('no')
    expect(turnPassedFor(game([{ id: 'a', effect: 'move(c, discard); notcurrent = 3;' }]), 'to == discard')).toBe('no')
  })
  it('counts every verb that moves a piece', () => {
    for (const verb of ['move(c, discard);', 'moveTop(discard, hand, 1);', 'moveAll(stock, discard);', 'deal(stock, hand, 1); log("discard");', 'place(c, discard);', 'draw(discard);'])
      expect(turnPassedFor(game([{ id: 'a', effect: `${verb} current = next(current);` }]), 'to == discard'), verb).toBe('yes')
  })
  it('ignores actions that move nothing', () => {
    const d = game([{ id: 'quiet', effect: 'current = next(current);' }, { id: 'play', effect: 'move(c, discard);' }])
    expect(movesCausing(d, 'to == discard').map(a => a.id)).toEqual(['play'])
    expect(turnPassedFor(d, 'to == discard')).toBe('no')
  })
  it('takes every moving action when the test names no place', () => {
    const d = game([{ id: 'a', effect: 'move(c, discard); current = next(current);' }, { id: 'b', effect: 'move(c, stock);' }])
    expect(movesCausing(d, undefined).map(a => a.id)).toEqual(['a', 'b'])
    expect(turnPassedFor(d, undefined)).toBe('mixed')
  })
  it('matches a place by whole name only', () => {
    const d = game([{ id: 'a', effect: 'move(c, discard_pile);' }])
    expect(movesCausing(d, 'to == discard')).toEqual([])
    expect(turnPassedFor(d, 'to == discard')).toBe('mixed')
  })
  it('reads a test written as an AST as well as one written as text', () => {
    const d = game([{ id: 'a', effect: 'move(c, discard);' }, { id: 'b', effect: 'move(c, stock); current = next(current);' }])
    const test = { op: 'eq', left: { op: 'ref', name: 'to' }, right: { op: 'ref', name: 'discard' } }
    expect(movesCausing(d, test).map(a => a.id)).toEqual(['a'])
    expect(turnPassedFor(d, test)).toBe('no')
  })
})

describe('envForRule: turnPassed only for rules that react to a move', () => {
  const d = game([{ id: 'play', effect: 'move(c, discard); current = next(current);' }])
  it('is set for moved and unset for every other event', () => {
    expect(envForRule(d, { on: 'moved', if: 'to == discard' }).turnPassed).toBe('yes')
    for (const on of ['changed', 'acted', 'turn', 'check', 'always'] as const)
      expect(envForRule(d, { on } as never).turnPassed, on).toBeUndefined()
  })
  it('is mixed for a moved rule with no test and no moving action', () => {
    expect(envForRule(game([]), { on: 'moved' }).turnPassed).toBe('mixed')
  })
})
