import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ref, same } from './ast'
import { HOLE, readMethod, readRuleset, ready, writeMethod, writeRuleset, written, type Line } from './lines'
import type { Def } from './objects'
import {
  atFor, conditionLefts, endWinners, entryFor, forEachSets, literal, moveWhats, moveWheres, operatorsFor, reach, rightsFor,
  runTargets, setHows, setTargets, shufflePlaces, testSets, verbs, type At, type Option,
} from './reach'
import { lineWords } from './reach'

const def = JSON.parse(readFileSync(new URL('../__built__/coin-or-power.json', import.meta.url), 'utf8')) as Def
const play = atFor(def, 'actions.play')

let finished = 0

/** A finished line survives being written and read, as a line Studio understands; an unfinished one still reads. */
function roundTrips(made: Line, at: At): void {
  expect(lineWords(def, made, at)).not.toContain('undefined')
  const line: Line = made.kind === 'if' && made.then.length === 0 ? { ...made, stop: true } : made
  if (!ready(line)) return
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
      "the game's current player : player *",
      'Draw pile : place',
      'Discard : place',
    ])
  })

  it('has no me outside a method, and "each" only inside For each', () => {
    const rule = atFor(def, 'procedures.afterATurn')
    const words = (at: At) => reach(def, at).map(e => e.words)
    expect(words(rule)).toContain("the current player's Points")
    expect(words(rule)).not.toContain('me')
    expect(words(rule).some(w => w.startsWith('their'))).toBe(false)
    expect(words({ ...rule, loop: ref('players') })).toContain("that player's Hand")
    expect(words({ ...rule, loop: ref('drawPile') })).toContain("each Item's Cost")
  })

  it('offers a list exactly its values on the right', () => {
    const power = reach(def, play).find(e => e.words === "this Item's Power")!
    expect(rightsFor(def, play, power, 'test').map(o => o.words)).toEqual(['Gain 2 points', 'Draw a card', 'None'])
    expect(operatorsFor(power.type, play).map(o => o.words)).toEqual(['is', 'is not', 'is one of'])
  })

  it('starts every slot of a verb empty, and writes none of it until filled', () => {
    for (const verb of verbs(play)) {
      const line = verb.apply()
      if (verb.words === 'End the turn') expect(lineWords(def, line, play)).toBe('End the turn')
      else expect(written([line]), verb.words).toEqual([])
      expect(lineWords(def, line, play)).not.toContain(' 0')
    }
    expect(verbs(play).map(v => v.words)).toEqual(['If…', 'Refuse', 'Set', 'Add', 'Subtract', 'Move', 'Shuffle', 'Run', 'Raise', 'End the turn', 'End the game', 'For each'])
  })

  it('"End the turn" asks for the turn to pass once everything has happened', () => {
    const line = verbs(play).find(v => v.words === 'End the turn')!.apply()
    expect(writeRuleset([line])).toEqual([{ op: 'do', fn: 'finishTurn', args: [] }])
    expect(readRuleset(writeRuleset([line]))).toEqual([line])
    // Passing at once is still a line, read as the Set it is.
    const atOnce = readRuleset([{ op: 'assign', target: ref('current'), value: { op: 'call', fn: 'next', args: [ref('current')] } }])
    expect(lineWords(def, atOnce[0]!, play)).toBe("Set the game's current player to the next player")
  })

  it('does not offer the current player\'s places to move to while going through the players', () => {
    const setup = atFor(def, 'setup')
    const where = (at: At) => moveWheres(def, at).map(o => o.words)
    expect(where({ ...setup, loop: ref('players') })).toEqual(["that player's Hand", 'Draw pile', 'Discard', "the bottom of that player's Hand", 'the bottom of Draw pile', 'the bottom of Discard'])
    expect(where(setup)).toContain("the current player's Hand")
  })

  it('every option, applied, gives a line that round-trips', () => {
    finished = 0
    const check = (options: Option<unknown>[], at: At, line?: Line) => {
      for (const o of options) roundTrips(o.apply(line), at)
    }
    for (const id of ['actions.play', 'actions.endTurn', 'setup', 'procedures.afterATurn']) {
      for (const loop of [undefined, ref('players'), ref('drawPile')]) {
        const at: At = { ...atFor(def, id), loop }
        for (const left of conditionLefts(def, at)) {
          const first = left.apply()
          roundTrips(first, at)
          const chosen = left.ast
          // "any", "no" and "how many" are asked of each set in turn.
          const sets = chosen.t === 'any' || chosen.t === 'count' ? testSets(def, at, chosen).map(o => ({ test: o.ast, line: o.apply(first) })) : [{ test: chosen, line: first }]
          for (const { test, line } of sets) {
          if (test.t === 'any' || test.t === 'count') {
            const within = { ...at, within: test.set }
            for (const inner of conditionLefts(def, within)) {
              const about = inner.apply(line)
              const entry = entryFor(def, within, (inner.ast as { left: ReturnType<typeof ref> }).left)
              check([...operatorsFor(entry.type, within), ...rightsFor(def, within, entry, 'test')], within, about)
              if (entry.type === 'number') check([literal(within, 3, 'test')], within, about)
            }
            if (test.t === 'count') check([literal(at, 2, 'test')], at, line)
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
        for (const set of forEachSets(def, at)) roundTrips({ ...set.apply(), lines: [shufflePlaces(def, at)[0]!.apply()] } as Line, at)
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
