import { actionsOf, type ObjectRow } from '../sentence/objectMenu'
import { baseEnv } from '../sentence/env'
import { DEFAULT_ANSWER, offered } from '../blocks/moveAsk'
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { addItem } from '../palette/items'
import { setPerPlayer } from '../sheet/pieceFlags'
import { envForAction } from '../sentence/env'
import { stepStarters } from '../sentence/objectMenu'
import { addMoveNodes } from './addMove'
import { findRows } from '../pickerModel'

const blank = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
const add = (d: GameDefinition, id: string): GameDefinition => { const r = addItem(d, id); if (!r.ok) throw new Error(r.message); return r.def }
const race = (): GameDefinition => {
  let d = add(add(add(blank, 'track'), 'piece'), 'dice')
  d = setPerPlayer(d, d.components.find(c => c.id === 'piece')!.id, true)
  return d
}

describe('a card game lists each move once', () => {
  const cards = (): GameDefinition => ['deck', 'pile', 'hand'].reduce(add, blank)
  it('the top has Play and Draw once, and under a thing only what starts from or acts on it', () => {
    const nodes = addMoveNodes(cards())
    const flat = nodes.filter(n => !n.children).map(n => n.label)
    expect(flat).toContain('Play a card from Hand')
    expect(flat).toContain('Draw from Draw pile')
    const under = (l: string): string[] => nodes.find(n => n.label === l)?.children?.map(c => c.label) ?? []
    expect(under('Draw pile')).toEqual(['Draw from Draw pile', 'Shuffle', 'Move a card from Draw pile to\u2026'])
    expect(under('Hand')).toEqual(['Play a card from Hand', 'Draw from Draw pile', 'Move a card from Draw pile to\u2026'])
    expect(nodes.some(n => n.label === 'Cards')).toBe(false)
  })
  it('Find lists a move once however many things reach it', () => {
    const rows = findRows(addMoveNodes(cards()), 'draw').map(r => r.node?.same).filter(Boolean)
    expect(new Set(rows).size).toBe(rows.length)
  })
})

describe('Add move starts from the Picker', () => {
  it('lists each thing that has something players can do, and never a blank move', () => {
    const nodes = addMoveNodes(race())
    expect(nodes.some(n => n.id === 'blank' || /else|blank/i.test(n.label))).toBe(false)
    const labels = nodes.map(n => n.label)
    expect(labels).toContain('Die')
    const die = nodes.find(n => n.label === 'Die')!
    expect(die.children?.some(c => /^Roll/.test(c.label))).toBe(true)
    const track = nodes.find(n => n.label === 'Track')!
    expect(track.children?.some(c => /^Move a piece along/.test(c.label))).toBe(true)
  })
  it('an empty game offers the verbs greyed with what they need, and never a blank move', () => {
    const nodes = addMoveNodes(blank)
    expect(nodes.filter(n => n.id !== 'button').every(n => n.ghost)).toBe(true)
    expect(nodes.filter(n => n.ghost).map(n => n.label)).toContain('Roll \u2014 needs a die')
  })
  it('after a roll the track is offered first in the move, so "then move forward by the roll" is the obvious next step', () => {
    let d = race()
    const roll = actionsOf(baseEnv(d), { kind: 'die', id: 'die' } as ObjectRow)[0]
    const moved = C.addMoveWith(d, roll, 'play')!
    d = moved.def
    const a = d.actions[0]
    const top = stepStarters(envForAction(d, a))
    const here = top.filter(s => s.here).map(s => s.label)
    expect(here).toContain('Track')
  })
})

describe('a move that puts a piece on a space', () => {
  it('offers "Space is empty" first in its Only if list, and says nothing about an empty condition', async () => {
    const { conditionStarters } = await import('../sentence/objectMenu')
    const { envForAction } = await import('../sentence/env')
    const { loadExamples } = await import('../../../../../scripts/exampleGames')
    const g = JSON.parse(JSON.stringify(loadExamples().get('four-in-a-row'))) as GameDefinition
    const withSpace = { ...g, actions: [{ id: 'put', label: 'Put', params: [{ name: 'sq', kind: 'space', from: 'spaces(board)' }], effect: [] }] } as unknown as GameDefinition
    const first = conditionStarters(envForAction(withSpace, withSpace.actions[0]))[0]
    expect(first.id.startsWith('spaceEmpty-')).toBe(true)
  })
})

describe('a move that is only a button', () => {
  it('is offered at the top, and found by what it is called in play', () => {
    const nodes = addMoveNodes(blank)
    expect(nodes[0].label).toBe('A button')
    for (const q of ['pass', 'stand', 'bank', 'skip', 'fold']) expect(findRows(nodes, q).some(r => r.node?.id === 'button')).toBe(true)
  })
  it('passes the turn with no choices, or finishes a player and keeps the rule that skips them', () => {
    const made = (set: Record<string, string>) => { const r = offered({ from: '', button: true }, { ...DEFAULT_ANSWER, set })(blank); if ('error' in r) throw new Error(r.error); return r.def }
    const d = made({})
    expect(d.actions[0].params).toEqual([])
    expect(JSON.stringify(d.actions[0].effect)).toContain('current = next(me);')
    expect(d.phases[0].actions).toEqual([d.actions[0].id])
    const done = made({ turn: 'done' })
    expect(done.vars.some(v => v.id === 'done' && v.scope === 'player')).toBe(true)
    expect((done.rules ?? []).some(x => x.on === 'changed' && x.of === 'player.done')).toBe(true)
  })
})
