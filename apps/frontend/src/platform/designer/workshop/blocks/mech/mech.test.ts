import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../../engine/types'
import { addBlock, blocksOf, changeSettings, ownerOf, removeBlock, resetBlock, statusOf } from '../blockModel'
import { applyEnd } from '../../afterAll'
import { kindOf } from '../registry'
import { ownProblems } from '../../problemWords'
import type { Settings } from '../types'

// A card table with nothing written yet: a draw pile, a discard pile, a hand and a place for won pieces. Rules, values and setup are empty.
function table(): GameDefinition {
  const d = structuredClone(loadExampleFiles().get('crazy-eights') as GameDefinition)
  return {
    ...d, vars: [], functions: [], rules: [], actions: [], setup: '', prompts: [],
    zones: [...d.zones, { id: 'won', label: 'Won', scope: 'player', visibility: 'public', layout: 'pile' }, { id: 'table', label: 'Table', scope: 'shared', visibility: 'public', layout: 'row' }],
    phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }],
  }
}

// With a score and ranked cards, which "When everyone has played" needs.
const trick = (): GameDefinition => {
  const d = table()
  return { ...d, vars: [{ id: 'score', label: 'Score', scope: 'player', initial: 0 }], zones: d.zones.filter(z => z.id !== 'discard').concat(d.zones.filter(z => z.id === 'discard')), components: d.components.map(c => ({ ...c, product: { ...(c.product ?? {}), strength: [1, 2] } })) }
}

// A move that fills a hand up to five.
const FILL = { from: 'deck', to: 'hand', which: 'top', many: 'fill', n: 5 }
const DUMP = process.env.MECH_DUMP
function dump(name: string, d: GameDefinition): void {
  if (!DUMP) return
  mkdirSync(DUMP, { recursive: true })
  // For the server: a plain view and a Pass so every stage has an action.
  const pass = { id: 'pass', label: 'Pass', params: [], require: [], effect: 'log(me.name + " passes.");' }
  const out: GameDefinition = { ...d, view: { card: { color: '"plain"', label: '"card"' }, status: '"play"' }, actions: d.actions.some(a => a.id === 'pass') ? d.actions : [...d.actions, pass], phases: d.phases.map((p, i) => (i === 0 && !(p.actions ?? []).includes('pass') ? { ...p, actions: [...(p.actions ?? []), 'pass'] } : p)) }
  writeFileSync(`${DUMP}/${name}.json`, JSON.stringify(out))
}

function add(def: GameDefinition, kind: string, set?: Settings): { def: GameDefinition; id: string } {
  const r = addBlock(def, kind, set)
  if ('error' in r) throw new Error(r.error)
  return { def: r.def, id: r.blockId as string }
}
const change = (def: GameDefinition, id: string, set: Settings): GameDefinition => {
  const r = changeSettings(def, id, set)
  if ('error' in r) throw new Error(r.error)
  return r.def
}
const remove = (def: GameDefinition, id: string): GameDefinition => {
  const r = removeBlock(def, id)
  if ('error' in r) throw new Error(r.error)
  return r.def
}
const sameButBlocks = (a: GameDefinition, b: GameDefinition): void => expect({ ...a, builder: undefined }).toEqual({ ...b, builder: undefined })
const actionIds = (d: GameDefinition): string[] => d.actions.map(a => a.id)

