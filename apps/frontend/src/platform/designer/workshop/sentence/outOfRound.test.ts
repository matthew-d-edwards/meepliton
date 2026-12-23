import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import { addTotal } from '../commands'
import { ruleTitle } from '../rules/events'
import { assign, bin, get, ref } from './ast'
import { envForAction } from './env'
import { eventsOf, stepStarters } from './objectMenu'
import { sayStep } from './words'

const game = (): GameDefinition => {
  const d = structuredClone(loadExampleFiles().get('crazy-eights') as GameDefinition)
  const withPoints = { ...d, components: d.components.map((c, i) => (i === 0 ? { ...c, props: { ...(c.props ?? {}), points: 1 } } : c)) }
  return addTotal({ ...withPoints, builder: { v: 1, blocks: [], totals: { points: { limit: 21, stop: 17 } } } }, 'hand', 'points')!.def
}
const flat = <T extends { children?: T[] }>(l: T[]): T[] => l.flatMap(s => [s, ...flat(s.children ?? [])])

describe('done for this round', () => {
  it('is a step that marks the player done, said in words; the game gets the value and the one rule that takes them out of the order', () => {
    const d = game()
    const env = envForAction(d, { id: 'x' })
    const done = flat(stepStarters(env)).find(s => s.id === 'done')!
    expect(done.make!()).toEqual(assign(get(ref('me'), 'done'), true))
    expect(sayStep(done.make!(), env)).toBe('You are finished for this round')
    const made = done.ensure!(d)
    expect(made.vars.find(v => v.id === 'done')).toMatchObject({ scope: 'player', initial: false })
    const rule = made.rules!.find(r => r.of === 'player.done')!
    expect(rule.on).toBe('changed')
    expect(done.ensure!(made).rules).toHaveLength(made.rules!.length)
    expect(ruleTitle(made, rule.id)).toBe('When a player is finished for this round')
  })
  it('is offered as rules: everyone is done (nobody left to act), and a total goes over a number, titled by that number', () => {
    const d = game()
    const all = eventsOf(d, { kind: 'player', id: 'players' }).find(e => e.id === 'allDone')!
    const m1 = all.run(d)!
    const r1 = m1.def.rules![m1.def.rules!.length - 1]
    expect([r1.on, r1.id]).toEqual(['turn', 'whenEveryoneIsFinishedForThisRound'])
    expect(JSON.stringify(r1.if)).toContain('current')
    expect(ruleTitle(m1.def, r1.id)).toBe('When everyone is finished for this round')
    const total = d.vars.find(v => v.compute !== undefined)!.id
    const over = eventsOf(d, { kind: 'value', id: total }).find(e => e.id === 'over')!
    const made = over.run(d)!
    const rule = made.def.rules![made.def.rules!.length - 1]
    expect([rule.on, rule.of]).toEqual(['changed', `player.${total}`])
    expect(rule.do).toMatchObject([assign(get(ref('player'), 'done'), true), { op: 'do', fn: 'log' }])
    expect(ruleTitle(made.def, rule.id)).toMatch(/goes over 21$/)
    // The title follows the number; nothing about it is stored.
    const edited = { ...made.def, rules: made.def.rules!.map(r => (r.id === rule.id ? { ...r, if: bin('>', ref('new'), 17) } : r)) }
    expect(ruleTitle(edited, rule.id)).toMatch(/goes over 17$/)
    expect(made.def.vars.some(v => v.id === 'done')).toBe(true)
  })
})
