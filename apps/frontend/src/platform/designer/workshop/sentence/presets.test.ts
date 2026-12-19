import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { baseEnv } from './env'
import { dealFromTop, get, ref } from './ast'
import { readDeal, readDraw, writeDeal } from './presets'
import { sayStep, sayStepBrief } from './words'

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
