// The spec's worked examples 1 and 2 (object-model.md), built from Blank with only the commands and slot options the UI calls.
import { endWinners, forEachSets, moveWhats, moveWheres, raiseTargets, refuseWith, runTargets, setHows, setTargets, shufflePlaces } from '../testkit/options'
import { addGroup, addTest, conditionLefts as offered, doParts, literal, operatorsFor, rightsFor, testParts } from '../testkit/options'
import { readFileSync, writeFileSync } from 'node:fs'
import { dressed } from '../testkit/dressed'
import { describe, expect, it } from 'vitest'
import { call, ref, type Expr } from './model/ast'
import { addEvent, addNamedEvent, eventChoices } from './model/events'
import { unfinished, type Do, type Line } from './model/lines'
import {
  addKind, addMethod, addPlace, addProperty, addRuleset, allRefs, blank, linesOf, objects, remove, rename, setRows, setRuleset, type Def, type ObjRef,
  paint, setStart, setPick, startIn, updateProperty, setPlayers, addAsk, addStage, setActs, allow, setFrom,
} from './model/objects'
import { addElse, addIf, isConditional, setStop } from './model/lineEdits'
import { HELPER_NAMES, withHelpers } from './model/point'
import { atFor, entryFor, type Part, relations, step, stagePlayers, verbs, type At, type Option } from './model/reach'
import { lineWords } from './model/reach'
import { addOption, setFaceDown, setOption } from './model/settings'

/** The choices of a test, a set already said as "there is a" (the editor leaves that to be chosen); choosing again changes it. */
const conditionLefts: typeof offered = (def, at) => offered(def, at).map(o => ({ ...o, apply: (l?: Line, i = 0) => {
  const made = o.apply(l, i) as Extract<Line, { kind: 'where' }>
  const how = testParts({ def, at }, made.cond.tests[i]!).find((p): p is Extract<Part, { slot: 'pick' }> => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label.startsWith('There is'))
  return how && made.cond.tests[i]!.t === 'any' && (made.cond.tests[i] as { not?: boolean }).not === undefined ? how.options(def).find(x => x.words === 'there is a')!.apply(made, i) : made
} }))
/** A move from the top takes this many. */
const moveCount = (top: number) => ({ apply: (l?: Line): Line => ({ kind: 'do', do: { ...(l as Extract<Line, { kind: 'do' }>).do as Extract<Do, { do: 'move' }>, top } }) })
const file = (name: string) => new URL(`./__built__/${name}.json`, import.meta.url)
function pinned(name: string, def: Def): void {
  def = dressed(name, def)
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

/** A number typed into the value slot with this label, in the line's first outcome. */
const typed = (def: () => Def, at: At, label: string, n: number) => (l?: Line): Line => {
  const d = l!.kind === 'if' ? l!.then[0]! : (l as Extract<Line, { kind: 'do' }>).do
  const part = doParts({ def: def(), at, line: l! }, d).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value' && p.label === label) as Extract<Part, { slot: 'value' }>
  return part.type(n).apply(l)
}

/** A For each line with these lines inside. */
const inside = (l: Line, ...lines: Line[]): Line => ({ kind: 'do', do: { ...(l as Extract<Line, { kind: 'do' }>).do as Extract<Do, { do: 'each' }>, lines } })

/** "next: the next player", chosen for an "End the turn" line. */
const usualNext = (l?: Line, i = 0): Line => pick((doParts({ def: blank('g'), at: atFor(blank('g'), 'setup') }, { do: 'pass', next: 'usual' })[1] as Extract<Part, { slot: 'pick' }>).options(blank('g')), 'the next player').apply(l, i)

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
      // A place holding one kind is asked as its set: "Draw pile's count" is how many Cards are in it.
      const [, held] = /^(.+)'s count$/.exec(left) ?? []
      const lefts = conditionLefts(b.def, at)
      const test = held ? lefts.find(o => o.words.endsWith(` in ${held}`))! : pick(lefts, left)
      const many = (line: Line) => pick((testParts({ def: b.def, at }, (line as Extract<Line, { kind: 'if' }>).cond.tests[0]!)[0] as Extract<Part, { slot: 'pick' }>).options(b.def), 'the number of').apply(line)
      const entry = held ? entryFor(b.def, at, call('count', ref('drawPile'))) : entryFor(b.def, at, (test.ast as { left: Parameters<typeof entryFor>[2] }).left)
      const made = test.apply(l)
      const next = pick(operatorsFor(entry.type, at), op).apply(held ? many(made) : made)
      return (typeof right === 'number' ? literal(at, right, 'test') : pick(rightsFor(b.def, at, entry, 'test'), right)).apply(next)
    },
    save: (at: string, ...made: Line[]) => {
      expect(made.filter(unfinished)).toEqual([])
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
    say: (at: string) => linesOf(b.def, at).map((l, _, all) => lineWords(b.def, l, atFor(b.def, at), all.length === 1)),
  }
  return b
}

function build(): { def: Def; lines: Record<string, Line[]> } {
  let def = blank('Coin or Power')
  def = addKind(def, { name: 'Item' })
  const kind = def.components[0]!.id
  def = addProperty(def, { kind, name: 'Name', type: 'text' })
  def = addProperty(def, { kind, name: 'Cost', type: 'number' })
  def = addProperty(def, { kind, name: 'Coins', type: 'number' })
  def = addProperty(def, { kind, name: 'Power', type: 'list', values: [GAIN, DRAW, 'None'] })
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
  save('actions.play',
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, 'my Coins this turn', '<', "this Item's Cost"), refuseWith('Needs more coins').apply),
    line(set(at, 'my Coins this turn', 'Subtract', (a, e) => pick(rightsFor(b.def, a, e, 'set'), "this Item's Cost"))),
    line(move(at, 'this Item', 'Discard')),
    line(when(at, "this Item's Power", 'is', GAIN), set(at, 'my Points', 'Add', a => literal(a, 2, 'set'))),
    line(when(at, "this Item's Power", 'is', DRAW), move(at, 'the top Item of Draw pile', 'my Hand')))

  at = atFor(b.def, 'actions.endTurn')
  save('actions.endTurn',
    line(set(at, 'my Coins this turn', 'Set', a => literal(a, 0, 'set'))),
    line(when(at, "Draw pile's count", '>', 0), move(at, 'the top Item of Draw pile', 'my Hand')),
    line(pick(runTargets(b.def, at), 'After a turn').apply))

  at = atFor(b.def, 'setup')
  const each: At = { ...at, loops: [ref('players')] }
  const deal = line(move(each, 'the top Item of Draw pile', 'their Hand'), moveCount(3).apply)
  const forEach = pick(forEachSets(b.def, at), 'each player').apply()
  save('setup',
    line(pick(shufflePlaces(b.def, at), 'Draw pile').apply),
    inside(forEach, ...[deal]))

  at = atFor(b.def, 'procedures.afterATurn')
  const inner: At = { ...at, within: ref('players') }
  save('procedures.afterATurn',
    line(pick(conditionLefts(b.def, at), 'players').apply,
      l => pick((testParts({ def: b.def, at }, (l as Extract<Line, { kind: 'if' }>).cond.tests[0]!)[0] as Extract<Part, { slot: 'pick' }>).options(b.def), 'there is a').apply(l),
      when(inner, "their Points", '≥', 20),
      l => pick(endWinners(b.def, at, l), 'that player').apply(l)),
    line(when(at, "Draw pile's count", 'is', 0), l => pick(endWinners(b.def, at, l), 'whoever has the most Points (ties share)').apply(l)),
    line(pick(verbs(at), 'End the turn').apply, usualNext))
  return { def: b.def, lines: b.lines }
}

describe('Coin or Power, built from Blank', () => {
  const { def, lines } = build()
  const say = (at: string) => lines[at]!.map((l, _, all) => lineWords(def, l, atFor(def, at), all.length === 1))

  it('is the recorded definition', () => {
    pinned('coin-or-power', def)
  })

  it('reads as the spec writes it', () => {
    expect(say('actions.play')).toEqual([
      'Refuse when my Coins this turn < this Item\'s Cost because “Needs more coins”',
      "Subtract this Item's Cost from my Coins this turn",
      'Move this Item to Discard',
      'If this Item\'s Power is “Gain 2 points” → Add 2 to my Points',
      'If this Item\'s Power is “Draw a card” → Move the top Item of Draw pile to my Hand',
    ])
    expect(say('procedures.afterATurn')).toEqual([
      'If there is a player where their Points ≥ 20 → End the game, that player wins',
      "If there is no Item in Draw pile → End the game, whoever has the most Points (ties share) wins",
      'End the turn, next: the next player',
    ])
    expect(say('actions.spend')).toEqual(["Add this Item's Coins to my Coins this turn", 'Move this Item to Discard'])
    expect(say('actions.endTurn')).toEqual([
      'Set my Coins this turn to 0', "If the number of Items in Draw pile > 0 → Move the top Item of Draw pile to my Hand", 'Run “After a turn”',
    ])
    expect(say('setup')).toEqual(['Shuffle Draw pile', "For each player (they) → Move the top 3 Items of Draw pile to their Hand"])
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
  def = addProperty(def, { kind, name: 'Name', type: 'text' })
  def = addProperty(def, { kind, name: 'Value', type: 'number' })
  def = addProperty(def, { kind, name: 'Colour', type: 'list', values: ['Red', 'Blue', 'Green'] })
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
  save('actions.place',
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, "Row's count", '≥', 6), refuseWith('Row is full').apply),
    line(move(at, 'this Token', 'Row')))
  at = atFor(b.def, 'actions.clearRow')
  save('actions.clearRow', line(move(at, 'everything in Row', 'my Scored')))

  at = atFor(b.def, 'setup')
  const each: At = { ...at, loops: [ref('players')] }
  const forEach = pick(forEachSets(b.def, at), 'each player').apply()
  save('setup',
    line(pick(shufflePlaces(b.def, at), 'Bag').apply),
    inside(forEach, ...[line(move(each, 'the top Token of Bag', 'their Rack'), moveCount(4).apply)]))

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
    line(when(at, "Bag's count", '>', 0), move(at, 'the top Token of Bag', "the current player's Rack")),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  const turn = event({ on: 'game' }, 'a turn starts')
  at = atFor(b.def, turn)
  save(turn, line(when(at, "the current player's Rack's count", 'is', 0), l => pick(endWinners(b.def, at, l), 'whoever has the most Score (ties share)').apply(l)))

  return { def: b.def, lines: b.lines, say: b.say, refs: { arrive, streak, heard, turn } }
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
    expect(say('actions.place')[0]).toBe("Refuse when the number of Tokens in Row ≥ 6 because “Row is full”")
    expect(say(refs.streak)).toEqual(["If the new value ≥ 3 → Add 5 to this player's Score. Set this player's Streak to 0"])
    expect(say(refs.heard)).toEqual(["If the number of Tokens in Bag > 0 → Move the top Token of Bag to the current player's Rack", 'End the turn, next: the next player'])
    expect(say(refs.turn)).toEqual(["If there is no Token in the current player's Rack → End the game, whoever has the most Score (ties share) wins"])
  })

  it('gives the same lines back for every ruleset', () => {
    expect(allRefs(def).filter(at => linesOf(def, at).length).sort()).toEqual(Object.keys(lines).sort())
    for (const at of Object.keys(lines)) expect(linesOf(def, at)).toEqual(lines[at])
  })
})

