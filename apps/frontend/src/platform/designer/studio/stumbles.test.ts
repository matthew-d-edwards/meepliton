// The stumbles of a first build: asking where a move goes, a turn that never ends, corners and brackets, and naming what refuses.
import { moveWheres } from '../testkit/options'
import { doParts, testParts } from '../testkit/options'
import { describe, expect, it } from 'vitest'
import { readRuleset, writeMethod, writeRuleset, type Line } from './model/lines'
import { ref, same } from './model/ast'
import { addKind, addMethod, addPlace, addProperty, blank, setPlace, setRuleset, startIn, type Def } from './model/objects'
import { turnStays } from './model/order'
import { problems } from './model/problems'
import { atFor, lineWords, ruledOut, verbs, type Part } from './model/reach'

/** A grid, a supply for each player, and a method that asks for one of its pieces. */
function game(): { def: Def; method: string } {
  let def = addPlace(blank('g'), { name: 'Board', each: false, sees: 'everyone', layout: 'square' })
  def = addPlace(def, { name: 'Supply', each: true, sees: 'everyone' })
  def = startIn(addKind(def, { name: 'Stone' }), { kind: 'stone', place: 'supply' })
  const made = addMethod(def, { on: { on: 'game' }, name: 'Place' })
  return { def: made, method: made.actions.at(-1)!.id }
}

describe('a first build', () => {
  it('offers a space the method has not asked for, and asks for it when chosen', () => {
    const { def, method } = game()
    const at = atFor(def, `actions.${method}`)
    const offered = moveWheres(def, at).find(o => o.words === 'a space on Board (asks the player)')!
    const next = offered.make!(def)
    expect(next.actions.find(a => a.id === method)!.params).toHaveLength(1)
    expect(moveWheres(next, atFor(next, `actions.${method}`)).some(o => o.words.includes('asks the player'))).toBe(false)
  })

  it('marks a method that never ends the turn, until it does', () => {
    const { def, method } = game()
    expect(turnStays(def, method)).toBe(true)
    const ended: Def = { ...def, actions: def.actions.map(a => ({ ...a, effect: writeRuleset([{ kind: 'do', do: { do: 'pass', next: 'usual' } }]) })) }
    expect(turnStays(ended, method)).toBe(false)
  })

  it('names the line that refuses', () => {
    const { def } = game()
    expect(ruledOut(def)).toBe('Place: nothing to choose')
    const refusing: Def = { ...def, actions: [writeMethod(def.actions[0]!, [{ kind: 'refuse', cond: { join: 'and', tests: [{ t: 'near', rel: 'corner', space: ref('target'), offsets: [] }] }, message: 'No' }])] }
    expect(ruledOut(refusing)).toContain(`Place, line 1:`)
  })

  it('keeps a corner test and a bracketed group as they were written', () => {
    const corner = { t: 'near' as const, rel: 'corner' as const, space: ref('target'), offsets: [] }
    const line: Line = { kind: 'if', cond: { join: 'and', tests: [corner, { t: 'group', join: 'or', tests: [corner, corner] }] }, then: [{ do: 'pass', next: 'usual' }] }
    const ast = writeRuleset([line])
    const read = readRuleset(ast)
    expect((read[0] as Extract<Line, { kind: 'if' }>).cond.tests.map(t => t.t)).toEqual(['near', 'group'])
    expect(same(writeRuleset(read), ast)).toBe(true)
  })
})

