import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { call, get, lit, ref, same } from './ast'
import { addEvent, addNamedEvent, eventChoices, kindIn, moveChoices } from './events'
import { readRuleset, writeRuleset, type Line } from './lines'
import {
  addKind, addMethod, addPlace, addProperty, addRuleset, allRefs, blank, linesOf, objects, remove, renameValue, setRows, setRuleset,
  uses, type Def, type ObjRef,
} from './objects'
import { problems } from './problems'
import { atFor, conditionLefts, forEachSets, reach, rightsFor, entryFor, verbs } from './reach'
import { say } from './words'
import { lineWords } from './reach'

const item: ObjRef = { on: 'piece', id: 'item' }
const hand: ObjRef = { on: 'place', id: 'hand' }
const pile: ObjRef = { on: 'place', id: 'pile' }

function game(kinds = 1): Def {
  let def = addKind(blank('g'), { name: 'Item' })
  def = addProperty(def, { kind: 'item', name: 'Colour', type: 'list', values: ['Red', 'Blue'] })
  def = setRows(def, { kind: 'item', rows: [{ colour: 'Red' }, { colour: 'Blue' }, { colour: 'Red' }] })
  def = addPlace(def, { name: 'Pile', each: false, sees: 'nobody', startsWith: 'item' })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner' })
  if (kinds > 1) {
    def = addKind(def, { name: 'Coin' })
    def = setRows(def, { kind: 'coin', rows: [{}] })
    def = addPlace(def, { name: 'Purse', each: false, sees: 'everyone', startsWith: 'coin' })
  }
  def = addProperty(def, { on: 'player', name: 'Points', type: 'number' })
  def = addProperty(def, { on: 'game', name: 'Round', type: 'number' })
  return addMethod(def, { on: item, name: 'Take', from: 'pile' })
}

const words = (def: Def, on: ObjRef) => eventChoices(def, on).map(c => c.words)
function add(def: Def, on: ObjRef, event: string) {
  const choice = eventChoices(def, on).find(c => c.words === event)
  if (!choice) throw new Error(`No “${event}” among ${words(def, on).join(' | ')}`)
  return addEvent(def, choice)
}
/** A line that uses something the event gives. */
const moveLine = (what: string, to: string): Line => ({ kind: 'do', do: { do: 'move', what: ref(what), to: ref(to) } })
const addRound: Line = { kind: 'do', do: { do: 'set', target: ref('round'), how: 'add', value: 1 } }

