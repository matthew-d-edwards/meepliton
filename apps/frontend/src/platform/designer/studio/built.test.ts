// The spec's worked examples 1 and 2 (object-model.md), built from Blank with only the commands and slot options the UI calls.
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ref } from './model/ast'
import { addEvent, addNamedEvent, eventChoices } from './model/events'
import { ready, type Line } from './model/lines'
import {
  addColumn, addKind, addMethod, addPlace, addProperty, addRuleset, allRefs, blank, linesOf, objects, setRows, setRuleset, type Def, type ObjRef,
} from './model/objects'
import {
  atFor, canRefuse, conditionLefts, endWinners, entryFor, forEachSets, literal, moveCount, moveWhats, moveWheres, operatorsFor,
  raiseTargets, refuseWith, rightsFor, runTargets, setHows, setTargets, shufflePlaces, testSets, verbs, type At, type Option,
} from './model/reach'
import { lineWords } from './model/words'

const file = (name: string) => new URL(`./__built__/${name}.json`, import.meta.url)
function pinned(name: string, def: Def): void {
  if (process.env['UPDATE_BUILT'] === '1') writeFileSync(file(name), `${JSON.stringify(def, null, 2)}\n`)
  expect(def).toEqual(JSON.parse(readFileSync(file(name), 'utf8')))
}
const GAIN = 'Gain 2 points'
const DRAW = 'Draw a card'

function pick<O extends { words: string }>(options: O[], words: string): O {
  const found = options.find(o => o.words === words)
  if (!found) throw new Error(`No “${words}” among: ${options.map(o => o.words).join(' | ')}`)
  return found
}

/** A line made by applying choices one after another. */
const line = (...steps: ((l?: Line) => Line)[]): Line => steps.reduce<Line | undefined>((l, step) => step(l), undefined)!

/** The slot options the editor offers, against whatever the definition is at that moment. */
function builder(start: Def) {
  const b = {
    def: start,
    lines: {} as Record<string, Line[]>,
    set: (at: At, target: string, how: string, value: (at: At, entry: ReturnType<typeof entryFor>) => Option<unknown>) => (l?: Line) => {
      const option = pick(setTargets(b.def, at), target)
      return value(at, option.entry).apply(pick(setHows(option.entry), how).apply(option.apply(l)))
    },
    /** The value of a Set, picked from what is in reach. */
    from: (words: string) => (at: At, entry: ReturnType<typeof entryFor>) => pick(rightsFor(b.def, at, entry, 'set'), words),
    move: (at: At, what: string, where: string) => (l?: Line) => pick(moveWheres(b.def, at), where).apply(pick(moveWhats(b.def, at), what).apply(l)),
    when: (at: At, left: string, op: string, right: string | number) => (l?: Line) => {
      const test = pick(conditionLefts(b.def, at), left)
      const entry = entryFor(b.def, at, (test.ast as { left: Parameters<typeof entryFor>[2] }).left)
      const next = pick(operatorsFor(entry.type, at), op).apply(test.apply(l))
      return (typeof right === 'number' ? literal(at, right, 'test') : pick(rightsFor(b.def, at, entry, 'test'), right)).apply(next)
    },
    save: (at: string, ...made: Line[]) => {
      expect(made.filter(l => !ready(l))).toEqual([])
      b.lines[at] = made
      b.def = setRuleset(b.def, { ref: at, lines: made })
    },
    /** "+ event" on an object: the choice with these words. */
    event: (on: ObjRef, words: string): string => {
      const made = addEvent(b.def, pick(eventChoices(b.def, on), words))
      b.def = made.def
      return made.ref
    },
    /** The sentences of a ruleset as it is read back from the definition. */
    say: (at: string) => linesOf(b.def, at).map(l => lineWords(b.def, l, atFor(b.def, at))),
  }
  return b
}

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
  const b = builder(def)
  const { set, move, when, save } = b
  let at = atFor(b.def, 'actions.spend')
  save('actions.spend',
    line(set(at, 'my Coins this turn', 'Add', (a, e) => pick(rightsFor(b.def, a, e, 'set'), "this Item's Coins"))),
    line(move(at, 'this Item', 'Discard')))

  at = atFor(b.def, 'actions.play')
  const refuse = line(when(at, 'my Coins this turn', '<', "this Item's Cost"))
  save('actions.play',
    line(() => pick(verbs(at, refuse, canRefuse(at, [refuse], 0)), 'Refuse').apply(refuse), refuseWith('Needs more coins').apply),
    line(set(at, 'my Coins this turn', 'Subtract', (a, e) => pick(rightsFor(b.def, a, e, 'set'), "this Item's Cost"))),
    line(move(at, 'this Item', 'Discard')),
    line(when(at, "this Item's Power", 'is', GAIN), set(at, 'my Points', 'Add', a => literal(a, 2, 'set'))),
    line(when(at, "this Item's Power", 'is', DRAW), move(at, 'the top of Draw pile', 'my Hand')))

  at = atFor(b.def, 'actions.endTurn')
  save('actions.endTurn',
    line(set(at, 'my Coins this turn', 'Set', a => literal(a, 0, 'set'))),
    line(when(at, "Draw pile's count", '>', 0), move(at, 'the top of Draw pile', 'my Hand')),
    line(pick(runTargets(b.def, at), 'After a turn').apply))

  at = atFor(b.def, 'setup')
  const each: At = { ...at, loop: ref('players') }
  const deal = line(move(each, 'the top of Draw pile', "that player's Hand"), moveCount(3).apply)
  const forEach = pick(forEachSets(b.def, at), 'player').apply()
  save('setup',
    line(pick(shufflePlaces(b.def, at), 'Draw pile').apply),
    { ...(forEach as Extract<Line, { kind: 'each' }>), lines: [deal] })

  at = atFor(b.def, 'procedures.afterATurn')
  const inner: At = { ...at, within: ref('players') }
  save('procedures.afterATurn',
    line(pick(conditionLefts(b.def, at), 'any …').apply, l => pick(testSets(b.def, at, { t: 'any', not: false, set: ref('players'), where: { join: 'and', tests: [] } }), 'player').apply(l),
      when(inner, "their Points", '≥', 20),
      l => pick(endWinners(b.def, at, l), 'that player').apply(l)),
    line(when(at, "Draw pile's count", '=', 0), l => pick(endWinners(b.def, at, l), 'the player with the most Points').apply(l)),
    line(pick(verbs(at), 'End the turn').apply))
  return { def: b.def, lines: b.lines }
}

