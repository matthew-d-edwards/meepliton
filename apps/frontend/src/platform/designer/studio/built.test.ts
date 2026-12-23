// The spec's worked examples 1 and 2 (object-model.md), built from Blank with only the commands and slot options the UI calls.
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ref } from './model/ast'
import { readMethod, readScript, type Line } from './model/lines'
import { addColumn, addKind, addMethod, addPlace, addProperty, addRuleset, blank, objects, setRows, setRuleset, type Def } from './model/objects'
import {
  atFor, conditionLefts, endWinners, entryFor, exitsFor, forEachSets, literal, moveCount, moveWhats, moveWheres, operatorsFor,
  refuseWith, rightsFor, runTargets, setHows, setTargets, shufflePlaces, type At, type Option,
} from './model/reach'
import { lineWords } from './model/words'

const FILE = new URL('./__built__/coin-or-power.json', import.meta.url)
const GAIN = 'Gain 2 points'
const DRAW = 'Draw a card'

function pick<O extends Option<unknown>>(options: O[], words: string): O {
  const found = options.find(o => o.words === words)
  if (!found) throw new Error(`No “${words}” among: ${options.map(o => o.words).join(' | ')}`)
  return found
}

/** A line made by applying choices one after another. */
const line = (...steps: ((l?: Line) => Line)[]): Line => steps.reduce<Line | undefined>((l, step) => step(l), undefined)!

function build(): { def: Def; lines: Record<string, Line[]> } {
  let def = blank('Coin or Power')
  def = addKind(def, { name: 'Item' })
  const kind = def.components[0]!.id
  def = addColumn(def, { kind, name: 'Name', type: 'text' })
  def = addColumn(def, { kind, name: 'Cost', type: 'number' })
  def = addColumn(def, { kind, name: 'Coins', type: 'number' })
  def = addColumn(def, { kind, name: 'Power', type: 'list', values: [GAIN, DRAW, 'None'] })
  const rows: [string, number, number, string][] = [
    ['Acorn', 1, 1, 'None'], ['Bell', 2, 1, GAIN], ['Candle', 2, 2, 'None'], ['Drum', 3, 1, DRAW],
    ['Ember', 3, 2, GAIN], ['Flask', 4, 2, DRAW], ['Gear', 1, 1, DRAW], ['Harp', 4, 3, 'None'],
    ['Ink', 2, 1, DRAW], ['Jar', 3, 3, 'None'], ['Kite', 5, 2, GAIN], ['Lamp', 2, 1, GAIN],
  ]
  def = setRows(def, { kind, rows: rows.map(([name, cost, coins, power]) => ({ name, cost, coins, power })) })
  def = addPlace(def, { name: 'Draw pile', each: false, sees: 'nobody', startsWith: kind })
  def = addPlace(def, { name: 'Discard', each: false, sees: 'everyone' })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner' })
  def = addProperty(def, { on: 'player', name: 'Points', type: 'number', start: 0 })
  def = addProperty(def, { on: 'player', name: 'Coins this turn', type: 'number', start: 0 })
  const hand = def.zones[2]!.id
  def = addMethod(def, { on: { on: 'piece', id: kind }, name: 'Spend', from: hand })
  def = addMethod(def, { on: { on: 'piece', id: kind }, name: 'Play', from: hand })
  def = addMethod(def, { on: { on: 'game' }, name: 'End turn' })
  def = addRuleset(def, { name: 'After a turn' })
  const lines: Record<string, Line[]> = {}

  const set = (at: At, target: string, how: string, value: (at: At, entry: ReturnType<typeof entryFor>) => Option<unknown>) => (l?: Line) => {
    const option = pick(setTargets(def, at), target)
    return value(at, option.entry).apply(pick(setHows(option.entry), how).apply(option.apply(l)))
  }
  const move = (at: At, what: string, where: string) => (l?: Line) => pick(moveWheres(def, at), where).apply(pick(moveWhats(def, at), what).apply(l))
  const when = (at: At, left: string, op: string, right?: string | number) => (l?: Line) => {
    const test = pick(conditionLefts(def, at), left)
    const entry = entryFor(def, at, (test.ast as { left: Parameters<typeof entryFor>[2] }).left)
    const next = pick(operatorsFor(entry.type, at), op).apply(test.apply(l))
    if (right === undefined) return next
    return (typeof right === 'number' ? literal(at, right, 'test') : pick(rightsFor(def, at, entry, 'test'), right)).apply(next)
  }
  const save = (ref: string, ...made: Line[]) => {
    lines[ref] = made
    def = setRuleset(def, { ref, lines: made })
  }

  let at = atFor(def, 'actions.spend')
  save('actions.spend',
    line(set(at, 'my Coins this turn', 'add', (a, e) => pick(rightsFor(def, a, e, 'set'), "this Item's Coins"))),
    line(move(at, 'this Item', 'Discard')))

  at = atFor(def, 'actions.play')
  const refuse = line(when(at, 'my Coins this turn', '<', "this Item's Cost"))
  save('actions.play',
    line(() => pick(exitsFor(at, { lines: [refuse], index: 0 }), 'Refuse').apply(refuse), refuseWith('Needs more coins').apply),
    line(set(at, 'my Coins this turn', 'subtract', (a, e) => pick(rightsFor(def, a, e, 'set'), "this Item's Cost"))),
    line(move(at, 'this Item', 'Discard')),
    line(when(at, "this Item's Power", 'is', GAIN), set(at, 'my Points', 'add', a => literal(a, 2, 'set'))),
    line(when(at, "this Item's Power", 'is', DRAW), move(at, 'the top of Draw pile', 'my Hand')))

  at = atFor(def, 'actions.endTurn')
  save('actions.endTurn',
    line(set(at, 'my Coins this turn', 'set to', a => literal(a, 0, 'set'))),
    line(when(at, "Draw pile's count", '>', 0), move(at, 'the top of Draw pile', 'my Hand')),
    line(pick(runTargets(def, at), 'After a turn').apply))

  at = atFor(def, 'setup')
  const each: At = { ...at, loop: ref('players') }
  const deal = line(move(each, 'the top of Draw pile', 'their Hand'), moveCount(3).apply)
  const forEach = pick(forEachSets(def, at), 'player').apply()
  save('setup',
    line(pick(shufflePlaces(def, at), 'Draw pile').apply),
    { ...(forEach as Extract<Line, { kind: 'each' }>), lines: [deal] })

  at = atFor(def, 'procedures.afterATurn')
  const stop = (l?: Line) => pick(exitsFor(at, { lines: [l!], index: 0 }), 'Stop').apply(l)
  const inner: At = { ...at, within: ref('players') }
  save('procedures.afterATurn',
    line(pick(conditionLefts(def, at), 'any player…').apply, when(inner, 'their Points', '≥', 20),
      l => pick(endWinners(def, at, l), 'that player').apply(l), stop),
    line(when(at, "Draw pile's count", '=', 0), l => pick(endWinners(def, at, l), 'the player with the most Points').apply(l), stop),
    line(l => {
      const current = pick(setTargets(def, at), "the game's current player")
      return pick(setHows(current.entry), 'next player').apply(current.apply(l))
    }))
  return { def, lines }
}

