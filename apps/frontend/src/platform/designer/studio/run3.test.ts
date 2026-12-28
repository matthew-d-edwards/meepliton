// The second round of first-time designers: what each screen offered and what it now does.
import { endWinners, forEachSets, setTargets, shufflePlaces } from '../testkit/options'
import { conditionLefts, rightsFor, testParts } from '../testkit/options'
import { describe, expect, it } from 'vitest'
import { addEvent, anyones, besideKind, eventChoices, eventsOf, setParts } from './model/events'
import { ref, type Expr } from './model/ast'
import { addAsk, addKind, addMethod, addPlace, addProperty, blank, setActs, startIn, type Def, properties, setPlace, startInOwn } from './model/objects'
import { atFor, type Option, inEach, lineWords, relations, lineMark, entryFor, needs } from './model/reach'
import { readRuleset, writeRuleset, type Line } from './model/lines'

const words = (all: { words: string }[]) => all.map(o => o.words)
const pick = <O extends { words: string }>(all: O[], w: string): O => {
  const found = all.find(o => o.words === w)
  if (!found) throw new Error(`No “${w}” among: ${words(all).join(' | ')}`)
  return found
}
const game = (): Def => {
  let def = addProperty(blank('g'), { on: 'player', name: 'Bid', type: 'number' })
  def = addPlace(addPlace(def, { name: 'Grid', each: false, sees: 'everyone', layout: 'square', rows: 2, cols: 2 }), { name: 'Hand', each: true, sees: 'owner' })
  def = addKind(def, { name: 'Tile' })
  def = startIn(def, { kind: 'tile', place: 'grid' })
  return setActs(def, { id: def.phases[0]!.id, acts: 'all' })
}
const withEvent = (def: Def, on: Parameters<typeof eventChoices>[1], label: string) => addEvent(def, pick(eventChoices(def, on), label))

describe('shuffle', () => {
  it('takes any place that holds pieces, a grid too', () => {
    const { def, ref: at } = withEvent(game(), { on: 'game' }, 'a turn starts')
    expect(words(shufflePlaces(def, atFor(def, at)))).toContain('Grid')
  })
})