describe('every mechanic: add, change a setting, remove', () => {
  it('Draw up to', () => {
    const before = table()
    const a = add(before, 'move', FILL)
    expect(actionIds(a.def)).toEqual(['drawUp'])
    expect(a.def.phases[0].actions).toEqual(['drawUp'])
    expect(a.def.actions[0].effect).toContain('move(take(reverse(deck), 5 - count(me.hand)), me.hand)')
    const c = change(a.def, a.id, { ...blocksOf(a.def)[0].set, n: 3 })
    expect(c.actions[0].label).toBe('Draw up to 3')
    sameButBlocks(remove(c, a.id), before)
    dump('drawup', a.def)
  })
  it('When everyone has played: the best card of the first one’s suit wins', () => {
    const before = trick()
    const a = add(before, 'mech.fill')
    expect(a.def.vars.map(v => v.id)).toEqual(['score', 'played'])
    expect(a.def.rules![0].do).toContain('var led = first(table).suit;')
    expect(a.def.rules![0].do).toContain('winner.score += 1;')
    expect(a.def.rules![0].do).toContain('current = winner;')
    expect(ownerOf(a.def, 'vars', 'played')?.id).toBe(a.id)
    const c = change(a.def, a.id, { ...blocksOf(a.def)[0].set, gets: 'take', to: 'hand', suit: '' })
    expect(c.rules![0].do).toContain('move(table, winner.hand);')
    expect(c.rules![0].do).not.toContain('led')
    sameButBlocks(remove(c, a.id), before)
    dump('fill', a.def); dump('fill-take', c)
  })
  it('Secret pick', () => {
    const before = table()
    const a = add(before, 'mech.reveal')
    expect(a.def.vars.map(v => v.id)).toEqual(['picked', 'revealed'])
    expect(a.def.vars[0].visibility).toBe('owner')
    expect(actionIds(a.def)).toEqual(['pick'])
    const c = change(a.def, a.id, { ...blocksOf(a.def)[0].set, to: 'discard' })
    expect(c.actions[0].effect).toContain('move(p.picked, discard)')
    sameButBlocks(remove(c, a.id), before)
    dump('reveal', a.def)
  })
  it('Take turns', () => {
    const base = add(table(), 'move', FILL)
    const before = base.def
    const a = add(before, 'mech.turns')
    expect(a.def.rules!.map(r => r.id)).toEqual(['nextTurn'])
    expect(a.def.rules![0].if).toContain('"drawUp"')
    expect(a.def.rules![0].do).toBe('current = next(me);')
    const c = change(a.def, a.id, { ...blocksOf(a.def)[1].set, dir: 'prev', skip: 'hand', pass: true })
    expect(c.rules![0].do).toContain('prev(me)')
    expect(c.rules![0].do).toContain('count(who.hand) == 0')
    expect(actionIds(c)).toEqual(['drawUp', 'pass'])
    sameButBlocks(remove(c, a.id), before)
    dump('turns', c); dump('turns-plain', a.def)
  })
  it('Take turns leaves actions that already pass the turn alone', () => {
    const t = add(add(table(), 'mech.reveal').def, 'mech.turns')
    expect(blocksOf(t.def)[1].set.actions).toEqual([])
    expect(blocksOf(t.def)[1].set.pass).toBe(true)
    // Its own Pass button is not offered as an action to pass after.
    expect(kindOf('mech.turns')?.controls(t.def, blocksOf(t.def)[1].set).some(q => q.id === 'actions')).toBe(false)
  })
  it('Highest total adds up a column of what each player keeps, shows it, and picks the winner by it', () => {
    const before = table()
    const a = add(before, 'win', { who: 'best', of: 'sum:won:', best: 'most', tie: '' })
    expect(a.def.vars[0]).toMatchObject({ id: 'total', scope: 'player', compute: 'count(player.won)', show: true })
    expect(a.def.result?.score).toBe('playerScore(player)')
    const c = change(a.def, a.id, { who: 'best', of: 'sum:hand:rank', best: 'most', tie: '' })
    expect(c.vars[0].compute).toBe('sum(player.hand, c => c.rank)')
    sameButBlocks(remove(c, a.id), before)
    dump('points', a.def)
  })
  it('a tie is shared, a draw, or goes to a second value, and the card says which', () => {
    const t = (tie: string): string => String(add(table(), 'win', { who: 'best', of: 'sum:won:', best: 'most', tie }).def.functions?.find(f => f.id === 'gameWinners')?.body)
    expect(t('')).not.toContain('count(')
    expect(t('draw')).toContain('count(filter(players')
    expect(t('draw')).toContain('? filter(players')
    const q = kindOf('win')?.controls(table(), { who: 'best', of: 'sum:won:', best: 'most', tie: '' }).find(x => x.id === 'tie')
    expect(q?.kind === 'choice' && q.options.map(o => o.label)).toEqual(['Share the win', 'Draw: nobody wins'])
  })
  it('Bid', () => {
    const before = table()
    const a = add(before, 'mech.bid')
    expect(a.def.vars[0].id).toBe('bid')
    expect(actionIds(a.def)).toEqual(['bid'])
    const c = change(a.def, a.id, { max: 20, secret: true })
    expect(c.actions[0].params?.[0]).toMatchObject({ max: '20' })
    expect(c.vars[0].visibility).toBe('owner')
    sameButBlocks(remove(c, a.id), before)
    dump('bid', a.def); dump('bid-secret', c)
  })
  it('blocks together: a small trick-taking game and a secret-pick game', () => {
    let g = add(trick(), 'mech.fill').def
    g = add(g, 'win', { who: 'best', of: 'score', best: 'most', tie: '' }).def
    g = add(g, 'end.empty', { place: 'hand' }).def
    expect(g.rules!.map(r => r.id)).toEqual(['everyoneHasPlayed', 'handEmpty'])
    dump('trickgame', g)
    let r = add(table(), 'mech.reveal', { from: 'hand', to: 'table' }).def
    r = add(r, 'win', { who: 'best', of: 'sum:won:', best: 'most', tie: '' }).def
    dump('revealgame', r)
  })
  it('a block that is edited by hand says so and Reset writes it again', () => {
    const a = add(table(), 'move', FILL)
    const hand = { ...a.def, actions: a.def.actions.map(x => ({ ...x, label: 'Mine' })) }
    expect(statusOf(hand, blocksOf(hand)[0])).toBe('edited')
    const r = resetBlock(hand, a.id)
    expect('error' in r).toBe(false)
  })
  it('add-ons have no values, places, boards or stages and still work', () => {
    const bare = { ...table() } as Partial<GameDefinition>
    delete bare.vars; delete bare.zones; delete bare.boards; delete bare.phases; delete bare.actions; delete bare.functions; delete bare.rules
    for (const k of ['move', 'mech.fill', 'mech.reveal', 'win']) {
      const start = kindOf(k)?.start(bare as GameDefinition)
      expect(start && 'reason' in start).toBe(true)
    }
    const r = addBlock(bare as GameDefinition, 'mech.bid')
    expect('error' in r).toBe(false)
  })
})

