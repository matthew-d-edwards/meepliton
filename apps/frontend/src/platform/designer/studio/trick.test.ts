// The trick winner: "who played the highest …" is one choice, and what it picks is read before the place is emptied.
import { conditionLefts, endWinners } from '../testkit/options'
import { describe, expect, it } from 'vitest'
import { bin, call, cmd, get, lambda, lit, ref, type Expr } from './model/ast'
import { picksFrom } from './model/lineEdits'
import type { Do, Line, Test } from './model/lines'
import { addKind, addMethod, addPlace, addProperty, blank, startIn, type Def } from './model/objects'
import { opened } from './model/adopt'
import { openTurns } from './model/order'
import { atFor, choices, entryFor, lineMark, lineWords } from './model/reach'
import { say } from './model/words'
import { kindIn } from './model/events'

function game(): { def: Def; method: string } {
  let def = addPlace(blank('g'), { name: 'Hand', each: true, sees: 'owner' })
  def = addPlace(def, { name: 'Trick', each: false, sees: 'everyone' })
  def = addKind(def, { name: 'Card' })
  const kind = def.components[0]!.id
  def = addPlace(def, { name: 'Deck', each: false, sees: 'nobody' })
  def = startIn(def, { kind, place: 'deck' })
  def = addProperty(def, { kind, name: 'rank', type: 'number', changes: true })
  def = addMethod(def, { on: { on: 'piece', id: kind }, name: 'play', from: 'hand' })
  const method = def.actions.at(-1)!.id
  def.actions.at(-1)!.effect = [cmd('move', ref('this'), ref('trick'))]
  return { def, method }
}