describe('events', () => {
  it('offers each object only what can happen to it, once', () => {
    let def = game()
    def = addNamedEvent(def, 'Done').def
    expect(words(def, { on: 'game' })).toEqual(['a turn starts', 'Round changes', 'when Done happens'])
    expect(words(def, { on: 'player' })).toEqual(['Points changes', "this player's turn starts", 'when Done happens'])
    expect(words(def, item)).toEqual(['this Item moves (anywhere)', 'when Done happens'])
    expect(words(def, hand)).toEqual(['a piece arrives here', 'a piece leaves here', 'refuse a move here when…', 'when Done happens'])
    // It names the methods it refuses.
    expect(words(def, pile)).toContain('refuse a move here when…')
    expect(words(setRuleset(def, { ref: 'actions.take', lines: [{ kind: 'do', do: { do: 'move', what: ref('this'), to: ref('pile') } }] }), pile)).toContain('refuse Take when…')
    def = add(def, hand, 'a piece arrives here').def
    expect(words(def, hand)).not.toContain('a piece arrives here')
  })

  it('lists events in the order of the definition, refusals among them', () => {
    let next = add(game(), hand, 'a piece arrives here')
    next = add(next.def, hand, 'refuse a move here when…')
    const def = setRuleset(next.def, { ref: next.ref, lines: [{ kind: 'refuse', cond: { join: 'and', tests: [{ t: 'cmp', left: call('count', ref('pile')), op: '>', right: 9 }] }, message: 'No' }] })
    expect(objects(def).find(o => o.ref.on === 'place' && o.name === 'Hand')!.events.map(e => e.name)).toEqual(['a piece arrives here', 'refuse a move here when…'])
  })

  /** One of every sort of event, each using what it is given; `gamecheck` is run on the dump of this by hand. */
  function everything(): Def {
    let def = game()
    def = addNamedEvent(def, 'Done').def
    def = setRuleset(def, { ref: 'actions.take', lines: [{ kind: 'do', do: { do: 'move', what: ref('this'), to: get(ref('me'), 'hand') } }] })
    const lines: [ObjRef, string, (at: string) => Line[]][] = [
      [hand, 'a piece arrives here', () => [moveLine('piece', 'pile')]],
      [hand, 'a piece leaves here', () => [{ kind: 'do', do: { do: 'raise', event: 'event_done' } }]],
      [pile, 'refuse a move here when…', () => [{ kind: 'refuse', cond: { join: 'and', tests: [{ t: 'cmp', left: call('count', ref('pile')), op: '>', right: 99 }] }, message: 'No' }]],
      [item, 'this Item moves (anywhere)', () => [addRound]],
      [{ on: 'game' }, 'a turn starts', () => [addRound]],
      [{ on: 'game' }, 'Round changes', () => [{ kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', left: ref('new'), op: '>', right: 90 }] }, then: [{ do: 'end', winners: { who: 'nobody' } }] }]],
      [{ on: 'player' }, "this player's turn starts", () => [addRound]],
      [{ on: 'player' }, 'Points changes', () => [addRound]],
      [{ on: 'player' }, 'when Done happens', () => [addRound]],
    ]
    for (const [on, event, made] of lines) {
      const next = add(def, on, event)
      def = setRuleset(next.def, { ref: next.ref, lines: made(next.ref) })
      expect(linesOf(def, next.ref)).toEqual(made(next.ref))
    }
    return def
  }

  it('reads every event back, with the words of what it gives', () => {
    const def = everything()
    const out = process.env['DUMP_EVENTS']
    if (out) writeFileSync(out, JSON.stringify(def))
    const sentences = allRefs(def).flatMap(at => linesOf(def, at).map(l => lineWords(def, l, atFor(def, at))))
    expect(sentences.join('\n')).not.toMatch(/Advanced|undefined/)
    const arrive = atFor(def, 'rules.onArrive')
    expect(say(def, ref('piece'), arrive)).toBe('the piece that arrived')
    expect(say(def, ref('to'), arrive)).toBe('this place')
    expect(say(def, ref('from'), arrive)).toBe('where it came from')
    expect(reach(def, arrive).map(e => e.words)).not.toContain('me')
    expect(reach(def, atFor(def, 'check.pile')).map(e => e.words)).toContain('the current player')
    expect(verbs(atFor(def, 'check.pile')).map(v => v.words)).toEqual(['If…'])
  })

  it('has one arrival, asked from the kind of piece or from the place', () => {
    const names = (def: Def, on: ObjRef) => objects(def).find(o => same(o.ref, on))!.events.map(e => e.name)
    const from = (def: Def, kind: string, place: string) => addEvent(def, moveChoices(def, kind, 'arrive').find(c => c.info.zone === place)!)
    // From the piece: listed under both, and the place offers no second one.
    const made = from(game(), 'item', 'hand')
    expect(names(made.def, item)).toEqual(['this Item arrives at Hand'])
    expect(names(made.def, hand)).toEqual(['a piece arrives here'])
    expect(words(made.def, hand)).not.toContain('a piece arrives here')
    expect(from(made.def, 'item', 'hand')).toEqual({ def: made.def, ref: made.ref })
    // From the place: the piece shows the same one, and choosing it there opens it.
    const there = add(game(), hand, 'a piece arrives here')
    expect(names(there.def, item)).toEqual(['this Item arrives at Hand'])
    expect(from(there.def, 'item', 'hand').ref).toBe(there.ref)
    // Two kinds: each arrival is about its own, and goes when its kind goes.
    const two = from(game(2), 'coin', 'pile')
    expect(names(two.def, item)).toEqual([])
    expect(names(two.def, { on: 'piece', id: 'coin' })).toEqual(['this Coin arrives at Pile'])
    const gone = remove(two.def, { target: { on: 'piece', id: 'coin' } })
    expect('uses' in gone ? gone.uses : gone.def.rules).not.toContainEqual(expect.objectContaining({ on: 'moved' }))
  })

  it('takes an event off with all that made it happen', () => {
    let def = game()
    const before = def
    for (const [on, event] of [[{ on: 'game' }, 'a turn starts'], [hand, 'a piece arrives here']] as const) {
      const made = add(def, on, event)
      const gone = remove(made.def, { target: { on: 'ruleset', ref: made.ref } })
      expect('def' in gone && gone.def.rules).toEqual([])
      expect('def' in gone && (gone.def.procedures ?? [])).toEqual([])
      def = before
    }
  })

  it('refuses to delete a named event that is raised or listened for, and lists both', () => {
    let def = addNamedEvent(game(), 'Done').def
    const heard = add(def, { on: 'game' }, 'when Done happens')
    def = addRuleset(heard.def, { name: 'Ring' })
    def = setRuleset(def, { ref: 'procedures.ring', lines: [{ kind: 'do', do: { do: 'raise', event: 'event_done' } }] })
    const target = { on: 'ruleset', ref: 'procedures.event_done' } as const
    expect(uses(def, target)).toEqual(['Ring', 'Game · when Done happens'])
    expect('uses' in remove(def, { target })).toBe(true)
    // A listener goes without asking: the event just has one fewer.
    const gone = remove(def, { target: { on: 'ruleset', ref: heard.ref } })
    expect('def' in gone && uses(gone.def, target)).toEqual(['Ring'])
  })

  it('says a ruleset that raises the event it listens for in plain words', () => {
    const def = addNamedEvent(game(), 'Done').def
    const found = problems(def, [{ severity: 'error', path: 'procedures[0].body', message: "'event_done' calls itself (directly or through other functions)" }])
    expect(found[0]!.words).toBe('“Done” ends up raising itself')
  })

  it("lets a deleted place's own events go, but keeps one that rules use", () => {
    const made = add(game(), hand, 'a piece arrives here')
    const gone = remove(made.def, { target: hand })
    expect('def' in gone && gone.def.rules).toEqual([])
    expect(uses(made.def, pile)).toContain('Item · Take')
  })

  it('renames a list word compared with the new value', () => {
    let def = addProperty(game(), { on: 'game', name: 'Last', type: 'list', values: ['Red', 'Blue'] })
    const made = add(def, { on: 'game' }, 'Last changes')
    def = setRuleset(made.def, { ref: made.ref, lines: [{ kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', left: ref('new'), op: '==', right: lit('Red') }] }, then: [{ do: 'end', winners: { who: 'nobody' } }] }] })
    const next = renameValue(def, { target: { on: 'property', id: 'last' }, from: 'Red', to: 'Crimson' })
    expect(lineWords(next, linesOf(next, made.ref)[0]!, atFor(next, made.ref))).toContain('the new value is “Crimson”')
  })

  it('compares a list with another that holds all its words', () => {
    const def = addProperty(game(), { on: 'game', name: 'Last', type: 'list', values: ['Red', 'Blue', 'None'] })
    const at = atFor(def, 'actions.take')
    const offered = (left: string, into: 'test' | 'set') => {
      const test = conditionLefts(def, at).find(o => o.words === left)!.ast
      return rightsFor(def, at, entryFor(def, at, (test as { left: Parameters<typeof entryFor>[2] }).left), into).map(o => o.words)
    }
    expect(offered("this Item's Colour", 'test')).toContain("the game's Last")
    // Setting the narrower one from the wider could store a word it does not have.
    expect(offered("this Item's Colour", 'set')).not.toContain("the game's Last")
    expect(offered("the game's Last", 'set')).toContain("this Item's Colour")
  })

  it('says which kind a rule is about when it is made, so a kind added later changes nothing', () => {
    const made = add(game(), hand, 'a piece arrives here')
    expect(made.def.rules![0]!.if).toMatchObject({ right: { right: { value: 'item' } } })
    let def = addKind(made.def, { name: 'Coin' })
    def = addMethod(def, { on: { on: 'piece', id: 'coin' }, name: 'Pay', from: 'hand' })
    expect(objects(def).find(o => o.ref.on === 'place' && o.name === 'Hand')!.events.map(e => e.name)).toEqual(['an Item arrives here'])
    expect(forEachSets(game(), atFor(game(), 'setup')).map(o => o.ast)).toContainEqual(kindIn(ref('pile'), 'item'))
  })

  it('leaves another kind\'s property alone when one is renamed or deleted', () => {
    let def = game(2)
    def = addProperty(def, { kind: 'coin', name: 'Colour', type: 'list', values: ['Red', 'Gold'] })
    const made = add(def, hand, 'a Coin arrives here')
    def = setRuleset(made.def, { ref: made.ref, lines: [{ kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', left: get(ref('piece'), 'colour'), op: '==', right: lit('Red') }] }, then: [{ do: 'end', winners: { who: 'nobody' } }] }] })
    const item = { on: 'property', kind: 'item', id: 'colour' } as const
    const next = renameValue(def, { target: item, from: 'Red', to: 'Crimson' })
    expect(lineWords(next, linesOf(next, made.ref)[0]!, atFor(next, made.ref))).toContain('is “Red”')
    expect(uses(def, item)).toEqual([])
    expect(uses(def, { on: 'property', kind: 'coin', id: 'colour' })).toEqual(['Hand · a Coin arrives here'])
  })

  it('words the player whose turn it is one way, whatever the event', () => {
    const made = add(game(), { on: 'game' }, 'a turn starts')
    const at = atFor(made.def, made.ref)
    expect([say(made.def, ref('current'), at), say(made.def, get(ref('current'), 'points'), at)]).toEqual(['the current player', "the current player's Points"])
  })

  it('offers every kind in every place, and every piece of a kind', () => {
    const def = game(2)
    const at = atFor(def, 'setup')
    const sets = forEachSets(def, at).map(o => o.words)
    expect(sets).toEqual(expect.arrayContaining(['each player', 'each Item in Pile', 'each Coin in Pile', 'each Coin in Purse', 'each Item', 'each Coin']))
    for (const set of [kindIn(ref('pile'), 'coin'), call('pieces', lit('item'))]) {
      const stmts = writeRuleset([{ kind: 'each', each: set, lines: [addRound] }])
      expect(readRuleset(stmts)[0]!.kind).toBe('each')
      expect(same(writeRuleset(readRuleset(stmts)), stmts)).toBe(true)
    }
    const inner = { ...at, loop: call('pieces', lit('item')) }
    expect(reach(def, inner).map(e => e.words)).toContain("each Item's Colour")
  })
})
