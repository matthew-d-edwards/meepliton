import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { addBlock, changeSettings } from './blockModel'
import { KEEP } from './mech/keepRule'
import { endsOf, eventsOf } from '../sentence/objectMenu'

const base = (): GameDefinition => ({
  schemaVersion: 5, meta: { name: 'x', description: '', minPlayers: 1, maxPlayers: 5 }, options: [],
  components: [{ id: 'cards', zone: 'deck', items: [{ id: 'a', props: { points: [1, 11] } }, { id: 'k', props: { points: 10 } }] }],
  zones: [
    { id: 'deck', label: 'Draw pile', scope: 'shared', visibility: 'hidden', layout: 'pile' },
    { id: 'dealer', label: 'Dealer', scope: 'shared', visibility: 'public', layout: 'row' },
    { id: 'hand', label: 'Cards', scope: 'player', visibility: 'public', layout: 'row' },
  ],
  vars: [{ id: 'total', label: 'Total of points', scope: 'player', compute: 'sum(player.hand, c => c.points, 21)', show: true }],
  functions: [], procedures: [], phases: [], actions: [], rules: [], setup: '', prompts: [], builder: { v: 1, blocks: [], totals: { points: { limit: 21, stop: 17 } } },
} as unknown as GameDefinition)

describe('keep drawing until a total, and a game that ends when it stops', () => {
  it('is offered by a shared place and writes one standing rule with its total', () => {
    const d = base()
    const e = eventsOf(d, { kind: 'place', id: 'dealer' }).find(x => x.id === 'keep')!
    const made = e.run(d)!
    expect(made.def.vars.map(v => v.compute)).toContain('sum(dealer, c => c.points, 21)')
    const rule = made.def.rules![0]
    expect(rule.on).toBe('always')
    expect(JSON.stringify(rule.if)).toContain('"current"')
    expect(JSON.stringify(rule.if)).toContain('17')
    expect(eventsOf(made.def, { kind: 'place', id: 'dealer' }).some(x => x.id === 'keep')).toBe(false)
  })
  it('changes its number in one place, and the end that follows it keeps up', () => {
    const k = addBlock(base(), KEEP, { from: 'deck', to: 'dealer', prop: 'points', n: 17, when: 'done' })
    if ('error' in k) throw new Error(k.error)
    const stops = endsOf(k.def, { kind: 'place', id: 'dealer' }).find(x => x.id === 'stops')!
    const e = stops.run(k.def)!
    const rules = () => e.def.rules!
    expect(rules().map(r => r.id)).toEqual(['keepDrawing', 'stopsDrawing'])
    const blockId = k.blockId!
    const c = changeSettings(e.def, blockId, { from: 'deck', to: 'dealer', prop: 'points', n: 16, when: 'done' })
    if ('error' in c) throw new Error(c.error)
    expect(JSON.stringify(c.def.rules!.find(r => r.id === 'keepDrawing')!.if)).toContain('16')
    expect(JSON.stringify(c.def.rules!.find(r => r.id === 'stopsDrawing')!.if)).toContain('16')
  })
})