describe('Coin or Power, built from Blank', () => {
  const { def, lines } = build()
  const say = (at: string) => lines[at]!.map(l => lineWords(def, l, atFor(def, at)))

  it('is the recorded definition', () => {
    pinned('coin-or-power', def)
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
      "If any player's Points ≥ 20 → End the game, that player wins",
      "If Draw pile's count = 0 → End the game, the player with the most Points wins",
      'End the turn',
    ])
    expect(say('actions.spend')).toEqual(["Add this Item's Coins to my Coins this turn", 'Move this Item to Discard'])
    expect(say('actions.endTurn')).toEqual([
      'Set my Coins this turn to 0', "If Draw pile's count > 0 → Move the top of Draw pile to my Hand", 'Run “After a turn”',
    ])
    expect(say('setup')).toEqual(['Shuffle Draw pile', "For each player → Move 3 from the top of Draw pile to that player's Hand"])
  })

  it('gives the same lines back through objects()', () => {
    const [game, , item] = objects(def)
    const refs = [...item!.methods, ...game!.methods, ...game!.events, ...game!.rulesets].map(n => n.ref)
    expect(refs.sort()).toEqual(Object.keys(lines).sort())
    for (const at of refs) expect(linesOf(def, at)).toEqual(lines[at])
  })
})

