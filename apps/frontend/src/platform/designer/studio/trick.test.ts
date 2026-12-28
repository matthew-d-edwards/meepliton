// The trick winner: "who played the highest …" is one choice, and what it picks is read before the place is emptied.
import { endWinners } from '../testkit/options'
import { describe, expect, it } from 'vitest'
import { bin, call, cmd, get, ref, type Expr } from './model/ast'
import { picksFrom, readFirst } from './model/lineEdits'
import { readRuleset, writeRuleset, type Line } from './model/lines'
import { addKind, addMethod, addPlace, addProperty, blank, startIn, type Def } from './model/objects'
import { atFor, lineMark } from './model/reach'
import { say } from './model/words'

function game(): { def: Def; method: string } {
  let def = addPlace(blank('g'), { name: 'Hand', each: true, sees: 'owner' })
  def = addPlace(def, { name: 'Trick', each: false, sees: 'everyone' })
  def = addKind(def, { name: 'Card' })
  const kind = def.components[0]!.id
  def = addPlace(def, { name: 'Deck', each: false, sees: 'nobody' })
  def = startIn(def, { kind, place: 'deck' })
  def = addProperty(def, { kind, name: 'rank', type: 'number', changes: true })
  def = addMethod(def, { on: { on: 'piece', id: kind }, name: 'play', from: 'hand' })
  const method = def.actions.at(-1)!.id
  def.actions.at(-1)!.effect = [cmd('move', ref('this'), ref('trick'))]
  return { def, method }
}

describe('who played the highest', () => {
  const { def, method } = game()
  const at = atFor(def, `actions.${method}`)
  const offered = endWinners(def, at).find(o => o.words === 'who played the highest…')!

  it('is offered once, filled with the place the method moves to and the one number', () => {
    const line = offered.apply() as Extract<Line, { kind: 'do' }>
    const winner = (line.do as { winners: { player: Expr } }).winners.player
    expect(say(def, winner, at)).toBe('who played the highest rank Card in Trick')
  })

  it('goes above the move that empties the place it picks from', () => {
    const winner = (offered.apply() as { do: { winners: { player: Expr } } }).do.winners.player
    const lines: Line[] = [{ kind: 'if', cond: { join: 'and', tests: [] }, then: [
      { do: 'move', what: ref('trick'), to: ref('hand') }, { do: 'set', target: ref('current'), how: 'to', value: winner },
    ] }]
    const read = readFirst(lines, ['trick', 'hand'])
    expect((read[0] as Extract<Line, { kind: 'if' }>).then.map(d => d.do)).toEqual(['set', 'move'])
    expect(readFirst(read, ['trick', 'hand'])).toBe(read)
    expect(readRuleset(writeRuleset(read))).toBeTruthy()
  })

  it('warns that a piece in a shared place has no owner', () => {
    const owner = call('owner', call('last', ref('trick')))
    const lines: Line[] = [{ kind: 'do', do: { do: 'lose', player: owner } }]
    expect(lineMark(def, at, lines, 0)).toContain('Nobody owns a piece in Trick')
    expect(picksFrom(bin('==', get(ref('this'), 'rank'), 1), 'trick')).toBe(false)
  })
})
