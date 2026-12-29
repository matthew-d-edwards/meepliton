import { endWinners, forEachSets, moveWhats, moveWheres, runTargets, setHows, setTargets, shufflePlaces } from '../../testkit/options'
import { conditionLefts, doParts, literal, operatorsFor, rightsFor, testParts } from '../../testkit/options'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isNode, ref, same, type Expr } from './ast'
import { HOLE, readMethod, readRuleset, unfinished, writeMethod, writeRuleset, written, type Line } from './lines'
import type { Def } from './objects'
import { atFor, entryFor, reach, needs, verbs, type At, type Option } from './reach'
import { lineWords, type Part } from './reach'
import { movesNowhere } from './boards'
import { allRefs, linesOf } from './objects'

const def = JSON.parse(readFileSync(new URL('../__built__/coin-or-power.json', import.meta.url), 'utf8')) as Def
const play = atFor(def, 'actions.play')

let finished = 0

/** A finished line survives being written and read, as a line Studio understands; an unfinished one still reads. */
function roundTrips(made: Line, at: At): void {
  expect(lineWords(def, made, at)).not.toContain('undefined')
  const line: Line = made.kind === 'if' && made.then.length === 0 ? { ...made, stop: true } : made
  if (unfinished(line)) return
  finished++
  if (line.kind === 'refuse') {
    const action = writeMethod(def.actions[1]!, [line])
    expect(readMethod(action)).toEqual([line])
  } else {
    const ast = writeRuleset([line])
    const read = readRuleset(ast)
    expect(read[0]!.kind, JSON.stringify(ast)).toBe(line.kind)
    expect(same(writeRuleset(read), ast)).toBe(true)
  }
  expect(lineWords(def, line, at)).not.toContain('Advanced')
}