// Relay: a made-up game that runs on events. Tokens placed in a shared row score, and what follows is caused by the row.
function relay() {
  let def = blank('Relay')
  def = addKind(def, { name: 'Token' })
  const kind = def.components[0]!.id
  def = addColumn(def, { kind, name: 'Name', type: 'text' })
  def = addColumn(def, { kind, name: 'Value', type: 'number' })
  def = addColumn(def, { kind, name: 'Colour', type: 'list', values: ['Red', 'Blue', 'Green'] })
  const colours = ['Red', 'Blue', 'Green']
  def = setRows(def, { kind, rows: Array.from({ length: 15 }, (_, i) => ({ name: `T${i + 1}`, value: (i % 5) + 1, colour: colours[Math.floor(i / 5)] })) })
  def = addPlace(def, { name: 'Bag', each: false, sees: 'nobody', startsWith: kind })
  def = addPlace(def, { name: 'Rack', each: true, sees: 'owner' })
  def = addPlace(def, { name: 'Row', each: false, sees: 'everyone' })
  def = addPlace(def, { name: 'Scored', each: true, sees: 'everyone' })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addProperty(def, { on: 'player', name: 'Streak', type: 'number', start: 0 })
  def = addProperty(def, { on: 'game', name: 'Last colour', type: 'list', values: [...colours, 'None'], start: 'None' })
  def = addMethod(def, { on: { on: 'piece', id: kind }, name: 'Place', from: 'rack' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Clear row' })
  const b = builder(def)
  const { set, move, when, save, from, event } = b
  const row: ObjRef = { on: 'place', id: 'row' }
  const also = (at: At, verb: string, n: number) => (l?: Line) => pick(verbs(at, l), verb).apply(l, n)

  let at = atFor(b.def, 'actions.place')
  save('actions.place', line(move(at, 'this Token', 'Row')))
  at = atFor(b.def, 'actions.clearRow')
  save('actions.clearRow', line(move(at, 'everything in Row', 'my Scored')))

  at = atFor(b.def, 'setup')
  const each: At = { ...at, loop: ref('players') }
  const forEach = pick(forEachSets(b.def, at), 'player').apply()
  save('setup',
    line(pick(shufflePlaces(b.def, at), 'Bag').apply),
    { ...(forEach as Extract<Line, { kind: 'each' }>), lines: [line(move(each, 'the top of Bag', "that player's Rack"), moveCount(4).apply)] })

  const named = addNamedEvent(b.def, 'Token placed')
  b.def = named.def

  const arrive = event(row, 'a piece arrives here')
  at = atFor(b.def, arrive)
  save(arrive,
    line(when(at, "the arrived piece's Colour", 'is', "the game's Last colour"), set(at, "the current player's Streak", 'Add', a => literal(a, 1, 'set'))),
    line(when(at, "the arrived piece's Colour", 'is not', "the game's Last colour"), set(at, "the current player's Streak", 'Set', a => literal(a, 0, 'set'))),
    line(set(at, "the game's Last colour", 'Set', from("the arrived piece's Colour"))),
    line(set(at, "the current player's Score", 'Add', from("the arrived piece's Value"))),
    line(pick(raiseTargets(b.def), 'Token placed').apply))

  const before = event(row, 'refuse a piece here when…')
  at = atFor(b.def, before)
  const full = line(() => pick(verbs(at), 'If…').apply(), when(at, "Row's count", '≥', 6), refuseWith('Row is full').apply)
  save(before, full)

  const streak = event({ on: 'player' }, 'Streak changes')
  at = atFor(b.def, streak)
  save(streak, line(
    when(at, 'the new value', '≥', 3),
    set(at, "this player's Score", 'Add', a => literal(a, 5, 'set')),
    also(at, 'Set', 1),
    l => {
      const option = pick(setTargets(b.def, at), "this player's Streak")
      return literal(at, 0, 'set').apply(option.apply(l, 1), 1)
    }))

  const heard = event({ on: 'game' }, 'when Token placed happens')
  at = atFor(b.def, heard)
  save(heard,
    line(when(at, "Bag's count", '>', 0), move(at, 'the top of Bag', "the current player's Rack")),
    line(pick(verbs(at), 'End the turn').apply))

  const turn = event({ on: 'game' }, 'a turn starts')
  at = atFor(b.def, turn)
  save(turn, line(when(at, "the current player's Rack's count", '=', 0), l => pick(endWinners(b.def, at, l), 'the player with the most Score').apply(l)))

  return { def: b.def, lines: b.lines, say: b.say, refs: { arrive, before, streak, heard, turn } }
}

describe('Relay, built from Blank', () => {
  const { def, lines, say, refs } = relay()

  it('is the recorded definition', () => pinned('relay', def))

  it('reads back as sentences', () => {
    expect(say(refs.arrive)).toEqual([
      "If the arrived piece's Colour is the game's Last colour → Add 1 to the current player's Streak",
      "If the arrived piece's Colour is not the game's Last colour → Set the current player's Streak to 0",
      "Set the game's Last colour to the arrived piece's Colour",
      "Add the arrived piece's Value to the current player's Score",
      'Raise “Token placed”',
    ])
    expect(say(refs.before)).toEqual(["If Row's count ≥ 6 → Refuse “Row is full”"])
    expect(say(refs.streak)).toEqual(["If the new value ≥ 3 → Add 5 to this player's Score. Set this player's Streak to 0"])
    expect(say(refs.heard)).toEqual(["If Bag's count > 0 → Move the top of Bag to the current player's Rack", 'End the turn'])
    expect(say(refs.turn)).toEqual(["If the current player's Rack's count = 0 → End the game, the player with the most Score wins"])
  })

  it('gives the same lines back for every ruleset', () => {
    expect(allRefs(def).filter(at => linesOf(def, at).length).sort()).toEqual(Object.keys(lines).sort())
    for (const at of Object.keys(lines)) expect(linesOf(def, at)).toEqual(lines[at])
  })
})
