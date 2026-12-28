// What stopped three first-time designers, each as the general thing that was missing.
import { setTargets } from '../testkit/options'
import { conditionLefts, doParts, rightsFor, testParts } from '../testkit/options'
import { describe, expect, it } from 'vitest'
import { shape } from './model/forms'
import { call, ref, same, type Expr } from './model/ast'
import { addIf } from './model/lineEdits'
import { addKind, addMethod, addPlace, addProperty, blank, linesOf, middleOf, objects, setActs, setMiddle, setPick, setPlace, setRandom, setRows, setRuleset, startIn, takesAny, withStudio, type Def } from './model/objects'
import { atFor, inEach, lineWords, needs, verbs, type Option, type Part } from './model/reach'
import { readRuleset, writeDo, written, type Line } from './model/lines'
import { setParts } from './model/events'
import { shownLines } from './ObjectPanel'
import { nextChooser } from '../useTry'
import type { PreviewResponse } from '../previewApi'

const words = (all: { words: string }[]) => all.map(o => o.words)
const pick = <O extends { words: string }>(all: O[], w: string): O => {
  const found = all.find(o => o.words === w)
  if (!found) throw new Error(`No “${w}” among: ${words(all).join(' | ')}`)
  return found
}
const scores = (): Def => addMethod(addProperty(addProperty(blank('g'), { on: 'player', name: 'Score', type: 'number' }), { on: 'player', name: 'Turn total', type: 'number' }), { on: { on: 'game' }, name: 'Bank' })

describe('a value', () => {
  const def = scores()
  const at = atFor(def, 'actions.bank')
  const total = pick(setTargets(def, at), 'my Turn total').entry

  it('can be the thing it is added to', () => {
    expect(words(rightsFor(def, at, total, 'set'))).toContain('my Turn total')
    expect(words(rightsFor(def, at, total, 'test'))).not.toContain('my Turn total')
  })

  it('offers a roll beside the typed number, only where something happens', () => {
    expect(words(rightsFor(def, at, total, 'set'))).toContain('a random number from … to …')
    expect(words(rightsFor(def, at, total, 'test'))).not.toContain('a random number from … to …')
  })
})

describe('the pieces of a game', () => {
  const bag = () => {
    let def = addPlace(addPlace(blank('g'), { name: 'Bag', each: false, sees: 'everyone' }), { name: 'Hand', each: true, sees: 'everyone' })
    for (const name of ['Grass', 'Water']) {
      def = addKind(def, { name })
      def = startIn(def, { kind: def.components.at(-1)!.id, place: 'bag' })
    }
    return addMethod(def, { on: { on: 'game' }, name: 'Check' })
  }

  it('counts the place that was chosen, not the first place with a count', () => {
    const def = bag()
    const at = atFor(def, 'actions.check')
    const chosen = pick(conditionLefts(def, at), 'the number of pieces in Bag').apply(addIf([])[0]) as Extract<Line, { kind: 'if' }>
    const what = testParts({ def, at }, chosen.cond.tests[0]!)[0]
    if (typeof what === 'string' || !('slot' in what!) || what.slot !== 'pick') throw new Error('no dropdown')
    expect((what.options(def) as Option[]).find(o => what.is(o.ast, o.words))!.words).toBe('the number of pieces in Bag')
    expect(same(shape(call('count', ref('bag'))), shape(call('count', { op: 'get', target: ref('me'), prop: 'hand' })))).toBe(false)
  })

  it('has none of a kind once its last row is gone', () => {
    const def = setRows(setRows(bag(), { kind: 'grass', rows: [{}, {}] }), { kind: 'grass', rows: [] })
    expect(def.components.find(c => c.id === 'grass')).toMatchObject({ items: [], count: 0 })
    expect(setRows(def, { kind: 'grass', rows: [{}] }).components.find(c => c.id === 'grass')).not.toHaveProperty('count')
  })
})

