// Looks: every ready-made theme and every pinned game's theme reads at 4.5:1, and a kind's look is written as the engine's own keys.
import { describe, expect, it } from 'vitest'
import { DRESS } from './dressed'
import { addAsset, FIXED, PRESETS, removeAsset, renameAsset, ROW, setLook, setPictures, setPlaceLook, setSpaceShown, showsOf, spacesLookOf, usual } from './model/looks'
import { addKind, addProperty, blank, drawBoard, placeSpace, setRows, updateProperty, type Def } from './model/objects'
import { laidOut, shapeAspect, spaceName } from './model/boards'
import linesBuilt from './__built__/lines.json'
import ringBuilt from './__built__/ring.json'
import type { ThemeDef } from '../../../engine/types'

const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }
/** The ink the table picks for a face or an accent: black or white, whichever reads better. */
const ink = (on: string): string => (contrast('#000000', on) >= contrast('#ffffff', on) ? '#000000' : '#ffffff')

function reads(name: string, t: ThemeDef): void {
  expect(contrast(t.text!, t.background!), `${name}: text on the table`).toBeGreaterThanOrEqual(4.5)
  expect(contrast(t.text!, t.surface!), `${name}: text on a panel`).toBeGreaterThanOrEqual(4.5)
  expect(contrast(t.accent!, t.surface!), `${name}: accent on a panel`).toBeGreaterThanOrEqual(3)
  expect(contrast(ink(t.accent!), t.accent!), `${name}: words on the accent`).toBeGreaterThanOrEqual(4.5)
  expect(contrast(t.cardText ?? ink(t.cardFace!), t.cardFace!), `${name}: ink on a piece`).toBeGreaterThanOrEqual(4.5)
  expect(contrast(ink(t.cardBack!), t.cardBack!), `${name}: a count on a back`).toBeGreaterThanOrEqual(4.5)
}

describe('themes', () => {
  it.each(PRESETS.map(p => [p.name, p.theme] as const))('the ready-made theme %s reads', (name, t) => reads(name, t))
  it.each(Object.entries(DRESS).map(([name, d]) => [name, d.theme] as const))('the theme of %s reads', (name, t) => reads(name, t))
})

function game(): { def: Def; kind: string } {
  let def = blank('Looks')
  def = addKind(def, { name: 'Card' })
  const kind = def.components[0]!.id
  def = addProperty(def, { kind, name: 'Name', type: 'text' })
  def = addProperty(def, { kind, name: 'Cost', type: 'number' })
  def = addProperty(def, { kind, name: 'Suit', type: 'list', values: ['Red', 'Blue'] })
  def = setRows(def, { kind, rows: [{ name: 'Ace', cost: 1, suit: 'Red' }, { name: 'Two', cost: 2, suit: 'Blue' }] })
  return { def, kind }
}

describe('a kind\'s look', () => {
  it('shows its properties until its designer chooses: the name on top, a number as a badge, the rest as words', () => {
    const { def, kind } = game()
    expect(usual(def, kind).map(s => `${s.at} ${s.as} ${s.of}`)).toEqual(['top text name', 'bottom-left badge cost', 'bottom-left text =', 'center text suit'])
    expect(def.view?.card?.shows?.length).toBe(4)
  })

  it('writes a picture for each value as one lookup, and only for pictures the game has', () => {
    let { def, kind } = game()
    def = addAsset(def, { name: 'Red.png', id: 'a' }).def
    def = setLook(def, { kind, shape: 'tile', shows: [{ at: 'center', as: 'image', of: 'suit' }, { at: 'face', as: 'color', of: 'suit' }] })
    const shows = def.view!.card!.shows!
    expect(JSON.stringify(shows[0])).toContain('"red"')
    expect(JSON.stringify(shows[0])).not.toContain('"blue"')
    expect(JSON.stringify(shows[1])).toContain('#c23b33')
    expect(JSON.stringify(def.view!.card!.shape)).toContain('square')
    expect(showsOf(def, kind)).toHaveLength(2)
  })

  it('gives each row its own picture by its number', () => {
    let { def, kind } = game()
    def = addAsset(def, { name: 'card-2', id: 'b' }).def
    def = setLook(def, { kind, shows: [{ at: 'face', as: 'image', of: ROW }] })
    expect(JSON.stringify(def.view!.card!.shows)).toContain('"card-2"')
  })

  it('goes back to the usual when its look is cleared', () => {
    let { def, kind } = game()
    def = setLook(def, { kind, shows: [{ at: 'center', as: 'text', of: FIXED, text: 'Hello' }] })
    expect(def.view!.card!.shows).toHaveLength(1)
    def = setLook(def, { kind, shows: null })
    expect(def.view!.card!.shows).toHaveLength(4)
  })
})

