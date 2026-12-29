// "For each row of Field": a board's spaces fall into the different values of what they have, and each is gone through.
import { describe, expect, it } from 'vitest'
import fieldClaim from './__fixtures__/field-claim.json'
import { writeRuleset, readRuleset, type Line } from './model/lines'
import { FORM } from './model/forms'
import { HOLE, get } from './model/ast'
import { atFor, conditionLefts, doParts, inEach, lineWords, needs, values, type Part } from './model/reach'
import { linesOf, setRuleset, type Def } from './model/objects'

const AT = 'actions.placeOnTheField'
const def = fieldClaim as unknown as Def
const slot = (parts: Part[], label: string) => parts.flatMap(p => (typeof p !== 'string' && 'row' in p ? p.row : [p])).find(p => typeof p !== 'string' && 'slot' in p && 'label' in p && p.label === label) as Extract<Part, { slot: 'pick' }>

describe('the different values of a space property', () => {
  const at = atFor(def, AT)
  const each: Line = { kind: 'do', do: { do: 'each', var: 'each', each: undefined as never, lines: [] } }
  const offered = slot(doParts({ def, at }, each.kind === 'do' ? each.do : (undefined as never)), 'Each').options(def)
  const rows = offered.find(o => o.words === 'each row of Field')!

  it('are offered by For each: rows and columns of a board', () => {
    expect(offered.map(o => o.words)).toEqual(expect.arrayContaining(['each row of Field', 'each column of Field']))
  })

  it('are said, read back from what is stored, and compared with inside', () => {
    const chosen = rows.apply(each, 0) as Extract<Line, { kind: 'do' }>
    const loop = chosen.do as Extract<Line, { kind: 'do' }>['do'] & { do: 'each' }
    const inside = inEach(at, loop.each)
    expect(values(def, inside, 'number').map(o => o.words)).toContain('that row')
    const set = conditionLefts(def, inside).find(o => o.words === 'Markers on Field')
    expect(set).toBeDefined()
    loop.lines = [{ kind: 'do', do: { do: 'pass', next: 'usual' } }]
    expect(lineWords(def, chosen, at)).toBe('For each row of Field → End the turn, next: the next player')
    expect(readRuleset(writeRuleset([chosen]))).toEqual([chosen])
    expect(needs(def, { kind: 'do', do: { ...loop, lines: [] } }, at)).toBe('a line inside')
    expect(linesOf(setRuleset(def, { ref: AT, lines: [chosen] }), AT)).toEqual([chosen])
  })

  it('has every set of pieces in a place to find the only player with the most in', () => {
    const player = FORM['only-owner']!.write({ set: HOLE })
    const set = slot(doParts({ def, at }, { do: 'set', how: 'add', target: get(player, 'rowsWon'), value: 1 }), 'Which')
    expect(set.options(def).map(o => o.words)).toEqual(expect.arrayContaining(['Markers anywhere', 'Markers on Field']))
  })
})
