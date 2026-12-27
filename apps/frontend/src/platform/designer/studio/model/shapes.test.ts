// Boards of two shapes in one game, and which squares count as joined.
import { describe, expect, it } from 'vitest'
import { rules } from '../../testkit/writer'
import { get, lit, ref } from './ast'
import { FORM, formOf } from './forms'
import { readRuleset, writeRuleset } from './lines'
import { addKind, addMethod, addPlace, addProperty, blank, setPick, startIn, type Def } from './objects'

/** A drawn map first, a square board second; the piece that moves stands on the second. */
function two(): Def {
  let d = addPlace(blank('Two'), { name: 'Map', each: false, sees: 'everyone', layout: 'map', count: 0, rows: 0, cols: 0 })
  d = addPlace(d, { name: 'Grid', each: false, sees: 'everyone', layout: 'square', rows: 3, cols: 3, count: 0 })
  d = addKind(d, { name: 'Pawn' })
  d = startIn(d, { kind: 'pawn', place: 'grid', each: true })
  d = addProperty(d, { on: 'player', name: 'Gap', type: 'number' })
  d = addMethod(d, { on: { on: 'piece', id: 'pawn' }, name: 'Go', from: 'grid' })
  return (setPick(d, { method: 'go', pick: 'target', place: 'grid' }) as { def: Def }).def
}

describe('two shapes of board', () => {
  it('counts steps and finds the space between by the board chosen, not the first one', () => {
    const d = rules(two(), 'actions.go', "Set my Gap to the steps from this Pawn's space to the chosen space")
    expect(JSON.stringify(d.actions[0]!.effect)).toContain('"gridSteps"')
    expect(() => rules(two(), 'actions.go', "If there is no Pawn on the space between this Pawn's space and the chosen space → Add 1 to my Gap")).not.toThrow()
  })
})

describe('joined', () => {
  it('reads back side by side as it is written, for groups and for “joined to”', () => {
    const group = FORM['group']!.write({ set: { op: 'call', fn: 'spaces', args: [ref('grid')] }, ways: lit('straight') })
    expect(JSON.stringify(group)).toContain('"prop":"kind"')
    expect(formOf(group)!.args['ways']).toEqual(lit('straight'))
    for (const through of [true as const, { op: 'binary' as const, operator: '==', left: get(ref('x'), 'cost'), right: 1 }]) {
      const test = { t: 'near' as const, rel: 'joined' as const, space: ref('target'), of: ref('here'), offsets: [], through, ways: 'straight' as const }
      const line = { kind: 'if' as const, cond: { join: 'and' as const, tests: [test] }, then: [], stop: true }
      expect(readRuleset(writeRuleset([line]))[0]).toMatchObject({ cond: { tests: [test] } })
    }
  })
})
