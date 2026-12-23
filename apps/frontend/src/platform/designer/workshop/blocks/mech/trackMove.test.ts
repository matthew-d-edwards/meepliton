import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../../engine/types'
import { addItem } from '../../palette/items'
import { startOn, startOns } from '../../boardEdit/placing'
import { thenStep } from '../../rules/addMove'
import { setPerPlayer } from '../../sheet/pieceFlags'
import { offered } from '../../try/freeMove'

const blank = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
const add = (d: GameDefinition, id: string): GameDefinition => { const r = addItem(d, id); if (!r.ok) throw new Error(r.message); return r.def }
const track = (): GameDefinition => {
  const d = setPerPlayer(add(add(blank, 'track'), 'piece'), 'piece', true)
  return { ...d, components: d.components.map(c => ({ ...c, count: 2 })) }
}

describe('a piece moved along a track', () => {
  it('is asked like a card being played: a roll, then the piece they click; the die is added', () => {
    const o = { from: 'piece', to: 'track', piece: 'piece' }
    const made = offered(o, { endsTurn: true, name: '', finish: '', seen: 'public', limit: null })(track())
    if ('error' in made) throw new Error(made.error)
    expect(made.also).toContain('Die: one six-sided die')
    const def = made.def
    expect(def.actions.map(a => a.id)).toEqual(['roll', 'pieceMove'])
    expect(def.actions[1].params?.map(p => p.name)).toEqual(['piece'])
  })
  it('takes the place of a plain roll button, and sends a piece back to the space all of them start on', () => {
    const die = add(track(), 'dice')
    const started = startOn(die, startOns(die, 'piece')[0])
    if ('error' in started) throw new Error(started.error)
    const roll = { id: 'action', label: 'Roll Die', params: [], require: [], effect: 'last(dice).face = random(1, 6);' }
    const before = { ...started.def, actions: [roll], phases: [{ ...started.def.phases[0], actions: ['action'] }] } as GameDefinition
    const made = offered({ from: 'piece', to: 'track', piece: 'piece' }, { endsTurn: true, name: '', finish: '', seen: 'public', limit: null, track: { land: 'send' } })(before)
    if ('error' in made) throw new Error(made.error)
    expect(made.def.phases[0].actions).toEqual(['roll', 'pieceMove'])
    expect(made.def.actions[1].effect).toContain('move(x, space(track, "0"));')
    expect(made.also.join(' ')).toContain('returns to space 1')
  })
  it('a next step of the turn is a second stage, with a rule each way', () => {
    const made = thenStep(track(), 'play')!
    expect(made.def.phases.map(p => p.label)).toEqual(['Play', 'Then'])
    expect(made.def.rules).toHaveLength(2)
  })
})
