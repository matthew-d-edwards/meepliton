import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import { addTotal } from '../commands'
import { assign, call, ref } from './ast'
import { envForAction } from './env'
import { eventsOf, stepStarters } from './objectMenu'
import { sayStep } from './words'

const game = (): GameDefinition => {
  const d = structuredClone(loadExampleFiles().get('crazy-eights') as GameDefinition)
  const withPoints = { ...d, components: d.components.map((c, i) => (i === 0 ? { ...c, props: { ...(c.props ?? {}), points: 1 } } : c)) }
  return addTotal(withPoints, 'hand', 'points')!.def
}
const flat = <T extends { children?: T[] }>(l: T[]): T[] => l.flatMap(s => [s, ...flat(s.children ?? [])])

describe('done for this round', () => {
  it('is a step that leaves the turn order, said in words, with a new round to bring everyone back', () => {
    const d = game()
    const env = envForAction(d, { id: 'x' })
    const steps = flat(stepStarters(env))
    const done = steps.find(s => s.id === 'done')!.make!()
    expect(done).toEqual(assign(ref('order'), call('without', ref('order'), ref('me'))))
    expect(sayStep(done, env)).toBe('You are done for this round')
    const again = steps.find(s => s.id === 'newRound')!
    expect(sayStep(again.make!(), env)).toBe('Everyone is back in: a new round')
    expect(again.follow).toHaveLength(1)
  })
  it('is offered as a rule: everyone is done, and a total goes over a number', () => {
    const d = game()
    expect(eventsOf(d, { kind: 'player', id: 'players' }).map(e => e.id)).toContain('allDone')
    const total = d.vars.find(v => v.compute !== undefined)!.id
    const over = eventsOf(d, { kind: 'value', id: total }).find(e => e.id === 'over')!
    const made = over.run(d)!
    const rule = made.def.rules![made.def.rules!.length - 1]
    expect(rule.on).toBe('acted')
    expect(JSON.stringify(rule.if)).toContain('21')
    expect(Array.isArray(rule.do) && rule.do).toHaveLength(2)
  })
})

describe('a deal to any place, face up or down', () => {
  it('reads and writes each form back to the same steps', async () => {
    const { readDealTo, writeDeal } = await import('./patterns')
    const d = game()
    const dealer = { ...d, zones: [...d.zones, { id: 'dealer', label: 'Dealer', scope: 'shared' as const, visibility: 'public' as const, layout: 'fan' as const }] }
    for (const form of [
      { v: 'p', pile: ref('draw'), hand: 'hand', n: 2 },
      { v: 'p', pile: ref('draw'), hand: 'hand', n: 2, down: true },
      { v: 'p', pile: ref('draw'), hand: 'dealer', n: 1, shared: true, down: true },
    ]) {
      const step = writeDeal(form)
      expect(readDealTo(step, dealer)).toEqual(form)
    }
    expect(readDealTo(writeDeal({ v: 'p', pile: ref('draw'), hand: 'dealer', n: 1, shared: true }), dealer)).toBeNull()
    expect(sayStep(writeDeal({ v: 'p', pile: ref('draw'), hand: 'dealer', n: 1, shared: true, down: true }), envForAction(dealer, { id: 'x' }))).toContain('face down')
  })
})
