// Looks: every ready-made theme and every pinned game's theme reads at 4.5:1, and a kind's look is written as the engine's own keys.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { DRESS } from '../testkit/dressed'
import { hardToRead, stageTheme } from '../../../games/custom/theme'
import { addAsset, coloursFor, FIXED, PRESETS, removeAsset, renameAsset, ROW, rowPictures, setLook, setPictures, setPlaceLook, setSpaceShown, showsOf, spacesLookOf, usual } from './model/looks'
import { addKind, addPlace, addProperty, blank, drawBoard, placeSpace, properties, remove, removeValue, renameValue, rowsOf, setRows, sync, updateProperty, type Def } from './model/objects'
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

// The table mixes a theme's colours (styles.module.css, look.module.css). The amounts are read from the stylesheets, so
// a stronger tint there is tried here.
const sheets = readFileSync('src/games/custom/styles.module.css', 'utf8') + readFileSync('src/games/custom/look.module.css', 'utf8')
const share = (rule: RegExp): number => { const found = rule.exec(sheets); expect(found, String(rule)).not.toBeNull(); return Number(found![1]) / 100 }
const rgb = (hex: string): number[] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const mixed = (a: string, b: string, p: number): string => '#' + rgb(a).map((v, i) => Math.round(v * p + rgb(b)[i]! * (1 - p)).toString(16).padStart(2, '0')).join('')

