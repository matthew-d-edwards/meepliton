// What stopped three first-time designers, each as the building block that answers it.
import { doParts } from '../testkit/options'
import { describe, expect, it } from 'vitest'
import { call, lit, ref } from './model/ast'
import { addEvent, eventChoices } from './model/events'
import { parseTest, readRuleset, writeRuleset, writeTest, type Line, type Test } from './model/lines'
import { addAsk, addKind, addMethod, addPlace, blank, rowsOf, setCount, setFrom, type Def } from './model/objects'
import { plural } from './model/words'
import { atFor, type Part } from './model/reach'

const table = (): Def => {
  let def = addPlace(addPlace(blank('g'), { name: 'Row', each: false, sees: 'everyone' }), { name: 'Hand', each: true, sees: 'owner' })
  def = addKind(def, { name: 'Card' })
  return addMethod(def, { on: { on: 'game' }, name: 'Flip' })
}

describe('face up and face down', () => {
  it('is asked of a piece and read back as the same test', () => {
    for (const not of [false, true]) {
      const test: Test = { t: 'shown', player: ref('players'), piece: ref('this'), not }
      expect(parseTest(writeTest(test))).toEqual(test)
    }
    expect(writeTest({ t: 'shown', player: ref('me'), piece: ref('this'), not: false })).toEqual(call('canSee', ref('me'), ref('this')))
  })
})

describe('a second piece of one kind', () => {
  const two = () => {
    let def = addAsk(table(), { method: 'flip', sort: 'piece', kind: 'card2', place: 'row' })
    def = addAsk(def, { method: 'flip', sort: 'piece', kind: 'card2', place: 'row' })
    return def
  }
  const second = (def: Def) => def.actions[0]!.params![1]!

  it('is not the first one, while both come from one place', () => {
    const def = two()
    expect(JSON.stringify(second(def).from)).toContain('!=')
    expect(second(def).label).toBe('Card')
    const moved = setFrom(def, { method: 'flip', name: second(def).name, place: 'hand' })
    expect(JSON.stringify(second(moved).from)).not.toContain('!=')
    expect(JSON.stringify(second(setFrom(moved, { method: 'flip', name: second(def).name, place: 'row' })).from)).toContain('!=')
  })
})

describe('when nobody can move', () => {
  it('is an event of the game, and so is the current player being unable to', () => {
    const add = (def: Def, words: string) => addEvent(def, { info: eventChoices(def, { on: 'game' }).find(c => c.words === words)!.info }).def
    const def = add(add(table(), 'nobody can do anything'), 'the current player can do nothing')
    const conditions = def.rules!.map(r => JSON.stringify(r))
    expect(conditions).toHaveLength(2)
    for (const c of conditions) expect(c).toContain('"on":"always"')
    for (const c of conditions) expect(c).toContain('canAct')
    expect(conditions[1]).toContain(JSON.stringify(ref('current')))
    expect(conditions[0]).not.toContain(JSON.stringify(lit(null)))
  })
})

describe('pieces and words', () => {
  it('says how many there are without a row typed for each, none included', () => {
    expect(rowsOf(setCount(table(), 'card2', 5), 'card2')).toHaveLength(5)
    expect(setCount(setCount(table(), 'card2', 5), 'card2', 0).components[0]!.count).toBe(0)
  })
  it('adds no s to a name that would read wrong with one', () => {
    expect([plural('Card'), plural('Fish'), plural('Goods')]).toEqual(['Cards', 'Fish', 'Goods'])
  })
})

describe("giving players' pieces back", () => {
  it('sends each to its owner, not all of them to the first player', () => {
    let def = addPlace(table(), { name: 'Well', each: false, sees: 'everyone' })
    def = { ...def, components: def.components.map(c => ({ ...c, scope: 'player' as const })) }
    const start: Line = { kind: 'do', do: { do: 'move', what: ref('well'), to: ref('row') } }
    const slot = doParts({ def, at: atFor(def, 'actions.flip'), line: start }, (start as Extract<Line, { kind: 'do' }>).do).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === 'Where it goes') as Extract<Part, { slot: 'pick' }>
    const line = slot.options(def).find(o => o.words === 'its owner’s Hand')!.apply(start)
    // Still the one Move line; stored as each going to its owner's.
    expect(line).toMatchObject({ do: { do: 'move', what: ref('well'), to: ref('?own.hand') } })
    expect(writeRuleset([line])).toMatchObject([{ op: 'foreach', in: ref('well'), do: [{ fn: 'move', args: [ref('movedEach'), { op: 'get', prop: 'hand', target: { prop: 'owner' } }] }] }])
    expect(readRuleset(writeRuleset([line]))).toEqual([line])
  })
})
