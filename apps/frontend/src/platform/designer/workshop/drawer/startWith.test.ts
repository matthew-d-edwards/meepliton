import { loadExampleFiles } from '../../../../../scripts/exampleGames'
import { describe, expect, it } from 'vitest'
import type { GameDefinition, Stmt } from '../../../../engine/types'
import { neverDealt } from '../boardEdit/placing'
import { BLANK } from '../raceBuilt'
import { addItem } from '../palette/items'
import { applyFix, problemsOf } from '../problemWords'
import { startOf } from '../sentence/objectMenu'
import * as C from '../commands'
import { currentStart, readSource, setStart, startOptions, dealAtStart } from './startWith'

const add = (d: GameDefinition, id: string): GameDefinition => { const r = addItem(d, id); if (!r.ok) throw new Error(r.message); return r.def }
const stepsOf = (d: GameDefinition): Stmt[] => (Array.isArray(d.setup) ? d.setup : [])
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T

describe('Start with, on a place', () => {
  // The newcomer's order: a Hand first, then "Starts with: 5 cards".
  const withHand = add(BLANK, 'hand')
  const hand = withHand.zones[0].id

  it('a Hand with no deck offers a new deck; choosing it makes the Draw pile (shuffled) and deals 5 to each player', () => {
    expect(startOptions(withHand, hand, '').map(o => o.value)).toEqual(['', '$deck'])
    const d = setStart(withHand, [], hand, '$deck', 5)
    expect(d.zones.map(z => z.id)).toContain('deck')
    const steps = stepsOf(d)
    expect(steps[0]).toMatchObject({ op: 'do', fn: 'shuffle' })
    expect(readSource(d, steps, hand)).toMatchObject({ pile: 'deck', n: 5 })
    expect(d.components.find(c => c.product)?.zone).toBe('deck')
    expect(d.components.find(c => c.product)?.scope).toBeUndefined()
  })

  it('writes the very lines the pile\u2019s At start menu writes', () => {
    const d = setStart(withHand, [], hand, '$deck', 5)
    const viaPile = startOf(d, { kind: 'place', id: 'deck' }).find(s => s.id === 'deal-deck')?.make?.() as Stmt
    expect(stepsOf(d).filter(s => s.op === 'foreach')).toEqual([viaPile])
    expect(stepsOf(d).filter(s => s.op === 'do' && s.fn === 'shuffle')).toHaveLength(1)
  })

  it('shows the state, changes the count and goes back to Nothing', () => {
    const d = setStart(withHand, [], hand, '$deck', 5)
    expect(currentStart(d, stepsOf(d), hand)).toEqual({ value: 'top:deck', n: 5 })
    const seven = setStart(d, stepsOf(d), hand, 'top:deck', 7)
    expect(currentStart(seven, stepsOf(seven), hand).n).toBe(7)
    expect(stepsOf(seven).filter(s => s.op === 'foreach')).toHaveLength(1)
    const none = setStart(seven, stepsOf(seven), hand, '', 1)
    expect(currentStart(none, stepsOf(none), hand).value).toBe('')
    expect(stepsOf(none).some(s => s.op === 'foreach')).toBe(false)
  })

  it('a shared pile starts with the top card of another pile, and with nothing again', () => {
    let d = setStart(withHand, [], hand, '$deck', 5)
    d = add(d, 'pile')
    const discard = d.zones.find(z => z.id !== 'deck' && z.scope === 'shared')!.id
    d = setStart(d, stepsOf(d), discard, 'top:deck', 1)
    expect(currentStart(d, stepsOf(d), discard)).toEqual({ value: 'top:deck', n: 1 })
    const viaPile = startOf(d, { kind: 'place', id: 'deck' }).find(s => s.id.startsWith('top-deck-'))?.make?.() as Stmt
    expect(stepsOf(d)).toContainEqual(viaPile)
    d = setStart(d, stepsOf(d), discard, '', 1)
    expect(currentStart(d, stepsOf(d), discard).value).toBe('')
  })

  it('"all cards" in a place can be put back to Nothing (never locked)', () => {
    const d = add(add(BLANK, 'deck'), 'pile')
    const pile = d.zones.find(z => z.id !== 'deck')!.id
    const all = setStart(d, [], pile, 'all:cards', 1)
    expect(currentStart(all, [], pile).value).toBe('all:cards')
    const back = setStart(all, [], pile, '', 1)
    expect(currentStart(back, [], pile).value).toBe('')
    expect(back.components[0].zone).not.toBe(pile)
  })
})