describe('the player with the most of something', () => {
  const def = addMethod(addProperty(addProperty(blank('g'), { on: 'player', name: 'Bid', type: 'number' }), { on: 'player', name: 'Points', type: 'number' }), { on: { on: 'game' }, name: 'Award' })
  const at = atFor(def, 'actions.award')
  const slots = (l: Line) => doParts({ def, at, line: l }, (l as Extract<Line, { kind: 'do' }>).do).filter(p => typeof p !== 'string' && 'slot' in p) as Extract<Part, { slot: 'pick' | 'value' }>[]

  it('can be added to: a player’s property, then which player', () => {
    let l = pick(verbs(at), 'Add').apply()
    l = pick(setTargets(def, at, 'add'), 'a player’s Points…').apply(l)
    expect(needs(def, l, at)).toBe('a value')
    const who = slots(l).find(p => p.label === 'Which player') as Extract<Part, { slot: 'value' }>
    l = pick(who.options(), 'the only player with the most Bid').apply(l)
    const value = slots(l).find(p => p.label === 'Value') as Extract<Part, { slot: 'value' }>
    l = value.type(2).apply(l)
    expect(lineWords(def, l, at)).toBe("Add 2 to the only player with the most Bid's Points")
    expect(writeDo((l as Extract<Line, { kind: 'do' }>).do)).toMatchObject({ op: 'assign', target: { op: 'get', prop: 'points', target: { op: 'cond' } } })
    expect(readRuleset([writeDo((l as Extract<Line, { kind: 'do' }>).do)])).toEqual([l])
  })

  it('keeps its value when what changes is chosen after it', () => {
    let l = pick(verbs(at), 'Subtract').apply()
    const slot = (label: string, n = 0) => slots(l).filter(p => p.label === label)[n] as Extract<Part, { slot: 'value' }>
    l = pick(slot('Value').options(), 'a player’s Bid…').apply(l)
    l = pick(slot('Which player').options(), 'the only player with the most Bid').apply(l)
    l = pick(setTargets(def, at, 'subtract'), 'a player’s Points…').apply(l)
    expect(lineWords(def, l, at)).toContain("Subtract the only player with the most Bid's Bid")
  })

  it('can be tested while going through the players', () => {
    const each = inEach(at, ref('players'))
    let l = pick(conditionLefts(def, each), 'that player').apply(addIf([])[0])
    const t = (l as Extract<Line, { kind: 'if' }>).cond.tests[0]!
    const right = testParts({ def, at: each }, t).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value') as Extract<Part, { slot: 'value' }>
    l = pick(right.options(), 'the only player with the most Bid').apply(l)
    expect(lineWords(def, { ...l, kind: 'if', then: [{ do: 'pass', next: 'usual' }] } as Line, each)).toBe('If that player is the only player with the most Bid → End the turn, next: the next player')
  })
})

describe('a stage where everyone acts at once', () => {
  const events = (def: Def) => objects(def).find(o => o.ref.on === 'stage')!.events.map(e => e.name)
  it('has its outcome there to write, and loses it again only while empty', () => {
    const all = setActs(blank('g'), { id: 'play', acts: 'all' })
    expect(events(all)).toEqual(['everyone has chosen'])
    expect(events(setActs(all, { id: 'play', acts: 'all' }))).toHaveLength(1)
    expect(events(setActs(all, { id: 'play', acts: 'turn' }))).toEqual([])
    const written = setRuleset(all, { ref: objects(all).find(o => o.ref.on === 'stage')!.events[0]!.ref, lines: [{ kind: 'do', do: { do: 'pass', next: 'usual' } }] })
    expect(events(setActs(written, { id: 'play', acts: 'turn' }))).toHaveLength(1)
  })
})

describe('Try it, choosing all at once', () => {
  const answer = (submitted: number[]) => ({ players: 3, views: { '0': { activePlayerIds: ['seat-0', 'seat-1', 'seat-2'], submittedPlayerIds: submitted.map(n => `seat-${n}`) } } }) as unknown as PreviewResponse
  it('goes to the next seat that has yet to choose, and nowhere else', () => {
    expect(nextChooser(answer([1]), 1)).toBe(2)
    expect(nextChooser(answer([1, 2]), 2)).toBe(0)
    expect(nextChooser(answer([1]), 0)).toBeNaN()
    expect(nextChooser(answer([]), 2)).toBeNaN()
  })
})

