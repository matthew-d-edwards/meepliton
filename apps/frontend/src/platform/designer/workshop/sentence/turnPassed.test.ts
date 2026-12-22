import { describe, expect, it } from 'vitest'
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import { envForRule } from './env'
import { stepStarters } from './objectMenu'

const game = (actions: { id: string; effect: string }[]): GameDefinition => ({
  schemaVersion: 4, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 },
  components: [{ id: 'card', zone: 'stock', count: 10 }],
  zones: [{ id: 'stock', label: 'Stock', scope: 'shared', visibility: 'hidden', layout: 'stack' }, { id: 'discard', label: 'Discard', scope: 'shared', visibility: 'public', layout: 'stack' }, { id: 'hand', label: 'Hand', scope: 'player', visibility: 'owner', layout: 'row' }],
  vars: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: actions.map(a => a.id) }],
  actions: actions.map(a => ({ id: a.id, label: a.id, params: [], require: [], effect: a.effect })),
}) as unknown as GameDefinition

const rule = (cond: string): RuleDef => ({ id: 'r', on: 'moved', if: cond, do: '' }) as unknown as RuleDef
const labels = (def: GameDefinition, r: RuleDef): string[] => stepStarters(envForRule(def, r)).flatMap(s => s.children ?? [s]).map(s => s.label)

describe('whether the turn has passed when a rule reacts to a move', () => {
  const pass = 'move(card, discard); current = next(current);'
  const keep = 'move(card, discard);'
  const draw = 'move(take(reverse(stock), 1), me.hand);'
  it('is decided by the actions that move a piece to this rule\u2019s place', () => {
    const d = game([{ id: 'play', effect: pass }, { id: 'draw', effect: draw }])
    expect(envForRule(d, rule('to == discard')).turnPassed).toBe('yes')
    expect(envForRule(game([{ id: 'play', effect: keep }, { id: 'draw', effect: 'move(take(reverse(stock), 1), me.hand); current = next(current);' }]), rule('to == discard')).turnPassed).toBe('no')
  })
  it('is mixed when the actions that cause the event disagree, and when none can be found', () => {
    const mixed = game([{ id: 'play', effect: pass }, { id: 'play2', effect: keep }])
    expect(envForRule(mixed, rule('to == discard')).turnPassed).toBe('mixed')
    expect(envForRule(game([{ id: 'x', effect: 'log("hi");' }]), rule('to == discard')).turnPassed).toBe('mixed')
  })
  it('offers one Draw whose player is the one who played: before the turn moves on when it has not passed, the one before when it has', () => {
    const drawOf = (d: GameDefinition): string => JSON.stringify(stepStarters(envForRule(d, rule('to == discard'))).flatMap(s => s.children ?? [s]).find(s => s.id === 'draw-stock')?.make?.())
    expect(drawOf(game([{ id: 'play', effect: pass }]))).toContain('"prev"')
    expect(drawOf(game([{ id: 'play', effect: keep }]))).not.toContain('"prev"')
    expect(stepStarters(envForRule(game([{ id: 'play', effect: pass }, { id: 'play2', effect: keep }]), rule('to == discard'))).find(s => s.label === 'Stock')?.children?.filter(c => c.label === 'Draw').length).toBe(1)
  })
  it('keeps the same entries for other rules', () => {
    const d = game([{ id: 'play', effect: pass }])
    expect(envForRule(d, { id: 'r', on: 'turn', do: '' } as unknown as RuleDef).turnPassed).toBeUndefined()
    expect(labels(d, { id: 'r', on: 'turn', do: '' } as unknown as RuleDef)).toContain('Draw')
  })
})

describe('the step menu is made of the game\u2019s objects', () => {
  const entries = (d: GameDefinition) => stepStarters(envForRule(d, { id: 'r', on: 'turn', do: '' } as unknown as RuleDef))
  it('lists each place by its name, with what it can do one level down', () => {
    const top = entries(game([{ id: 'x', effect: '' }]))
    const stock = top.find(s => s.label === 'Stock')
    expect(stock?.children?.some(c => c.label === 'Deal')).toBe(true)
    expect(stock?.children?.some(c => c.label === 'Shuffle')).toBe(true)
    expect(stock?.children?.some(c => /^Move the top card to\u2026$/.test(c.label))).toBe(true)
    expect(top.some(s => s.label === 'Draw')).toBe(false)
  })
  it('builds the deal from words the engine already has', () => {
    const deal = entries(game([{ id: 'x', effect: '' }])).find(s => s.label === 'Stock')?.children?.find(c => /^Deal/.test(c.label))
    expect(deal?.make).toBeTypeOf('function')
    expect(JSON.stringify(deal?.make?.())).toContain('"foreach"')
  })
})
