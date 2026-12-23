import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { addBlock, changeSettings, blocksOf } from './blocks/blockModel'
import { capChoices } from './capChoices'

const game = (effect: string, max = '2'): GameDefinition => ({
  schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 },
  components: [{ id: 'tokens', zone: 'pile', count: 12 }],
  zones: [{ id: 'pile', scope: 'shared', visibility: 'public' }, { id: 'hand', scope: 'player', visibility: 'owner' }],
  phases: [{ id: 'play', rules: [], actions: ['take'] }],
  actions: [{ id: 'take', label: 'Take', effect, params: [{ name: 'n', label: 'How many', kind: 'number', min: '1', max }] as never }],
} as unknown as GameDefinition)

describe('a number choice taken from a place is capped by what the place holds', () => {
  it('writes the cap once, and leaves a capped or unrelated choice alone', () => {
    const d = capChoices(game('move(take(reverse(pile), n), me.hand);'))
    expect((d.actions[0].params as unknown as { max: string }[])[0].max).toBe('min(2, count(pile))')
    expect(capChoices(d)).toBe(d)
    const other = game('move(take(reverse(pile), 1), me.hand);')
    expect(capChoices(other)).toBe(other)
  })
})

describe('the Draw block taking up to some tokens', () => {
  it('asks how many, never more than the pile holds, and names the pieces', () => {
    const base = game('')
    base.actions = []; base.phases = [{ id: 'play', rules: [], actions: [] }] as never
    const r = addBlock(base, 'move')
    if ('error' in r) throw new Error(r.error)
    const b = blocksOf(r.def)[0]
    const one = r.def.actions.find(a => a.id === 'draw')!
    expect(String(one.effect)).toContain('Take tokens')
    expect(one.label).toBe('Take tokens')
    const m = changeSettings(r.def, b.id, { ...b.set, which: 'top', many: 'upto', n: 2 })
    if ('error' in m) throw new Error(m.error)
    const a = m.def.actions.find(x => x.id === 'draw')!
    expect(String(a.effect)).toContain('take(reverse(pile), howMany)')
    expect(String(a.effect)).toContain('" tokens."')
    expect((a.params as unknown as { max: string }[])[0].max).toBe('min(2, count(pile))')
  })
})
