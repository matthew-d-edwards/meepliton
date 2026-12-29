// Blocks nest, every count takes any number, spaces are a set, and a piece's own space is in reach.
import { forEachSets, moveWhats, moveWheres } from '../../testkit/options'
import { conditionLefts, doParts } from '../../testkit/options'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { call, ref } from './ast'
import { unfinished, type Do, type Line } from './lines'
import { atFor, inEach, lineWords, needs, verbs, type Part } from './reach'
import { allRefs, linesOf, setRuleset, type Def } from './objects'

const game = (name: string) => JSON.parse(readFileSync(new URL(`../__built__/${name}.json`, import.meta.url), 'utf8')) as Def
const named = <O extends { words: string }>(all: O[], words: string): O => {
  const found = all.find(o => o.words === words)
  if (!found) throw new Error(`No “${words}” among: ${all.map(o => o.words).join(' | ')}`)
  return found
}

describe('nesting', () => {
  it('puts a For each inside an If and reads it back', () => {
    const def = game('coin-or-power')
    const at = atFor(def, 'actions.endTurn')
    const test = named(conditionLefts(def, at), 'my Coins this turn').apply(named(verbs(at), 'If…').apply())
    let line: Line = test.kind === 'if' ? { ...test, cond: { join: 'and', tests: [{ t: 'cmp', left: (test.cond.tests[0] as unknown as { left: never }).left, op: '>', right: 0 }] } } : test
    line = named(verbs(at, line), 'For each').apply(line, 0)
    expect(needs(def, line, at)).toBe('what to go through')
    line = named(forEachSets(def, at), 'each player').apply(line, 0)
    expect(needs(def, line, at)).toBe('a line inside')
    const each = (line as Extract<Line, { kind: 'if' }>).then[0] as Extract<Extract<Line, { kind: 'do' }>['do'], { do: 'each' }>
    const inner = inEach(at, each.each)
    each.lines = [named(moveWheres(def, inner), 'their Hand').apply(named(moveWhats(def, inner), 'the top Item of Draw pile').apply())]
    expect(unfinished(line)).toBe(false)
    const next = setRuleset(def, { ref: 'actions.endTurn', lines: [line] })
    expect(linesOf(next, 'actions.endTurn')).toEqual([line])
    expect(lineWords(next, line, at)).toBe("If my Coins this turn > 0 → For each player (they) → Move the top Item of Draw pile to their Hand")
  })

  it('names an inner one of the same sort apart from the outer one', () => {
    const def = game('coin-or-power')
    const at = atFor(def, 'setup')
    const inner = inEach(at, ref('players'))
    expect(forEachSets(def, inner).map(o => o.words)).toContain('each player')
    expect(moveWheres(def, inEach(inner, ref('players'))).map(o => o.words)).toEqual(expect.arrayContaining(["each player's Hand", "each second player's Hand"]))
  })
})

describe('any number, any set, its own space', () => {
  const def = game('harvest')

  it('goes through the spaces of a board and asks what is on each', () => {
    const at = atFor(def, 'setup')
    const spaces = named(forEachSets(def, at), 'each space on Garden').apply()
    expect(spaces).toMatchObject({ do: { each: call('spaces', ref('garden')) } })
    const inner = inEach(at, call('spaces', ref('garden')))
    expect(conditionLefts(def, inner).map(o => o.words)).toEqual(expect.arrayContaining(["that space's Rich", 'Crops on that space', 'where that space is']))
    expect(conditionLefts(def, at).map(o => o.words)).toContain('spaces on Garden')
  })

  it('takes a worked-out number where a count was typed', () => {
    const at = atFor(def, 'actions.plant')
    const taken = named(moveWhats(def, at), 'the top Crop of Sack').apply() as Extract<Line, { kind: 'do' }>
    const line: Line = { kind: 'do', do: { ...(taken.do as Extract<Do, { do: 'move' }>), top: 2 } }
    const slot = doParts({ def, at, line }, (line as Extract<Line, { kind: 'do' }>).do)
      .find((p): p is Extract<Part, { slot: 'value' }> => typeof p !== 'string' && 'slot' in p && p.slot === 'value' && p.label === 'How many')!
    const made = named(slot.options(), "the game's Growing").apply(line)
    expect(made).toMatchObject({ do: { top: ref('growing') } })
  })

  it("offers what the space under a method's own piece has, with no space to choose", () => {
    const at = atFor(def, 'actions.pick')
    expect(conditionLefts(def, at).map(o => o.words)).toContain("this Crop's space's Rich")
  })

  it('leaves every pinned line finished', () => {
    for (const name of ['coin-or-power', 'relay', 'gem-dash', 'hop', 'tally', 'harvest', 'lead', 'keeper', 'offer']) {
      const d = game(name)
      for (const at of allRefs(d)) expect(linesOf(d, at).filter(unfinished), `${name} ${at}`).toEqual([])
    }
  })
})