describe('a card compared with the top of a pile', () => {
  let def = addPlace(blank('High'), { name: 'Deck', each: false, sees: 'nobody' })
  def = addPlace(def, { name: 'Pile', each: false, sees: 'everyone' })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner' })
  def = addKind(def, { name: 'Card' })
  const card = def.components[0]!.id
  def = startIn(def, { kind: card, place: 'deck' })
  def = addProperty(def, { kind: card, name: 'number', type: 'number' })
  def = addProperty(def, { on: 'player', name: 'Points', type: 'number', start: 0 })
  def = addMethod(def, { on: { on: 'piece', id: card }, name: 'Play', from: 'hand' })

  it('reads "number of the top Card of Pile", each part picked without losing another', () => {
    const at = atFor(def, 'actions.play')
    let line: Line = verbs(at).find(o => o.words === 'If…')!.apply()
    const parts = () => testParts({ def, at }, (line as Extract<Line, { kind: 'if' }>).cond.tests[0]!).filter(p => typeof p !== 'string' && 'slot' in p)
    const choose = (label: string, words: string) => {
      const part = parts().find(p => typeof p !== 'string' && 'label' in p && p.label === label) as Extract<Part, { slot: 'pick' | 'value' }>
      const options = part.slot === 'pick' ? part.options(def) : part.options()
      const found = options.find(o => o.words === words)
      if (!found) throw new Error(`no ${words} among ${options.map(o => o.words).join(' | ')}`)
      line = found.apply(line, 0)
    }
    choose('What is tested', "this Card's number")
    choose('Compare', '>')
    choose('Compared with', "a Card's number")
    choose('Which piece', 'the top Card of Pile')
    expect(lineWords(def, line, at)).toContain("this Card's number > number of the top Card of Pile")
    expect(parts().map(p => (p as { label?: string }).label)).toEqual(['What is tested', 'Compare', 'Compared with', 'Which piece', 'add a filter to Cards in Pile'])
  })

  it('lets the amount be chosen before what it is added to', () => {
    const at = atFor(def, 'actions.play')
    const line = verbs(at).find(o => o.words === 'Add')!.apply() as Extract<Line, { kind: 'do' }>
    const amount = doParts({ def, at, line }, line.do).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value') as Extract<Part, { slot: 'value' }>
    expect(amount.options().map(o => o.words)).toContain("this Card's number")
  })

  it('deals to each player in one pick', () => {
    const at = atFor(def, 'setup')
    const line = verbs(at).find(o => o.words === 'Move')!.apply()
    const made = moveWheres(def, at).find(o => o.words === 'each player’s Hand')!.apply(line, 0)
    expect(lineWords(def, made, at)).toContain('For each player (they) → Move')
  })
})

describe('a hand nothing is ever put into', () => {
  let def = addPlace(blank('Deal'), { name: 'Deck', each: false, sees: 'nobody' })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner' })
  def = startIn(addKind(def, { name: 'Card' }), { kind: 'card', place: 'deck' })
  def = addMethod(def, { on: { on: 'piece', id: 'card' }, name: 'Play', from: 'hand' })

  it('is said, with where to deal, until something moves there', () => {
    expect(problems(def, []).map(p => p.words)).toEqual(['Hand is empty — deal in Game › Game starts', 'Play does nothing yet'])
    const at = atFor(def, 'setup')
    type Each = { kind: 'do'; do: { do: 'each'; lines: Line[] } }
    const line = moveWheres(def, at).find(o => o.words === 'each player’s Hand')!.apply(verbs(at).find(o => o.words === 'Move')!.apply(), 0) as unknown as Each
    const inner = line.do.lines[0] as Extract<Line, { kind: 'do' }>
    const what = doParts({ def, at, line: inner }, inner.do).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === 'What moves') as Extract<Part, { slot: 'pick' }>
    const dealt: Line = { ...line, do: { ...line.do, var: 'each', each: { op: 'ref', name: 'players' }, lines: [what.options(def).find(o => o.words === 'the top Card of Deck')!.apply(inner, 0)] } as never }
    expect(problems(setRuleset(def, { ref: 'setup', lines: [dealt] }), []).map(p => p.words)).toEqual(['Play does nothing yet'])
  })
})

describe('a newcomer finding their way', () => {
  it('lists the verbs under a few headings', () => {
    expect([...new Set(verbs({ ruleset: 'setup' } as unknown as Parameters<typeof verbs>[0], undefined, { phases: [1, 2], zones: [] } as never).map(o => o.group))]).toEqual(['Check', 'Change', 'Move', 'Flow'])
  })

  it('leaves how a place is laid out alone when there comes to be one for each player', () => {
    const def = addPlace(blank('g'), { name: 'Hand', each: false, sees: 'everyone', layout: 'row' })
    const out = setPlace(def, { id: def.zones[0]!.id, each: true })
    expect('def' in out && out.def.zones[0]).toMatchObject({ scope: 'player', layout: 'row' })
  })
})
