// The stumbles of a first build: asking where a move goes, a turn that never ends, corners and brackets, and naming what refuses.
import { describe, expect, it } from 'vitest'
import { readRuleset, writeMethod, writeRuleset, type Line } from './model/lines'
import { ref, same } from './model/ast'
import { addKind, addMethod, addPlace, blank, startIn, turnStays, type Def } from './model/objects'
import { atFor, moveWheres, ruledOut } from './model/reach'

/** A grid, a supply for each player, and a method that asks for one of its pieces. */
function game(): { def: Def; method: string } {
  let def = addPlace(blank('g'), { name: 'Board', each: false, sees: 'everyone', layout: 'square' })
  def = addPlace(def, { name: 'Supply', each: true, sees: 'everyone' })
  def = startIn(addKind(def, { name: 'Stone' }), { kind: 'stone', place: 'supply' })
  const made = addMethod(def, { on: { on: 'game' }, name: 'Place' })
  return { def: made, method: made.actions.at(-1)!.id }
}

describe('a first build', () => {
  it('offers a space the method has not asked for, and asks for it when chosen', () => {
    const { def, method } = game()
    const at = atFor(def, `actions.${method}`)
    const offered = moveWheres(def, at).find(o => o.words === 'a space on Board (asks the player)')!
    const next = offered.make!(def)
    expect(next.actions.find(a => a.id === method)!.params).toHaveLength(1)
    expect(moveWheres(next, atFor(next, `actions.${method}`)).some(o => o.words.includes('asks the player'))).toBe(false)
  })

  it('marks a method that never ends the turn, until it does', () => {
    const { def, method } = game()
    expect(turnStays(def, method)).toBe(true)
    const ended: Def = { ...def, actions: def.actions.map(a => ({ ...a, effect: writeRuleset([{ kind: 'do', do: { do: 'pass' } }]) })) }
    expect(turnStays(ended, method)).toBe(false)
  })

  it('names the line that refuses', () => {
    const { def } = game()
    expect(ruledOut(def)).toBe('Place: nothing to choose')
    const refusing: Def = { ...def, actions: [writeMethod(def.actions[0]!, [{ kind: 'refuse', cond: { join: 'and', tests: [{ t: 'near', rel: 'corner', space: ref('target'), offsets: [] }] }, message: 'No' }])] }
    expect(ruledOut(refusing)).toContain(`Place, line 1:`)
  })

  it('keeps a corner test and a bracketed group as they were written', () => {
    const corner = { t: 'near' as const, rel: 'corner' as const, space: ref('target'), offsets: [] }
    const line: Line = { kind: 'if', cond: { join: 'and', tests: [corner, { t: 'group', join: 'or', tests: [corner, corner] }] }, then: [{ do: 'pass' }] }
    const ast = writeRuleset([line])
    const read = readRuleset(ast)
    expect((read[0] as Extract<Line, { kind: 'if' }>).cond.tests.map(t => t.t)).toEqual(['near', 'group'])
    expect(same(writeRuleset(read), ast)).toBe(true)
  })
})
