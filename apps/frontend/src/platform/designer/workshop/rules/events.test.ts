// The When of a rule: every standing rule of the example games reads into an event and writes back unchanged; each event writes the trigger the format says.
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, RuleDef } from '../../../../engine/types'
import { loadExamples } from '../../../../../scripts/exampleGames'
import { bin, ref } from '../sentence/ast'
import { EventChoice, EventId, choiceOf, eventPhrase, otherWords, pieceNoun, readEvent, retitled, ruleIdFor, writeEvent } from './events'

/** What the engine trigger of each event is. */
const TRIGGER_OF: Record<Exclude<EventId, 'other'>, string> = {
  arrives: 'moved', leaves: 'moved', lands: 'moved', moves: 'moved', done: 'acted', changes: 'changed', turn: 'turn', clock: 'timer', always: 'always', refuse: 'check',
  entered: 'entered', left: 'left', resumed: 'resumed', resolved: 'resolved', timeout: 'timeout',
}

const examples = loadExamples()
const rules = [...examples].flatMap(([game, def]) => (def.rules ?? []).map(r => ({ game, def, r })))

describe('the example games', () => {
  it('has the rules the tests expect', () => {
    expect(rules.length).toBeGreaterThan(20)
  })

  it.each(rules.map(x => [`${x.game}: ${x.r.id}`, x] as const))('%s reads into an event and writes back the same rule', (_name, { def, r }) => {
    const ev = readEvent(def, r)
    expect(ev.id, 'every example rule has an event').not.toBe('other')
    const back = writeEvent(r, choiceOf(ev), ev.rest)
    expect(back).toEqual(r)
    expect(back.on).toBe(TRIGGER_OF[ev.id as Exclude<typeof ev.id, 'other'>])
  })

  it('counts the rules by event', () => {
    const count: Record<string, number> = {}
    for (const { def, r } of rules) { const id = readEvent(def, r).id; count[id] = (count[id] ?? 0) + 1 }
    // Printed so the numbers can be quoted.
    console.log('events of the example rules', JSON.stringify(count), 'of', rules.length)
    expect(count['other'] ?? 0).toBe(0)
  })

  it('reads the snakes and ladders jump as "lands on a space with jump"', () => {
    const def = examples.get('snakes-and-ladders') as GameDefinition
    const r = (def.rules ?? []).find(x => x.id === 'jump') as RuleDef
    expect(readEvent(def, r)).toMatchObject({ id: 'lands', prop: 'jump', rest: undefined })
  })
})

const crazy = examples.get('crazy-eights') as GameDefinition
const base: RuleDef = { id: 'plusTwo', on: 'always', if: '', do: '' }

