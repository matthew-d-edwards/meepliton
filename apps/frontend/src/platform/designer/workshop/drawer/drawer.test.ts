import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import { hiddenRuleOf, limitOf, setLimit, setPieceHidden, setSeen, setShuffle, shuffleAtStart } from './placeModel'
import { whenChanges, whenTiles } from './whenModel'

const ex = loadExamples()
const crazy = (): GameDefinition => JSON.parse(JSON.stringify(ex.get('crazy-eights') ?? [...ex.values()][0])) as GameDefinition
const same = (a: GameDefinition, b: GameDefinition): void => { expect(JSON.stringify(a)).toBe(JSON.stringify(b)) }

describe('a switch in the drawer makes exactly what the old menu item made', () => {
  const d = crazy()
  const place = d.zones.find(z => z.scope === 'shared')?.id ?? d.zones[0].id
  it('limit on is the old command; off puts the game back', () => {
    const on = setLimit(d, place, 5)
    same(on, C.limitPlace(d, place).def)
    expect(limitOf(on, place)?.max).toBe(5)
    same(setLimit(on, place, null), d)
    expect(limitOf(setLimit(on, place, 7), place)?.max).toBe(7)
  })
  it('shuffle on is the old command; off puts the game back', () => {
    const base = setShuffle(d, place, false)
    const on = setShuffle(base, place, true)
    same(on, C.shuffleAtStart(base, place).def)
    expect(shuffleAtStart(on, place)).toBe(true)
    same(setShuffle(on, place, false), setShuffle(base, place, false))
  })
  it('hidden from others is the old command; off puts the game back', () => {
    const piece = d.components[0].id
    const on = setPieceHidden(d, piece, true)
    same(on, C.hidePiece(d, piece).def)
    expect(hiddenRuleOf(on, piece)).not.toBeNull()
    same(setPieceHidden(on, piece, false), d)
  })
  it('show only the top piece sets the top and a pile, as the old item did', () => {
    same(setSeen(d, place, 'top'), C.setPlace(d, place, { visibility: 'top', layout: 'pile' }, '')?.def as GameDefinition)
    same(setSeen(d, place, 'hidden'), C.setPlace(d, place, { visibility: 'hidden' }, '')?.def as GameDefinition)
  })
})

describe('the When tiles', () => {
  const d = crazy()
  it('a place makes the rules the old items made', () => {
    const id = d.zones[0].id
    const tiles = whenTiles({ kind: 'place', id })
    expect(tiles.map(t => t.id)).toEqual(['arrives', 'leaves'])
    same(tiles[0].run(d)?.def as GameDefinition, C.whenPlaceChanges(d, id, 'arrives').def)
    same(tiles[1].run(d)?.def as GameDefinition, C.whenPlaceChanges(d, id, 'leaves').def)
  })
  it('a piece makes the rules the old items made', () => {
    const id = d.components[0].id
    const tiles = whenTiles({ kind: 'piece', id }, 'play')
    same(tiles[0].run(d)?.def as GameDefinition, C.whenPlayed(d, id, 'play').def)
    same(tiles[1].run(d)?.def as GameDefinition, C.whenPlayed(d, id, 'play', true).def)
    same(tiles[2].run(d)?.def as GameDefinition, C.whenPieceMoves(d, id, 'arrives').def)
    same(tiles[3].run(d)?.def as GameDefinition, C.whenPieceMoves(d, id, 'leaves').def)
  })
  it('Changes with no changeable value first gives it one, then makes the rule', () => {
    const id = d.zones[0].id
    const r = whenChanges(d, { kind: 'place', id })
    expect(r).not.toBeNull()
    expect(Object.keys(r?.def.zones.find(z => z.id === id)?.state ?? {}).length).toBe(1)
    expect((r?.def.rules ?? []).length).toBe((d.rules ?? []).length + 1)
  })
})

describe('whose a board is and who sees it', () => {
  const withBoard = (): GameDefinition => ({ ...crazy(), boards: [{ id: 'mat', generate: { kind: 'grid', rows: 2, cols: 2 } }] })
  it('writes the two settings like a zone and leaves the defaults unwritten', () => {
    const d = withBoard()
    const mine = C.setBoardWho(d, 'mat', 'player', 'owner')?.def.boards?.[0]
    expect(mine).toMatchObject({ id: 'mat', scope: 'player', visibility: 'owner' })
    const back = C.setBoardWho(C.setBoardWho(d, 'mat', 'player', 'owner')?.def ?? d, 'mat', 'shared', 'public')?.def
    expect(back?.boards?.[0]).toEqual(d.boards?.[0])
    expect(C.setBoardWho(d, 'nope', 'player', 'owner')).toBeNull()
  })
})