// Gem Dash: a made-up game on a board. Roll for steps, step or leap across the field, collect gems; mud ends the move.
function gemDash() {
  let def = blank('Gem Dash')
  def = addPlace(def, { name: 'Field', each: false, sees: 'everyone', layout: 'square', count: 0, rows: 5, cols: 5 })
  const field = def.boards![0]!.id
  def = addProperty(def, { kind: field, name: 'Mud', type: 'yesno' })
  def = paint(def, { board: field, prop: 'mud', value: true, on: ['1,2', '2,1', '2,3', '3,2'] })
  def = addKind(def, { name: 'Pawn' })
  const pawn = def.components[0]!.id
  def = startIn(def, { kind: pawn, place: field, each: true })
  for (const [seat, key] of [`${field}@0,0`, `${field}@4,4`, `${field}@0,4`, `${field}@4,0`].entries()) def = setStart(def, { kind: pawn, row: 0, seat, key })
  def = addKind(def, { name: 'Gem' })
  const gem = def.components[1]!.id
  def = addProperty(def, { kind: gem, name: 'Value', type: 'number' })
  def = setRows(def, { kind: gem, rows: [1, 2, 3, 1, 2, 3].map(value => ({ value })) })
  def = startIn(def, { kind: gem, place: field })
  for (const [row, square] of ['0,2', '2,0', '2,4', '4,2', '2,2', '1,3'].entries()) def = setStart(def, { kind: gem, row, seat: 0, key: `${field}@${square}` })
  def = addPlace(def, { name: 'Pouch', each: true, sees: 'everyone' })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addProperty(def, { on: 'game', name: 'Steps', type: 'number', start: 0 })
  def = addMethod(def, { on: { on: 'game' }, name: 'Roll' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Stop' })
  for (const name of ['Step', 'Leap']) {
    def = addMethod(def, { on: { on: 'piece', id: pawn }, name, from: field })
    const to = setPick(def, { method: def.actions.at(-1)!.id, pick: 'target', place: field })
    if ('uses' in to) throw new Error(to.uses.join())
    def = to.def
  }
  const b = builder(def)
  const { set, move, when, save, from, event } = b
  const and = (l?: Line) => (isConditional(l) ? addTest(l, 'and') : l!)
  const said = (at: At, i: number, words: string) => (l?: Line) => pick(relations(b.def, at, (l as Extract<Line, { kind: 'where' }>).cond.tests[i]!), words).apply(l, i)
  const noPawn = (at: At) => (l?: Line) => {
    const made = pick(conditionLefts(b.def, at), 'Pawns on the chosen space').apply(l, 1)
    const how = testParts({ def: b.def, at }, (made as Extract<Line, { kind: 'where' }>).cond.tests[1]!)[0] as Extract<Part, { slot: 'pick' }>
    return pick(how.options(b.def), 'there is no').apply(made, 1)
  }
  const nowhere: Line = { kind: 'where', cond: { join: 'and', tests: [] } }

  let at = atFor(b.def, 'actions.roll')
  save('actions.roll',
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, "the game's Steps", '>', 0), refuseWith('Finish your move').apply),
    line(set(at, "the game's Steps", 'Set', (a, e) => pick(rightsFor(b.def, a, e, 'set'), 'a random roll from … to …')), typed(() => b.def, at, 'Second number', 3)))

  const stop = `actions.${def.actions.find(a => a.label === 'Stop')!.id}`
  at = atFor(b.def, stop)
  save(stop,
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, "the game's Steps", 'is', 0), refuseWith('Roll first').apply),
    line(set(at, "the game's Steps", 'Set', a => literal(a, 0, 'set'))))

  at = atFor(b.def, 'where.step')
  save('where.step', line(() => pick(conditionLefts(b.def, at), 'where the chosen space is').apply(nowhere), and, noPawn(at)))

  at = atFor(b.def, 'where.leap')
  save('where.leap', line(
    () => pick(conditionLefts(b.def, at), 'where the chosen space is').apply(nowhere),
    said(at, 0, 'a painted step from'),
    ...['-2,0', '2,0', '0,-2', '0,2'].map(o => (l?: Line) => step(o).apply(l)),
    and, noPawn(at)))

  for (const [name, needs, op, reason] of [['step', 1, 'is', 'Roll first'], ['leap', 2, '<', 'Needs 2 steps']] as const) {
    at = atFor(b.def, `actions.${name}`)
    save(`actions.${name}`,
      line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, "the game's Steps", op, name === 'step' ? 0 : 2), refuseWith(reason).apply),
      line(move(at, 'this Pawn', 'the chosen space')),
      line(set(at, "the game's Steps", 'Subtract', a => literal(a, needs, 'set'))))
  }

  const arrive = event({ on: 'place', id: field }, 'a Pawn arrives on a space')
  at = atFor(b.def, arrive)
  const forEach = pick(forEachSets(b.def, at), 'each Gem on this space').apply() 
  const each: At = { ...at, loops: [(forEach as { do: { each: Expr } }).do.each] }
  save(arrive,
    inside(forEach,
      line(set(each, "the current player's Score", 'Add', from("that Gem's Value"))),
      line(move(each, 'that Gem', "the current player's Pouch")),
    ),
    line(when(at, "this space's Mud", 'is', 'yes'), set(at, "the game's Steps", 'Set', a => literal(a, 0, 'set'))))

  const steps = event({ on: 'game' }, 'Steps changes')
  at = atFor(b.def, steps)
  save(steps,
    line(when(at, 'the new value', 'is', 0), and,
      l => pick(conditionLefts(b.def, at), 'Gems on Field').apply(l, 1),
      l => pick((testParts({ def: b.def, at }, (l as Extract<Line, { kind: 'if' }>).cond.tests[1]!)[0] as Extract<Part, { slot: 'pick' }>).options(b.def), 'there is no').apply(l, 1),
      l => pick(endWinners(b.def, at, l), 'whoever has the most Score (ties share)').apply(l)),
    line(when(at, 'the new value', 'is', 0), l => usualNext(pick(verbs(at, l), 'End the turn').apply(l, 0))))

  return { def: b.def, lines: b.lines, say: b.say, refs: { arrive, steps } }
}

describe('Gem Dash, built from Blank', () => {
  const { def, lines, say, refs } = gemDash()

  it('is the recorded definition', () => pinned('gem-dash', def))

  it('reads back as sentences', () => {
    expect(say('actions.roll')).toEqual(["Refuse when the game's Steps > 0 because “Finish your move”", "Set the game's Steps to a random number from 1 to 3"])
    expect(say('where.step')).toEqual(['A space where the chosen space is next to (edges) this Pawn and there is no Pawn on the chosen space'])
    expect(say('where.leap')).toEqual(['A space where the chosen space is a painted step from this Pawn (2 up, 2 down, 2 left, 2 right) and there is no Pawn on the chosen space'])
    expect(say('actions.step')).toEqual(["Refuse when the game's Steps is 0 because “Roll first”", 'Move this Pawn to the chosen space', "Subtract 1 from the game's Steps"])
    expect(say('actions.stop2')).toEqual(["Refuse when the game's Steps is 0 because “Roll first”", "Set the game's Steps to 0"])
    expect(say(refs.arrive).at(-1)).toBe("If this space's Mud is yes → Set the game's Steps to 0")
    expect(say(refs.steps)).toEqual([
      'If the new value is 0 and there is no Gem on Field → End the game, whoever has the most Score (ties share) wins',
      'If the new value is 0 → End the turn, next: the next player',
    ])
  })

  it('gives the same lines back for every ruleset', () => {
    expect(allRefs(def).filter(at => linesOf(def, at).length).sort()).toEqual(Object.keys(lines).sort())
    for (const at of Object.keys(lines)) expect(linesOf(def, at)).toEqual(lines[at])
  })
})

