import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { addBlock, setWinner } from './blockModel'
import { KEEP } from './mech/keepRule'
import { winAnswers } from './mech/winner'

const base = (): GameDefinition => ({
  schemaVersion: 5, meta: { name: 'x', description: '', minPlayers: 1, maxPlayers: 5 }, options: [],
  components: [{ id: 'cards', zone: 'deck', items: [{ id: 'a', props: { points: [1, 11] } }, { id: 'k', props: { points: 10 } }] }],
  zones: [
    { id: 'deck', label: 'Draw pile', scope: 'shared', visibility: 'hidden', layout: 'pile' },
    { id: 'dealer', label: 'Dealer', scope: 'shared', visibility: 'public', layout: 'row' },
    { id: 'hand', label: 'Cards', scope: 'player', visibility: 'public', layout: 'row' },
  ],
  vars: [{ id: 'total', label: 'Total of points', scope: 'player', compute: 'sum(player.hand, c => c.points, 21)', show: true }],
  functions: [], procedures: [], phases: [], actions: [], rules: [], setup: '', prompts: [],
} as unknown as GameDefinition)


describe('who wins against a total', () => {
  it('names who wins against a total: not over a limit, and all still in win when it goes over', () => {
    const k = addBlock(base(), KEEP, { from: 'deck', to: 'dealer', prop: 'points', n: 17, when: 'done' })
    if ('error' in k) throw new Error(k.error)
    const w = setWinner(k.def, winAnswers(k.def).find(a => a.set.who === 'beats')!.set)
    if ('error' in w) throw new Error(w.error)
    const fn = w.def.functions!.find(f => f.id === 'gameWinners')!
    expect(String(fn.body)).toMatch(/filter\(players, p => p\.total <= 21 and \(total\d* > 21 or p\.total > total\d*\)\)/)
  })
})
