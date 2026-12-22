// What a first-time designer's Blackjack ("Twenty-One M4", stored as they left it) needed: a to-do for "everyone is done", a one-click winner,
// a best total for an Ace, the dealer's reveal and draw as one entry, and the dealer's rule listed on the dealer.
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { addBlock, blocksOf, winnerUnset } from './blocks/blockModel'
import { touching } from './blocks/movesOf'
import { applyFix, lastOneUnhandled, problemsOf } from './problemWords'
import { dealtFaceDown, eventsOf } from './sentence/objectMenu'
import { numberProps, unlimitedTotals } from './total'
import raw from './fixtures/twentyOneNewcomer.json'

const mine = raw as unknown as GameDefinition
/** The game before its dealer was finished: players can be done, and the dealer has nothing to do yet. */
const early = (): GameDefinition => ({ ...mine, rules: (mine.rules ?? []).slice(0, 2), builder: { v: 1, blocks: (mine.builder?.blocks ?? []).filter(b => b.kind === 'verb.draw') }, vars: mine.vars.filter(v => v.id !== 'total2') })

describe('everyone is done', () => {
  it('is handled in the game as the newcomer left it, and listed as a to-do before the dealer rules exist', () => {
    expect(lastOneUnhandled(mine)).toBe(false)
    const d = early()
    expect(lastOneUnhandled(d)).toBe(true)
    const p = problemsOf(d, []).find(x => x.code === 'everyone-done')
    expect(p?.severity).toBe('todo')
    expect(p?.fix?.label).toBe('End the game')
  })
  it('the fix writes the one rule, and the to-do goes', () => {
    const d = early()
    const p = problemsOf(d, []).find(x => x.code === 'everyone-done')!
    const r = applyFix(d, p)!
    expect(lastOneUnhandled(r.def)).toBe(false)
    expect(problemsOf(r.def, []).some(x => x.code === 'everyone-done')).toBe(false)
  })
  it('with a dealer who keeps drawing, the fix ends the game when the dealer stops', () => {
    const d = early()
    const k = addBlock(d, 'mech.keep', { from: 'deck', to: 'hand2', prop: 'cost', n: 17, when: 'done' })
    if ('error' in k) throw new Error(k.error)
    const p = problemsOf(k.def, []).find(x => x.code === 'everyone-done')!
    const r = applyFix(k.def, p)!
    expect(blocksOf(r.def).some(b => b.kind === 'end.keep')).toBe(true)
    expect(lastOneUnhandled(r.def)).toBe(false)
  })
})

describe('a plain end, then a dealer', () => {
  it('the dealer entry swaps the end-right-away rule for "ends when the dealer stops"', () => {
    const d = early()
    const plain = applyFix(d, problemsOf(d, []).find(x => x.code === 'everyone-done')!)!.def
    expect((plain.rules ?? []).some(r => r.on === 'turn')).toBe(true)
    const r = eventsOf(plain, { kind: 'place', id: 'hand2' }).find(x => x.id === 'keep')!.run(plain)!
    expect(blocksOf(r.def).some(b => b.kind === 'end.done')).toBe(false)
    expect((r.def.rules ?? []).some(x => x.id === 'whenEveryoneIsDone')).toBe(false)
    expect(blocksOf(r.def).map(b => b.kind)).toEqual(expect.arrayContaining(['mech.keep', 'end.keep']))
    expect(lastOneUnhandled(r.def)).toBe(false)
  })
})

describe('the winner', () => {
  it('is one click: everyone who beats the dealer\u2019s total', () => {
    expect(winnerUnset(mine)).toBe(true)
    const p = problemsOf(mine, []).find(x => x.code === 'no-winner')!
    expect(p.text).toBe('Nobody can win yet')
    expect(p.fix?.kind).toBe('pickWinner')
    expect(p.fix?.label).toMatch(/^Everyone who beats Dealer.s total$/)
    const r = applyFix(mine, p)!
    expect(winnerUnset(r.def)).toBe(false)
    const b = blocksOf(r.def).find(x => x.kind === 'win.beats')!
    expect(b.set).toMatchObject({ cap: 21, over: true })
  })
})

describe('an Ace worth 1 or 11', () => {
  it('lists a total over it that has no best total yet, with its fix', () => {
    const d: GameDefinition = { ...mine, components: mine.components.map(c => ({ ...c, items: c.items?.map(i => (i.props?.rank === 'A' ? { ...i, props: { ...i.props, cost: [1, 11] } } : i)) })) }
    expect(unlimitedTotals(d).map(u => u.id)).toEqual(['total', 'total2'])
    const p = problemsOf(d, []).find(x => x.code === 'total-limit')!
    const r = applyFix(d, p)!
    expect(unlimitedTotals(r.def).map(u => u.id)).toEqual(['total2'])
    expect(r.def.vars.find(v => v.id === 'total')?.compute).toBe('sum(player.hand, c => c.cost, 21)')
  })
  it('lists no to-do for a column of plain numbers', () => { expect(unlimitedTotals(mine)).toEqual([]) })
})

describe('the dealer', () => {
  it('is dealt a card face down, so one entry reveals and keeps drawing', () => {
    const d = early()
    expect(dealtFaceDown(d, 'hand2')).toBe(true)
    const e = eventsOf(d, { kind: 'place', id: 'hand2' }).find(x => x.id === 'keep')!
    expect(e.phrase).toBe('Everyone is done: turn its cards face up, then keep drawing until its total is at least 17')
    const r = e.run(d)!
    const rules = r.def.rules ?? []
    expect(rules.map(x => x.id)).toEqual(expect.arrayContaining(['turnItsCardsUp', 'keepDrawing']))
    expect(touching(r.def, { kind: 'place', id: 'hand2' }).rules.map(x => x.id)).toEqual(expect.arrayContaining(['turnItsCardsUp', 'keepDrawing']))
  })
  it('a dealer never dealt face down keeps the plain entry', () => {
    const d = { ...early(), setup: 'shuffle(deck);' }
    expect(eventsOf(d, { kind: 'place', id: 'hand2' }).find(x => x.id === 'keep')?.phrase).toMatch(/^Keep drawing from/)
  })
})

describe('one number on each card', () => {
  it('lists the number an existing total adds up first, and card columns before values that change in play', () => {
    const d: GameDefinition = { ...mine, components: mine.components.map(c => ({ ...c, vars: [...(c.vars ?? []), { id: 'level', type: 'number', initial: 1 }] })) }
    expect(numberProps(d)).toEqual(['cost', 'points', 'level'])
  })
})
