// The architect's second review (docs/ui-plans/architect-review-studio-2.md): each of its defects, by its input.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  addBoard, addMethod, addProperty, addValue, linesOf, renameValue, resizeBoard, rowsOf, setFrom, setTo, type Def,
} from './objects'
import { atFor, lineWords, reach } from './reach'

const built = (name: string) => JSON.parse(readFileSync(`src/platform/designer/studio/__built__/${name}.json`, 'utf8')) as Def
const sentences = (def: Def, at: string) => linesOf(def, at).map(l => lineWords(def, l, atFor(def, at)))
const made = (r: { def: Def } | { uses: string[] }): Def => { if ('uses' in r) throw new Error(r.uses.join()); return r.def }
const kindOfName = (def: Def, i: number) => def.components[i]!.id

describe('the words of a worked-out list', () => {
  const target = { on: 'property' as const, id: 'standing' }
  it('can be added to without losing how it is worked out', () => {
    const def = built('tally')
    expect(sentences(addValue(def, { target, value: 'Poor' }), 'worked.player.standing')).toEqual(sentences(def, 'worked.player.standing'))
  })
  it('can be renamed, and the lines follow', () => {
    const next = renameValue(built('tally'), { target, from: 'Weak', to: 'Low' })
    expect(sentences(next, 'worked.player.standing').at(-1)).toBe('Otherwise → give back “Low”')
    expect(sentences(next, 'worked.player.standing')).toHaveLength(3)
  })
})

describe('changing where a method takes its piece from', () => {
  it('keeps the space it goes to', () => {
    let def = built('gem-dash')
    def = addMethod(def, { on: { on: 'piece', id: kindOfName(def, 0) }, name: 'Hop', from: 'field' })
    def = made(setTo(def, { method: 'hop', board: 'field' }))
    const next = made(setFrom(def, { method: 'hop', place: 'pouch' }))
    expect(next.actions.find(a => a.id === 'hop')!.params!.map(p => p.name)).toEqual(['this', 'target'])
  })
  it('is refused while a test is about the square the piece is on', () => {
    expect(setFrom(built('gem-dash'), { method: 'leap', place: 'pouch' })).toEqual({ uses: ['Pawn · Leap'] })
  })
})

describe('moving "to" to another board', () => {
  it('is refused while a test names a property it has not got', () => {
    let def = made(setTo(addSea(), { method: 'step', board: 'field' }))
    def = withTargetTest(def)
    expect(setTo(def, { method: 'step', board: 'sea' })).toEqual({ uses: ['Pawn · Step'] })
    // With a property of the same name and type there, it moves.
    expect(setTo(addProperty(def, { kind: 'sea', name: 'Mud', type: 'yesno' }), { method: 'step', board: 'sea' })).toHaveProperty('def')
  })
  const addSea = () => addBoard(built('gem-dash'), { name: 'Sea', rows: 3, cols: 3 })
  const withTargetTest = (def: Def): Def => ({ ...def, actions: def.actions.map(a => (a.id !== 'step' ? a : { ...a, params: [a.params![0]!, { ...a.params![1]!,
    from: { op: 'call', fn: 'filter', args: [{ op: 'call', fn: 'spaces', args: [{ op: 'ref', name: 'field' }] }, { op: 'lambda', param: 'target', body: { op: 'binary', operator: '==', left: { op: 'get', target: { op: 'ref', name: 'target' }, prop: 'mud' }, right: false } }] } as never }] })) })
})

describe('resizing a board', () => {
  it('keeps what is still on it and says what is not', () => {
    const def = built('gem-dash')
    const smaller = resizeBoard(def, { id: 'field', rows: 3, cols: 5 })
    expect(smaller.lost).toBe('Off the smaller board: 1 painted square. 3 pieces moved to another square.')
    expect(rowsOf(smaller.def, 'field').filter(r => r['mud'] === true)).toHaveLength(3)
    expect(resizeBoard(def, { id: 'field', rows: 6, cols: 5 }).lost).toBe('')
  })
})

describe('the place of a piece in its own worked-out value', () => {
  it('is where it is, on a board or off it', () => {
    let def = built('gem-dash')
    def = addProperty(def, { kind: kindOfName(def, 0), name: 'Crowd', type: 'number', worked: true })
    const calls = JSON.stringify(reach(def, atFor(def, `worked.piece:${kindOfName(def, 0)}.crowd`)).map(e => e.path))
    expect(calls).toContain('placeOf')
    expect(calls).not.toContain('spaceOf')
  })
})