describe('the game\'s pictures', () => {
  it('names a second picture apart, and a new name is followed to the table\'s widgets and the icons too', () => {
    let { def, kind } = game()
    def = addAsset(def, { name: 'Back', id: 'a' }).def
    const second = addAsset(def, { name: 'back', id: 'b' })
    expect(second.name).toBe('back-2')
    def = setPictures(second.def, { cardBackImage: 'back', cover: 'back-2' })
    def = setLook(def, { kind, back: 'back' })
    def = { ...def, style: { ...def.style, icons: { wood: 'back' } }, table: { widgets: [{ id: 'mat', type: 'picture', image: 'back', wide: { x: 1, y: 1, w: 2, h: 2 } }] } } as Def
    def = renameAsset(def, { name: 'back', to: 'Blue back' })
    expect(def.style!.cardBackImage).toBe('blue-back')
    expect(def.style!.icons).toEqual({ wood: 'blue-back' })
    expect(def.table!.widgets![0]).toMatchObject({ image: 'blue-back' })
    expect(JSON.stringify(def.view!.card!.back)).toContain('blue-back')
    expect(removeAsset(def, { name: 'back-2' }).assets!.map(a => a.name)).toEqual(['blue-back'])
  })
})

describe('a board\'s look', () => {
  const lines = (): Def => structuredClone(linesBuilt) as unknown as Def
  const map = (def: Def) => def.boards!.find(b => b.id === 'map')!

  it('puts a space where it is dragged and calls it what it is named; a space added later leaves both alone', () => {
    let def = placeSpace(lines(), { id: 'map', space: 's3', x: 71.26, y: 140, name: ' Quay ' })
    expect(map(def).spaces!.find(s => s.id === 's3')).toMatchObject({ label: 'Quay', x: 71.3, y: 100 })
    expect(spaceName(map(def), 's3')).toBe('Quay')
    const ids = map(def).spaces!.map(s => s.id)
    def = drawBoard(def, { id: 'map', spaces: [...ids, 's9'], links: map(def).links ?? [] }).def
    expect(map(def).spaces!.find(s => s.id === 's3')).toMatchObject({ label: 'Quay', x: 71.3, y: 100 })
    expect(map(def).spaces!.find(s => s.id === 's9')!.label).toBe('9')
    expect(placeSpace(def, { id: 'map', space: 's3', name: '' }).boards![0]!.spaces!.find(s => s.id === 's3')!.label).toBe('3')
  })

  it('a property shown as a picture or as nothing is still said, and no longer written', () => {
    const shown = setSpaceShown(lines(), { board: 'map', prop: 'prize', as: 'picture' })
    expect(JSON.stringify(map(shown).view!.space!.label)).toContain('prize')
    expect(JSON.stringify(map(shown).view!.space!.name)).not.toContain('prize')
    expect(JSON.stringify(map(shown).view!.space!.image)).toContain('map-1')
    const none = setSpaceShown(shown, { board: 'map', prop: 'prize', as: 'none' })
    expect(map(none).view!.space!.image).toBeUndefined()
    expect(JSON.stringify(map(none).view!.space!.name)).not.toContain('prize')
    const words = setSpaceShown(none, { board: 'map', prop: 'prize', as: 'words' })
    expect(map(words).view!.space!.name).toBeUndefined()
    expect(spacesLookOf(words, 'map')).toEqual({})
  })

  it('lays a loop out as the engine does: clockwise from the bottom, in a picture 1.6 wide to 1 high', () => {
    const ring = structuredClone(ringBuilt) as unknown as Def
    const spots = laidOut(ring.boards![0]!)
    expect(spots).toHaveLength(10)
    expect(spots[0]).toMatchObject({ id: '0', x: 50, w: 13.75, h: 22 })
    expect(spots[0]!.y).toBeCloseTo(88)
    expect(spots[2]!.x).toBeLessThan(50)
    expect(shapeAspect(ring.boards![0]!)).toBe(1.6)
  })

  it('a place has a tray and a name only as its style says, and a number is drawn as it is told', () => {
    let def = setPlaceLook(lines(), { id: 'anywhere', frame: true, title: false })
    expect(def.style!.zones!['anywhere']).toEqual({ frame: true, title: false })
    def = setPlaceLook(def, { id: 'anywhere', frame: null, title: null })
    expect(def.style!.zones).toBeUndefined()
    def = updateProperty(def, { id: 'coins', as: 'die', icon: 'coin' })
    expect(def.vars.find(v => v.id === 'coins')).toMatchObject({ display: 'die', icon: 'coin' })
    def = updateProperty(def, { id: 'coins', as: null, icon: null })
    expect(def.vars.find(v => v.id === 'coins')).not.toHaveProperty('display')
  })
})