// Tally: a made-up card game whose values are worked out. Lay a card that beats the pile; six cards laid wins.
function tally() {
  let def = blank('Tally')
  def = addKind(def, { name: 'Card' })
  const card = def.components[0]!.id
  def = addProperty(def, { kind: card, name: 'Name', type: 'text' })
  def = addProperty(def, { kind: card, name: 'Points', type: 'number' })
  def = addProperty(def, { kind: card, name: 'Colour', type: 'list', values: ['Red', 'Blue'] })
  def = setRows(def, { kind: card, rows: Array.from({ length: 16 }, (_, i) => ({ name: `C${i + 1}`, points: [1, 2, 3, 4, 5, 6, 7, 9][i % 8], colour: i < 8 ? 'Red' : 'Blue' })) })
  def = addPlace(def, { name: 'Deck', each: false, sees: 'nobody', startsWith: card })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner' })
  def = addPlace(def, { name: 'Pile', each: false, sees: 'everyone' })
  def = addProperty(def, { kind: 'pile', name: 'Top points', type: 'number', worked: true })
  for (const [name, type] of [['Hand total', 'number'], ['Reds', 'number'], ['Standing', 'list']] as const) {
    def = addProperty(def, { on: 'player', name, type, worked: true, ...(type === 'list' ? { values: ['Strong', 'Fair', 'Weak'] } : {}) })
    def = updateProperty(def, { id: def.vars.at(-1)!.id, own: true })
  }
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addProperty(def, { kind: card, name: 'Beats pile', type: 'yesno', worked: true })
  def = addMethod(def, { on: { on: 'piece', id: card }, name: 'Lay', from: 'hand' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Sweep' })
  const b = builder(def)
  const { set, move, when, save, event } = b

  type Slot<K> = Extract<Exclude<Part, string>, { slot: K }>
  /** A slot of what a "give back" line gives, as the editor offers it. */
  type Give = Extract<Line, { kind: 'if' }>
  const given = (l: Line | undefined) => (l as Give).then[0] as Extract<Give['then'][number], { do: 'give' }>
  const part = <K extends 'pick' | 'value' | 'button'>(at: At, l: Line | undefined, kind: K, label?: string): Slot<K> => {
    const found = doParts({ def: b.def, at, line: l }, given(l))
      .find(p => typeof p !== 'string' && 'slot' in p && p.slot === kind && (!label || (p as Slot<'pick'>).label === label))
    if (!found) throw new Error(`No ${kind} slot ${label ?? ''}`)
    return found as Slot<K>
  }
  const slot = (at: At, label: string, words: string) => (l?: Line) => pick(part(at, l, 'pick', label).options(b.def), words).apply(l)
  const value = (at: At, words: string) => (l?: Line) => pick(part(at, l, 'value').options(), words).apply(l)
  const where = (at: At) => (l?: Line) => part(at, l, 'button').option.apply(l)
  /** A test of the filter, on what is counted. */
  const filtered = (at: At, left: string, op: string, right: string) => (l?: Line) => {
    // The filter's own slots follow the set.
    const choose = (label: string, words: string) => (line?: Line) => {
      const parts = doParts({ def: b.def, at, line }, given(line))
      const from = parts.findIndex(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === 'Which')
      const found = parts.slice(from + 1).find(p => typeof p !== 'string' && 'slot' in p && (p.slot === 'pick' || p.slot === 'value') && (p.slot === 'value' ? label === 'Value' : p.label === label)) as Slot<'pick'> | Slot<'value'>
      return pick(found.slot === 'pick' ? found.options(b.def) : found.options(), words).apply(line)
    }
    return [choose('its …', left), choose('Compare', op), choose('Value', right)].reduce<Line>((line, s) => s(line), l!)
  }
  const worked = (ref: string) => ({ at: atFor(b.def, ref), start: linesOf(b.def, ref)[0]! })
  const calculate = (ref: string, how: string, ...steps: ((at: At) => (l?: Line) => Line)[]) => {
    const { at, start } = worked(ref)
    save(ref, steps.reduce((l, s) => s(at)(l), value(at, how)(start)))
  }
  const giveBack = (ref: string, ifs: [(at: At) => (l?: Line) => Line, string][], last: string) => {
    const { at } = worked(ref)
    let lines = linesOf(b.def, ref)
    for (let n = 0; n < ifs.length; n++) lines = addIf(lines)
    save(ref, ...ifs.map(([test, words], n) => value(at, words)(test(at)(lines[n]))), value(at, last)(lines.at(-1)))
  }

  calculate('worked.place:pile.topPoints', 'the highest', at => slot(at, 'Property', 'Points'), at => slot(at, 'Which', 'Cards in this Pile'))
  calculate('worked.player.handTotal', 'the total of', at => slot(at, 'Property', 'Points'), at => slot(at, 'Which', 'Cards in this player\'s Hand'))
  calculate('worked.player.reds', 'the number of', at => slot(at, 'Which', 'Cards in this player\'s Hand'),
    where, at => filtered(at, 'its Colour', 'is', 'Red'))
  giveBack('worked.player.standing', [
    [at => when(at, "this player's Hand total", '≥', 15), 'Strong'],
    [at => when(at, "this player's Hand total", '≥', 8), 'Fair'],
  ], 'Weak')
  giveBack(`worked.piece:${card}.beatsPile`, [[at => when(at, "this Card's Points", '>', "Pile's Top points"), 'yes']], 'no')

  let at = atFor(b.def, 'actions.lay')
  save('actions.lay',
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, "this Card's Beats pile", 'is', 'no'), refuseWith('Too low').apply),
    line(move(at, 'this Card', 'Pile')),
    line(set(at, 'my Score', 'Add', a => literal(a, 1, 'set'))),
    line(when(at, 'my Score', '≥', 6), l => pick(endWinners(b.def, at, l), 'me').apply(l)),
    line(when(at, "Deck's count", '>', 0), move(at, 'the top Card of Deck', 'my Hand')),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  at = atFor(b.def, 'actions.sweep')
  save('actions.sweep',
    line(move(at, 'everything in Pile', 'the bottom of Deck')),
    line(when(at, "Deck's count", '>', 0), move(at, 'the top Card of Deck', 'my Hand')),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  at = atFor(b.def, 'setup')
  const each: At = { ...at, loops: [ref('players')] }
  const forEach = pick(forEachSets(b.def, at), 'each player').apply()
  save('setup',
    line(pick(shufflePlaces(b.def, at), 'Deck').apply),
    inside(forEach, ...[line(move(each, 'the top Card of Deck', 'their Hand'), moveCount(3).apply)]))

  const turn = event({ on: 'game' }, 'a turn starts')
  at = atFor(b.def, turn)
  save(turn, line(when(at, "the current player's Hand's count", 'is', 0), l => pick(endWinners(b.def, at, l), 'whoever has the most Score (ties share)').apply(l)))

  return { def: b.def, lines: b.lines, say: b.say, turn, card }
}

describe('Tally, built from Blank', () => {
  const { def, lines, say, turn, card } = tally()

  it('is the recorded definition', () => pinned('tally', def))

  it('reads back as sentences', () => {
    expect(say('worked.place:pile.topPoints')).toEqual(['the highest Points of Cards in this Pile'])
    expect(say('worked.player.handTotal')).toEqual(["the total Points of Cards in this player's Hand"])
    expect(say('worked.player.reds')).toEqual(["the number of Cards in this player's Hand where its Colour is “Red”"])
    expect(say('worked.player.standing')).toEqual([
      "If this player's Hand total ≥ 15 → give back “Strong”", "If this player's Hand total ≥ 8 → give back “Fair”", 'Otherwise → give back “Weak”',
    ])
    expect(say(`worked.piece:${card}.beatsPile`)).toEqual(["If this Card's Points > Pile's Top points → give back yes", 'Otherwise → give back no'])
    expect(say('actions.lay')[0]).toBe("Refuse when this Card's Beats pile is no because “Too low”")
    expect(say(turn)).toEqual(["If there is no Card in the current player's Hand → End the game, whoever has the most Score (ties share) wins"])
  })

  it('gives the same lines back for every ruleset, and a worked-out property is never set', () => {
    expect(allRefs(def).filter(at => linesOf(def, at).length).sort()).toEqual(Object.keys(lines).sort())
    for (const at of Object.keys(lines)) expect(linesOf(def, at)).toEqual(lines[at])
    expect(setTargets(def, atFor(def, 'actions.lay')).map(o => o.words)).toEqual(expect.not.arrayContaining(["this player's Hand total", "this Card's Beats pile", "Pile's Top points"]))
  })

  it('keeps what uses a property, and follows its new name', () => {
    expect(remove(def, { target: { on: 'property', id: 'points', kind: card } })).toEqual({ uses: expect.arrayContaining(['Player · Hand total', 'Card · Beats pile', 'Pile · Top points']) })
    expect(remove(def, { target: { on: 'property', id: 'handTotal' } })).toEqual({ uses: ['Player · Standing'] })
    expect(remove(def, { target: { on: 'property', id: 'reds' } })).toHaveProperty('def')
    const renamed = rename(def, { target: { on: 'property', id: 'handTotal' }, name: 'Sum' })
    expect(lineWords(renamed, linesOf(renamed, 'worked.player.standing')[0]!, atFor(renamed, 'worked.player.standing'))).toBe("If this player's Sum ≥ 15 → give back “Strong”")
  })
})

// Harvest: a made-up game on a garden. Plant the top Crop of a hidden Sack on a square you choose; pick Crops for points.
function harvest() {
  let def = blank('Harvest')
  def = addPlace(def, { name: 'Garden', each: false, sees: 'everyone', layout: 'square', count: 0, rows: 4, cols: 4 })
  const garden = def.boards![0]!.id
  def = addProperty(def, { kind: garden, name: 'Rich', type: 'yesno' })
  def = paint(def, { board: garden, prop: 'rich', value: true, on: ['0,1', '1,3', '3,0'] })
  def = addKind(def, { name: 'Crop' })
  const crop = def.components[0]!.id
  def = addProperty(def, { kind: crop, name: 'Name', type: 'text' })
  def = addProperty(def, { kind: crop, name: 'Worth', type: 'number' })
  def = updateProperty(def, { id: 'worth', kind: crop, min: 1, max: 4 })
  def = setRows(def, { kind: crop, rows: ['Wheat', 'Barley', 'Corn', 'Bean', 'Squash', 'Pea', 'Oat', 'Rye', 'Leek', 'Carrot'].map((name, i) => ({ name, worth: (i % 4) + 1 })) })
  def = addPlace(def, { name: 'Sack', each: false, sees: 'nobody', startsWith: crop })
  def = addPlace(def, { name: 'Basket', each: true, sees: 'everyone' })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', worked: true })
  def = addProperty(def, { on: 'player', name: 'Bonus', type: 'number', start: 0 })
  def = addProperty(def, { on: 'game', name: 'Growing', type: 'number', worked: true })
  def = addMethod(def, { on: { on: 'game' }, name: 'Plant' })
  const chosen = setPick(def, { method: 'plant', pick: 'target', place: garden })
  if ('uses' in chosen) throw new Error(chosen.uses.join())
  def = addMethod(chosen.def, { on: { on: 'piece', id: crop }, name: 'Pick', from: garden })
  const b = builder(def)
  const { set, move, when, save, event } = b

  type Value = Extract<Part, { slot: 'value' }>
  type Picked = Extract<Part, { slot: 'pick' }>
  /** A worked-out number: the calculation, then each of its slots by name. */
  const calculate = (ref: string, how: string, ...picks: [string, string][]) => {
    const at = atFor(b.def, ref)
    const parts = (l: Line) => doParts({ def: b.def, at, line: l }, (l as Extract<Line, { kind: 'if' }>).then[0]!)
    const value = parts(linesOf(b.def, ref)[0]!).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value') as Value
    save(ref, picks.reduce((l, [label, words]) => pick((parts(l).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label) as Picked).options(b.def), words).apply(l),
      pick(value.options(), how).apply(linesOf(b.def, ref)[0]!)))
  }
  calculate('worked.player.score', 'the total of', ['Property', 'Worth'], ['Which', "Crops in this player's Basket"])
  calculate('worked.game.growing', 'the number of', ['Which', 'Crops on Garden'])

  let at = atFor(b.def, 'setup')
  save('setup', line(pick(shufflePlaces(b.def, at), 'Sack').apply))

  /** "any", "no" or "how many" of the set just chosen. */
  const many = (at: At, words: string, i = 0) => (l: Line | undefined) => {
    const test = (l as Extract<Line, { kind: 'if' }>).cond.tests[i]!
    return pick((testParts({ def: b.def, at }, test)[0] as Picked).options(b.def), words).apply(l, i)
  }
  const refuse = (at: At) => pick(verbs(at), 'Refuse when… (checked first)').apply
  /** The number of Crops in Sack against 0: a count is what every player may be told of a Sack nobody can see into. */
  const sack = (at: At, op: string, i = 0) => (l?: Line) => literal(at, 0, 'test').apply(
    pick(operatorsFor('number', at), op).apply(many(at, 'the number of', i)(pick(conditionLefts(b.def, at), 'Crops in Sack').apply(l, i)), i), i)

  at = atFor(b.def, 'where.plant')
  save('where.plant', line(
    () => pick(conditionLefts(b.def, at), 'Crops on the chosen space').apply({ kind: 'where', cond: { join: 'and', tests: [] } }),
    many(at, 'there is no')))

  at = atFor(b.def, 'actions.plant')
  save('actions.plant',
    line(refuse(at), sack(at, 'is'), refuseWith('Sack is empty').apply),
    line(move(at, 'the top Crop of Sack', 'the chosen space')),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  at = atFor(b.def, 'actions.pick')
  save('actions.pick',
    line(refuse(at), when(at, "the game's Growing", '<', 3), l => (isConditional(l) ? addTest(l, 'and') : l!),
      sack(at, '>', 1), refuseWith('Let it grow').apply),
    line(move(at, 'this Crop', 'my Basket')),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  const leaves = event({ on: 'place', id: garden }, 'a piece leaves a space')
  at = atFor(b.def, leaves)
  save(leaves, line(when(at, "this space's Rich", 'is', 'yes'), set(at, "the current player's Bonus", 'Add', a => literal(a, 2, 'set'))))

  const turn = event({ on: 'game' }, 'a turn starts')
  at = atFor(b.def, turn)
  save(turn, line(sack(at, 'is'), l => (isConditional(l) ? addTest(l, 'and') : l!),
    l => many(at, 'there is no', 1)(pick(conditionLefts(b.def, at), 'Crops on Garden').apply(l, 1)),
    l => pick(endWinners(b.def, at, l), 'whoever has the most Score (ties share)').apply(l)))

  return { def: b.def, lines: b.lines, say: b.say, leaves, turn }
}

describe('Harvest, built from Blank', () => {
  const { def, say, leaves, turn } = harvest()

  it('is the recorded definition', () => pinned('harvest', def))

  it('reads back as sentences', () => {
    expect(say('worked.player.score')).toEqual(["the total Worth of Crops in this player's Basket"])
    expect(say('worked.game.growing')).toEqual(['the number of Crops on Garden'])
    expect(say('where.plant')).toEqual(['A space where there is no Crop on the chosen space'])
    expect(say('actions.plant')).toEqual(['Refuse when there is no Crop in Sack because “Sack is empty”', 'Move the top Crop of Sack to the chosen space', 'End the turn, next: the next player'])
    expect(say('actions.pick')).toEqual(["Refuse when the game's Growing < 3 and the number of Crops in Sack > 0 because “Let it grow”", 'Move this Crop to my Basket', 'End the turn, next: the next player'])
    expect(say(leaves)).toEqual(["If this space's Rich is yes → Add 2 to the current player's Bonus"])
    expect(say(turn)).toEqual(['If there is no Crop in Sack and there is no Crop on Garden → End the game, whoever has the most Score (ties share) wins'])
  })

  it('gives a button its space, and no button the hidden pieces', () => {
    expect(def.actions.map(a => [a.id, a.params!.map(p => p.name), a.input])).toEqual([['plant', ['target'], { button: true }], ['pick', ['this'], undefined]])
  })
})

// Hop: a made-up capture game. Slide a stone one square diagonally, or jump another player's and take it off; a stone that
// reaches the far edge is crowned and may go back.
function hop() {
  let def = setPlayers(blank('Hop'), { min: 2, max: 2 })
  def = addPlace(def, { name: 'Mat', each: false, sees: 'everyone', layout: 'square', count: 0, rows: 6, cols: 6 })
  const mat = def.boards![0]!.id
  def = addKind(def, { name: 'Stone' })
  const stone = def.components[0]!.id
  def = startIn(def, { kind: stone, place: mat, each: true })
  def = setRows(def, { kind: stone, rows: Array.from({ length: 6 }, () => ({})) })
  const dark = (rows: number[]) => rows.flatMap(r => [0, 1, 2, 3, 4, 5].filter(c => (r + c) % 2 === 1).map(c => `${r},${c}`))
  for (const [seat, rows] of [[0, [4, 5]], [1, [0, 1]]] as const)
    dark([...rows]).forEach((square, row) => { def = setStart(def, { kind: stone, row, seat, key: `${mat}@${square}` }) })
  def = addProperty(def, { kind: stone, name: 'Crowned', type: 'yesno', changes: true })
  def = addPlace(def, { name: 'Box', each: false, sees: 'everyone', layout: 'row' })
  def = addProperty(def, { on: 'player', name: 'Stones left', type: 'number', worked: true })
  for (const name of ['Slide', 'Jump']) {
    def = addMethod(def, { on: { on: 'piece', id: stone }, name, from: mat })
    const to = setPick(def, { method: def.actions.at(-1)!.id, pick: 'target', place: mat })
    if ('uses' in to) throw new Error(to.uses.join())
    def = to.def
  }
  const b = builder(def)
  const { set, move, save, event } = b
  type Cond = Extract<Line, { kind: 'where' }>
  type Picked = Extract<Part, { slot: 'pick' }>
  /** Chooses in the `n`th dropdown of that name in test `i` of the line. */
  const choose = (at: At, i: number, label: string, words: string, n = 0) => (l?: Line): Line => {
    const parts = testParts({ def: b.def, at }, (l as Cond).cond.tests[i]!)
    const found = parts.filter((p): p is Picked => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label)[n]
    if (!found) throw new Error(`No ${label}: ${JSON.stringify((l as Cond).cond.tests[i])} ${parts.map(p => (typeof p === "string" ? p : (p as { label?: string }).label)).join("|")}`)
    return pick(found.options(b.def), words).apply(l, i)
  }
  /** One more test of where the chosen space is, said this way. */
  const asked = (at: At, words: string) => (l?: Line): Line => {
    const before = (l as Cond).cond.tests.length
    const more = before ? addTest(l as Cond, 'and') : l!
    const made = pick(conditionLefts(b.def, at), 'where the chosen space is').apply(more, before)
    return choose(at, before, 'Where it is', words)(made)
  }
  /** One more test: there is none of this set. */
  const noneOf = (at: At, set: string) => (l?: Line): Line => {
    const before = (l as Cond).cond.tests.length
    const made = pick(conditionLefts(b.def, at), set).apply(before ? addTest(l as Cond, 'and') : l!, before)
    return choose(at, before, 'There is, or the number of', 'there is no')(made)
  }
  const ticked = (at: At, i: number) => (l?: Line): Line => {
    const parts = () => testParts({ def: b.def, at }, (l as Cond).cond.tests[i]!)
    const last = <K extends 'pick' | 'value'>(kind: K, label: string) => parts().filter((p): p is Extract<Part, { slot: K }> => typeof p !== 'string' && 'slot' in p && p.slot === kind && (p as Picked).label === label).at(-1)!
    l = pick(last('pick', 'What is tested').options(b.def), "this Stone's Crowned").apply(l, i)
    return pick(last('value', 'Compared with').options(), 'yes').apply(l, i)
  }
  /** Of them, those that are another player's. */
  const theirs = (at: At, i: number) => (l?: Line): Line => {
    const parts = () => testParts({ def: b.def, at }, (l as Cond).cond.tests[i]!)
    const last = <K extends 'pick' | 'value'>(kind: K, label: string) => parts().filter((p): p is Extract<Part, { slot: K }> => typeof p !== 'string' && 'slot' in p && p.slot === kind && (p as Picked).label === label).at(-1)!
    l = (parts().find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'button') as Extract<Part, { slot: 'button' }>).option.apply(l, i)
    l = pick(last('pick', 'its …').options(b.def), 'its owner').apply(l, i)
    l = pick(last('pick', 'Compare').options(b.def), 'is not').apply(l, i)
    return pick(last('value', 'Compared with').options(), 'me').apply(l, i)
  }
  const nowhere: Line = { kind: 'where', cond: { join: 'and', tests: [] } }
  /** (the chosen space is ahead of this Stone, or this Stone is crowned) */
  const mine = (at: At, i: number) => (l?: Line): Line => {
    const part = testParts({ def: b.def, at }, (l as Cond).cond.tests[i]!).find((p): p is Extract<Part, { slot: 'value' }> => typeof p !== 'string' && 'slot' in p && p.slot === 'value' && p.label === 'For which player')!
    return pick(part.options(), 'me').apply(l, i)
  }
  const onward = (at: At, i: number) => [asked(at, 'ahead of'), mine(at, i), (l?: Line) => addGroup(l as Cond), ticked(at, i)]

  let at = atFor(b.def, 'where.slide')
  save('where.slide', line(() => asked(at, 'next to (corners)')(nowhere), noneOf(at, 'Stones on the chosen space'), ...onward(at, 2)))
  at = atFor(b.def, 'where.jump')
  save('where.jump', line(() => asked(at, 'in a line from')(nowhere), choose(at, 0, 'Which way', 'diagonally'), choose(at, 0, 'How far', 'exactly'), noneOf(at, 'Stones on the chosen space'),
    (l?: Line) => pick(conditionLefts(b.def, at), "Stones on the space between this Stone's space and the chosen space").apply(addTest(l as Cond, 'and'), 2),
    choose(at, 2, 'There is, or the number of', 'there is a'), theirs(at, 2), ...onward(at, 3)))

  at = atFor(b.def, 'actions.slide')
  save('actions.slide', line(move(at, 'this Stone', 'the chosen space')), line(pick(verbs(at), 'End the turn').apply, usualNext))

  at = atFor(b.def, 'actions.jump')
  const moved = (label: string, words: string) => (l?: Line): Line => {
    const d = (l as Extract<Line, { kind: 'do' }>).do
    const found = doParts({ def: b.def, at, line: l }, d).find((p): p is Picked => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label)
    if (!found) throw new Error(`No ${label}`)
    return pick(found.options(b.def), words).apply(l)
  }
  save('actions.jump',
    line(pick(moveWhats(b.def, at), 'the top one in…').apply, moved('Which', "Stone on the space between this Stone's space and the chosen space"), moved('Where it goes', 'Box')),
    line(move(at, 'this Stone', 'the chosen space')),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  const left = 'worked.player.stonesLeft'
  at = atFor(b.def, left)
  const start = linesOf(b.def, left)[0]!
  const given = (l: Line) => doParts({ def: b.def, at, line: l }, (l as Extract<Line, { kind: 'if' }>).then[0]!)
  const inGive = (label: string, words: string, after = false) => (l: Line): Line => {
    const parts = given(l)
    const from = after ? parts.findIndex(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === 'Which') + 1 : 0
    const found = parts.slice(from).find(p => typeof p !== 'string' && 'slot' in p && (p.slot === 'pick' || p.slot === 'value') && p.label === label) as Picked | Extract<Part, { slot: 'value' }>
    return pick(found.slot === 'pick' ? found.options(b.def) : found.options(), words).apply(l)
  }
  const value = (words: string) => (l: Line): Line => {
    const found = given(l).find((p): p is Extract<Part, { slot: 'value' }> => typeof p !== 'string' && 'slot' in p && p.slot === 'value')!
    return pick(found.options(), words).apply(l)
  }
  const where = (l: Line): Line => (given(l).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'button') as Extract<Part, { slot: 'button' }>).option.apply(l)
  save(left, [value('the number of'), inGive('Which', 'Stones on Mat'), where, inGive('its …', 'its owner', true), inGive('Compared with', 'this player', true)]
    .reduce<Line>((l, step) => step(l), start))

  const arrive = event({ on: 'place', id: mat }, 'a piece arrives on a space')
  at = atFor(b.def, arrive)
  const onFar = () => {
    let l = pick(verbs(at), 'If…').apply()
    l = pick(conditionLefts(b.def, at), 'where this space is').apply(l)
    l = choose(at, 0, 'Where it is', 'on the edge')(l)
    l = choose(at, 0, 'Which edge', 'on the far side')(l)
    const who = testParts({ def: b.def, at }, (l as Cond).cond.tests[0]!).find((p): p is Extract<Part, { slot: 'value' }> => typeof p !== 'string' && 'slot' in p && p.slot === 'value')!
    l = pick(who.options(), "the arrived piece's owner").apply(l)
    const option = pick(setTargets(b.def, at), "the arrived piece's Crowned")
    return literal(at, true, 'set').apply(option.apply(l))
  }
  save(arrive, onFar())

  const turn = event({ on: 'game' }, 'a turn starts')
  at = atFor(b.def, turn)
  const most = (l?: Line) => pick(endWinners(b.def, at, l), 'whoever has the most Stones left (ties share)').apply(l)
  const none = () => {
    let l = pick(verbs(at), 'If…').apply()
    l = pick(conditionLefts(b.def, at), "the current player's Stones left").apply(l)
    return literal(at, 0, 'test').apply(pick(operatorsFor('number', at), 'is').apply(l))
  }
  save(turn, most(none()), most(pick(conditionLefts(b.def, at), 'the current player can do nothing').apply(pick(verbs(at), 'If…').apply())))

  return { def: b.def, lines: b.lines, say: b.say, refs: { arrive, turn }, set }
}

describe('Hop, built from Blank', () => {
  const { def, lines, say, refs } = hop()

  it('is the recorded definition', () => pinned('hop', def))

  it('reads back as sentences', () => {
    const onward = "(the chosen space is ahead of this Stone for me or this Stone's Crowned is yes)"
    expect(say('where.slide')).toEqual([`A space where the chosen space is next to (corners) this Stone and there is no Stone on the chosen space and ${onward}`])
    expect(say('where.jump')[0]).toContain("there is a Stone on the space between this Stone's space and the chosen space where its owner is not me")
    expect(say('where.jump')[0]).toContain('the chosen space is in a line from this Stone diagonally exactly 2 away over anything')
    expect(say('actions.jump')).toEqual([
      "Move the Stone on the space between this Stone's space and the chosen space to Box",
      'Move this Stone to the chosen space',
      'End the turn, next: the next player',
    ])
    expect(say('worked.player.stonesLeft')).toEqual(['the number of Stones on Mat where its owner is this player'])
    expect(say(refs.arrive)).toEqual(["If this space is on the edge on the far side for the arrived piece's owner → Set the arrived piece's Crowned to yes"])
    expect(say(refs.turn)).toEqual([
      "If the current player's Stones left is 0 → End the game, whoever has the most Stones left (ties share) wins",
      'If the current player can do nothing → End the game, whoever has the most Stones left (ties share) wins',
    ])
  })

  it('gives the same lines back for every ruleset, and every line is finished', () => {
    expect(allRefs(def).filter(at => linesOf(def, at).length).sort()).toEqual(Object.keys(lines).sort())
    for (const at of Object.keys(lines)) expect(linesOf(def, at)).toEqual(lines[at])
  })
})

// The functions Studio writes for spaces related to other spaces, all of them on one board, for the engine to run
// (StudioSpacesTests).
describe('spaces related to other spaces', () => {
  it('writes the recorded functions', () => {
    const def = addPlace(blank('Spaces'), { name: 'Field', each: false, sees: 'everyone', layout: 'square', count: 0, rows: 5, cols: 5 })
    const field = def.boards![0]!.id
    const calls = [...HELPER_NAMES.map(name => call(name)), call(`ahead_${field}`), call(`behind_${field}`)]
    const { functions, boards } = withHelpers({ ...def, setup: calls as never })
    expect(functions!.length).toBe(calls.length)
    pinned('spaces', { boards, functions } as never)
  })
})

// Lead: a made-up card game of following a colour. It remembers the best card and who played it, and that player leads next.
function lead() {
  let def = blank('Lead')
  def = addKind(def, { name: 'Card' })
  const card = def.components[0]!.id
  def = addProperty(def, { kind: card, name: 'Name', type: 'text' })
  def = addProperty(def, { kind: card, name: 'Colour', type: 'list', values: ['Red', 'Blue', 'Green'] })
  def = addProperty(def, { kind: card, name: 'Rank', type: 'number' })
  def = setRows(def, { kind: card, rows: ['Red', 'Blue', 'Green'].flatMap(colour => Array.from({ length: 8 }, (_, i) => ({ name: `${colour} ${i + 1}`, colour, rank: i + 1 }))) })
  def = addPlace(def, { name: 'Deck', each: false, sees: 'nobody', startsWith: card })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner' })
  def = addPlace(def, { name: 'Middle', each: false, sees: 'everyone', layout: 'row' })
  def = addPlace(def, { name: 'Won', each: true, sees: 'nobody' })
  def = addProperty(def, { on: 'game', name: 'Led colour', type: 'list', values: ['None', 'Red', 'Blue', 'Green'] })
  def = addProperty(def, { on: 'game', name: 'Best card', type: 'piece', of: card })
  def = addProperty(def, { on: 'game', name: 'Best player', type: 'player' })
  def = addProperty(def, { on: 'game', name: 'Played', type: 'number' })
  def = addProperty(def, { on: 'player', name: 'Can follow', type: 'yesno', worked: true })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', worked: true })
  def = addMethod(def, { on: { on: 'piece', id: card }, name: 'Play', from: 'hand' })
  const b = builder(def)
  const { set, move, when, save } = b

  type Slot<K> = Extract<Part, { slot: K }>
  const parts = (at: At, l: Line) => doParts({ def: b.def, at, line: l }, (l as Extract<Line, { kind: 'if' }>).then[0]!)
  const part = <K extends 'pick' | 'value' | 'button'>(all: Part[], slot: K, label?: string) =>
    all.find(p => typeof p !== 'string' && 'slot' in p && p.slot === slot && (label === undefined || (p as Slot<'pick'>).label === label)) as Slot<K>

  // Can follow: a Card of the led colour is in this player's Hand.
  let at = atFor(b.def, 'worked.player.canFollow')
  let follow = addIf(linesOf(b.def, 'worked.player.canFollow'))
  let l = pick(conditionLefts(b.def, at), "Cards in this player's Hand").apply(follow[0])
  l = part(testParts({ def: b.def, at }, (l as Extract<Line, { kind: 'if' }>).cond.tests[0]!), 'button').option.apply(l)
  const test = () => testParts({ def: b.def, at }, (l as Extract<Line, { kind: 'if' }>).cond.tests[0]!)
  const lastPick = (label: string) => test().filter(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label).at(-1) as Slot<'pick'>
  l = pick(lastPick('its …').options(b.def), 'its Colour').apply(l)
  l = pick((test().filter(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value').at(-1) as Slot<'value'>).options(), "the game's Led colour").apply(l)
  l = pick(part(parts(at, l), 'value').options(), 'yes').apply(l)
  follow = [l, pick(part(parts(at, follow[1]!), 'value').options(), 'no').apply(follow[1])]
  save('worked.player.canFollow', ...follow)

  at = atFor(b.def, 'worked.player.score')
  const start = linesOf(b.def, 'worked.player.score')[0]!
  l = pick(part(parts(at, start), 'value').options(), 'the number of').apply(start)
  l = pick(part(parts(at, l), 'pick', 'Which').options(b.def), "Cards in this player's Won").apply(l)
  save('worked.player.score', l)

  at = atFor(b.def, 'setup')
  const each: At = { ...at, loops: [ref('players')] }
  const forEach = pick(forEachSets(b.def, at), 'each player').apply()
  save('setup',
    line(pick(shufflePlaces(b.def, at), 'Deck').apply),
    inside(forEach, ...[line(move(each, 'the top Card of Deck', 'their Hand'), moveCount(5).apply)]))

  at = atFor(b.def, 'actions.play')
  const and = (l?: Line) => (isConditional(l) ? addTest(l, 'and') : l!)
  /** Test `i` of a line, added to it, against a value picked or typed. */
  const also = (i: number, left: string, op: string, right: string | number) => (l?: Line) => {
    const option = pick(conditionLefts(b.def, at), left)
    const made = option.apply(and(l), i)
    const entry = entryFor(b.def, at, (option.ast as { left: Parameters<typeof entryFor>[2] }).left)
    const next = pick(operatorsFor(entry.type, at), op).apply(made, i)
    return (typeof right === 'number' ? literal(at, right, 'test') : pick(rightsFor(b.def, at, entry, 'test'), right)).apply(next, i)
  }
  /** One more thing the line does. */
  const then = (verb: string, ...slots: ((l: Line, i: number) => Line)[]) => (l?: Line): Line => {
    const i = (l as Extract<Line, { kind: 'if' }>).then.length
    return slots.reduce((made, s) => s(made, i), pick(verbs(at, l), verb).apply(l, i))
  }
  const setting = (target: string, value: string | number) => (l?: Line) => {
    const option = pick(setTargets(b.def, at), target)
    return then('Set', (x, i) => option.apply(x, i), (x, i) => (typeof value === 'number' ? literal(at, value, 'set') : pick(rightsFor(b.def, at, option.entry, 'set'), value)).apply(x, i))(l)
  }
  const turnTo = (who: string) => (value: Line, i: number) => pick(part<'pick'>(doParts({ def: b.def, at, line: value }, (value as Extract<Line, { kind: 'if' }>).then[i]!), 'pick', 'Who is next').options(b.def), who).apply(value, i)
  const ifThe = (left: string, op: string, right: string | number) => when(at, left, op, right)

  // "Each player's Hand has nothing": no player where the number of Cards in their Hand is over 0.
  const nobodyHolds = (l?: Line): Line => {
    let made = pick(conditionLefts(b.def, at), 'players').apply(and(l), 1)
    const test = () => testParts({ def: b.def, at }, (made as Extract<Line, { kind: 'if' }>).cond.tests[1]!)
    made = pick(part(test(), 'pick', 'There is, or the number of').options(b.def), 'there is no').apply(made, 1)
    made = part(test(), 'button').option.apply(made, 1)
    const last = (label: string) => test().filter(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label).at(-1) as Slot<'pick'>
    made = pick(last('their …').options(b.def), 'Cards in their Hand').apply(made, 1)
    made = pick(last('There is, or the number of').options(b.def), 'the number of').apply(made, 1)
    made = pick(last('Compare').options(b.def), '>').apply(made, 1)
    return (test().filter(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value').at(-1) as Slot<'value'>).type(0).apply(made, 1)
  }

  save('actions.play',
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, ifThe("the game's Played", '>', 0),
      also(1, "this Card's Colour", 'is not', "the game's Led colour"), also(2, 'my Can follow', 'is', 'yes'), refuseWith('Follow the colour').apply),
    line(move(at, 'this Card', 'Middle')),
    line(ifThe("the game's Played", 'is', 0), setting("the game's Led colour", "this Card's Colour"),
      setting("the game's Best card", 'this Card'), setting("the game's Best player", 'me')),
    line(ifThe("this Card's Colour", 'is', "the game's Led colour"), also(1, "this Card's Rank", '>', "the game's Best card's Rank"),
      setting("the game's Best card", 'this Card'), setting("the game's Best player", 'me')),
    line(set(at, "the game's Played", 'Add', a => literal(a, 1, 'set'))),
    line(ifThe("the game's Played", 'is', 'the number of'),
      l => pick(part(testParts({ def: b.def, at }, (l as Extract<Line, { kind: 'if' }>).cond.tests[0]!), 'pick', 'Which').options(b.def), 'players').apply(l),
      l => pick(moveWheres(b.def, at), "the game's Best player's Won").apply(pick(moveWhats(b.def, at), 'everything in Middle').apply(l, 0), 0),
      setting("the game's Played", 0), setting("the game's Best card", 'nothing')),
    line(ifThe("the game's Played", 'is', 0), nobodyHolds, l => pick(endWinners(b.def, at, l), 'whoever has the most Score (ties share)').apply(l)),
    line(ifThe("the game's Played", 'is', 0), l => then('End the turn', turnTo("the game's Best player"))(l), l => setStop(l!, true)),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  return { def: b.def, lines: b.lines, say: b.say }
}

describe('Lead, built from Blank', () => {
  const { def, lines, say } = lead()

  it('is the recorded definition', () => pinned('lead', def))

  it('reads back as sentences', () => {
    expect(say('worked.player.canFollow')).toEqual(["If there is a Card in this player's Hand where its Colour is the game's Led colour → give back yes", 'Otherwise → give back no'])
    expect(say('worked.player.score')).toEqual(["the number of Cards in this player's Won"])
    expect(say('actions.play')).toEqual([
      "Refuse when the game's Played > 0 and this Card's Colour is not the game's Led colour and my Can follow is yes because “Follow the colour”",
      'Move this Card to Middle',
      "If the game's Played is 0 → Set the game's Led colour to this Card's Colour. Set the game's Best card to this Card. Set the game's Best player to me",
      "If this Card's Colour is the game's Led colour and this Card's Rank > the game's Best card's Rank → Set the game's Best card to this Card. Set the game's Best player to me",
      "Add 1 to the game's Played",
      "If the game's Played is the number of players → Move everything in Middle to the game's Best player's Won. Set the game's Played to 0. Set the game's Best card to nothing",
      "If the game's Played is 0 and there is no player where the number of Cards in their Hand > 0 → End the game, whoever has the most Score (ties share) wins",
      "If the game's Played is 0 → End the turn, next: the game's Best player. Stop",
      'End the turn, next: the next player',
    ])
  })

  it('gives the same lines back for every ruleset', () => {
    expect(allRefs(def).filter(at => linesOf(def, at).length).sort()).toEqual(Object.keys(lines).sort())
    for (const at of Object.keys(lines)) expect(linesOf(def, at)).toEqual(lines[at])
  })
})

// Keeper: a made-up game of taking weights. The heaviest shelf is remembered, and its player; anyone else may raid it.
function keeper() {
  let def = blank('Keeper')
  def = addKind(def, { name: 'Token' })
  const token = def.components[0]!.id
  def = addProperty(def, { kind: token, name: 'Name', type: 'text' })
  def = addProperty(def, { kind: token, name: 'Weight', type: 'number' })
  def = setRows(def, { kind: token, rows: Array.from({ length: 12 }, (_, i) => ({ name: `Token ${i + 1}`, weight: (i % 6) + 1 })) })
  def = addPlace(def, { name: 'Pool', each: false, sees: 'everyone', layout: 'row', startsWith: token })
  def = addPlace(def, { name: 'Shelf', each: true, sees: 'everyone', layout: 'row' })
  def = addProperty(def, { on: 'game', name: 'Guarded', type: 'place' })
  def = addProperty(def, { on: 'game', name: 'Keeper', type: 'player' })
  def = addProperty(def, { on: 'player', name: 'Load', type: 'number', worked: true })
  def = addMethod(def, { on: { on: 'piece', id: token }, name: 'Take', from: 'pool' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Raid' })
  const b = builder(def)
  const { move, when, save, event } = b
  type If = Extract<Line, { kind: 'if' }>
  type Slot<K> = Extract<Part, { slot: K }>
  const found = <K extends 'pick' | 'value'>(all: Part[], slot: K, label: string) =>
    all.find(p => typeof p !== 'string' && 'slot' in p && p.slot === slot && (p as Slot<'pick'>).label === label) as Slot<K>
  const outcome = (at: At, l: Line, i: number) => doParts({ def: b.def, at, line: l }, (l as If).then[i]!)
  /** One more thing the line does, and its slots. */
  const then = (at: At, verb: string, ...slots: ((l: Line, i: number) => Line)[]) => (l?: Line): Line => {
    const i = (l as If).then.length
    return slots.reduce((made, s) => s(made, i), pick(verbs(at, l), verb).apply(l, i))
  }
  const setting = (at: At, target: string, value: string) => (l?: Line) => {
    const option = pick(setTargets(b.def, at), target)
    return then(at, 'Set', (x, i) => option.apply(x, i), (x, i) => pick(rightsFor(b.def, at, option.entry, 'set'), value).apply(x, i))(l)
  }
  const kept = (at: At) => [setting(at, "the game's Keeper", 'me'), setting(at, "the game's Guarded", 'my Shelf')]

  let at = atFor(b.def, 'worked.player.load')
  let load = linesOf(b.def, 'worked.player.load')[0]!
  load = pick(found(outcome(at, load, 0), 'value', 'Value').options(), 'the total of').apply(load)
  load = pick(found(outcome(at, load, 0), 'pick', 'Property').options(b.def), 'Weight').apply(load)
  load = pick(found(outcome(at, load, 0), 'pick', 'Which').options(b.def), "Tokens in this player's Shelf").apply(load)
  save('worked.player.load', load)

  at = atFor(b.def, 'actions.take')
  const nobody = line(when(at, "the game's Keeper", 'is', 'nobody'), ...kept(at))
  let more = addElse([nobody], 0, true)[1]!
  const heavier = pick(conditionLefts(b.def, at), 'my Load')
  more = heavier.apply(more, 0)
  more = pick(operatorsFor('number', at), '>').apply(more, 0)
  more = pick(rightsFor(b.def, at, entryFor(b.def, at, (heavier.ast as { left: Parameters<typeof entryFor>[2] }).left), 'test'), "the game's Keeper's Load").apply(more, 0)
  save('actions.take', line(move(at, 'this Token', 'my Shelf')), nobody, line(() => more, ...kept(at)), line(pick(verbs(at), 'End the turn').apply, usualNext))

  at = atFor(b.def, 'actions.raid')
  const refuse = (left: string, right: string, why: string) =>
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, left, 'is', right), refuseWith(why).apply)
  const d = (l: Line) => doParts({ def: b.def, at, line: l }, (l as Extract<Line, { kind: 'do' }>).do)
  let raid = pick(moveWhats(b.def, at), 'the one with the highest…').apply()
  raid = pick(found(d(raid), 'pick', 'Which').options(b.def), "Token in the game's Guarded").apply(raid)
  raid = pick(found(d(raid), 'pick', 'Property').options(b.def), 'Weight').apply(raid)
  raid = pick(moveWheres(b.def, at), 'my Shelf').apply(raid)
  let turn = pick(verbs(at), 'End the turn').apply()
  turn = pick((doParts({ def: b.def, at, line: turn }, (turn as Extract<Line, { kind: 'do' }>).do)[1] as Extract<Part, { slot: 'pick' }>).options(b.def), 'the next player after…').apply(turn)
  turn = pick(found(d(turn), 'value', 'Which player').options(), "the game's Keeper").apply(turn)
  save('actions.raid', refuse("the game's Guarded", 'nothing', 'Nothing guarded'), refuse("the game's Keeper", 'me', 'Your own shelf'), raid, turn)

  const starts = event({ on: 'game' }, 'a turn starts')
  at = atFor(b.def, starts)
  const empty = () => {
    const l = pick(conditionLefts(b.def, at), 'Tokens in Pool').apply(pick(verbs(at), 'If…').apply())
    const test = testParts({ def: b.def, at }, (l as If).cond.tests[0]!)
    return pick(found(test, 'pick', 'There is, or the number of').options(b.def), 'there is no').apply(l, 0)
  }
  save(starts, pick(endWinners(b.def, at, empty()), 'whoever has the least Load (ties share)').apply(empty()))

  return { def: b.def, lines: b.lines, say: b.say, starts }
}

describe('Keeper, built from Blank', () => {
  const { def, lines, say, starts } = keeper()

  it('is the recorded definition', () => pinned('keeper', def))

  it('reads back as sentences', () => {
    expect(say('worked.player.load')).toEqual(["the total Weight of Tokens in this player's Shelf"])
    expect(say('actions.take')).toEqual([
      'Move this Token to my Shelf',
      "If the game's Keeper is nobody → Set the game's Keeper to me. Set the game's Guarded to my Shelf",
      "Otherwise if my Load > the game's Keeper's Load → Set the game's Keeper to me. Set the game's Guarded to my Shelf",
      'End the turn, next: the next player',
    ])
    expect(say('actions.raid')).toEqual([
      "Refuse when the game's Guarded is nothing because “Nothing guarded”",
      "Refuse when the game's Keeper is me because “Your own shelf”",
      "Move the Token in the game's Guarded with the highest Weight to my Shelf",
      "End the turn, next: the next player after the game's Keeper",
    ])
    expect(say(starts)).toEqual(['If there is no Token in Pool → End the game, whoever has the least Load (ties share) wins'])
  })

  it('gives the same lines back for every ruleset, and every line is finished', () => {
    expect(allRefs(def).filter(at => linesOf(def, at).length).sort()).toEqual(Object.keys(lines).sort())
    for (const at of Object.keys(lines)) expect(linesOf(def, at)).toEqual(lines[at])
  })
})

// Offer: a made-up game where a method asks the player for more than a piece or a space. One Item is on a Stand; each
// player in turn names a higher number than the last or drops out; the last one in takes the Item and pays.
function offer() {
  let def = setPlayers(blank('Offer'), { min: 2, max: 4 })
  def = addKind(def, { name: 'Item' })
  const item = def.components[0]!.id
  def = addProperty(def, { kind: item, name: 'Name', type: 'text' })
  def = addProperty(def, { kind: item, name: 'Worth', type: 'number' })
  def = setRows(def, { kind: item, rows: ['Lamp', 'Vase', 'Clock', 'Chair', 'Globe', 'Chest', 'Mirror', 'Harp'].map((name, i) => ({ name, worth: [3, 1, 6, 2, 4, 5, 2, 4][i] })) })
  def = addPlace(def, { name: 'Stack', each: false, sees: 'nobody', startsWith: item })
  def = addPlace(def, { name: 'Stand', each: false, sees: 'everyone', layout: 'row' })
  def = addPlace(def, { name: 'Bin', each: false, sees: 'everyone' })
  def = addPlace(def, { name: 'Shelf', each: true, sees: 'everyone', layout: 'row' })
  def = addProperty(def, { on: 'player', name: 'Coins', type: 'number', start: 12 })
  def = addProperty(def, { on: 'player', name: 'Out', type: 'yesno', start: false })
  def = addProperty(def, { on: 'player', name: 'Total', type: 'number', worked: true })
  def = addProperty(def, { on: 'game', name: 'High', type: 'number', start: 0 })
  def = addProperty(def, { on: 'game', name: 'Leader', type: 'player' })
  def = addRuleset(def, { name: 'Settle' })
  def = addRuleset(def, { name: 'Carry on' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Raise' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Drop' })
  def = addAsk(def, { method: 'raise', sort: 'number' })
  const b = builder(def)
  const { set, move, when, save, from } = b

  type Picked = Extract<Part, { slot: 'pick' }>
  type Value = Extract<Part, { slot: 'value' }>
  const slots = (l: Line, at: At) => doParts({ def: b.def, at, line: l }, l.kind === 'if' ? l.then[0]! : (l as Extract<Line, { kind: 'do' }>).do)
  const the = <K extends 'pick' | 'value' | 'button'>(parts: Part[], kind: K, label?: string) => {
    const found = parts.find(p => typeof p !== 'string' && 'slot' in p && p.slot === kind && (!label || (p as Picked).label === label))
    if (!found) throw new Error(`No ${kind} ${label ?? ''}: ${parts.map(p => (typeof p === 'string' ? p : p.said)).join(' ')}`)
    return found as Extract<Part, { slot: K }>
  }

  // The numbers a Raise may name: from High + 1 to my Coins.
  const low = 'limit.raise.askNumber.min'
  let at = atFor(b.def, low)
  let limit = linesOf(b.def, low)[0]!
  limit = pick(the(slots(limit, at), 'value').options(), '+').apply(limit)
  const side = (n: number) => slots(limit, at).filter((p): p is Value => typeof p !== 'string' && 'slot' in p && p.slot === 'value')[n]!
  limit = pick(side(0).options(), "the game's High").apply(limit)
  limit = side(1).type(1).apply(limit)
  save(low, limit)
  const high = 'limit.raise.askNumber.max'
  at = atFor(b.def, high)
  limit = linesOf(b.def, high)[0]!
  save(high, pick(the(slots(limit, at), 'value').options(), 'my Coins').apply(limit))

  const run = (at: At, words: string) => line(pick(runTargets(b.def, at), words).apply)
  /** "the turn goes to the next player after the current player where their Out is no", on a line. */
  const onward = (at: At, l?: Line): Line => {
    let made = l ?? pick(verbs(at), 'End the turn').apply()
    made = pick(the(slots(made, at), 'pick', 'Who is next').options(b.def), 'the next player after…').apply(made)
    made = the(slots(made, at), 'button').option.apply(made)
    for (const [label, words] of [['their …', 'their Out'], ['Value', 'no']] as const) {
      const parts = slots(made, at)
      if (label === 'Value') {
        const values = parts.filter((p): p is Value => typeof p !== 'string' && 'slot' in p && p.slot === 'value')
        made = pick(values.at(-1)!.options(), words).apply(made)
      } else made = pick(the(parts, 'pick', label).options(b.def), words).apply(made)
    }
    return made
  }

  at = atFor(b.def, 'procedures.settle')
  const each: At = { ...at, loops: [ref('players')] }
  const forEach = pick(forEachSets(b.def, at), 'each player').apply() 
  const nobody = when(at, "the game's Leader", 'is', 'nobody')
  const [kept, sold] = [
    line(nobody, move(at, 'everything in Stand', 'Bin')),
    line(move(at, 'everything in Stand', "the game's Leader's Shelf"),),
  ]
  const [toBin] = addElse([kept], 0, false).slice(1) as [Extract<Line, { kind: 'if' }>]
  const paid = set(at, "the game's Leader's Coins", 'Subtract', from("the game's High"))
  save('procedures.settle',
    kept,
    { ...toBin, then: [(sold as Extract<Line, { kind: 'do' }>).do, (paid() as Extract<Line, { kind: 'do' }>).do] },
    line(set(at, "the game's High", 'Set', a => literal(a, 0, 'set'))),
    line(set(at, "the game's Leader", 'Set', from('nobody'))),
    inside(forEach, line(set(each, "their Out", 'Set', a => literal(a, false, 'set')))),
    line(when(at, "Stack's count", 'is', 0), l => pick(endWinners(b.def, at, l), 'whoever has the most Total (ties share)').apply(l)),
    line(move(at, 'the top Item of Stack', 'Stand')),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  // Nobody leads and nobody is left, or only the Leader is left: the offer is over. Else the turn moves to the next one in.
  at = atFor(b.def, 'procedures.carryOn')
  const inner: At = { ...at, within: ref('players') }
  type If = Extract<Line, { kind: 'if' }>
  const and = (l?: Line) => addTest(l as If, 'and')
  const stillIn = (words: string, i: number) => (l?: Line): Line => {
    let made = pick(conditionLefts(b.def, at), 'players').apply(l, i)
    made = pick((testParts({ def: b.def, at }, (made as If).cond.tests[i]!)[0] as Picked).options(b.def), words).apply(made, i)
    made = (testParts({ def: b.def, at }, (made as If).cond.tests[i]!).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'button') as Extract<Part, { slot: 'button' }>).option.apply(made, i)
    const parts = () => testParts({ def: b.def, at }, (made as If).cond.tests[i]!)
    const last = <K extends 'pick' | 'value'>(kind: K, label: string) => { const all = parts(); return all.slice(all.findIndex(p => typeof p !== 'string' && 'word' in p && p.word === 'where')).find((p): p is Extract<Part, { slot: K }> => typeof p !== 'string' && 'slot' in p && p.slot === kind && (p as Picked).label === label)! }
    made = pick(last('pick', 'their …').options(b.def), 'their Out').apply(made, i)
    return pick(last('value', 'Compared with').options(), 'no').apply(made, i)
  }
  void inner
  const settles = (l: Line) => pick(runTargets(b.def, at), 'Settle').apply(pick(verbs(at, l), 'Run').apply(l, 0), 0)
  const nobodyLeft = settles(line(when(at, "the game's Leader", 'is', 'nobody'), and, stillIn('there is no', 1)))
  // "Otherwise if", as the button under the first line makes it, with its test filled.
  const [, second] = addElse([nobodyLeft], 0, true) as [If, If]
  const oneLeft = settles(line(() => when(at, "the game's Leader", 'is not', 'nobody')(second), and,
    l => {
      let made = stillIn('the number of', 1)(l)
      made = pick(operatorsFor('number', at), 'is').apply(made, 1)
      return literal(at, 1, 'test').apply(made, 1)
    }))
  const [, , last] = addElse([nobodyLeft, oneLeft], 1, false) as [If, If, If]
  save('procedures.carryOn', nobodyLeft, oneLeft, { ...last, then: [(onward(at) as Extract<Line, { kind: 'do' }>).do] })

  at = atFor(b.def, 'actions.raise')
  save('actions.raise',
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, 'my Out', 'is', 'yes'), refuseWith('You are out').apply),
    line(set(at, "the game's High", 'Set', from('the chosen number'))),
    line(set(at, "the game's Leader", 'Set', from('me'))),
    run(at, 'Carry on'))

  at = atFor(b.def, 'actions.drop')
  save('actions.drop',
    line(pick(verbs(at), 'Refuse when… (checked first)').apply, when(at, "the game's Leader", 'is', 'me'), refuseWith('You lead').apply),
    line(set(at, 'my Out', 'Set', a => literal(a, true, 'set'))),
    run(at, 'Carry on'))

  at = atFor(b.def, 'worked.player.total')
  limit = linesOf(b.def, 'worked.player.total')[0]!
  limit = pick(the(slots(limit, at), 'value').options(), 'the total of').apply(limit)
  for (const [label, words] of [['Property', 'Worth'], ['Which', "Items in this player's Shelf"]] as const)
    limit = pick(the(slots(limit, at), 'pick', label).options(b.def), words).apply(limit)
  save('worked.player.total', limit)

  at = atFor(b.def, 'setup')
  save('setup', line(pick(shufflePlaces(b.def, at), 'Stack').apply), line(move(at, 'the top Item of Stack', 'Stand')))

  return { def: b.def, lines: b.lines, say: b.say }
}

describe('Offer, built from Blank', () => {
  const { def, lines, say } = offer()

  it('is the recorded definition', () => pinned('offer', def))

  it('reads back as sentences', () => {
    expect(say('limit.raise.askNumber.min')).toEqual(["the game's High + 1"])
    expect(say('limit.raise.askNumber.max')).toEqual(['my Coins'])
    expect(say('actions.raise')).toMatchInlineSnapshot(`
      [
        "Refuse when my Out is yes because “You are out”",
        "Set the game's High to the chosen number",
        "Set the game's Leader to me",
        "Run “Carry on”",
      ]
    `)
    expect(say('actions.drop')).toMatchInlineSnapshot(`
      [
        "Refuse when the game's Leader is me because “You lead”",
        "Set my Out to yes",
        "Run “Carry on”",
      ]
    `)
    expect(say('procedures.carryOn')).toMatchInlineSnapshot(`
      [
        "If the game's Leader is nobody and there is no player where their Out is no → Run “Settle”",
        "Otherwise if the game's Leader is not nobody and the number of players where their Out is no is 1 → Run “Settle”",
        "Otherwise → End the turn, next: the next player after the current player where their Out is no",
      ]
    `)
    expect(say('procedures.settle')).toMatchInlineSnapshot(`
      [
        "If the game's Leader is nobody → Move everything in Stand to Bin",
        "Otherwise → Move everything in Stand to the game's Leader's Shelf. Subtract the game's High from the game's Leader's Coins",
        "Set the game's High to 0",
        "Set the game's Leader to nobody",
        "For each player (they) → Set their Out to no",
        "If there is no Item in Stack → End the game, whoever has the most Total (ties share) wins",
        "Move the top Item of Stack to Stand",
        "End the turn, next: the next player",
      ]
    `)
  })

  it('gives the same lines back for every ruleset', () => {
    for (const at of Object.keys(lines)) expect(linesOf(def, at)).toEqual(lines[at])
    for (const at of allRefs(def)) expect(linesOf(def, at).filter(l => l.kind === 'raw')).toEqual([])
  })
})

// Ring: a made-up race round a loop. Each turn a Marker goes one to three spaces on and takes what the space gives.
function ring(): { def: Def; say: (at: string) => string[] } {
  let def = addPlace(blank('Ring'), { name: 'Loop', each: false, sees: 'everyone', layout: 'ring', rows: 0, cols: 0, count: 10 })
  def = addProperty(def, { kind: 'loop', name: 'Gain', type: 'number' })
  for (const [value, on] of [[1, ['1', '4', '7']], [2, ['3', '8']], [3, ['6']]] as const) def = paint(def, { board: 'loop', prop: 'gain', value, on: [...on] })
  def = addKind(def, { name: 'Marker' })
  def = startIn(def, { kind: 'marker', place: 'loop', each: true })
  for (const [seat, key] of ['loop@0', 'loop@5', 'loop@2', 'loop@7'].entries()) def = setStart(def, { kind: 'marker', row: 0, seat, key })
  def = addProperty(def, { on: 'player', name: 'Coins', type: 'number', start: 0 })
  def = addMethod(def, { on: { on: 'piece', id: 'marker' }, name: 'Go', from: 'loop' })
  def = addAsk(def, { method: 'go', sort: 'number' })
  const b = builder(def)
  type Value = Extract<Part, { slot: 'value' }>
  const valueSlot = (at: At, l: Line, label: string) => doParts({ def: b.def, at, line: l }, l.kind === 'if' ? l.then[0]! : (l as Extract<Line, { kind: 'do' }>).do)
    .find((p): p is Value => typeof p !== 'string' && 'slot' in p && p.slot === 'value' && p.label === label)!

  const most = 'limit.go.askNumber.max'
  b.save(most, valueSlot(atFor(b.def, most), linesOf(b.def, most)[0]!, 'Value').type(3).apply(linesOf(b.def, most)[0]!))

  const at = atFor(b.def, 'actions.go')
  const ahead = b.move(at, 'this Marker', 'the chosen number steps onwards from where it is')()
  const go = pick(valueSlot(at, ahead, 'How far').options(), 'the chosen number').apply(ahead)
  const rich = line(b.when(at, 'my Coins', '≥', 10), l => pick(endWinners(b.def, at, l), 'me').apply(l))
  const otherwise = addElse([rich], 0, false)[1]!
  b.save('actions.go',
    go,
    line(b.set(at, 'my Coins', 'Add', b.from("this Marker's space's Gain"))),
    rich,
    line(() => usualNext(pick(verbs(at, otherwise), 'End the turn').apply(otherwise, 0))))
  return b
}

describe('Ring, built from Blank', () => {
  const { def, say } = ring()

  it('is the recorded definition', () => pinned('ring', def))

  it('reads back as sentences', () => {
    expect(say('actions.go')).toEqual([
      "Move this Marker to the space the chosen number onwards from this Marker's space",
      "Add this Marker's space's Gain to my Coins",
      'If my Coins ≥ 10 → End the game, I win',
      'Otherwise → End the turn, next: the next player',
    ])
  })
})

// ── the slot choices of a line, by their labels ────────────────────────────

type IfLine = Extract<Line, { kind: 'if' }>
type PickPart = Extract<Part, { slot: 'pick' }>
type ValuePart = Extract<Part, { slot: 'value' }>

/** The words an editor user would choose, one after another, on the slots of outcome `i` or test `i` of a line. */
function slots(b: ReturnType<typeof builder>, at: At) {
  const partsOfDo = (l: Line, i: number) => doParts({ def: b.def, at, line: l }, l.kind === 'if' ? l.then[i]! : (l as Extract<Line, { kind: 'do' }>).do)
  const partsOfTest = (l: Line, i: number) => testParts({ def: b.def, at }, (l as IfLine).cond.tests[i]!)
  const choose = (parts: () => Part[], label: string, words: string, l: Line, i: number): Line => {
    // A filter's own slots come right after "where".
    const all = parts()
    const from = all.findIndex(p => typeof p !== 'string' && 'word' in p && p.word === 'where')
    const found = all.slice(from + 1).find(p => typeof p !== 'string' && 'slot' in p && (p.slot === 'pick' || p.slot === 'value') && p.label === label) as PickPart | ValuePart | undefined
    if (!found) throw new Error(`No ${label} slot: ${parts().map(p => (typeof p === 'string' ? p : p.said)).join(' ')}`)
    return pick(found.slot === 'pick' ? found.options(b.def) : found.options(), words).apply(l, i)
  }
  return {
    /** A verb with its slots filled, as a line of its own or one more outcome of `line`. */
    act: (verb: string, ...chosen: [label: string, words: string][]) => (line?: Line): Line => {
      const i = line?.kind === 'if' ? line.then.length : 0
      return chosen.reduce((l, [label, words]) => choose(() => partsOfDo(l, i), label, words, l, i), pick(verbs(at, line, b.def), verb).apply(line, i))
    },
    test: (l: Line, i: number, ...chosen: [label: string, words: string][]) => chosen.reduce((made, [label, words]) => choose(() => partsOfTest(made, i), label, words, made, i), l),
    /** A number typed into the filter's right side. */
    number: (l: Line, i: number, n: number) => {
      const all = partsOfTest(l, i)
      const from = all.findIndex(p => typeof p !== 'string' && 'word' in p && p.word === 'where')
      return (all.slice(from + 1).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value') as ValuePart).type(n).apply(l, i)
    },
    filter: (l: Line, i: number) => (partsOfTest(l, i).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'button' && p.text === '+ where') as Extract<Part, { slot: 'button' }>).option.apply(l, i),
  }
}

/** A new If whose test `i` is about one of these. */
const about = (b: ReturnType<typeof builder>, at: At, words: string) => () => pick(conditionLefts(b.def, at), words).apply(pick(verbs(at), 'If…').apply())

// Reveal: a made-up game. Everyone commits a face-down chip at once; then all are turned over and the highest one scores.
function reveal() {
  let def = blank('Reveal')
  def = addKind(def, { name: 'Chip' })
  const chip = def.components[0]!.id
  def = addProperty(def, { kind: chip, name: 'Power', type: 'number' })
  def = setRows(def, { kind: chip, rows: [1, 2, 3, 4, 5].map(power => ({ power })) })
  def = addPlace(def, { name: 'Rack', each: true, sees: 'owner', layout: 'row', startsWith: chip })
  def = addPlace(def, { name: 'Slot', each: true, sees: 'owner' })
  def = addPlace(def, { name: 'Used', each: false, sees: 'everyone', layout: 'row' })
  def = setFaceDown(def, chip, true)
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addProperty(def, { on: 'player', name: 'Bid', type: 'number', worked: true })
  def = addProperty(def, { on: 'game', name: 'Top', type: 'number', start: 0 })
  def = addOption(def, { name: 'Rounds to win', kind: 'number' })
  def = setOption(def, def.options![0]!.id, { min: 2, max: 5, default: 3 })
  def = rename(def, { target: { on: 'stage', id: 'play' }, name: 'Choose' })
  def = setActs(def, { id: 'play', acts: 'all' })
  def = addMethod(def, { on: { on: 'piece', id: chip }, name: 'Commit', from: 'rack' })
  const b = builder(def)
  const { set, move, save } = b

  save('worked.player.bid', (() => {
    const at = atFor(b.def, 'worked.player.bid')
    const parts = (l: Line) => doParts({ def: b.def, at, line: l }, (l as IfLine).then[0]!)
    let l = linesOf(b.def, 'worked.player.bid')[0]!
    l = pick((parts(l).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value') as ValuePart).options(), 'the highest').apply(l)
    for (const [label, words] of [['Property', 'Power'], ['Which', "Chips in this player's Slot"]] as const)
      l = pick((parts(l).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label) as PickPart).options(b.def), words).apply(l)
    return l
  })())

  let at = atFor(b.def, 'actions.commit')
  save('actions.commit', line(move(at, 'this Chip', 'my Slot')))

  at = atFor(b.def, 'setup')
  const inSetup: At = { ...at, loops: [ref('players')] }
  save('setup', inside(pick(forEachSets(b.def, at), 'each player').apply(),
    line(slots(b, inSetup).act('Turn face up or down', ['What turns', 'everything in their Rack'], ['Which way up', 'face up for that player too']))))

  // The stage has had this event, empty, since it was made everyone at once.
  const chosen = objects(b.def).find(o => o.ref.on === 'stage')!.events.find(e => e.event!.name === 'chosen')!.ref
  at = atFor(b.def, chosen)
  const each: At = { ...at, loops: [ref('players')] }
  const forEach = () => pick(forEachSets(b.def, at), 'each player').apply()
  const s = slots(b, at)
  const inEach = slots(b, each)

  let higher = about(b, each, "their Bid")()
  higher = inEach.test(higher, 0, ['Compare', '>'], ['Compared with', "the game's Top"])
  higher = inEach.act('Set', ['What changes', "the game's Top"], ['Value', "their Bid"])(higher)

  let alone = about(b, at, 'players')()
  alone = s.test(alone, 0, ['There is, or the number of', 'the number of'])
  alone = s.filter(alone, 0)
  alone = s.test(alone, 0, ['their …', 'their Bid'], ['Compared with', "the game's Top"])
  alone = pick(operatorsFor('number', at), 'is').apply(alone, 0)
  alone = literal(at, 1, 'test').apply(alone, 0)
  let winner = about(b, each, "their Bid")()
  winner = inEach.test(winner, 0, ['Compare', 'is'], ['Compared with', "the game's Top"])
  winner = pick(setTargets(b.def, each, 'add'), "their Score").apply(winner, 0)
  winner = literal(each, 1, 'set').apply(winner, 0)
  alone = pick(verbs(at, alone), 'For each').apply(alone, 0)
  const scoring = pick(forEachSets(b.def, at), 'each player').apply(alone, 0) as IfLine
  alone = { ...scoring, then: [{ ...(scoring.then[0] as Extract<Do, { do: 'each' }>), lines: [winner] }] }

  let enough = about(b, at, 'players')()
  enough = s.test(enough, 0, ['There is, or the number of', 'there is a'])
  enough = s.filter(enough, 0)
  enough = s.test(enough, 0, ['their …', 'their Score'], ['Compare', '≥'], ['Compared with', 'Rounds to win'])
  enough = pick(endWinners(b.def, at, enough), 'that player').apply(enough, 0)

  let out = about(b, at, 'players')()
  out = s.test(out, 0, ['There is, or the number of', 'there is no'])
  out = s.filter(out, 0)
  out = s.test(out, 0, ['their …', 'Chips in their Rack'], ['There is, or the number of', 'the number of'], ['Compare', '>'])
  out = s.number(out, 0, 0)
  out = pick(endWinners(b.def, at, out), 'whoever has the most Score (ties share)').apply(out, 0)
  const [, otherwise] = addElse([enough], 0, true) as [IfLine, IfLine]

  save(chosen,
    inside(forEach(), line(inEach.act('Turn face up or down', ['What turns', "everything in their Slot"], ['Which way up', 'face up']))),
    line(set(at, "the game's Top", 'Set', a => literal(a, 0, 'set'))),
    inside(forEach(), higher),
    alone,
    inside(forEach(), line(move(each, "everything in their Slot", 'Used'))),
    enough,
    { ...otherwise, cond: (out as IfLine).cond, then: (out as IfLine).then })

  return { def: b.def, lines: b.lines, say: b.say, chosen }
}

describe('Reveal, built from Blank', () => {
  const { def, lines, say, chosen } = reveal()

  it('is the recorded definition', () => pinned('reveal', def))

  it('reads back as sentences', () => {
    expect(say(chosen)).toEqual([
      "For each player (they) → Turn everything in their Slot face up",
      "Set the game's Top to 0",
      "For each player (they) → If their Bid > the game's Top → Set the game's Top to their Bid",
      "If the number of players where their Bid is the game's Top is 1 → For each player (they) → If their Bid is the game's Top → Add 1 to their Score",
      "For each player (they) → Move everything in their Slot to Used",
      "If there is a player where their Score ≥ Rounds to win → End the game, that player wins",
      "Otherwise if there is no player where the number of Chips in their Rack > 0 → End the game, whoever has the most Score (ties share) wins",
    ])
    for (const at of allRefs(def)) expect(linesOf(def, at).filter(l => l.kind === 'raw'), at).toEqual([])
    for (const [at, written] of Object.entries(lines)) expect(linesOf(def, at), at).toEqual(written)
  })
})

// Swap: a made-up game. Offer one of your goods for one of another player's; that player says yes or no.
function swap() {
  let def = blank('Swap')
  def = addKind(def, { name: 'Good' })
  const good = def.components[0]!.id
  def = addProperty(def, { kind: good, name: 'Name', type: 'text' })
  const kinds = ['Red', 'Green', 'Blue']
  def = addProperty(def, { kind: good, name: 'Kind', type: 'list', values: kinds })
  // "kind" already names a piece's set, so this property is stored as "kind2".
  def = setRows(def, { kind: good, rows: Array.from({ length: 12 }, (_, i) => ({ name: `G${i + 1}`, kind2: kinds[i % 3] })) })
  def = addPlace(def, { name: 'Deck', each: false, sees: 'nobody', startsWith: good })
  def = addPlace(def, { name: 'Stock', each: true, sees: 'everyone', layout: 'row' })
  for (const [name, type] of [['Asker', 'player'], ['Asked', 'player']] as const) def = addProperty(def, { on: 'game', name, type })
  for (const name of ['Offered', 'Wanted']) def = addProperty(def, { on: 'game', name, type: 'piece', of: good })
  def = addProperty(def, { on: 'game', name: 'Turns', type: 'number', start: 0 })
  def = addProperty(def, { on: 'player', name: 'Best', type: 'number', worked: true })
  def = rename(def, { target: { on: 'stage', id: 'play' }, name: 'Turn' })
  def = addStage(def, { name: 'Answer' })
  const asked = stagePlayers(def).find(o => o.words === "the game's Asked")!.ast
  def = setActs(def, { id: 'answer', acts: asked })
  for (const name of ['Propose', 'Pass', 'Accept', 'Decline']) def = addMethod(def, { on: { on: 'game' }, name })
  def = addAsk(def, { method: 'propose', sort: 'piece', kind: good, place: 'stock' })
  def = addAsk(def, { method: 'propose', sort: 'player' })
  def = addAsk(def, { method: 'propose', sort: 'piece', kind: good, place: 'stock' })
  const second = def.actions[0]!.params!.at(-1)!.name
  def = setFrom(def, { method: 'propose', name: second, place: 'stock', whose: 'askPlayer' })
  for (const [stage, methods] of [['play', ['accept', 'decline']], ['answer', ['propose', 'pass']]] as const)
    for (const method of methods) def = allow(def, { stage, method, on: false })
  const b = builder(def)
  const { set, move, save, event, from } = b

  let at = atFor(b.def, 'where.propose.askPlayer')
  save('where.propose.askPlayer', { kind: 'where', cond: (slots(b, at).test(
    { kind: 'where', cond: { join: 'and', tests: [(pick(conditionLefts(b.def, at), 'the chosen player').apply() as IfLine).cond.tests[0]!] } }, 0,
    ['Compare', 'is not'], ['Compared with', 'me']) as Extract<Line, { kind: 'where' }>).cond })

  at = atFor(b.def, 'actions.propose')
  let s = slots(b, at)
  save('actions.propose',
    line(set(at, "the game's Asker", 'Set', from('me'))),
    line(set(at, "the game's Asked", 'Set', from('the chosen player'))),
    line(set(at, "the game's Offered", 'Set', from('the first Good'))),
    line(set(at, "the game's Wanted", 'Set', from('the second Good'))),
    line(s.act('Go to stage', ['Stage', 'Answer'])))

  at = atFor(b.def, 'actions.pass')
  save('actions.pass', line(pick(verbs(at), 'End the turn').apply, usualNext))

  at = atFor(b.def, 'actions.accept')
  s = slots(b, at)
  save('actions.accept',
    line(move(at, "the game's Offered", "the game's Asked's Stock")),
    line(move(at, "the game's Wanted", "the game's Asker's Stock")),
    line(s.act('Go to stage', ['Stage', 'Turn'])),
    line(pick(verbs(at), 'End the turn').apply, usualNext))

  at = atFor(b.def, 'actions.decline')
  save('actions.decline', line(slots(b, at).act('Go to stage', ['Stage', 'Turn'])), line(pick(verbs(at), 'End the turn').apply, usualNext))

  /** "If there are ≥ n Goods of this kind in the place, or of that, or of the other". */
  const alike = (at: At, place: string, n: number): Line => {
    const s = slots(b, at)
    const one = (l: Line, i: number, kind: string) => {
      let made = pick(conditionLefts(b.def, at), `Goods in ${place}`).apply(l, i)
      made = s.test(made, i, ['There is, or the number of', 'the number of'])
      made = s.filter(made, i)
      made = s.test(made, i, ['its …', 'its Kind'], ['Compared with', kind])
      made = pick(operatorsFor('number', at), '≥').apply(made, i)
      return literal(at, n, 'test').apply(made, i)
    }
    let made = one(pick(verbs(at), 'If…').apply(), 0, 'Red')
    for (const [i, kind] of [[1, 'Green'], [2, 'Blue']] as const) made = one(addTest(made as IfLine, 'or'), i, kind)
    return made
  }

  save('worked.player.best', ...(() => {
    const at = atFor(b.def, 'worked.player.best')
    const give = (l: Line, words: number) => {
      const value = doParts({ def: b.def, at, line: l }, (l as IfLine).then[0]!).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'value') as ValuePart
      return value.type(words).apply(l)
    }
    const lines = addIf(linesOf(b.def, 'worked.player.best'))
    return [give({ ...lines[0]!, cond: (alike(at, "this player's Stock", 2) as IfLine).cond } as Line, 2), give(lines.at(-1)!, 1)]
  })())

  const turn = event({ on: 'game' }, 'a turn starts')
  at = atFor(b.def, turn)
  let set3 = alike(at, "the current player's Stock", 3)
  set3 = pick(endWinners(b.def, at, set3), 'the current player').apply(set3, 0)
  let late = about(b, at, "the game's Turns")()
  late = slots(b, at).test(late, 0, ['Compare', '>'])
  late = literal(at, 12, 'test').apply(late, 0)
  late = pick(endWinners(b.def, at, late), 'whoever has the most Best (ties share)').apply(late, 0)
  const [, otherwise] = addElse([set3], 0, true) as [IfLine, IfLine]
  save(turn,
    line(set(at, "the game's Turns", 'Add', a => literal(a, 1, 'set'))),
    set3,
    { ...otherwise, cond: (late as IfLine).cond, then: (late as IfLine).then })

  at = atFor(b.def, 'setup')
  const each: At = { ...at, loops: [ref('players')] }
  save('setup',
    line(pick(shufflePlaces(b.def, at), 'Deck').apply),
    inside(pick(forEachSets(b.def, at), 'each player').apply(), line(move(each, 'the top Good of Deck', "their Stock"), moveCount(3).apply)))

  return { def: b.def, lines: b.lines, say: b.say, turn }
}

describe('Swap, built from Blank', () => {
  const { def, lines, say, turn } = swap()

  it('is the recorded definition', () => pinned('swap', def))

  it('reads back as sentences', () => {
    expect([say(turn), say('actions.propose'), say('actions.accept')]).toEqual([
      [
        "Add 1 to the game's Turns",
        "If the number of Goods in the current player's Stock where its Kind is “Red” ≥ 3 or the number of Goods in the current player's Stock where its Kind is “Green” ≥ 3 or the number of Goods in the current player's Stock where its Kind is “Blue” ≥ 3 → End the game, the current player wins",
        "Otherwise if the game's Turns > 12 → End the game, whoever has the most Best (ties share) wins",
      ],
      [
        "Set the game's Asker to me",
        "Set the game's Asked to the chosen player",
        "Set the game's Offered to the first Good",
        "Set the game's Wanted to the second Good",
        "Go to stage Answer",
      ],
      [
        "Move the game's Offered to the game's Asked's Stock",
        "Move the game's Wanted to the game's Asker's Stock",
        "Go to stage Turn",
        "End the turn, next: the next player",
      ],
    ])
    for (const at of allRefs(def)) expect(linesOf(def, at).filter(l => l.kind === 'raw'), at).toEqual([])
    for (const [at, written] of Object.entries(lines)) if (!at.startsWith('worked.')) expect(linesOf(def, at), at).toEqual(written)
  })
})
