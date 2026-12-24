import { describe, expect, it } from 'vitest'
import { ref } from './ast'
import { dropDo, dropTest, moveLine, setStop, unrefuse, withCond } from './lineEdits'
import { readCond, writeLine, type Line } from './lines'
import { addColumn, addKind, addMethod, addPlace, addProperty, blank, fromOf, pasteRows, rowsOf, setFrom, updateProperty, whereIs } from './objects'
import { atFor, conditionLefts, endWinners, literal, testSets } from './reach'

const test = (v: string) => ({ t: 'cmp' as const, left: ref(v), op: '>' as const, right: 0 })
const shuffle = { do: 'shuffle' as const, place: ref('pile') }
const iff: Line = { kind: 'if', cond: { join: 'and', tests: [test('a'), test('b')] }, then: [shuffle] }
const refuse: Line = { kind: 'refuse', cond: { join: 'and', tests: [test('a')] }, message: 'no' }

describe('line edits', () => {
  it('takes tests and outcomes off', () => {
    const one = dropTest(iff, 0)!
    expect(one).toEqual({ kind: 'if', cond: { join: 'and', tests: [test('b')] }, then: [shuffle] })
    expect(dropTest(one, 0)).toEqual({ kind: 'do', do: shuffle })
    expect(dropTest(refuse, 0)).toBeNull()
    expect(dropDo({ kind: 'do', do: shuffle }, 0)).toBeNull()
    expect(dropDo(iff, 0)).toMatchObject({ then: [] })
    expect(setStop(setStop(iff, true), false)).toEqual(iff)
    expect(unrefuse(refuse)).toEqual({ kind: 'if', cond: refuse.cond, then: [] })
  })

  it('keeps Refuse lines on top', () => {
    expect(moveLine([refuse, iff], 1, -1)).toBeNull()
    expect(moveLine([refuse, refuse, iff], 0, 1)).not.toBeNull()
    expect(moveLine([iff, { kind: 'do', do: shuffle }], 0, 1)![0]).toEqual({ kind: 'do', do: shuffle })
  })

  it('keeps "that player" following the test it came from', () => {
    let def = addProperty(blank('g'), { on: 'player', name: 'Points', type: 'number' })
    def = addProperty(def, { on: 'game', name: 'Round', type: 'number' })
    const at = atFor(def, 'setup')
    const any = conditionLefts(def, at).find(o => o.words === 'any …')!
    let line = testSets(def, at, any.ast as Extract<typeof any.ast, { t: 'any' }>).find(o => o.words === 'player')!.apply(any.apply())
    line = endWinners(def, at, line).find(o => o.words === 'that player')!.apply(line)
    const changed = literal({ ...at, within: ref('players') }, 15, 'test').apply(line, 0) as Extract<Line, { kind: 'if' }>
    const then = changed.then[0]!
    expect(then.do === 'end' && then.winners.who === 'matching' && then.winners.where).toEqual((changed.cond.tests[0] as { where: unknown }).where)
    expect(readCond((writeLine(changed)[0] as unknown as { cond: never }).cond)).toEqual(changed.cond)
    expect(withCond(changed, changed.cond)).toEqual(changed)
  })
})

describe('commands the screens use', () => {
  let def = addKind(blank('g'), { name: 'Item' })
  def = addColumn(def, { kind: 'item', name: 'Name', type: 'text' })
  def = addColumn(def, { kind: 'item', name: 'Cost', type: 'number' })
  def = addColumn(def, { kind: 'item', name: 'Power', type: 'list', values: ['Draw', 'None'] })
  def = addPlace(def, { name: 'Pile', each: false, sees: 'nobody', startsWith: 'item' })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner' })
  def = addMethod(def, { on: { on: 'piece', id: 'item' }, name: 'Play', from: 'hand' })

  it('pastes spreadsheet cells, by header or by position', () => {
    const headed = pasteRows(def, { kind: 'item', cells: [['Cost', 'Name'], ['2', 'Bell']], row: 0, col: 0 })
    expect(rowsOf(headed, 'item')).toEqual([{ name: 'Bell', cost: 2, power: 'Draw' }])
    const placed = pasteRows(headed, { kind: 'item', cells: [['3', 'none'], ['4', 'Draw']], row: 0, col: 1 })
    expect(rowsOf(placed, 'item')).toEqual([{ name: 'Bell', cost: 3, power: 'None' }, { name: '', cost: 4, power: 'Draw' }])
  })

  it('changes where a method works from, and a property', () => {
    expect(fromOf(def.actions[0]!)).toBe('hand')
    expect(fromOf(setFrom(def, { method: 'play', place: 'pile' }).actions[0]!)).toBe('pile')
    const p = updateProperty(addProperty(def, { on: 'player', name: 'Points', type: 'number' }), { id: 'points', start: 3, show: false })
    expect(p.vars[0]).toMatchObject({ initial: 3, show: false })
  })

  it('finds what a problem is about', () => {
    expect(whereIs(def, 'actions[0].effect[1]')).toEqual({ object: { on: 'piece', id: 'item' }, ruleset: 'actions.play' })
    expect(whereIs(def, 'components[0].zone')).toEqual({ object: { on: 'piece', id: 'item' } })
    expect(whereIs(def, 'meta.name')).toBeNull()
  })
})