describe('who played the highest', () => {
  const { def, method } = game()
  const at = atFor(def, `actions.${method}`)
  const offered = endWinners(def, at).find(o => o.words === 'who played the highest…')!

  it('is offered once, filled with the place the method moves to and the one number', () => {
    const line = offered.apply() as Extract<Line, { kind: 'do' }>
    const winner = (line.do as { winners: { player: Expr } }).winners.player
    expect(say(def, winner, at)).toBe('who played the highest rank Card in Trick')
  })

  it('is "that player" the second time only while neither is narrowed by a filter', () => {
    const winner = (offered.apply() as { do: { winners: { player: Expr } } }).do.winners.player
    const turn: Do = { do: 'set', target: ref('current'), how: 'to', value: winner }
    const narrowed = JSON.parse(JSON.stringify(turn).replace('"name":"trick"}', '"name":"trick"},{"op":"lambda","param":"x","body":{"op":"binary","operator":">","left":{"op":"get","target":{"op":"ref","name":"x"},"prop":"rank"},"right":{"op":"lit","value":1}}}')) as Do
    const words = (...then: Do[]) => lineWords(def, { kind: 'if', cond: { join: 'and', tests: [] }, then }, at)
    expect(words(turn, turn)).toContain('that player')
    expect(words(turn, narrowed)).not.toContain('that player')
  })

  it('is marked below the move that empties the place it picks from, and not above it', () => {
    const winner = (offered.apply() as { do: { winners: { player: Expr } } }).do.winners.player
    const move: Do = { do: 'move', what: ref('trick'), to: ref('hand') }, next: Do = { do: 'set', target: ref('current'), how: 'to', value: winner }
    const of = (...then: Do[]): Line[] => [{ kind: 'if', cond: { join: 'and', tests: [] }, then }]
    expect(lineMark(def, at, of(move, next), 0)).toBe('Trick is already empty here')
    expect(lineMark(def, at, of(next, move), 0)).toBeNull()
    expect(lineMark(def, at, [{ kind: 'do', do: move }, { kind: 'do', do: next }], 1)).toBe('Trick is already empty here')
    // Put back in between, it is not known to be empty.
    expect(lineMark(def, at, [{ kind: 'do', do: move }, { kind: 'do', do: { do: 'move', what: ref('this'), to: ref('trick') } }, { kind: 'do', do: next }], 2)).toBeNull()
  })

  it('marks a test of what was just set to something else, and an end asked before what it goes by changes', () => {
    const scored = addProperty(addProperty(def, { on: 'game', name: 'Tricks', type: 'number' }), { on: 'player', name: 'Score', type: 'number' })
    const tricks = ref('tricks')
    const set = (value: number): Line => ({ kind: 'do', do: { do: 'set', target: tricks, how: 'to', value } })
    const add: Line = { kind: 'do', do: { do: 'set', target: tricks, how: 'add', value: 1 } }
    const end: Line = { kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', left: tricks, op: '==', right: 6 }] }, then: [{ do: 'end', winners: { who: 'most', prop: 'score' } }] }
    expect(lineMark(scored, at, [set(0), end], 1)).toBe('the game\'s Tricks is already 0 here')
    expect(lineMark(scored, at, [set(6), end], 1)).toBeNull()
    expect(lineMark(scored, at, [set(0), add, end], 2)).toBeNull()
    expect(lineMark(scored, at, [end, add], 0)).toBe('the game\'s Tricks still changes below')
    expect(lineMark(scored, at, [end, { kind: 'do', do: { do: 'set', target: get(ref('me'), 'score'), how: 'add', value: 1 } }], 0)).toBe('my Score still changes below')
    expect(lineMark(scored, at, [add, end], 1)).toBeNull()
    // Tidying up for the next round changes nothing the end went by.
    expect(lineMark(scored, at, [end, set(0)], 0)).toBeNull()
  })

  it('marks what goes by a value that was just set to nothing', () => {
    const led = addProperty(def, { on: 'game', name: 'Led', type: 'list', values: ['Red'], start: '' })
    const reset: Do = { do: 'set', target: ref('led'), how: 'to', value: lit('') }
    const next: Do = { do: 'pass', next: call('mover', call('maxBy', call('filter', ref('trick'), lambda('x', bin('==', get(ref('x'), 'rank'), ref('led')))), lambda('x', get(ref('x'), 'rank')))) }
    const of = (...then: Do[]): Line[] => [{ kind: 'if', cond: { join: 'and', tests: [] }, then }]
    expect(lineMark(led, at, of(reset, next), 0)).toBe('the game\'s Led is already nothing here')
    expect(lineMark(led, at, of(next, reset), 0)).toBeNull()
  })

  it('knows the row and column of a piece on a board, wherever its kind starts', () => {
    const board = addPlace(def, { name: 'Board', each: false, sees: 'everyone', layout: 'square' })
    const id = [...board.zones, ...(board.boards ?? [])].at(-1)!.id
    const kind = board.components[0]!.id
    const on = (place: string) => conditionLefts(board, { ...at, within: kindIn(ref(place), kind) }).map(o => o.words)
    expect(on(id)).toContain('its space\'s row')
    expect(on('trick')).not.toContain('its space\'s row')
  })

  it('says which branch leaves the turn open', () => {
    const pass: Do = { do: 'pass', next: 'usual' }, stay: Do = { do: 'shuffle', place: ref('deck') }
    const branch = (then: Do[], tests: Test[], other = false): Line => ({ kind: 'if', cond: { join: 'and', tests }, then, ...(other ? { else: true } : {}) })
    const test: Test = { t: 'cmp', left: call('count', ref('trick')), op: '==', right: 4 }
    expect(openTurns(def, method, [branch([pass], [test])])).toEqual([{ line: 0, missing: true }])
    expect(openTurns(def, method, [branch([pass], [test]), branch([stay], [], true)])).toEqual([{ line: 1 }])
    expect(openTurns(def, method, [branch([stay], [test]), branch([pass], [], true)])).toEqual([{ line: 0 }])
    expect(openTurns(def, method, [branch([pass], [test]), branch([pass], [], true)])).toEqual([])
    expect(openTurns(def, method, [branch([stay], [test]), { kind: 'do', do: pass }])).toEqual([])
    // Nothing ends it at all: that is said of the whole method.
    expect(openTurns(def, method, [branch([stay], [test])])).toEqual([])
  })

  it('keeps nothing as a word every list that changes can be', () => {
    const led = addProperty(def, { on: 'game', name: 'Led suit', type: 'list', values: ['Red', 'Blue'], start: '' })
    const v = led.vars.at(-1)!
    expect(v.values).toEqual(['', 'Red', 'Blue'])
    expect(v.initial).toBe('')
    const entry = entryFor(led, at, ref(v.id))
    for (const into of ['set', 'test'] as const) expect(choices(led, at, entry, into).map(o => o.words).slice(0, 3)).toEqual(['nothing', 'Red', 'Blue'])
    const { values: _was, ...bare } = v
    expect(opened({ ...led, vars: [...def.vars, { ...bare, values: ['Red', 'Blue'], initial: 'Red' }] })!.vars.at(-1)!.values).toEqual(['', 'Red', 'Blue'])
  })

  it('warns that a piece in a shared place has no owner', () => {
    const owner = call('owner', call('last', ref('trick')))
    const lines: Line[] = [{ kind: 'do', do: { do: 'lose', player: owner } }]
    expect(lineMark(def, at, lines, 0)).toContain('Nobody owns a piece in Trick')
    expect(picksFrom(bin('==', get(ref('this'), 'rank'), 1), 'trick')).toBe(false)
  })
})
