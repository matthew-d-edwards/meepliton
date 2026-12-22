import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { addItem } from '../palette/items'
import { setPerPlayer } from '../sheet/pieceFlags'
import { envForAction } from '../sentence/env'
import { stepStarters } from '../sentence/objectMenu'
import { addMoveNodes, buttonEntry, buttonMove } from './addMove'
import { findRows, fromEntries } from '../pickerModel'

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
    const die = addMoveNodes(d).find(n => n.label === 'Die')!.children![0].value!
    const moved = C.addMoveWith(d, die.step!, 'play')!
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
  it('is offered at the top with its two ways, and found by what it is called in play', () => {
    const nodes = addMoveNodes(blank)
    expect(nodes[0].label).toBe('A button')
    expect(nodes[0].children?.map(c => c.label)).toEqual(['Ends your turn', 'You are finished for this round'])
    for (const q of ['pass', 'stand', 'end turn', 'skip', 'fold']) expect(findRows(nodes, q).some(r => r.node?.id.startsWith('button-'))).toBe(true)
  })
  it('makes a move with no choices and one step that hands the turn on', () => {
    const e = addMoveNodes(blank)[0].children?.[0].value
    const r = C.addMoveWith(blank, e!.step!, undefined)!
    const a = r.def.actions[0]
    expect(a.params ?? []).toEqual([])
    expect(a.effect).toHaveLength(1)
    expect(r.def.phases[0].actions).toEqual([a.id])
  })
  it('the same button is in a thing\'s Players can list, with the same words', () => {
    const e = buttonEntry()
    expect(e.children?.map(c => c.id)).toEqual(['button-turn', 'button-done'])
    expect(findRows(fromEntries([e]), 'stand').map(r => r.node?.id)).toEqual(['button-turn', 'button-done'])
    expect(buttonMove('button-done')?.step?.ensure).toBeDefined()
  })
  it('"done for this round" makes the player value and the rule that skips a done player', () => {
    const step = buttonMove('button-done')!.step!
    const r = C.addMoveWith(step.ensure!(blank), step, undefined)!
    expect(r.def.vars.some(v => v.id === 'done' && v.scope === 'player')).toBe(true)
    expect((r.def.rules ?? []).some(x => x.on === 'changed' && x.of === 'player.done')).toBe(true)
    expect(JSON.stringify(r.def.actions[0].effect)).toContain('done')
  })
})
