import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { DEFAULT_DECK, deckMade, placeMade, withTotals } from './makeModel'
import { addItem } from './palette/items'
import { baseEnv } from './sentence/env'
import { stepMenu } from './sentence/objectMenu'
import { culprit } from './stuckCheck'
import { doneAdded, ensureDone } from './done'

const blank = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
const add = (d: GameDefinition, id: string): { def: GameDefinition; sel: string } => { const r = addItem(d, id); if (!r.ok) throw new Error(r.message); return { def: r.def, sel: r.select?.id ?? '' } }

function game(): GameDefinition {
  const deck = add(add(blank, 'hand').def, 'deck')
  const numbered = deckMade(deck.def, deck.sel, { ...DEFAULT_DECK, number: true }).def
  const pot = add(numbered, 'hand')
  return withTotals(placeMade(pot.def, pot.sel, { whose: 'shared', seen: 'public', label: 'Pot' })).def
}

describe('a step list finds the standing rule for "keep going until"', () => {
  it('offers Keep doing this until, found by "repeat" too, and it writes the same block as Keeps drawing', async () => {
    const d = game()
    const menu = stepMenu(baseEnv(d))
    const keep = menu.find(s => s.id === 'keepUntil')
    expect(keep?.detail).toMatch(/repeat/)
    const r = keep?.children?.[0].run?.(d)
    expect(r?.def.builder?.blocks?.some(b => b.kind === 'mech.keep')).toBe(true)
    expect(r?.message).toMatch(/Keep drawing/)
  })
})

describe('what the Workshop wrote is named', () => {
  it('says which rule reads the thing a failure could not read', () => {
    const d = { ...game(), rules: [{ id: 'r1', on: 'turn', do: 'x = me.hand;' }] } as unknown as GameDefinition
    expect(culprit(d, "Rule error: Cannot read 'Hand' of nothing")?.id).toBe('r1')
  })
  it('says the done value and rule when they are new, and nothing when they were there', () => {
    const d = game()
    const e = ensureDone(d)
    expect(doneAdded(d, e)).toEqual(['When a player is finished for this round: leaves the turn order'])
    expect(doneAdded(e, e)).toEqual([])
  })
})
