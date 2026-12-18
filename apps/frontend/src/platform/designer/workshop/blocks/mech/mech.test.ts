import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../../engine/types'
import { addBlock, blocksOf, changeSettings, ownerOf, removeBlock, resetBlock, statusOf } from '../blockModel'
import { kindOf } from '../registry'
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
const setupText = (d: GameDefinition): string => JSON.stringify(d.setup)

describe('every mechanic: add, change a setting, remove', () => {
  it('Deal', () => {
    const before = table()
    const a = add(before, 'mech.deal')
    expect(blocksOf(a.def)[0].set).toMatchObject({ from: 'deck', to: 'hand', n: 5 })
    expect(setupText(a.def)).toContain('reverse')
    expect(Array.isArray(a.def.setup) && a.def.setup.map(s => s.id)).toEqual([`bld:${a.id}:0`, `bld:${a.id}:1`])
    const c = change(a.def, a.id, { ...blocksOf(a.def)[0].set, n: 7, shuffle: false })
    expect(JSON.stringify(c.setup)).toContain('7')
    expect((c.setup as unknown[]).length).toBe(1)
    sameButBlocks(remove(c, a.id), before)
    dump('deal', a.def)
  })
  it('Draw up to', () => {
    const before = table()
    const a = add(before, 'mech.drawup')
    expect(actionIds(a.def)).toEqual(['drawUp'])
    expect(a.def.phases[0].actions).toEqual(['drawUp'])
    expect(a.def.actions[0].effect).toContain('move(take(reverse(deck), 5 - count(me.hand)), me.hand)')
    const c = change(a.def, a.id, { ...blocksOf(a.def)[0].set, n: 3 })
    expect(c.actions[0].label).toBe('Draw up to 3')
    sameButBlocks(remove(c, a.id), before)
    dump('drawup', a.def)
  })
  it('Tricks', () => {
    const before = table()
    const a = add(before, 'mech.tricks')
    expect(a.def.vars.map(v => v.id)).toEqual(['led', 'trickCard', 'tricks'])
    expect(a.def.functions!.map(f => f.id)).toEqual(['trickPower'])
    expect(actionIds(a.def)).toEqual(['playTrick'])
    expect(ownerOf(a.def, 'actions', 'playTrick')?.id).toBe(a.id)
    expect(ownerOf(a.def, 'vars', 'tricks')?.id).toBe(a.id)
    expect(ownerOf(before, 'actions', 'playTrick')).toBeUndefined()
    expect(a.def.functions![0].body).toContain('indexOf(["2"')
    expect(a.def.actions[0].effect).toContain('destroy(c)')
    const c = change(a.def, a.id, { ...blocksOf(a.def)[0].set, trump: 'spades', taken: 'discard' })
    expect(c.functions![0].body).toContain('100 +')
    expect(c.actions[0].effect).toContain('move(table, discard)')
    sameButBlocks(remove(c, a.id), before)
    dump('tricks', a.def); dump('tricks-trump', c)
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
    const base = add(table(), 'mech.drawup')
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
    const t = add(add(table(), 'mech.tricks').def, 'mech.turns')
    expect(blocksOf(t.def)[1].set.actions).toEqual([])
    expect(blocksOf(t.def)[1].set.pass).toBe(true)
    // Its own Pass button is not offered as an action to pass after.
    expect(kindOf('mech.turns')?.controls(t.def, blocksOf(t.def)[1].set).some(q => q.id === 'actions')).toBe(false)
  })
  it('Points per piece', () => {
    const before = table()
    const a = add(before, 'mech.points', { place: 'won', prop: '' })
    expect(a.def.vars[0]).toMatchObject({ id: 'points', scope: 'player', compute: 'count(player.won)' })
    expect(a.def.result?.score).toBe('player.points')
    const c = change(a.def, a.id, { place: 'hand', prop: '' })
    expect(c.vars[0].compute).toBe('count(player.hand)')
    sameButBlocks(remove(c, a.id), before)
    dump('points', a.def)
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
    let g = add(table(), 'mech.deal', { from: 'deck', to: 'hand', n: 5, shuffle: true }).def
    g = add(g, 'mech.tricks').def
    g = add(g, 'win.most', { value: 'tricks', tie: '' }).def
    g = add(g, 'end.hand', { place: 'hand' }).def
    expect(g.rules!.map(r => r.id)).toEqual(['handEmpty'])
    dump('trickgame', g)
    const tr = add(add(table(), 'mech.deal', { from: 'deck', to: 'hand', n: 5, shuffle: true }).def, 'mech.tricks')
    dump('trickgame-trump', change(tr.def, tr.id.replace('b1', 'b2'), { ...blocksOf(tr.def)[1].set, trump: 'spades', taken: 'discard' }))
    let r = add(table(), 'mech.deal', { from: 'deck', to: 'hand', n: 3, shuffle: true }).def
    r = add(r, 'mech.reveal', { from: 'hand', to: 'table' }).def
    r = add(r, 'mech.points', { place: 'won', prop: '' }).def
    dump('revealgame', r)
  })
  it('a block that is edited by hand says so and Reset writes it again', () => {
    const a = add(table(), 'mech.drawup')
    const hand = { ...a.def, actions: a.def.actions.map(x => ({ ...x, label: 'Mine' })) }
    expect(statusOf(hand, blocksOf(hand)[0])).toBe('edited')
    const r = resetBlock(hand, a.id)
    expect('error' in r).toBe(false)
  })
  it('add-ons have no values, places, boards or stages and still work', () => {
    const bare = { ...table() } as Partial<GameDefinition>
    delete bare.vars; delete bare.zones; delete bare.boards; delete bare.phases; delete bare.actions; delete bare.functions; delete bare.rules
    for (const k of ['mech.deal', 'mech.drawup', 'mech.tricks', 'mech.reveal', 'mech.points']) {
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