describe('where nobody is acting', () => {
  // Everyone at once brings its "everyone has chosen" with it.
  const def = game()
  const made = { def, ref: eventsOf(def, { on: 'stage', id: 'play' })[0]! }
  const at = atFor(made.def, made.ref)

  it('offers no "my", but for each player and the player with the most', () => {
    const offered = words(conditionLefts(made.def, at))
    expect(offered.filter(w => /^my |^me\b/.test(w))).toEqual([])
    expect(words(setTargets(made.def, at)).filter(w => w.startsWith('my '))).toEqual([])
    expect(words(forEachSets(made.def, at))).toContain('each player')
    expect(words(conditionLefts(made.def, inEach(at, ref('players'))))).toContain('their Bid')
  })

  it('marks a line that already says it, and only the line that does', () => {
    const me: Line = { kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', left: { op: 'get', target: { op: 'ref', name: 'actor' }, prop: 'bid' } as Expr, op: '==', right: 1 as never }] }, then: [{ do: 'pass', next: 'usual' }] }
    expect(lineMark(made.def, at, [me], 0)).toContain('Nobody is acting')
    expect(lineMark(made.def, at, [{ kind: 'do', do: { do: 'each', var: 'each', each: ref('players'), lines: [me] } }], 0)).toBeNull()
    const method = addMethod(made.def, { on: { on: 'game' }, name: 'Go' })
    expect(lineMark(method, atFor(method, 'actions.go'), [me], 0)).toBeNull()
  })
})

describe('next to on a square board', () => {
  it('is by edges, or by edges and corners, as chosen', () => {
    const def = addMethod(game(), { on: { on: 'game' }, name: 'Check' })
    const spot = { t: 'near' as const, rel: 'next' as const, space: ref('target'), offsets: [], of: ref('target') }
    const at = atFor(def, 'actions.check')
    expect(words(relations(def, at, spot)).slice(0, 2)).toEqual(['next to (edges)', 'next to (edges and corners)'])
    expect(setParts(besideKind(ref('to'), 'tile', true))).toMatchObject({ kind: 'tile', straight: true })
    expect(setParts(besideKind(ref('to'), 'tile'))).toMatchObject({ kind: 'tile', straight: false })
  })
})

describe('nobody has any', () => {
  it("can be asked of every player's place at once, and reads back", () => {
    const made = withEvent(game(), { on: 'game' }, 'a turn starts')
    const at = atFor(made.def, made.ref)
    const set = pick(conditionLefts(made.def, at), 'Tiles in anyone’s Hand')
    let line = set.apply()
    const how = testParts({ def: made.def, at }, (line as Extract<Line, { kind: 'if' }>).cond.tests[0]!)[0]
    if (typeof how === 'string' || !how || !('slot' in how) || how.slot !== 'pick') throw new Error('no dropdown')
    line = pick(how.options(made.def) as Option[], 'there is no').apply(line, 0)
    expect(lineWords(made.def, line, at)).toBe('If there is no Tile in anyone’s Hand → ')
    expect(JSON.stringify(anyones('hand'))).toContain('flatten')
  })
})

describe('for each word of a list', () => {
  it('goes through the words and offers "that Colour" inside', () => {
    const d = addProperty(game(), { on: 'player', name: 'Colour', type: 'list', values: ['red', 'blue'] })
    const made = withEvent(d, { on: 'game' }, 'a turn starts')
    const at = atFor(made.def, made.ref)
    const each = pick(forEachSets(made.def, at), 'each Colour (red, blue)').apply() as Extract<Line, { kind: 'do' }>
    const inside = inEach(at, (each.do as { each: Expr }).each)
    const colour = entryFor(made.def, inside, { op: 'get', target: { op: 'ref', name: 'current' }, prop: 'colour' } as Expr)
    expect(words(rightsFor(made.def, inside, colour, 'test'))).toContain('that Colour')
    expect(readRuleset(writeRuleset([each]))).toEqual([each])
  })
})

describe('a line that can never run', () => {
  it('is marked: on an event nothing raises, and after the game has ended', () => {
    const made = withEvent(game(), { on: 'game' }, 'a turn starts')
    const at = atFor(made.def, made.ref)
    const end: Line = { kind: 'do', do: { do: 'end', who: { t: 'player', player: ref('current') } } as never }
    expect(lineMark(made.def, at, [end, end], 1)).toBe('Never runs: the game has ended above')
    const still = { ...made.def, actions: [], rules: made.def.rules, procedures: [], setup: [], phases: made.def.phases.map(p => ({ ...p, rules: [] })) } as typeof made.def
    expect(lineMark(still, { ...at, event: { name: 'leave', on: { on: 'place', id: 'grid' } } }, [end], 0)).toBe('Never runs: nothing moves or removes a piece')
  })
})

describe('who wins and who loses', () => {
  const made = withEvent(game(), { on: 'game' }, 'a turn starts')
  const at = atFor(made.def, made.ref)

  it('fills in nobody: the next player after whom is chosen', () => {
    const line = pick(endWinners(made.def, at), 'the next player after…').apply({ kind: 'do', do: { do: 'end', winners: { who: 'nobody' } } }, 0)
    expect(needs(made.def, line, at)).toBe('a player')
  })

  it.each([
    { do: 'lose', player: ref('current') },
    { do: 'end', winners: { who: 'except', player: ref('current') } },
  ])('reads back what it writes: $do', d => {
    const line = { kind: 'do', do: d } as Line
    expect(readRuleset(writeRuleset([line]))).toEqual([line])
    expect(lineWords(made.def, line, at)).toMatch(/the current player loses|everyone except the current player wins/)
  })
})

describe('a property of a place with no spaces', () => {
  const made = addProperty(addPlace(game(), { name: 'North', each: false, sees: 'everyone', id: 'north' }), { kind: 'north', name: 'Points', type: 'number', start: 3 })

  it('is a value the place has', () => {
    expect(made.zones.find(z => z.id === 'north')).toMatchObject({ vars: [{ label: 'Points', initial: 3 }] })
  })

  it('stays when the place is given spaces', () => {
    const laid = setPlace(made, { id: 'north', layout: 'square' })
    expect('def' in laid && properties(laid.def, { on: 'place', id: 'north' }).map(p => p.name)).toEqual(['Points'])
  })
})

describe('a kind that starts in each player\'s own place', () => {
  it('has the place made with it, a set for each player', () => {
    const def = addKind(game(), { name: 'Token' })
    const made = startInOwn(def, def.components.at(-1)!.id)
    expect(made.zones.at(-1)).toMatchObject({ label: 'Token supply', scope: 'player' })
    expect(made.components.at(-1)).toMatchObject({ zone: made.zones.at(-1)!.id, scope: 'player' })
  })
})

describe('places gone through one after another', () => {
  let made = addPlace(game(), { name: 'North', each: false, sees: 'everyone', id: 'north' })
  made = addPlace(made, { name: 'East', each: false, sees: 'everyone', id: 'east' })
  made = addProperty(addProperty(made, { kind: 'north', name: 'Points', type: 'number', start: 3 }), { kind: 'east', name: 'Points', type: 'number', start: 4 })
  const { def, ref: at } = withEvent(made, { on: 'game' }, 'a turn starts')
  const set = pick(forEachSets(def, atFor(def, at)), 'each place with Points (North, East)').ast
  const inside = { ...atFor(def, at), loops: [set] }

  it('lets the line read what every one of them has, and the pieces in it', () => {
    expect(words(conditionLefts(def, inside))).toContain("that place's Points")
  })

  it('can be asked of the player by a method', () => {
    const asked = addAsk(addMethod(addKind(def, { name: 'Token' }), { on: { on: 'piece', id: 'token' }, name: 'Put', from: 'grid' }), { method: 'put', sort: 'place' })
    expect(asked.actions.at(-1)!.params!.at(-1)).toMatchObject({ name: 'askPlace', from: { op: 'list' } })
  })
})

describe('a filtered set changed to another of the same sort', () => {
  it('keeps its filter', () => {
    const made = addPlace(game(), { name: 'Box', each: false, sees: 'everyone', id: 'box' })
    const { def, ref: at } = withEvent(made, { on: 'game' }, 'a turn starts')
    const where = { op: 'binary', operator: '==', left: { op: 'get', target: { op: 'ref', name: 'x' }, prop: 'owner' }, right: { op: 'ref', name: 'current' } }
    const filtered = { op: 'call', fn: 'count', args: [{ op: 'call', fn: 'filter', args: [{ op: 'ref', name: 'grid' }, { op: 'lambda', param: 'x', body: { op: 'binary', operator: '==', left: { op: 'get', target: { op: 'ref', name: 'x' }, prop: 'kind' }, right: { op: 'lit', value: 'tile' } } }] }, { op: 'lambda', param: 'x', body: where }] }
    const test = { t: 'cmp', left: filtered, op: '==', right: { op: 'lit', value: 1 } } as never
    const slots = testParts({ def, at: atFor(def, at) }, test).filter(p => typeof p !== 'string' && 'options' in p) as unknown as { options: (d: Def) => Option<Line>[] }[]
    const other = slots.flatMap(p => p.options(def)).find(o => o.words === 'Tiles in Box')!
    const next = other!.apply({ kind: 'if', cond: { join: 'and', tests: [test] }, then: [], else: [] } as never, 0)
    expect(JSON.stringify(next)).toContain('"box"')
    expect(JSON.stringify(next)).toContain('"name":"current"')
  })
})
