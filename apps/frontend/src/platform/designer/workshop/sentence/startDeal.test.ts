import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import { ref } from './ast'
import { baseEnv } from './env'
import { writeDeal } from './patterns'
import { sayStep } from './words'

describe('a deal to a shared place among the start steps', () => {
  it('is a deal face up as much as face down', () => {
    const def = loadExampleFiles().get('crazy-eights') as GameDefinition
    const env = { ...baseEnv(def), atStart: true }
    const zone = def.zones.filter(z => z.scope === 'shared')[1].id
    for (const down of [false, true]) expect(sayStep(writeDeal({ v: 'p', pile: ref(def.zones[0].id), hand: zone, n: 1, shared: true, ...(down ? { down } : {}) }), env)).toMatch(/^Deal 1 from /)
  })
})
