import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { BLANK } from './raceBuilt'
import { neverStops } from './goesOn'

import { buildItem } from './palette/items'
import { buttonChoices, buttonCmd } from './rules/addMove'
import { ownProblems } from './problemWords'
import { canDoOf } from './sentence/objectMenu'
import { settle } from './blocks/blockModel'
import { setLimit } from './drawer/placeModel'
import { DEFAULT_ANSWER, type Offered, offered } from './blocks/moveAsk'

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
    expect(r.also).toEqual(expect.arrayContaining(['Only while Draw pile is not empty', 'Stand button (finished for this round)', 'When Total of points goes over 21: finished for this round']))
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

describe('every move is from a place to a place', () => {
  const spots = (): GameDefinition => {
    let d: GameDefinition = BLANK
    for (const label of ['Forest', 'Quarry']) {
      const r = buildItem(d, 'area', { layout: 'wide' }, { kind: 'place', a: { whose: 'shared', seen: 'public', label } })
      if (!r.ok) throw new Error(r.message)
      d = settle(r.def, setLimit(r.def, r.made.select?.id ?? '', 1))
    }
    const w = buildItem(d, 'piece', { layout: 'wide' }, { kind: 'thing', a: { name: 'Worker', whose: 'player', n: 2, sides: 6, start: '' } })
    if (!w.ok) throw new Error(w.message)
    return settle(d, w.def)
  }
  it('offers a worker from their supply, dragged or picked, and a full spot refuses it', () => {
    let d = spots()
    const supply = d.components[0].zone
    expect(offers(d, 'place', supply)).toEqual(['Move a worker from their Supply to\u2026'])
    expect(offers(d, 'piece', d.components[0].id)).toEqual(['Move a worker from their Supply to\u2026'])
    for (const z of d.zones.filter(z => z.scope === 'shared')) d = settle(d, must(offered({ from: supply, to: z.id }, DEFAULT_ANSWER)(d)).def)
    expect(d.actions.map(a => [a.label, a.input?.drag?.to])).toEqual([['Move a worker to Forest', 'area'], ['Move a worker to Quarry', 'area2']])
    expect(d.rules!.filter(r => r.on === 'check').map(r => r.if)).toEqual(['count(area) >= 1 and contains(["WorkerPlay"], action)', 'count(area2) >= 1 and contains(["WorkerPlay2"], action)'])
  })
  it('a card from a hand to their own other place goes there, and nowhere else', () => {
    const start = buildItem(deck(), 'hand', { layout: 'wide' })
    if (!start.ok) throw new Error(start.message)
    const own = buildItem(start.def, 'area', { layout: 'wide' }, { kind: 'place', a: { whose: 'player', seen: 'public', label: 'Kept' } })
    if (!own.ok) throw new Error(own.message)
    const hand = start.def.zones.find(z => z.scope === 'player')!.id
    const kept = own.made.select!.id
    const r = must(offered({ from: hand, to: kept }, DEFAULT_ANSWER)(own.def))
    expect(r.def.actions[r.def.actions.length - 1].effect).toContain(`move(card, me.${kept});`)
    expect(r.def.zones).toHaveLength(own.def.zones.length)
  })
  it('between shared places has a choice, a turn that goes on and a card to edit', () => {
    const d = buildItem(deck(), 'row', { layout: 'wide' }, { kind: 'place', a: { whose: 'shared', seen: 'public', label: 'Market' } })
    if (!d.ok) throw new Error(d.message)
    const from = d.made.select!.id
    const pile = d.def.components[0].zone
    const r = must(offered({ from, to: pile, pick: true }, { ...DEFAULT_ANSWER, endsTurn: false, finish: 'Stop' })(d.def))
    const made = r.def.actions.find(a => a.id === r.moveId)!
    expect(made).toMatchObject({ id: 'move', label: 'Move to Draw pile', params: [{ name: 'card', kind: 'pick', from }] })
    expect(r.def.builder!.blocks!.find(b => b.id === r.blockId)).toMatchObject({ kind: 'move', set: { from, to: pile, which: 'choose' } })
    expect(neverStops(r.def)).toEqual([])
  })
})
