// What stopped three first-time designers, each as the general thing that was missing.
import { describe, expect, it } from 'vitest'
import { shape } from './model/forms'
import { call, ref, same } from './model/ast'
import { addIf } from './model/lineEdits'
import { addKind, addMethod, addPlace, addProperty, blank, setRows, startIn, type Def } from './model/objects'
import { atFor, conditionLefts, rightsFor, setTargets, testParts, type Option } from './model/reach'
import type { Line } from './model/lines'

const words = (all: { words: string }[]) => all.map(o => o.words)
const pick = <O extends { words: string }>(all: O[], w: string): O => {
  const found = all.find(o => o.words === w)
  if (!found) throw new Error(`No “${w}” among: ${words(all).join(' | ')}`)
  return found
}
const scores = (): Def => addMethod(addProperty(addProperty(blank('g'), { on: 'player', name: 'Score', type: 'number' }), { on: 'player', name: 'Turn total', type: 'number' }), { on: { on: 'game' }, name: 'Bank' })

describe('a value', () => {
  const def = scores()
  const at = atFor(def, 'actions.bank')
  const total = pick(setTargets(def, at), 'my Turn total').entry

  it('can be the thing it is added to', () => {
    expect(words(rightsFor(def, at, total, 'set'))).toContain('my Turn total')
    expect(words(rightsFor(def, at, total, 'test'))).not.toContain('my Turn total')
  })

  it('offers a roll beside the typed number, only where something happens', () => {
    expect(words(rightsFor(def, at, total, 'set'))).toContain('a random number from … to …')
    expect(words(rightsFor(def, at, total, 'test'))).not.toContain('a random number from … to …')
  })
})

describe('the pieces of a game', () => {
  const bag = () => {
    let def = addPlace(addPlace(blank('g'), { name: 'Bag', each: false, sees: 'everyone' }), { name: 'Hand', each: true, sees: 'everyone' })
    for (const name of ['Grass', 'Water']) {
      def = addKind(def, { name })
      def = startIn(def, { kind: def.components.at(-1)!.id, place: 'bag' })
    }
    return addMethod(def, { on: { on: 'game' }, name: 'Check' })
  }

  it('counts the place that was chosen, not the first place with a count', () => {
    const def = bag()
    const at = atFor(def, 'actions.check')
    const chosen = pick(conditionLefts(def, at), 'the number of pieces in Bag').apply(addIf([])[0]) as Extract<Line, { kind: 'if' }>
    const what = testParts({ def, at }, chosen.cond.tests[0]!)[0]
    if (typeof what === 'string' || !('slot' in what!) || what.slot !== 'pick') throw new Error('no dropdown')
    expect((what.options(def) as Option[]).find(o => what.is(o.ast, o.words))!.words).toBe('the number of pieces in Bag')
    expect(same(shape(call('count', ref('bag'))), shape(call('count', { op: 'get', target: ref('me'), prop: 'hand' })))).toBe(false)
  })

  it('has none of a kind once its last row is gone', () => {
    const def = setRows(setRows(bag(), { kind: 'grass', rows: [{}, {}] }), { kind: 'grass', rows: [] })
    expect(def.components.find(c => c.id === 'grass')).toMatchObject({ items: [], count: 0 })
    expect(setRows(def, { kind: 'grass', rows: [{}] }).components.find(c => c.id === 'grass')).not.toHaveProperty('count')
  })
})
