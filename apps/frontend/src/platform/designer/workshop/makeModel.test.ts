import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { addItem } from './palette/items'
import { DEFAULT_DECK, deckMade, placeMade, withTotals } from './makeModel'
import { DEFAULT_ANSWER, makeOffered } from './blocks/moveAsk'

const blank = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
const add = (d: GameDefinition, id: string): { def: GameDefinition; sel: string } => { const r = addItem(d, id); if (!r.ok) throw new Error(r.message); return { def: r.def, sel: r.select?.id ?? '' } }

describe('a deck made with its answers', () => {
  it('counts the decks and gives cards a number, then every place they can reach gets a total', () => {
    const hand = add(blank, 'hand').def
    const deck = add(hand, 'deck')
    const r = deckMade(deck.def, deck.sel, { ...DEFAULT_DECK, decks: 2, number: true })
    const set = r.def.components[0]
    expect(set.count).toBe(2)
    expect(set.items?.find(i => i.props?.rank === 'A')?.props?.points).toEqual([1, 11])
    expect(set.items?.find(i => i.props?.rank === 'K')?.props?.points).toBe(10)
    expect(r.added.length).toBe(1)
    expect(r.def.vars.some(v => typeof v.compute === 'string' && v.compute.includes('c.points, 21'))).toBe(true)
  })
  it('a place made later gets its total too, shared or each player\'s', () => {
    const deck = add(blank, 'deck')
    const made = deckMade(deck.def, deck.sel, { ...DEFAULT_DECK, number: true }).def
    const pile = add(made, 'hand')
    const shared = placeMade(pile.def, pile.sel, { whose: 'shared', seen: 'public', label: 'Bank' })
    expect(shared.zones.find(z => z.id === pile.sel)?.scope).toBe('shared')
    expect(shared.zones.find(z => z.id === pile.sel)?.label).toBe('Bank')
    const t = withTotals(shared)
    expect(t.added).toEqual(['Total of points'])
  })
})

describe('the first move offered from the table', () => {
  it('writes the name, keeps the turn, makes the finish button and names what else it added', () => {
    let def = add(add(blank, 'hand').def, 'deck').def
    const pile = def.zones.find(z => z.scope === 'shared')?.id ?? ''
    const ws = { def, announce: () => {}, commit: (_l: string, cmd: (d: GameDefinition) => { def: GameDefinition; message?: string } | null) => { const r = cmd(def); if (r) def = r.def; return !!r } }
    expect(makeOffered(ws, { from: pile }, { ...DEFAULT_ANSWER, endsTurn: false, name: 'Hit', finish: 'Stand' })).not.toBeNull()
    expect(def.actions.map(a => a.label)).toEqual(['Hit', 'Stand'])
    expect(def.vars.some(v => v.id === 'done')).toBe(true)
  })
})

describe('the When menu of a total', () => {
  it('offers "goes over" first when the total has a best-total limit, and the winning rule last', async () => {
    const { eventsOf } = await import('./sentence/objectMenu')
    const deck = add(add(blank, 'hand').def, 'deck')
    const d = deckMade(deck.def, deck.sel, { ...DEFAULT_DECK, number: true }).def
    const total = d.vars.find(v => typeof v.compute === 'string')
    expect(total).toBeDefined()
    const labels = eventsOf(d, { kind: 'value', id: total?.id ?? '' }).map(e => e.label)
    expect(labels[0]).toBe('Goes over')
    expect(labels[labels.length - 1]).toBe('Reaches a number')
  })
})

describe('dice are not added up', () => {
  it('a die\'s number of sides gets no total in any place', () => {
    const d = add(add(add(blank, 'hand').def, 'dice').def, 'tokens').def
    expect(withTotals(d).added).toEqual([])
  })
})