describe('Coin or Power, built from Blank', () => {
  const { def, lines } = build()
  const say = (at: string) => lines[at]!.map(l => lineWords(def, l, atFor(def, at)))

  it('is the recorded definition', () => {
    if (process.env['UPDATE_BUILT'] === '1') writeFileSync(FILE, `${JSON.stringify(def, null, 2)}\n`)
    expect(def).toEqual(JSON.parse(readFileSync(FILE, 'utf8')))
  })

  it('reads as the spec writes it', () => {
    expect(say('actions.play')).toEqual([
      'If my Coins this turn < this Item\'s Cost → Refuse “Needs more coins”',
      "Subtract this Item's Cost from my Coins this turn",
      'Move this Item to Discard',
      'If this Item\'s Power is “Gain 2 points” → Add 2 to my Points',
      'If this Item\'s Power is “Draw a card” → Move the top of Draw pile to my Hand',
    ])
    expect(say('procedures.afterATurn')).toEqual([
      "If any player's Points ≥ 20 → End the game, that player wins. Stop",
      "If Draw pile's count = 0 → End the game, the player with the most Points wins. Stop",
      "Set the game's current player to the next player",
    ])
    expect(say('actions.spend')).toEqual(["Add this Item's Coins to my Coins this turn", 'Move this Item to Discard'])
    expect(say('actions.endTurn')).toEqual([
      'Set my Coins this turn to 0', "If Draw pile's count > 0 → Move the top of Draw pile to my Hand", 'Run “After a turn”',
    ])
    expect(say('setup')).toEqual(['Shuffle Draw pile', 'For each player → Move 3 from the top of Draw pile to their Hand'])
  })

  it('gives the same lines back through objects()', () => {
    const [game, , item] = objects(def)
    const refs = [...item!.methods, ...game!.methods, ...game!.events, ...game!.rulesets].map(n => n.ref)
    expect(refs.sort()).toEqual(Object.keys(lines).sort())
    for (const at of refs) {
      const [section, id] = at.split('.')
      const read = section === 'setup' ? readScript(def.setup)
        : section === 'actions' ? readMethod(def.actions.find(a => a.id === id)!)
        : readScript(def.procedures!.find(p => p.id === id)!.body)
      expect(read).toEqual(lines[at])
    }
  })
})
