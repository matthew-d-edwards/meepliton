// "Whoever has more pieces in this column wins it", and what else two newcomers met: each empty slot asks for its thing
// by name, a move never asks a question unsaid, what For each is on has a name, and a gap can be filled.
import { describe, expect, it } from 'vitest'
import { moveWheres, setTargets, testParts } from '../testkit/options'
import fieldClaim from './__fixtures__/field-claim.json'
import { call, get, HOLE, ref } from './model/ast'
import { setParts } from './model/events'
import { FORM } from './model/forms'
import { readRuleset, writeRuleset, type Line } from './model/lines'
import { addKind, addMethod, addPlace, blank, create, startIn, type Def } from './model/objects'
import { atFor, conditionLefts, doParts, inEach, lineWords, needs, values, verbs, type Part } from './model/reach'

const pick = <O extends { words: string }>(all: O[], words: string): O => {
  const found = all.find(o => o.words === words)
  if (!found) throw new Error(`No “${words}” among: ${all.map(o => o.words).join(' | ')}`)
  return found
}
type Slot = Extract<Part, { slot: 'pick' | 'value' }>
const slots = (parts: Part[]): Slot[] => parts.flatMap((p): Slot[] => (typeof p === 'string' ? [] : 'row' in p ? slots(p.row) : 'slot' in p && (p.slot === 'pick' || p.slot === 'value') ? [p] : []))
const options = (s: Slot, def: Def) => (s.slot === 'pick' ? s.options(def) : s.options())

describe('a column is won by who has more in it', () => {
  const def = fieldClaim as unknown as Def
  const at = atFor(def, 'actions.placeOnTheField')
  const each = slots(doParts({ def, at }, { do: 'each', var: 'each', each: HOLE, lines: [] }))[0]!
  const cols = pick(options(each, def) as { words: string; apply: () => Line }[], 'each column of Field').apply()
  const loop = (cols as Extract<Line, { kind: 'do' }>).do as Extract<Line, { kind: 'do' }>['do'] & { do: 'each' }
  const inside = inEach(at, loop.each)

  it('is one line, chosen from what is first offered, with the pieces of that column already in it', () => {
    let line = pick(verbs(inside), 'Add').apply()
    const parts = () => slots(doParts({ def, at: inside, line }, (line as Extract<Line, { kind: 'do' }>).do))
    const change = () => parts().find(p => p.label === 'What changes')!
    line = pick(options(change(), def), 'a player’s Rows won…').apply(line)
    line = pick(setTargets(def, inside, 'add'), 'a player’s Rows won…').apply(line)
    const whose = parts().find(p => p.label === 'Which player')!
    line = pick(options(whose, def), 'the only player with the most…').apply(line)
    const value = parts().find(p => p.label === 'Value')!
    line = (value as Extract<Slot, { slot: 'value' }>).type(1).apply(line)
    expect(lineWords(def, line, inside)).toBe("Add 1 to the only player with the most Markers in that column's Rows won")
    expect(readRuleset(writeRuleset([line]))).toEqual([line])
  })

  it('offers those pieces wherever a set of pieces is chosen, and reads a filter saying the same as them', () => {
    expect(conditionLefts(def, inside).map(o => o.words)).toContain('Markers in that column')
    // The shape "Field Claim" was stored in, when it was chosen as a set and a filter.
    const set = call('filter', call('filter', ref('place'), { op: 'lambda', param: 'x', body: { op: 'binary', operator: '==', left: get(ref('x'), 'kind'), right: { op: 'lit', value: 'piece2' } } }),
      { op: 'lambda', param: 'x', body: { op: 'binary', operator: '==', left: get(call('spaceOf', ref('x')), 'row'), right: ref('each') } })
    const rows: Line = { kind: 'do', do: { do: 'lose', player: FORM['only-owner']!.write({ set }) } }
    expect(lineWords(def, rows, inEach(at, call('distinct', call('map', call('spaces', ref('place')), { op: 'lambda', param: 'x', body: get(ref('x'), 'row') }))))).toBe('the only player with the most Markers in that row loses')
    expect(setParts(call('pieces', { op: 'lit', value: 'piece2' }))).not.toHaveProperty('group')
  })
})

describe('what an empty slot asks for', () => {
  const def = addMethod(startIn(addKind(addPlace(addPlace(blank('g'), { name: 'Deck', each: false, sees: 'everyone' }), { name: 'Row', each: false, sees: 'everyone', layout: 'square' }), { name: 'Gem' }), { kind: 'gem', place: 'deck' }), { on: { on: 'game' }, name: 'Deal' })
  const at = atFor(def, 'actions.deal')
  const set = (left: ReturnType<typeof FORM['total']['write']>): Line => ({ kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', op: '>', left, right: HOLE }] }, then: [] })

  it('is a property to add, with a link that adds it, then a number to compare with', () => {
    const total = FORM['total']!.write({ set: call('pieces', { op: 'lit', value: 'gem' }), prop: HOLE })
    expect(needs(def, set(total), at)).toBe('a number property: add one to Gem first')
    const slot = slots(testParts({ def, at }, (set(total) as Extract<Line, { kind: 'if' }>).cond.tests[0]!)).find(p => p.label === 'Property') as Extract<Slot, { slot: 'pick' }>
    expect(slot.link).toBe('number property on Gem')
    const made = create(def, 'of:gem', 'Worth', 'number')
    const full = FORM['total']!.write({ set: call('pieces', { op: 'lit', value: 'gem' }), prop: { op: 'lit', value: made.id } })
    expect(needs(made.def, set(full), atFor(made.def, 'actions.deal'))).toBe('a number to compare with')
    expect(slot.options(made.def).map(o => o.words)).toContain('Worth')
  })

  it('on a player, is a property of the player', () => {
    const total = FORM['total']!.write({ set: ref('players'), prop: HOLE })
    expect(needs(def, set(total), at)).toBe('a number property: add one to Player first')
  })

  it('a move asks for a space only by a choice that says so', () => {
    expect(moveWheres(def, at).map(o => o.words)).toContain('+ ask for a space on Row')
  })

  it('what For each is on is named: that space', () => {
    const inside = inEach(at, call('spaces', ref('row')))
    expect(moveWheres(def, inside).map(o => o.words)).toContain('that space')
  })
})

describe('the gap a piece leaves', () => {
  it('is a place to move to inside the method that takes the piece', () => {
    let def = addPlace(addPlace(blank('g'), { name: 'Row', each: false, sees: 'everyone', layout: 'square' }), { name: 'Stash', each: true, sees: 'everyone' })
    def = startIn(addKind(def, { name: 'Gem' }), { kind: 'gem', place: 'row' })
    def = addMethod(def, { on: { on: 'piece', id: 'gem' }, name: 'Take', from: 'row' })
    const at = atFor(def, 'actions.take')
    const words = (d: Def) => moveWheres(d, atFor(d, 'actions.take')).map(o => o.words)
    expect(words(def)).toContain("this Gem's space")
    const taken: Def = { ...def, actions: def.actions.map(a => ({ ...a, effect: [{ op: 'do' as const, fn: 'move', args: [ref('this'), get(ref('me'), 'stash')] }] })) }
    expect(words(taken)).toContain('the space this Gem left')
    expect(words(taken)).not.toContain("this Gem's space")
    expect(values(taken, at, 'place').length).toBeGreaterThan(0)
  })
})