function mixes(name: string, t: ThemeDef): void {
  const [bg, surface, text, accent, face] = [t.background!, t.surface!, t.text!, t.accent!, t.cardFace!]
  const edge = share(/--fill: color-mix\(in srgb, var\(--g-card-face\) 26%, var\(--g-raised\)\); --ring: color-mix\(in srgb, var\(--g-text\) (\d+)%/)
  expect(contrast(mixed(text, mixed(face, surface, 0.26), edge), surface), `${name}: the edge of an empty space`).toBeGreaterThanOrEqual(3)
  const outline = share(/inset 0 0 0 1\.5px color-mix\(in srgb, var\(--g-text\) (\d+)%/)
  expect(contrast(mixed(text, surface, outline), surface), `${name}: an outlined space`).toBeGreaterThanOrEqual(3)
  const passed = share(/\.step\[data-passed\] \{ background: color-mix\(in srgb, var\(--g-accent\) (\d+)%/)
  expect(contrast(text, mixed(accent, surface, passed)), `${name}: a number passed on a track`).toBeGreaterThanOrEqual(4.5)
  for (const layer of ['float', 'overlay']) {
    const kept = share(new RegExp(`--g-${layer}: color-mix\\(in srgb, var\\(--t-surface\\) (\\d+)%`))
    expect(contrast(text, mixed(surface, text, kept)), `${name}: words on the ${layer}`).toBeGreaterThanOrEqual(4.5)
  }
  expect(contrast(text, mixed('#ffffff', bg, 0.1)), `${name}: words under the light at the top of the table`).toBeGreaterThanOrEqual(4.5)
}

describe('themes', () => {
  it.each(PRESETS.map(p => [p.name, p.theme] as const))('the ready-made theme %s reads', (name, t) => { reads(name, t); mixes(name, t) })
  it.each(Object.entries(DRESS).map(([name, d]) => [name, d.theme] as const))('the theme of %s reads', (name, t) => { reads(name, t); mixes(name, t) })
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

describe('what is kept for one word or one row', () => {
  const made = () => {
    let def = addKind(blank('g'), { name: 'Gem' })
    def = addProperty(def, { kind: 'gem', name: 'Suit', type: 'list', values: ['sun', 'moon', 'star'] })
    def = setRows(def, { kind: 'gem', rows: [{ suit: 'sun' }, { suit: 'moon' }, { suit: 'star' }] })
    for (const name of ['one', 'two']) def = addAsset(def, { name, id: name }).def
    return def
  }
  const suit = { on: 'property' as const, kind: 'gem', id: 'suit' }

  it('stays with the word through a new name and another word going', () => {
    let def = setLook(made(), { kind: 'gem', shows: [{ at: 'center', of: 'suit', as: 'color' }] })
    const colours = () => Object.fromEntries(coloursFor(def, 'gem', properties(def, { on: 'piece', id: 'gem' }).find(p => p.id === 'suit')!, showsOf(def, 'gem')[0]!))
    const before = colours()
    def = renameValue(def, { target: suit, from: 'moon', to: 'crescent' })
    expect(colours()).toEqual({ sun: before.sun, crescent: before.moon, star: before.star })
    def = setRows(def, { kind: 'gem', rows: rowsOf(def, 'gem').filter(r => r.suit !== 'sun') })
    const gone = removeValue(def, { target: suit, value: 'sun' })
    def = (gone as { def: typeof def }).def
    expect(colours()).toEqual({ crescent: before.moon, star: before.star })
  })

  it('stays with the row when a row above it is deleted', () => {
    let def = setLook(made(), { kind: 'gem', shows: [{ at: 'center', of: ROW, as: 'image', pictures: { r2: 'two' } }] })
    def = setRows(def, { kind: 'gem', rows: rowsOf(def, 'gem').slice(1) })
    expect(rowPictures(def, 'gem', showsOf(def, 'gem')[0]!).map(r => [r.id, r.name])).toEqual([['r2', 'two'], ['r3', undefined]])
  })

  it('stays with the row when the picture found by its name is renamed', () => {
    let def = addAsset(made(), { name: 'gem-2', id: 'g2' }).def
    def = setLook(def, { kind: 'gem', shows: [{ at: 'center', of: ROW, as: 'image' }] })
    def = renameAsset(def, { name: 'gem-2', to: 'ruby' })
    expect(rowPictures(def, 'gem', showsOf(def, 'gem')[0]!)[1]).toEqual({ id: 'r2', name: 'ruby' })
  })

  it('takes a deleted place\'s look and widgets with it', () => {
    let def = addPlace(made(), { name: 'Mat', each: false, sees: 'everyone' })
    const id = def.zones.at(-1)!.id
    def = { ...def, style: { zones: { [id]: { frame: false } } }, table: { widgets: [{ id: 'w', type: 'zone', of: id }] } }
    const out = remove(def, { target: { on: 'place', id } }) as { def: typeof def }
    expect(out.def.style!.zones).toEqual({})
    expect(out.def.table!.widgets).toEqual([])
  })
})

describe('colours a designer chose', () => {
  it('are called out when they cannot be read, and the table writes something that can', () => {
    expect(hardToRead({ background: '#ffffff', surface: '#ffffff', text: '#aaaaaa' }).text).toBeLessThan(4.5)
    expect(hardToRead({ background: '#ffffff', text: '#222222', cardFace: '#000000', cardText: '#222222' })).toEqual({ cardText: expect.any(Number) })
    for (const theme of [{ background: '#ffffff', text: '#aaaaaa' }, { surface: '#f4f4f1' }, { background: '#101010', surface: '#fafafa' }]) {
      const vars = stageTheme({ theme } as Parameters<typeof stageTheme>[0]).vars as Record<string, string>
      for (const on of ['--t-bg', '--t-surface']) expect(contrast(vars['--t-text']!, vars[on]!), JSON.stringify(theme)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('a named piece each player has', () => {
  it('keeps its owner in its name', () => {
    let def = addKind(blank('g'), { name: 'Pawn' })
    def = addProperty(def, { kind: 'pawn', name: 'Called', type: 'text' })
    def = sync({ ...def, components: def.components.map(c => ({ ...c, scope: 'player' as const })) })
    expect(JSON.stringify(def.view!.card!.label)).toContain('owner')
    expect(JSON.stringify(def.view!.card!.label)).toContain('called')
  })
})