describe('text a mechanic writes into a script', () => {
  it('keeps a quote in a place name, escaped, in the reveal message', () => {
    const d = table()
    const zones = d.zones.map(z => (z.id === 'discard' ? { ...z, label: 'The "Pit"' } : z))
    const a = add({ ...d, zones }, 'mech.reveal', { from: 'hand', to: 'discard' })
    expect(String(a.def.actions[0].effect)).toContain('log("Everyone reveals their pick in The \\"Pit\\"."')
  })
})

describe('a round played out', () => {
  it('ends when every hand is empty, and the winner is asked for', () => {
    const d = add(trick(), 'end.empty', { place: 'hand', all: true }).def
    expect(d.rules![0].if).toBe('all(players, p => count(p.hand) == 0)')
    const r = applyEnd(trick(), { place: null, hands: 'hand', n: 17, end: true, win: { label: 'Most Score', set: { who: 'best', of: 'score', best: 'most', tie: '' } } })
    if ('error' in r) throw new Error(r.error)
    expect(r.message).toBe('Added: The game ends when every Hand is empty. Also: Winner: Most Score.')
  })
})
describe('following suit until the hands are empty', () => {
  it('is never called stuck', () => {
    const d = add(add(trick(), 'move', { piece: 'cards', from: 'hand', to: 'table', which: 'choose', match: ['suit'], at: 'first', ifCan: true }).def, 'end.empty', { place: 'hand', all: true }).def
    expect(ownProblems(d).filter(p => JSON.stringify(p).includes('stuck'))).toEqual([])
  })
})