describe('reach', () => {
  it('offers Item · Play exactly this', () => {
    expect(reach(def, play).map(e => `${e.words} : ${e.type}${e.writable ? ' *' : ''}`)).toEqual([
      'this Item : piece',
      "this Item's Name : text",
      "this Item's Cost : number",
      "this Item's Coins : number",
      "this Item's Power : list",
      "this Item's owner : player",
      'me : player',
      'my Points : number *',
      'my Coins this turn : number *',
      'my Hand : place',
      "the current player : player",
      'Draw pile : place',
      'Discard : place',
      // A piece pointed to; which one is chosen beside it.
      "an Item's Name : text",
      "an Item's Cost : number",
      "an Item's Coins : number",
      "an Item's Power : list",
      "an Item's owner : player",
    ])
  })

  it('says me for whoever moved, and "their" only inside For each', () => {
    const rule = atFor(def, 'procedures.afterATurn')
    const words = (at: At) => reach(def, at).map(e => e.words)
    expect(words(rule)).toContain("the current player's Points")
    expect(reach(def, rule).find(e => e.words === 'my Points')!.path).toMatchObject({ target: { name: 'actor' } })
    expect(words(rule).some(w => w.startsWith('their'))).toBe(false)
    expect(words({ ...rule, loops: [ref('players')] })).toContain('their Hand')
    expect(words({ ...rule, loops: [ref('drawPile')] })).toContain("that Item's Cost")
  })

  it('offers a list exactly its values on the right', () => {
    const power = reach(def, play).find(e => e.words === "this Item's Power")!
    expect(rightsFor(def, play, power, 'test').map(o => o.words)).toEqual(['Gain 2 points', 'Draw a card', 'None', "an Item's Power"])
    expect(operatorsFor(power.type, play).map(o => o.words)).toEqual(['is', 'is not', 'is one of', 'is not one of'])
  })

  it('starts every slot of a verb empty, and writes none of it until filled', () => {
    for (const verb of verbs(play)) {
      const line = verb.apply()
      expect(written([line]), verb.words).toEqual([])
      expect(lineWords(def, line, play)).not.toContain(' 0')
    }
    expect(verbs(play).map(v => v.words)).toEqual(['If…', 'Refuse when… (checked first)', 'Set', 'Add', 'Subtract', 'Move', 'Remove', 'Turn face up or down', 'Shuffle', 'Run', 'Raise', 'End the turn', 'A player loses', 'End the game', 'For each'])
  })

  it('"End the turn" asks for the turn to pass once everything has happened', () => {
    const asked = verbs(play).find(v => v.words === 'End the turn')!.apply()
    // Who goes next is always chosen.
    expect(needs(def, asked, play)).toBe('who is next')
    const line = (doParts({ def, at: play }, (asked as Extract<Line, { kind: 'do' }>).do)[1] as Extract<Part, { slot: 'pick' }>).options(def)[0]!.apply(asked)
    expect(writeRuleset([line])).toEqual([{ op: 'do', fn: 'finishTurn', args: [] }])
    expect(readRuleset(writeRuleset([line]))).toEqual([line])
    // Passing at once is still a line, read as the Set it is.
    const atOnce = readRuleset([{ op: 'assign', target: ref('current'), value: { op: 'call', fn: 'next', args: [ref('current')] } }])
    expect(lineWords(def, atOnce[0]!, play)).toBe("End the turn, next: the next player after the current player")
  })

  it('does not offer the current player\'s places to move to while going through the players', () => {
    const setup = atFor(def, 'setup')
    const where = (at: At) => moveWheres(def, at).map(o => o.words)
    expect(where({ ...setup, loops: [ref('players')] })).toEqual(['their Hand', 'Draw pile', 'Discard', 'the bottom of their Hand', 'the bottom of Draw pile', 'the bottom of Discard'])
    expect(where(setup)).toContain("the current player's Hand")
  })

  it('every option, applied, gives a line that round-trips', () => {
    finished = 0
    const check = (options: Option<unknown>[], at: At, line?: Line) => {
      for (const o of options) roundTrips(o.apply(line), at)
    }
    for (const id of ['actions.play', 'actions.endTurn', 'setup', 'procedures.afterATurn']) {
      for (const loop of [undefined, ref('players'), ref('drawPile')]) {
        const at: At = { ...atFor(def, id), ...(loop ? { loops: [loop] } : {}) }
        for (const left of conditionLefts(def, at)) {
          const first = left.apply()
          roundTrips(first, at)
          const chosen = left.ast
          // "any", "no" and "how many" are asked of each set in turn.
          const sets = chosen.t !== 'any' ? [{ test: chosen, line: first }]
            : (testParts({ def, at }, chosen)[0] as Extract<Part, { slot: 'pick' }>).options(def).map(o => {
              const line = o.apply(first)
              return { test: (line as Extract<Line, { kind: 'if' }>).cond.tests[0]!, line }
            })
          for (const { test, line } of sets) {
          const counts = test.t === 'cmp' && isNode(test.left) && test.left.op === 'call' && test.left.fn === 'count' && test.left.args.length === 2
          if (test.t === 'any' || counts) {
            const within = { ...at, within: test.t === 'any' ? test.set : (test.left as { args: Expr[] }).args[0]! }
            for (const inner of conditionLefts(def, within)) {
              const about = inner.apply(line)
              const entry = entryFor(def, within, (inner.ast as { left: ReturnType<typeof ref> }).left)
              check([...operatorsFor(entry.type, within), ...rightsFor(def, within, entry, 'test')], within, about)
              if (entry.type === 'number') check([literal(within, 3, 'test')], within, about)
            }
            if (counts) check([literal(at, 2, 'test')], at, line)
          } else if (test.t === 'cmp') {
            const entry = entryFor(def, at, test.left)
            const rights = rightsFor(def, at, entry, 'test')
            check(rights, at, line)
            if (entry.type === 'number') check([literal(at, 3, 'test')], at, line)
            if (rights[0]) check(operatorsFor(entry.type, at), at, rights[0].apply(line))
          }
          check(endWinners(def, at, line), at, line)
          }
        }
        for (const target of setTargets(def, at)) {
          const line = target.apply()
          roundTrips(line, at)
          const rights = rightsFor(def, at, target.entry, 'set')
          check(rights, at, line)
          if (target.entry.type === 'number') check([literal(at, 3, 'set')], at, line)
          if (rights[0]) check(setHows(target.entry), at, rights[0].apply(line))
        }
        for (const what of moveWhats(def, at)) check(moveWheres(def, at), at, what.apply())
        check([...shufflePlaces(def, at), ...runTargets(def, at), ...endWinners(def, at)], at)
        for (const set of forEachSets(def, at)) roundTrips({ kind: 'do', do: { ...(set.apply() as Extract<Line, { kind: 'do' }>).do, lines: [shufflePlaces(def, at)[0]!.apply()] } } as Line, at)
      }
    }
    expect(finished).toBeGreaterThan(400)
  })

  it('keeps no value when "is one of" follows a comparison with another property', () => {
    const power = reach(def, play).find(e => e.words === "this Item's Power")!
    const line = conditionLefts(def, play).find(o => o.words === power.words)!.apply()
    const other: Line = { ...(line as Extract<Line, { kind: 'if' }>), cond: { join: 'and', tests: [{ t: 'cmp', left: power.path, op: '==', right: ref('last') }] } }
    const made = operatorsFor('list', play)[2]!.apply(other)
    expect(made.kind === 'if' && made.cond.tests[0]).toMatchObject({ t: 'oneOf', of: [] })
    expect(written([{ ...made as Extract<Line, { kind: 'if' }>, stop: true }])).toEqual([])
  })

  it('takes several values for "is one of"', () => {
    const power = reach(def, play).find(e => e.words === "this Item's Power")!
    const start = conditionLefts(def, play).find(o => o.words === power.words)!.apply()
    const none = operatorsFor('list', play)[2]!.apply(start)
    expect(none.kind === 'if' && none.cond.tests[0]).toMatchObject({ t: 'oneOf', of: [] })
    const several = literal(play, 'None', 'test').apply(literal(play, 'Draw a card', 'test').apply(none))
    expect(lineWords(def, several, play)).toBe('If this Item\'s Power is one of “Draw a card”, “None” → ')
    expect(start.kind === 'if' && start.cond.tests[0]).toMatchObject({ right: HOLE })
    roundTrips(several, play)
  })
})

