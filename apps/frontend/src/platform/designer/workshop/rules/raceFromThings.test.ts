import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { addItem } from '../palette/items'
import { setPerPlayer } from '../sheet/pieceFlags'
import { canDoOf, eventsOf, endMenu } from '../sentence/objectMenu'
import { addMoveNodes } from './addMove'
import { startOn, startOns } from '../boardEdit/placing'

const blank = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
const add = (d: GameDefinition, id: string): GameDefinition => { const r = addItem(d, id); if (!r.ok) throw new Error(r.message); return r.def }
const track = (): GameDefinition => {
  const d = add(add(blank, 'track'), 'piece')
  const per = setPerPlayer(d, d.components.find(c => c.id === 'piece')!.id, true)
  const r = startOn(per, startOns(per, 'piece')[0])
  if ('error' in r) throw new Error(r.error)
  return r.def
}
const piece = { kind: 'piece' as const, id: 'piece' }

describe('a race started from the thing it is about', () => {
  it('a piece on a track offers no Draw or Play: nothing is drawn or played in a race', () => {
    expect(canDoOf(track(), piece).map(e => e.label)).not.toContain('Draw')
    expect(canDoOf(track(), piece).map(e => e.label)).not.toContain('Play')
  })
  it('the piece and the track offer the same one move, asked, with or without a die', () => {
    for (const d of [track(), add(track(), 'dice')]) {
      const board = { kind: 'board' as const, id: d.boards![0].id }
      for (const from of [piece, board]) {
        const moves = canDoOf(d, from).filter(e => /along/.test(e.label))
        expect(moves.map(e => e.label)).toEqual(['Move a piece along Track'])
        expect(moves[0].offer).toMatchObject({ piece: 'piece', to: board.id })
      }
      expect(addMoveNodes(d).some(n => n.label === 'Move a piece along Track')).toBe(true)
    }
  })
  it('the piece\u2019s When offers the same end as Game end: reaching the last space', () => {
    const d = track()
    expect(eventsOf(d, piece).map(e => e.phrase)).toContain('A piece reaches the last space of Track')
    const ends = endMenu(d).entries.flatMap(o => (o.children ?? []).map(c => c.label))
    expect(ends).toContain('A piece reaches the last space of Track')
  })
})

describe('what ends a game, from the thing that ends it', () => {
  it('a value has no "Reaches a number" event of its own: its end rule is the one Game end lists', () => {
    const d = add(blank, 'value')
    const v = { kind: 'value' as const, id: d.vars[0].id }
    expect(eventsOf(d, v).map(e => e.label)).not.toContain('Reaches a number')
  })
})

describe('a start space with no label', () => {
  it('reads as the board does: track "space 1", grid "row 3, column 1"', async () => {
    const { spaceWord } = await import('../drawer/StartList')
    expect(spaceWord('0')).toBe('space 1')
    expect(spaceWord('2,0')).toBe('row 3, column 1')
  })
})

describe('menus keep their order as the game grows', () => {
  it('what Game end offered before is still offered, in the same order, after a die and a value are added', () => {
    const ids = (d: GameDefinition): string[] => endMenu(d).entries.flatMap(e => (e.children ?? []).map(c => c.id.split(':').slice(0, 2).join(':') + ':' + c.id.split(':').pop()))
    const before = ids(track())
    const after = ids(add(add(track(), 'dice'), 'value'))
    expect(before.length).toBeGreaterThan(1)
    expect(after.filter(x => before.includes(x))).toEqual(before)
  })
})
