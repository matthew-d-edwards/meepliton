import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ref, same } from './ast'
import { readMethod, readRuleset, writeMethod, writeRuleset, type Line } from './lines'
import type { Def } from './objects'
import {
  atFor, conditionLefts, endWinners, entryFor, exitsFor, forEachSets, literal, moveWhats, moveWheres, operatorsFor, reach, rightsFor,
  runTargets, setHows, setTargets, shufflePlaces, type At, type Option,
} from './reach'
import { lineWords } from './words'

const def = JSON.parse(readFileSync(new URL('../__built__/coin-or-power.json', import.meta.url), 'utf8')) as Def
const play = atFor(def, 'actions.play')

/** The line survives being written and read, as a line Studio understands. */
function roundTrips(line: Line, at: At): void {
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
  expect(lineWords(def, line, at)).not.toContain('undefined')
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
    expect(words({ ...rule, loop: ref('players') })).toContain('their Hand')
    expect(words({ ...rule, loop: ref('drawPile') })).toContain("each Item's Cost")
  })

  it('offers a list exactly its values on the right', () => {
    const power = reach(def, play).find(e => e.words === "this Item's Power")!
    expect(rightsFor(def, play, power, 'test').map(o => o.words)).toEqual(['Gain 2 points', 'Draw a card', 'None'])
    expect(operatorsFor(power.type, play).map(o => o.words)).toEqual(['is', 'is not', 'is one of'])
  })

  it('every option, applied, gives a line that round-trips', () => {
    let tried = 0
    const check = (options: Option<unknown>[], at: At, line?: Line) => {
      for (const o of options) {
        const made = o.apply(line)
        roundTrips(made, at)
        tried++
      }
    }
    for (const id of ['actions.play', 'actions.endTurn', 'setup', 'procedures.afterATurn']) {
      for (const loop of [undefined, ref('players'), ref('drawPile')]) {
        const at: At = { ...atFor(def, id), loop }
        for (const left of conditionLefts(def, at)) {
          const line = left.apply()
          roundTrips(line, at)
          const test = left.ast
          const within = test.t === 'any' || test.t === 'count' ? { ...at, within: test.set } : null
          if (within) {
            for (const inner of conditionLefts(def, within)) roundTrips(inner.apply(line), at)
            const entry = entryFor(def, within, (conditionLefts(def, within)[0]!.ast as { left: ReturnType<typeof ref> }).left)
            for (const o of [...operatorsFor(entry.type, within), ...rightsFor(def, within, entry, 'test')]) roundTrips(o.apply(conditionLefts(def, within)[0]!.apply(line)), at)
          } else if (test.t === 'cmp') {
            const entry = entryFor(def, at, test.left)
            check(operatorsFor(entry.type, at), at, line)
            check(rightsFor(def, at, entry, 'test'), at, line)
          }
          check([...exitsFor(at, { lines: [line], index: 0 }), ...endWinners(def, at, line)], at, line)
        }
        for (const target of setTargets(def, at)) {
          const line = target.apply()
          roundTrips(line, at)
          check([...setHows(target.entry), ...rightsFor(def, at, target.entry, 'set')], at, line)
          if (target.entry.type === 'number') check([literal(at, 3, 'set')], at, line)
        }
        for (const what of moveWhats(def, at)) check(moveWheres(def, at), at, what.apply())
        check([...shufflePlaces(def, at), ...runTargets(def, at), ...forEachSets(def, at), ...endWinners(def, at)], at)
      }
    }
    expect(tried).toBeGreaterThan(500)
  })

  it('takes several values for "is one of"', () => {
    const power = reach(def, play).find(e => e.words === "this Item's Power")!
    const start = conditionLefts(def, play).find(o => o.words === power.words)!.apply()
    const several = literal(play, 'None', 'test').apply(operatorsFor('list', play)[2]!.apply(start))
    expect(lineWords(def, several, play)).toBe('If this Item\'s Power is one of “Gain 2 points”, “None” → ')
    roundTrips(several, play)
  })
})