describe('writing an event', () => {
  it('writes "a card is played" as a moved rule that can see the card, never as an acted rule', () => {
    const c: EventChoice = { id: 'arrives', place: 'discard' }
    expect(crazy.zones.some(z => z.id === 'discard' && z.scope === 'shared')).toBe(true)
    const r = writeEvent(base, c, 'piece.rank == "2"')
    expect(r.on).toBe('moved')
    expect(r.action).toBeUndefined()
    expect(r.if).toBe(`to == ${c.place} and piece.rank == "2"`)
    expect(readEvent(crazy, r)).toMatchObject({ id: 'arrives', place: c.place, rest: 'piece.rank == "2"' })
    expect(pieceNoun(crazy)).toBe('card')
  })

  it('writes each event as the trigger of the format', () => {
    const want: Record<string, Partial<RuleDef>> = {
      arrives: { on: 'moved', if: 'to == discard' },
      leaves: { on: 'moved', if: 'from == discard' },
      lands: { on: 'moved', if: 'to != null and to.kind == "space" and to.jump != null' },
      moves: { on: 'moved' },
      done: { on: 'acted', action: 'play' },
      changes: { on: 'changed', of: 'count(deck)' },
      turn: { on: 'turn' },
      clock: { on: 'timer', timer: 'harvest' },
      always: { on: 'always', if: '' },
      refuse: { on: 'check', if: '', action: 'play', deny: 'That is not allowed right now.' },
      entered: { on: 'entered' }, left: { on: 'left' }, resumed: { on: 'resumed' }, resolved: { on: 'resolved' }, timeout: { on: 'timeout' },
    }
    const choice: Record<string, EventChoice> = {
      arrives: { id: 'arrives', place: 'discard' }, leaves: { id: 'leaves', place: 'discard' }, lands: { id: 'lands', prop: 'jump' }, moves: { id: 'moves' },
      done: { id: 'done', action: 'play' }, changes: { id: 'changes', of: 'count(deck)' }, turn: { id: 'turn' }, clock: { id: 'clock', timer: 'harvest' },
      always: { id: 'always' }, refuse: { id: 'refuse', action: 'play' },
      entered: { id: 'entered' }, left: { id: 'left' }, resumed: { id: 'resumed' }, resolved: { id: 'resolved' }, timeout: { id: 'timeout' },
    }
    expect(Object.keys(TRIGGER_OF).sort()).toEqual(Object.keys(want).sort())
    for (const id of Object.keys(want)) {
      const r = writeEvent({ ...base, action: 'old', timer: 'old', of: 'old' }, choice[id], undefined, crazy)
      expect({ on: r.on, if: r.if, action: r.action, of: r.of, timer: r.timer, deny: r.deny }).toEqual({ on: 'moved', if: undefined, action: undefined, of: undefined, timer: undefined, deny: undefined, ...want[id] })
      expect(r.do).toBe('')
      expect(r.id).toBe('plusTwo')
    }
  })

  it('keeps the rest of the condition when it is changed, and wraps one with an "or"', () => {
    const c: EventChoice = { id: 'arrives', place: 'discard' }
    expect(writeEvent(base, c, 'a or b').if).toBe('to == discard and (a or b)')
    expect(readEvent(crazy, writeEvent(base, c, 'a or b'))).toMatchObject({ id: 'arrives', rest: '(a or b)' })
    expect(writeEvent(base, c, undefined).if).toBe('to == discard')
  })

  it('names a space by its board and its own id, which is what the engine calls it, and reads it back', () => {
    const c: EventChoice = { id: 'arrives', place: 'board@9' }
    expect(writeEvent(base, c, undefined).if).toBe('to != null and to.board == board and to.id == "9"')
    expect(readEvent(crazy, writeEvent(base, c, undefined))).toMatchObject({ id: 'arrives', place: 'board@9' })
    const rest: Expr = bin('==', ref('x'), 1)
    expect(readEvent(crazy, writeEvent(base, c, rest))).toMatchObject({ id: 'arrives', place: 'board@9', rest })
  })

  it('keeps an AST condition an AST', () => {
    const rest: Expr = bin('==', ref('x'), 1)
    const r = writeEvent({ ...base, if: bin('==', ref('x'), 2) }, { id: 'arrives', place: 'discard' }, rest)
    expect(typeof r.if).toBe('object')
    expect(readEvent(crazy, r)).toMatchObject({ id: 'arrives', place: 'discard', rest })
  })

  it('does not take a condition apart when an "or" or a "? :" is at the top', () => {
    expect(readEvent(crazy, { ...base, on: 'moved', if: 'to == discard or x' })).toMatchObject({ id: 'moves', rest: 'to == discard or x' })
    expect(readEvent(crazy, { ...base, on: 'moved', if: 'to == discard and x ? y : z' })).toMatchObject({ id: 'moves' })
  })

  it('shows a trigger no event fits in plain words and leaves the rule alone', () => {
    const odd: RuleDef = { ...base, on: 'moved', action: 'play' }
    expect(readEvent(crazy, odd).id).toBe('other')
    expect(otherWords(odd)).toBe('a piece moves, with one move that this menu does not use')
    expect(writeEvent(odd, { id: 'other' }, undefined)).toBe(odd)
    expect(readEvent(crazy, { ...base, on: 'weird' as RuleDef['on'] }).id).toBe('other')
  })
})

describe('the new events the object menus raise', () => {
  it('writes a player place by its id, a board as every space of it, and a set of pieces by its kind, and reads each back', () => {
    for (const c of [{ id: 'arrives', place: 'hand' }, { id: 'leaves', place: 'hand' }, { id: 'lands', board: 'grid' }, { id: 'moves', piece: 'disc' }] as EventChoice[]) {
      for (const ast of [false, true]) {
        const r = writeEvent({ ...base, if: ast ? bin('==', ref('x'), 2) : '' }, c, ast ? bin('==', ref('x'), 1) : undefined, crazy)
        expect(readEvent(crazy, r), JSON.stringify(c)).toMatchObject(c)
      }
    }
    expect(writeEvent(base, { id: 'arrives', place: 'hand' }, undefined, crazy).if).toBe('to.id == "hand"')
  })
  it('writes "lands on a board" as the board itself (to.board is the board, not its name) and still reads the older quoted form', () => {
    expect(writeEvent(base, { id: 'lands', board: 'grid' }, undefined, crazy).if).toBe('to != null and to.kind == "space" and to.board == grid')
    expect(readEvent(crazy, { ...base, on: 'moved', if: 'to != null and to.kind == "space" and to.board == "grid"' })).toMatchObject({ id: 'lands', board: 'grid' })
  })
  it('titles a rule from its event and keeps the title in step until the designer renames it', () => {
    const a: EventChoice = { id: 'arrives', place: 'discard' }
    const b: EventChoice = { id: 'leaves', place: 'discard' }
    const id = ruleIdFor(crazy, a)
    expect(id).toBe('whenACardIsPlayedOntoDiscardPile')
    expect(eventPhrase(crazy, a)).toBe('A card is played onto Discard pile')
    expect(retitled(crazy, { ...base, id }, a, b).id).toBe('whenACardLeavesDiscardPile')
    expect(retitled(crazy, { ...base, id: 'myOwnRule' }, a, b).id).toBe('myOwnRule')
    expect(retitled(crazy, { ...base, id: `${id}2` }, a, b).id).toBe('whenACardLeavesDiscardPile')
  })
})
