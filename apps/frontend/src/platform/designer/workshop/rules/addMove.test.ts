import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { addItem } from '../palette/items'
import { setPerPlayer } from '../sheet/pieceFlags'
import { envForAction } from '../sentence/env'
import { stepStarters } from '../sentence/objectMenu'
import { addMoveNodes } from './addMove'

const blank = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
const add = (d: GameDefinition, id: string): GameDefinition => { const r = addItem(d, id); if (!r.ok) throw new Error(r.message); return r.def }
const race = (): GameDefinition => {
  let d = add(add(add(blank, 'track'), 'piece'), 'dice')
  d = setPerPlayer(d, d.components.find(c => c.id === 'piece')!.id, true)
  return d
}

describe('Add move starts from the Picker', () => {
  it('lists each thing that has something players can do, and never a blank move', () => {
    const nodes = addMoveNodes(race())
    expect(nodes.some(n => n.id === 'blank' || /else|blank/i.test(n.label))).toBe(false)
    const labels = nodes.map(n => n.label)
    expect(labels).toContain('Die')
    const die = nodes.find(n => n.label === 'Die')!
    expect(die.children?.some(c => /^Roll/.test(c.label))).toBe(true)
    const track = nodes.find(n => n.label === 'Track')!
    expect(track.children?.some(c => /^Move your piece/.test(c.label))).toBe(true)
  })
  it('an empty game offers the verbs greyed with what they need, and never a blank move', () => {
    const nodes = addMoveNodes(blank)
    expect(nodes.every(n => n.ghost)).toBe(true)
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
