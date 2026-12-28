// What three first-time designers asked for, built by the choices they were offered.
import { conditionLefts, doParts, testParts } from '../testkit/options'
import { describe, expect, it } from 'vitest'
import { addKind, addMethod, addPlace, blank, linesOf, setPick, setRuleset, startIn, type Def } from './model/objects'
import { atFor, lineWords, verbs, type Option } from './model/reach'
import type { Line } from './model/lines'

const slots = (def: Def, ref: string, line: Line, test: number) => testParts({ def, at: atFor(def, ref) }, (line as Extract<Line, { kind: 'where' }>).cond.tests[test]!)
const choose = (def: Def, parts: ReturnType<typeof testParts>, label: string, words: RegExp, line: Line, i = 0): Line => {
  // A filter's slots come after the test's own, under the same labels: the last is meant.
  const slot = parts.filter(p => typeof p !== 'string' && 'slot' in p && 'label' in p && p.label === label).at(label === 'There is, or the number of' ? 0 : -1)
  if (!slot || typeof slot === 'string' || !('slot' in slot) || (slot.slot !== 'pick' && slot.slot !== 'value')) throw new Error(`no ${label}`)
  const options = (slot.slot === 'pick' ? slot.options(def) : slot.options()) as Option[]
  const found = options.find(o => words.test(o.words))
  if (!found) throw new Error(`no ${words} in ${options.map(o => o.words).join(' | ')}`)
  return found.apply(line, i)
}
const does = (def: Def, ref: string, line: Line, at: number, label: string, words: RegExp) =>
  choose(def, doParts({ def, at: atFor(def, ref), line }, (line as Extract<Line, { kind: 'do' }>).do), label, words, line, at)

function frogs(): Def {
  let def = addPlace(blank('g'), { name: 'Board', each: false, sees: 'everyone', layout: 'hex', rows: 5, cols: 5 })
  def = startIn(addKind(def, { name: 'Frog' }), { kind: 'frog', place: 'board', each: true })
  def = addMethod(def, { on: { on: 'piece', id: 'frog' }, name: 'Jump', from: 'board' })
  return (setPick(def, { method: 'jump', pick: 'target', place: 'board', kind: '' }) as { def: Def }).def
}

describe('jumping over a neighbour on a hex board', () => {
  it('is a space two away in a straight line with an enemy between, and the piece between can be removed', () => {
    let def = frogs()
    const at = 'where.jump'
    let line: Line = { kind: 'where', cond: { join: 'and', tests: [] } }
    line = conditionLefts(def, atFor(def, at)).find(o => o.words === 'where the chosen space is')!.apply(line, 0)
    line = choose(def, slots(def, at, line, 0), 'Where it is', /in a line from/, line)
    line = choose(def, slots(def, at, line, 0), 'How far', /exactly/, line)
    line = { ...line, cond: { join: 'and', tests: [...(line as Extract<Line, { kind: 'where' }>).cond.tests, { t: 'cmp', left: { op: 'ref', name: '?' }, op: '==', right: { op: 'ref', name: '?' } }] } } as Line
    line = conditionLefts(def, atFor(def, at)).find(o => /space between/.test(o.words))!.apply(line, 1)
    line = choose(def, slots(def, at, line, 1), 'There is, or the number of', /there is a/, line, 1)
    const filter = slots(def, at, line, 1).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'button')
    line = (filter as { option: Option }).option.apply(line, 1)
    line = choose(def, slots(def, at, line, 1), 'What is tested', /owner/, line, 1)
    line = choose(def, slots(def, at, line, 1), 'Compare', /is not/, line, 1)
    line = choose(def, slots(def, at, line, 1), 'Compared with', /^me$/, line, 1)
    def = setRuleset(def, { ref: at, lines: [line] })
    const words = lineWords(def, linesOf(def, at)[0]!, atFor(def, at))
    expect(words).toContain('in a line from this Frog')
    expect(words).toContain('there is a Frog on the space between')

    const act = 'actions.jump'
    let remove: Line = verbs(atFor(def, act)).find(o => o.words === 'Remove')!.apply()
    remove = does(def, act, remove, 0, 'What goes', /Frogs on the space between.* where /)
    expect(lineWords(def, remove, atFor(def, act))).toMatch(/^Remove Frog on the space between .* where owner is not me/)
    def = setRuleset(def, { ref: act, lines: [remove] })
    expect(linesOf(def, act)).toEqual([remove])
    expect(JSON.stringify(def.actions[0]!.effect)).toContain('"fn":"destroy"')
  })
})

describe('turning every card back', () => {
  it('a board is offered to be turned or removed, not to be moved', () => {
    let def = addPlace(blank('g'), { name: 'Grid', each: false, sees: 'everyone', layout: 'square', rows: 3, cols: 4 })
    def = startIn(addKind(def, { name: 'Card' }), { kind: 'card', place: 'grid', each: false })
    def = addMethod(def, { on: { on: 'piece', id: 'card' }, name: 'Turn over', from: 'grid' })
    const at = 'actions.turnOver'
    const offered = (verb: string) => {
      const line = verbs(atFor(def, at)).find(o => o.words === verb)!.apply()
      const d = (line as Extract<Line, { kind: 'do' }>).do
      const slot = doParts({ def, at: atFor(def, at), line }, d).find(p => typeof p !== 'string' && 'slot' in p && (p.slot === 'pick' || p.slot === 'value')) as { options: (def: Def) => Option[] }
      return slot.options(def).map(o => o.words)
    }
    expect(offered('Turn face up or down')).toContain('everything on Grid')
    expect(offered('Remove')).toContain('everything on Grid')
    expect(offered('Move')).not.toContain('everything on Grid')
  })
})