describe('set tests', () => {
  const dash = JSON.parse(readFileSync(new URL('../__built__/gem-dash.json', import.meta.url), 'utf8')) as Def
  const step = dash.actions.find(x => x.label === 'Step')!
  const at = atFor(dash, `where.${step.id}`)
  const nowhere: Line = { kind: 'where', cond: { join: 'and', tests: [] } }
  const button = (line: Line, label: string) => {
    const test = (line as Extract<Line, { kind: 'where' }>).cond.tests[0]!
    return testParts({ def: dash, at }, test).find((p): p is Extract<Part, { slot: 'button' }> => typeof p !== 'string' && 'slot' in p && p.slot === 'button' && p.label === label)!
  }
  /** The choice on the left, then what is asked of it, then (to count) = 0. */
  function made(left: string, how?: string): Line {
    let line = conditionLefts(dash, at).find(o => o.words === left)!.apply(nowhere)
    const test = () => (line as Extract<Line, { kind: 'where' }>).cond.tests[0]!
    if (how) line = testParts({ def: dash, at }, test()).flatMap(p => (typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && /^(There is|Where it is)/.test(p.label) ? p.options(dash) : [])).find(o => o.words === how)!.apply(line)
    if (how?.includes('how many') || how === 'the number of' || test().t === 'cmp') line = literal(at, 0, 'test').apply(operatorsFor('number', at)[0]!.apply(line))
    return line
  }

  it.each([
    ['Gems on Field', 'there is no', 'there is no Gem on Field'],
    ['Gems on Field', 'there is a', 'there is a Gem on Field'],
    ['Gems on Field', 'the number of', 'there is no Gem on Field'],
    ['Pawns on the chosen space', 'there is a', 'there is a Pawn on the chosen space'],
    ['Pawns on the chosen space', 'there is no', 'there is no Pawn on the chosen space'],
    ['Gems anywhere', 'there is no', 'there is no Gem anywhere'],
  ])('%s, %s, is finished with no filter', (left, how, words) => {
    const line = made(left, how)
    expect(unfinished(line)).toBe(false)
    expect(lineWords(dash, line, at)).toBe(`A space where ${words}`)
    const stmt = writeRuleset([{ kind: 'if', cond: (line as Extract<Line, { kind: 'where' }>).cond, then: [], stop: true }])
    expect(writeRuleset(readRuleset(stmt))).toEqual(stmt)
    expect(readRuleset(stmt)[0]!.kind).toBe('if')
  })

  it('takes a filter and gives it up again, keeping the test', () => {
    const line = made('Gems on Field', 'there is no')
    const filtered = button(line, 'add a filter to Gems on Field').option.apply(line, 0)
    expect(unfinished(filtered)).toBe(true)
    expect(button(filtered, 'add a filter to Gems on Field')).toBeUndefined()
    expect(button(filtered, 'Remove test 1 of the filter of Gems on Field').option.apply(filtered, 0)).toEqual(line)
  })

  it('says a count of 0 as there is no, however it was chosen', () => {
    const line = made('Pawns on the chosen space', 'the number of')
    expect(lineWords(dash, line, at)).toBe('A space where there is no Pawn on the chosen space')
  })

  it('leaves every line of the pinned games finished', () => {
    for (const name of ['coin-or-power', 'relay', 'gem-dash']) {
      const game = JSON.parse(readFileSync(new URL(`../__built__/${name}.json`, import.meta.url), 'utf8')) as Def
      for (const ref of allRefs(game)) expect(linesOf(game, ref).filter(unfinished), `${name} ${ref}`).toEqual([])
    }
  })

  it('marks a method that picks a space and never moves there', () => {
    expect(dash.actions.filter(movesNowhere)).toEqual([])
    expect(movesNowhere({ ...step, effect: (step.effect as unknown[]).slice(1) as never })).toBe(true)
  })
})
