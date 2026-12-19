import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { baseEnv } from './env'
import { dealFromTop, get, ref } from './ast'
import { readDeal, readDraw, writeDeal } from './presets'
import { sayStep, sayStepBrief } from './words'
import { stepStarters } from './defaults'
import { makeNeeded } from '../commands'

const def = {
  schemaVersion: 4, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 2 },
  components: [{ id: 'cards', zone: 'draw', count: 10 }],
  zones: [{ id: 'draw', label: 'Draw pile', scope: 'shared', visibility: 'hidden', layout: 'stack' }, { id: 'hand', label: 'Hand', scope: 'player', visibility: 'owner', layout: 'row' }],
  vars: [], phases: [], actions: [],
} as unknown as GameDefinition
const env = baseEnv(def)
const deal: Stmt = { op: 'foreach', var: 'p', in: ref('players'), do: [dealFromTop(ref('draw'), get(ref('p'), 'hand'), 3)] }

describe('the Move… presets read back as they were chosen', () => {
  it('reads a deal and writes the same steps back', () => {
    const d = readDeal(deal, def)
    expect(d?.hand).toBe('hand')
    expect(writeDeal(d!)).toEqual(deal)
    expect(sayStep(deal, env)).toBe('Deal 3 from Draw pile to each Hand')
    expect(sayStepBrief(deal, env)).toBe('Deal 3 from Draw pile to each Hand')
  })
  it('does not take another loop for a deal', () => {
    expect(readDeal({ ...deal, in: ref('draw') } as Stmt, def)).toBeNull()
    expect(readDeal({ ...deal, do: [dealFromTop(ref('draw'), get(ref('p'), 'hand'), get(ref('p'), 'hand'))] } as Stmt, def)).toBeNull()
  })
  it('reads a draw for you and for the next player', () => {
    const mine = dealFromTop(ref('draw'), get(ref('me'), 'hand'), 1)
    expect(readDraw((mine as unknown as { args: Expr[] }).args, def)?.hand).toBe('hand')
    expect(sayStep(mine, env)).toBe('You draw 1 from Draw pile')
  })
})

describe('a greyed preset offers to make what it lacks', () => {
  const bare = { ...def, zones: [def.zones[0], { id: 'discard', label: 'Discard pile', scope: 'shared', visibility: 'public', layout: 'pile' }], actions: [{ id: 'play', label: 'Play', params: [], require: [], effect: [] }] } as unknown as GameDefinition
  const move = (e: ReturnType<typeof baseEnv>) => stepStarters(e).find(s => s.label === 'Move\u2026')?.children ?? []
  it('says a hand is needed and offers one', () => {
    const deal = move(baseEnv(bare)).find(s => s.id === 'deal')
    expect(deal?.disabled).toBe('Needs a hand')
    expect(deal?.fix).toBe('hand')
    const r = makeNeeded(bare, 'hand')
    expect(r?.def.zones.some(z => z.scope === 'player' && z.visibility === 'owner')).toBe(true)
  })
  it('offers a pick for a move that has none, from the first place when nobody has a hand', () => {
    const e = baseEnv(bare, { actionId: 'play', canHold: true })
    expect(move(e).find(s => s.id === 'play')?.fix).toBe('pick')
    const r = makeNeeded(bare, 'pick', 'play')
    expect(r?.def.actions[0].params).toEqual([{ name: 'choice', label: 'Card', from: 'draw' }])
  })
})
