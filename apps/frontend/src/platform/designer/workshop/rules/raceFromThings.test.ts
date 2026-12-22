import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { addItem } from '../palette/items'
import { setPerPlayer } from '../sheet/pieceFlags'
import { canDoOf, eventsOf, endMenu } from '../sentence/objectMenu'
import { dieSets } from '../sentence/dice'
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
  it('without a die the piece offers one space, and "by the roll" greyed, which adds the die', () => {
    const list = canDoOf(track(), piece)
    expect(list.find(e => /one space along/.test(e.label))).toBeTruthy()
    const need = list.find(e => e.adds === 'dice')
    expect(need?.label).toMatch(/forward by the roll along Track .* needs a die/)
  })
  it('with a die the move rolls first and passes the turn after, from the piece and from the die', () => {
    const d = add(track(), 'dice')
    expect(dieSets(d)).toHaveLength(1)
    for (const from of [piece, { kind: 'die' as const, id: dieSets(d)[0].id }]) {
      const e = canDoOf(d, from).find(x => /forward by the roll/.test(x.label))!
      expect(e.adds).toBeUndefined()
      const made = C.addMoveWith(d, e.step!, 'play')!
      const eff = made.def.actions[0].effect as { op: string }[]
      expect(eff).toHaveLength(3)
      expect(eff.at(-1)).toMatchObject({ op: 'assign' })
    }
    expect(addMoveNodes(d).find(n => n.label === 'Piece')?.children?.some(c => /forward by the roll/.test(c.label))).toBe(true)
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
