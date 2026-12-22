import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { BLANK } from './raceBuilt'
import { neverStops } from './goesOn'

import { buildItem } from './palette/items'
import { buttonChoices, buttonCmd } from './rules/addMove'
import { ownProblems } from './problemWords'
import { canDoOf } from './sentence/objectMenu'
import { DEFAULT_ANSWER, type Offered, offered } from './try/freeMove'

const must = (r: Offered): Exclude<Offered, { error: string }> => { if ('error' in r) throw new Error(r.error); return r }
const deck = (): GameDefinition => { const r = buildItem(BLANK, 'deck', { layout: 'wide' }, { kind: 'deck', a: { decks: 1, number: true, worth: { A: '1 or 11', J: '10', Q: '10', K: '10' }, limit: 21 } }); if (!r.ok) throw new Error(r.message); return r.def }
const goesOn = { ...DEFAULT_ANSWER, endsTurn: false, name: 'Hit', finish: 'Stand', limit: 21 }
const offers = (d: GameDefinition, kind: 'place' | 'piece', id: string): string[] => canDoOf(d, { kind, id }).flatMap(e => (e.offer ? [e.label] : []))

describe('the same question from every door', () => {
  it('the pile, the card and the hand all offer drawing and moving on, with no hand yet', () => {
    const d = deck()
    const pile = d.components[0].zone
    expect(offers(d, 'place', pile)).toEqual(['Draw from Draw pile', 'Move a card from Draw pile to\u2026'])
    expect(offers(d, 'piece', d.components[0].id)).toEqual(['Draw from Draw pile', 'Move a card from Draw pile to\u2026'])
  })
  it('lists before Yes what will be written, and makes the hand itself', () => {
    const d = deck()
    const r = must(offered({ from: d.components[0].zone }, goesOn)(d))
    expect(r.def.zones.some(z => z.scope === 'player')).toBe(true)
    expect(r.also).toEqual(expect.arrayContaining(['Only while Draw pile is not empty', 'Stand button (finished for this round)', 'Hit only while Total of points is under 22', 'When Total of points goes over 21: finished for this round']))
    expect(neverStops(r.def)).toEqual([])
    expect(ownProblems(r.def).some(p => p.code === 'never-stops')).toBe(false)
  })
})

describe('a move switched to go on later', () => {
  it('is asked again until something ends the go, and the answer writes what the prompt writes', () => {
    const d = deck()
    const made = must(offered({ from: d.components[0].zone }, { ...DEFAULT_ANSWER, name: 'Hit' })(d))
    const block = made.def.builder!.blocks![0]
    expect(neverStops(made.def)).toEqual([])
    const off = { ...made.def, builder: { v: 1 as const, blocks: [{ ...block, set: { ...block.set, endsTurn: false } }] }, actions: made.def.actions.map(a => ({ ...a, effect: String(a.effect).replace('current = next(me);', '') })) }
    const open = neverStops(off)
    expect(open).toHaveLength(1)
    expect(ownProblems(off).find(p => p.code === 'never-stops')).toMatchObject({ sentence: 'Hit never stops', fix: { kind: 'goesOn', label: 'Ask' } })
  })
})

describe('a button asks what it does', () => {
  it('offers finishing, ending the turn, taking back and each move, and puts the chosen one on the table', () => {
    expect(buttonChoices(BLANK).map(n => n.label).slice(0, 3)).toEqual(['Ends your turn', 'You are finished for this round', 'Take back'])
    const r = buttonCmd('button-done', { layout: 'wide' })(BLANK)!
    const move = r.def.actions[r.def.actions.length - 1]
    expect(r.def.table?.widgets?.some(w => w.type === 'button' && w.of === move.id)).toBe(true)
  })
})



describe('moving the top piece on', () => {
  it('to a shared place is one step, with the turn and what ends a go answered the same way', () => {
    const d = buildItem(deck(), 'pile', { layout: 'wide' })
    if (!d.ok) throw new Error(d.message)
    const from = d.def.components[0].zone
    const to = d.def.zones.find(z => z.id !== from)!.id
    const r = must(offered({ from, to, pick: true }, { ...DEFAULT_ANSWER, endsTurn: false, finish: 'Stop' })(d.def))
    const move = r.def.actions.find(a => a.id === r.moveId)!
    expect(move.require).toHaveLength(1)
    expect(r.def.zones.some(z => z.scope === 'player')).toBe(false)
    expect(r.also).toContain('Stop button (finished for this round)')
  })
})
