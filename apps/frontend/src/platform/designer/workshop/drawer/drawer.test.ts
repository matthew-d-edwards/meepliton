import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import * as C from '../commands'
import * as G from '../grid/gridModel'
import { addItem } from '../palette/items'
import { hiddenRuleOf, limitOf, setLimit, setPieceHidden, setSeen, setShuffle, shuffleAtStart, tableAfterWho } from './placeModel'
import { whenChanges, whenTiles } from './whenModel'
import { addEventRule } from '../rules/addWhen'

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
    const tiles = whenTiles(d, { kind: 'place', id })
    expect(tiles.map(t => t.id)).toEqual(['arrives', 'leaves', 'empty'])
    same(tiles[0].run(d)?.def as GameDefinition, addEventRule(d, { id: 'arrives', place: id }).def)
    same(tiles[1].run(d)?.def as GameDefinition, addEventRule(d, { id: 'leaves', place: id }).def)
  })
  it('a piece makes the rules the old items made', () => {
    const id = d.components[0].id
    const tiles = whenTiles(d, { kind: 'piece', id }, 'play')
    expect(tiles.map(t => t.id)).toEqual(['played', 'onlyIf', 'moves'])
    same(tiles[0].run(d)?.def as GameDefinition, C.whenPlayed(d, id, 'play').def)
    same(tiles[1].run(d)?.def as GameDefinition, C.whenPlayed(d, id, 'play', true).def)
    same(tiles[2].run(d)?.def as GameDefinition, addEventRule(d, { id: 'moves', piece: id }).def)
  })
  it('Changes with no changeable value first gives it one, then makes the rule', () => {
    const id = d.zones[0].id
    const r = whenChanges(d, { kind: 'place', id })
    expect(r).not.toBeNull()
    expect((r?.def.zones.find(z => z.id === id)?.vars ?? []).length).toBe(1)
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

describe('a place each player has shows in their own panel, not in a box of its own', () => {
  const boxes = (d: GameDefinition, id: string): number => (d.table?.widgets ?? []).filter(w => w.type === 'zone' && w.of === id).length
  const table = (): GameDefinition => { const m = G.materialise(crazy()); return m.ok ? m.def : crazy() }
  it('handing a shared place to each player takes its box off the table, and handing it back puts one on', () => {
    const d = table()
    const id = d.zones.find(z => z.scope === 'shared' && boxes(d, z.id) > 0)?.id as string
    expect(id).toBeTruthy()
    const mine = tableAfterWho(d, id, 'player')
    expect(boxes(mine, id)).toBe(0)
    expect(boxes(tableAfterWho(mine, id, 'shared'), id)).toBe(1)
    expect(tableAfterWho(d, id, 'shared')).toBe(d)
  })
  it('adding a place each player has from the palette puts no box for it on the table', () => {
    const d = table()
    const r = addItem({ ...d, table: d.table }, 'hand')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const added = r.def.zones.filter(z => !d.zones.some(o => o.id === z.id) && z.scope === 'player')
    for (const z of added) expect(boxes(r.def, z.id)).toBe(0)
  })
  it('the You box grows to hold a place each player has, and is left alone when it already fits', () => {
    const d = table()
    const me = (x: GameDefinition) => (x.table?.widgets ?? []).find(w => w.type === 'me')?.wide as { h: number }
    const small = G.resize(d, 'me', 'wide', { ...(me(d) as object), h: 2 } as never)
    expect(small.ok).toBe(true)
    if (!small.ok) return
    const big = G.growPanels(small.def)
    expect(me(big).h).toBeGreaterThan(2)
    expect(G.growPanels(big)).toEqual(big)
  })
})