describe('a board that grows', () => {
  const tiles = () => addPlace(startIn(addKind(addPlace(blank('g'), { name: 'Stack', each: false, sees: 'nobody' }), { name: 'Tile' }), { kind: 'tile', place: 'stack' }), { name: 'Land', each: false, sees: 'everyone', layout: 'square', rows: 1, cols: 1, grows: true })
  it('can begin with one piece in the middle, the rest where the kind starts', () => {
    const def = setMiddle(setRows(tiles(), { kind: 'tile', rows: [{}, {}] }), { board: 'land', kind: 'tile' })
    expect(middleOf(def, 'land')).toBe('tile')
    expect(def.components[0]).toMatchObject({ zone: 'stack', items: [{ at: 'land@0,0' }, {}] })
    expect(def.components[0]!.items![1]).not.toHaveProperty('at')
    expect(middleOf(setMiddle(def, { board: 'land', kind: '' }), 'land')).toBe('')
  })
  it('is a fixed place made to grow, or the other way about', () => {
    const made = setPlace(tiles(), { id: 'land', layout: 'square', grows: false })
    expect('def' in made && made.def.boards![0]!.generate).toMatchObject({ rows: 5, cols: 5 })
    const back = setPlace((made as { def: Def }).def, { id: 'land', layout: 'square', grows: true })
    expect('def' in back && back.def.boards![0]!.generate).toMatchObject({ rows: 1, cols: 1, grows: true })
  })
})

describe('next to a piece', () => {
  let def = addKind(addPlace(blank('g'), { name: 'Land', each: false, sees: 'everyone', layout: 'square' }), { name: 'Tile' })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'everyone', startsWith: 'tile' })
  def = addProperty(def, { kind: 'tile', name: 'Colour', type: 'list', values: ['grass', 'water'] })
  def = addMethod(def, { on: { on: 'piece', id: 'tile' }, name: 'Lay', from: 'hand' })
  def = (setPick(def, { method: 'lay', pick: 'target', place: 'land' }) as { def: Def }).def

  it('keeps the test while "there is" is still to be chosen', () => {
    const l = pick(conditionLefts(def, atFor(def, 'where.lay')), 'Tiles next to (edges and corners) the chosen space').apply({ kind: 'where', cond: { join: 'and', tests: [] } }, 0)
    const saved = setRuleset(def, { ref: 'where.lay', lines: written([l]) })
    const kept = withStudio(saved, { drafts: { 'where.lay': [l] } })
    expect(shownLines(kept, 'where.lay', [l])).toEqual([l])
  })

  it('can be asked of the space being chosen', () => {
    const at = atFor(def, 'where.lay')
    const l = pick(conditionLefts(def, at), 'Tiles next to (edges and corners) the chosen space').apply({ kind: 'where', cond: { join: 'and', tests: [] } }, 0) as Extract<Line, { kind: 'where' }>
    expect(lineWords(def, l, at)).toBe('A space where … Tile next to (edges and corners) the chosen space')
    expect(setParts((l.cond.tests[0] as { set: Expr }).set)).toMatchObject({ kind: 'tile' })
  })
})

describe('a random one of a place', () => {
  let def = addKind(addPlace(blank('g'), { name: 'Bag', each: false, sees: 'nobody' }), { name: 'Gem' })
  def = addMethod(startIn(def, { kind: 'gem', place: 'bag' }), { on: { on: 'piece', id: 'gem' }, name: 'Draw', from: 'bag' })
  it('is its top one, shuffled in lines that can be read', () => {
    const made = setRandom(def, { method: 'draw', place: 'bag', random: true })
    expect(takesAny(made, 'draw', 'bag')).toBe(true)
    expect(linesOf(made, 'setup')).toHaveLength(1)
    const back = setRandom(made, { method: 'draw', place: 'bag', random: false })
    expect(linesOf(back, 'actions.draw')).toEqual([])
  })
})
