// What a first-time designer's Blackjack ("Twenty-One M4", stored as they left it) needed: a to-do for "everyone is done", a one-click winner,
// a best total for an Ace, the dealer's reveal and draw as one entry, and the dealer's rule listed on the dealer.
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { blocksOf, winnerUnset } from './blocks/blockModel'
import { applyEnd, askedAfter, selfPlayers } from './afterAll'
import { winAnswers } from './blocks/mech/winner'
import { touching } from './blocks/movesOf'
import { applyFix, lastOneUnhandled, problemsOf } from './problemWords'
import { dealtFaceDown, eventsOf } from './sentence/objectMenu'
import { numberProps, unlimitedTotals, withLimit } from './total'
import raw from './fixtures/twentyOneNewcomer.json'

const mine = raw as unknown as GameDefinition
/** The game before its dealer was finished: players can be done, and the dealer has nothing to do yet. */
const early = (): GameDefinition => ({ ...mine, rules: (mine.rules ?? []).slice(0, 2), builder: { v: 1, ...given, blocks: (mine.builder?.blocks ?? []).filter(b => b.kind === 'move') }, vars: mine.vars.filter(v => v.id !== 'total2') })
const given = { totals: { cost: { limit: 21, stop: 17 } } }

describe('everyone is finished for this round', () => {
  it('is handled in the game as the newcomer left it, and listed as a to-do before the dealer rules exist', () => {
    expect(lastOneUnhandled(mine)).toBe(false)
    const d = early()
    expect(lastOneUnhandled(d)).toBe(true)
    const p = problemsOf(d, []).find(x => x.code === 'everyone-done')
    expect(p?.severity).toBe('todo')
    expect(p?.thing).toBe('Everyone is finished for this round')
    expect(p?.fix).toMatchObject({ kind: 'afterAll', arg: 'todo' })
    // Choosing writes nothing until the question is answered.
    expect(applyFix(d, p!)).toBeNull()
  })
  it('the answer "the game ends" writes the one rule, and the to-do goes', () => {
    const r = applyEnd(early(), { place: null, n: 17, end: true, win: null })
    if ('error' in r) throw new Error(r.error)
    expect(lastOneUnhandled(r.def)).toBe(false)
    expect(problemsOf(r.def, []).some(x => x.code === 'everyone-done')).toBe(false)
    expect(r.message).toMatch(/^Added: The game ends when everyone is finished for this round/)
  })
  it('the answer "Dealer plays" turns its cards up, keeps drawing, and ends the game when the dealer stops', () => {
    const d = early()
    expect(selfPlayers(d).map(x => x.id)).toEqual(['hand2'])
    const r = applyEnd(d, { place: 'hand2', n: 17, end: true, win: null })
    if ('error' in r) throw new Error(r.error)
    expect(blocksOf(r.def).map(b => b.kind)).toEqual(expect.arrayContaining(['mech.keep', 'end.finished']))
    expect(blocksOf(r.def).find(b => b.kind === 'mech.keep')?.set).toMatchObject({ reveal: true, n: 17, when: 'done' })
    expect(lastOneUnhandled(r.def)).toBe(false)
    expect(r.message).toMatch(/Dealer turns its cards face up, then keeps drawing until its total is at least 17\. Also: The game ends when Dealer stops/)
  })
})

describe('asking where the designer is', () => {
  it('the dealer question comes when a shared place is first given cards, once', () => {
    const d = early()
    const bare = { ...d, setup: 'shuffle(deck);\nforeach (p in players) {\n  move(take(reverse(deck), 2), p.hand);\n}' } as GameDefinition
    expect(askedAfter(bare, d)).toBe('hand2')
    expect(askedAfter(d, d)).toBeNull()
    expect(askedAfter(d, bare)).toBeNull()
  })
  it('a game with nothing to draw from asks nothing', () => { expect(selfPlayers({ ...early(), components: [] })).toEqual([]) })
})

describe('a plain end, then a dealer', () => {
  it('the dealer entry swaps the end-right-away rule for "ends when the dealer stops"', () => {
    const d = early()
    const plain = applyEnd(d, { place: null, n: 17, end: true, win: null })
    if ('error' in plain) throw new Error(plain.error)
    expect((plain.def.rules ?? []).some(r => r.on === 'turn')).toBe(true)
    const r = eventsOf(plain.def, { kind: 'place', id: 'hand2' }).find(x => x.id === 'keep')!.run(plain.def)!
    expect(blocksOf(r.def).some(b => b.kind === 'end.finished' && !b.set.first)).toBe(false)
    expect((r.def.rules ?? []).some(x => x.id === 'whenEveryoneIsFinishedForThisRound')).toBe(false)
    expect(blocksOf(r.def).map(b => b.kind)).toEqual(expect.arrayContaining(['mech.keep', 'end.finished']))
    expect(lastOneUnhandled(r.def)).toBe(false)
  })
})

describe('the winner', () => {
  it('is never written unasked: the newcomer\u2019s game had none, so the end said Draw', () => {
    expect(winnerUnset(mine)).toBe(true)
    expect(blocksOf(mine).some(b => b.kind === 'win')).toBe(false)
    expect(JSON.stringify(mine.rules)).toContain('endGame([])')
    const p = problemsOf(mine, []).find(x => x.code === 'no-winner')!
    expect(p.text).toBe('Nobody can win yet')
    expect(p.fix).toMatchObject({ kind: 'afterAll', label: 'Choose who wins', arg: 'wins' })
    expect(applyFix(mine, p)).toBeNull()
  })
  it('is chosen in the question: everyone who beats the dealer\u2019s total, not over the total\u2019s own limit', () => {
    const own = withLimit(mine, 'total', 21)
    const ch = winAnswers(own)
    expect(ch[0]).toMatchObject({ set: { who: 'beats' }, cap: 21 })
    expect(ch[0].label).toMatch(/^Everyone who beats Dealer.s total$/)
    const r = applyEnd(own, { place: null, n: 17, end: false, win: ch[0], cap: 19 })
    if ('error' in r) throw new Error(r.error)
    expect(winnerUnset(r.def)).toBe(false)
    expect(r.def.vars.find(v => v.id === 'total')?.compute).toBe('sum(player.hand, c => c.cost, 19)')
    expect(blocksOf(r.def).find(x => x.kind === 'win')?.set).toMatchObject({ over: true })
    expect(r.message).toMatch(/^Winner: Everyone who beats Dealer.s total\.$/)
  })
})

describe('an Ace worth 1 or 11', () => {
  it('lists a total over it that has no best total yet; no number is offered for it', () => {
    const d: GameDefinition = { ...mine, components: mine.components.map(c => ({ ...c, items: c.items?.map(i => (i.props?.rank === 'A' ? { ...i, props: { ...i.props, cost: [1, 11] } } : i)) })) }
    expect(unlimitedTotals(d).map(u => u.id)).toEqual(['total', 'total2'])
    const p = problemsOf(d, []).find(x => x.code === 'total-limit')!
    expect(p.fix).toBeNull()
  })
  it('lists no to-do for a column of plain numbers', () => { expect(unlimitedTotals(mine)).toEqual([]) })
})

describe('the dealer', () => {
  it('is dealt a card face down, so one entry reveals and keeps drawing', () => {
    const d = early()
    expect(dealtFaceDown(d, 'hand2')).toBe(true)
    const e = eventsOf(d, { kind: 'place', id: 'hand2' }).find(x => x.id === 'keep')!
    expect(e.phrase).toBe('Everyone is finished for this round: turn its cards face up, then keep drawing until its total is at least 17')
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