describe('the Deck tile', () => {
  it('makes a shuffled Draw pile holding the cards, and says what to do next', () => {
    const d = add(BLANK, 'deck')
    expect(d.zones.find(z => z.id === 'deck')?.label).toBe('Draw pile')
    expect(stepsOf({ ...d, setup: [] }).length + (typeof d.setup === 'string' ? 1 : (d.setup ?? []).length)).toBeGreaterThan(0)
    expect(neverDealt(d)).toEqual(['deck'])
    const todo = problemsOf(d, []).find(p => p.code === 'never-dealt')
    expect(todo?.severity).toBe('todo')
    expect(todo?.sentence).toBe('Draw pile \u00B7 Cards never leave Draw pile')
    expect(todo?.fix?.label).toBe('Add a Hand')
  })
  it('the to-do fix adds a Hand and deals to it; with a Hand it only deals', () => {
    const d = add(BLANK, 'deck')
    const todo = problemsOf(d, []).find(p => p.code === 'never-dealt')!
    const fixed = applyFix(d, todo)!.def
    expect(fixed.zones.some(z => z.scope === 'player')).toBe(true)
    expect(neverDealt(fixed)).toEqual([])
    const h = add(add(BLANK, 'hand'), 'deck')
    expect(problemsOf(h, []).find(p => p.code === 'never-dealt')?.fix?.label).toBe('Deal to each player')
    expect(neverDealt(applyFix(h, problemsOf(h, []).find(p => p.code === 'never-dealt')!)!.def)).toEqual([])
  })
})

describe('a tile clicked again', () => {
  it('selects the one already there while nothing uses it; a used one is not reused', () => {
    const one = add(BLANK, 'hand')
    const again = addItem(one, 'hand')
    expect(again.ok && again.def === one).toBe(true)
    expect(again.ok && again.select).toEqual({ kind: 'place', id: one.zones[0].id })
    const used = setStart(one, [], one.zones[0].id, '$deck', 5)
    const second = addItem(used, 'hand')
    expect(second.ok && second.def.zones.filter(z => z.scope === 'player')).toHaveLength(2)
    for (const id of ['pile', 'row', 'area', 'deck', 'tokens', 'board', 'track', 'value', 'piece']) {
      const a = add(BLANK, id)
      const b = addItem(a, id)
      expect(b.ok && b.def, id).toBe(a)
    }
  })
})

describe('deleting a place', () => {
  it('moves what started in it to another shared place, so nothing starts nowhere', () => {
    let d = add(add(BLANK, 'deck'), 'pile')
    const pile = d.zones.find(z => z.id !== 'deck')!.id
    d = setStart(d, [], pile, 'all:cards', 1)
    const r = C.deleteThing(clone(d), { kind: 'place', id: pile })!
    expect(r.def.components[0].zone).toBe('deck')
  })
})

describe('Hand is empty', () => {
  it('is checked after a move, so hands that start empty do not end the game before the deal', async () => {
    const { endEmpty } = await import('../blocks/mech/end')
    const d = setStart(add(BLANK, 'hand'), [], add(BLANK, 'hand').zones[0].id, '$deck', 5)
    const out = endEmpty.generate({ id: (_k: string, b: string) => b, def: d } as never, { place: d.zones.find(z => z.scope === 'player')!.id })
    expect('rules' in out && out.rules?.[0].on).toBe('acted')
  })
})

describe('a deleted start place', () => {
  it('a piece starting in a place that is gone is offered a place to start in', () => {
    const d = add(add(BLANK, 'deck'), 'hand')
    const broken = { ...d, zones: d.zones.filter(z => z.scope !== 'player'), components: d.components.map(c => ({ ...c, zone: 'hand' })) }
    const p = problemsOf(broken, [{ severity: 'error', path: 'components[0].zone', message: "Unknown zone 'hand'." }] as never).find(x => x.code === 'start-place-unknown')!
    expect(p.fix?.label).toBe('Start in Draw pile')
    expect(applyFix(broken, p)!.def.components[0].zone).toBe('deck')
  })
})

describe('"Deal" from an add menu', () => {
  it('is written after start steps that are text, adding a hand when there is none', () => {
    const def = { ...structuredClone(loadExampleFiles().get('crazy-eights') as GameDefinition), setup: 'shuffle(deck);' }
    const zones = def.zones.filter(z => z.scope !== 'player')
    const r = dealAtStart({ ...def, zones })
    expect(r?.message).toBe('Added a deal at the start. Also: Hand for each player.')
    expect(r?.def.setup).toContain('move(take(reverse(')
  })
})
