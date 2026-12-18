import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import type { TraceEntry } from '../previewApi'
import { ruleName, traceWords } from './traceWords'

const def = (extra: Record<string, unknown> = {}): GameDefinition => ({
  schemaVersion: 2, meta: { name: 'T' }, components: [], zones: [], vars: [], phases: [],
  actions: [{ id: 'playCard', label: 'Play', params: [], require: [], effect: '' }],
  rules: [{ id: 'draw_two', on: 'turn', do: '' }],
  ...extra,
}) as unknown as GameDefinition
const e = (step: string, kind: string, text = '', over: Partial<TraceEntry> = {}): TraceEntry => ({ index: 0, seat: 0, step, kind, ruleId: null, path: null, text, ...over }) as TraceEntry
const one = (entry: TraceEntry, d = def()) => traceWords(d, [entry])

describe('traceWords: every kind of entry', () => {
  it('says nothing for entries that fold into the move', () => {
    for (const [s, k] of [['do', 'effect'], ['do', 'empty'], ['do', 'onTimeout'], ['do', 'afterAll'], ['finish', 'clock'], ['nonsense', 'kind']])
      expect(one(e(s, k, 'x'))).toEqual([])
  })
  it('names the player and the move for an accepted move, and opens the action by id', () => {
    expect(one(e('check', 'accepted', "Player 2's 'Play' was accepted"))).toEqual([{ kind: 'move', text: 'Player 2: Play', path: null, ruleId: 'playCard' }])
  })
  it('falls back to "A player" and "a move" when the sentence has neither', () => {
    expect(one(e('check', 'accepted', 'accepted'))[0].text).toBe('A player: a move')
  })
  it('keeps a path for a move that is not in the editor only when the game has no base game', () => {
    const entry = e('check', 'accepted', "Player 1's 'Gone' was accepted", { path: 'actions[3]' })
    expect(one(entry)[0]).toMatchObject({ path: 'actions[3]', ruleId: null })
    expect(one(entry, def({ extends: 'base' }))[0]).toMatchObject({ path: null, ruleId: null })
  })
  it('says a submission as "chose"', () => {
    expect(one(e('do', 'submission', "Player 1 locked in 'Play'; 1 still to choose."))[0]).toMatchObject({ kind: 'move', text: 'Player 1 chose Play' })
  })
  it('says every refusal flavour as "Not allowed", stripping a leading "Refused:"', () => {
    for (const k of ['refused', 'require', 'denied'])
      expect(one(e('check', k, 'Refused: Not your turn.'))[0]).toMatchObject({ kind: 'refused', text: 'Not allowed: Not your turn.' })
    expect(one(e('check', 'require', 'Needs a card'))[0].text).toBe('Not allowed: Needs a card')
  })
  it('names a rule by its words and opens it only when the editor has it', () => {
    expect(one(e('react', 'rule', '', { ruleId: 'draw_two' }))[0]).toEqual({ kind: 'rule', text: 'Rule: draw two', path: null, ruleId: 'draw_two' })
    expect(one(e('settle', 'rule', '', { ruleId: 'from_the_base' }))[0]).toEqual({ kind: 'rule', text: 'Rule: from the base', path: null, ruleId: null })
    expect(one(e('settle', 'rule', '', { ruleId: null }))[0].text).toBe('Rule: rule')
  })
  it('says entering and going to a step by its label, and leaving as back', () => {
    expect(one(e('advance', 'goto', "Moved to phase 'Bidding'", { path: 'phases[1]' }))[0]).toEqual({ kind: 'step', text: 'Now: Bidding', path: 'phases[1]', ruleId: null })
    expect(one(e('advance', 'enter', "Entered 'Trick'"))[0].text).toBe('Now: the next step')
    expect(one(e('advance', 'goto', "to 'Play'", { path: 'phases[0]' }), def({ extends: 'base' }))[0].path).toBeNull()
    expect(one(e('advance', 'leave'))[0]).toMatchObject({ kind: 'step', text: 'Back to the step before' })
  })
  it('says the holding, answering, resuming and cancelling of a move', () => {
    expect(one(e('do', 'hold', "Player 1's 'Play' was held until they confirm."))[0]).toMatchObject({ kind: 'ask', text: 'Player 1 is asked to confirm' })
    expect(one(e('check', 'answer', "Player 2 answered 'yes'."))[0]).toMatchObject({ kind: 'ask', text: 'Player 2 answered' })
    expect(one(e('do', 'resume'))[0].text).toBe('The move went ahead')
    expect(one(e('do', 'cancel'))[0].text).toBe('The move was dropped')
  })
  it('leaves out an answer when the same move also ends the turn', () => {
    const lines = traceWords(def(), [e('check', 'answer', "Player 2 answered 'yes'."), e('do', 'endTurn', 'Player 2 ended their turn; the held change was applied.')])
    expect(lines.map(l => l.text)).toEqual(['Player 2 ended the turn'])
  })
  it('says ending a turn, and a turn that can be ended', () => {
    expect(one(e('do', 'endTurn', 'Player 3 ended their turn.'))[0].text).toBe('Player 3 ended the turn')
    expect(one(e('finish', 'hold', "Player 3's turn is done and waits for 'End turn'."))[0].text).toBe('Player 3 can end the turn')
  })
  it('says clocks and skipped moves as notes', () => {
    expect(one(e('do', 'timeout'))[0]).toMatchObject({ kind: 'note', text: 'Time ran out' })
    expect(one(e('do', 'skipped'))[0].text).toBe('A move was skipped')
    expect(one(e('do', 'resolve'))[0].text).toBe('Choices were played out')
    expect(one(e('do', 'timer'))[0].text).toBe('A clock ran out')
    expect(one(e('check', 'tick'))[0].text).toBe('A clock ran out')
  })
  it('says a game that ended without a stated winner, and a rule that went wrong', () => {
    expect(one(e('finish', 'gameOver', 'The game ended.'))[0]).toMatchObject({ kind: 'end', text: 'Game over' })
    expect(one(e('finish', 'error', 'boom: stack trace'))[0]).toMatchObject({ kind: 'refused', text: 'A rule went wrong' })
  })
  it('names several winners', () => {
    expect(one(e('finish', 'gameOver', 'Winners: Player 1, Player 2.'))[0].text).toBe('Game over. Won by Player 1, Player 2')
  })
  it('keeps the order of the entries and returns nothing for none', () => {
    expect(traceWords(def(), [])).toEqual([])
    const lines = traceWords(def(), [e('check', 'accepted', "Player 1's 'Play'"), e('react', 'rule', '', { ruleId: 'draw_two' }), e('finish', 'gameOver', 'Winner: Player 1.')])
    expect(lines.map(l => l.kind)).toEqual(['move', 'rule', 'end'])
  })
})

describe('ruleName', () => {
  it('turns an id into words, using the rule the editor has', () => {
    expect(ruleName(def(), 'draw_two')).toBe('draw two')
  })
  it('still words an id the editor does not have, and falls back to "rule"', () => {
    expect(ruleName(def(), 'someOtherRule')).toBe('some other rule')
    expect(ruleName(def(), null)).toBe('rule')
  })
})
