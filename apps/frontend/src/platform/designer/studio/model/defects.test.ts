// The architect's second review (docs/ui-plans/architect-review-studio-2.md): each of its defects, by its input.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  addKind, addMethod, addPlace, addProperty, addValue, blank, linesOf, pasteRows, setRows, updateProperty, remove, renameValue, resizeBoard, rowsOf, setPick, setPlayers, setStart, type Def,
} from './objects'
import { atFor, lineWords, reach } from './reach'
import { startsOf } from './boards'
import { call, ref } from './ast'
import { HOLE, type Line } from './lines'
import { shownLines, withDrafts } from '../ObjectPanel'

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
    def = made(setPick(def, { method: 'hop', pick: 'target', place: 'field' }))
    const next = made(setPick(def, { method: 'hop', pick: 'this', place: 'pouch' }))
    expect(next.actions.find(a => a.id === 'hop')!.params!.map(p => p.name)).toEqual(['this', 'target'])
  })
  it('is refused while a test is about the square the piece is on', () => {
    expect(setPick(built('gem-dash'), { method: 'leap', pick: 'this', place: 'pouch' })).toEqual({ uses: ['Pawn · Leap'] })
  })
  it('is refused, or given no piece at all, while a line is about its piece', () => {
    expect(setPick(built('gem-dash'), { method: 'leap', pick: 'this', kind: '', place: '' })).toEqual({ uses: ['Pawn · Leap'] })
  })
})

describe('moving "to" to another board', () => {
  it('is refused while a test names a property it has not got', () => {
    let def = made(setPick(addSea(), { method: 'step', pick: 'target', place: 'field' }))
    def = withTargetTest(def)
    expect(setPick(def, { method: 'step', pick: 'target', place: 'sea' })).toEqual({ uses: ['Pawn · Step'] })
    // With a property of the same name and type there, it moves.
    expect(setPick(addProperty(def, { kind: 'sea', name: 'Mud', type: 'yesno' }), { method: 'step', pick: 'target', place: 'sea' })).toHaveProperty('def')
  })
  const addSea = () => addPlace(built('gem-dash'), { name: 'Sea', each: false, sees: 'everyone', layout: 'square', count: 0, rows: 3, cols: 3 })
  const withTargetTest = (def: Def): Def => ({ ...def, actions: def.actions.map(a => (a.id !== 'step' ? a : { ...a, params: [a.params![0]!, { ...a.params![1]!,
    from: { op: 'call', fn: 'filter', args: [{ op: 'call', fn: 'spaces', args: [{ op: 'ref', name: 'field' }] }, { op: 'lambda', param: 'target', body: { op: 'binary', operator: '==', left: { op: 'get', target: { op: 'ref', name: 'target' }, prop: 'mud' }, right: false } }] } as never }] })) })
})

describe('resizing a board', () => {
  it('keeps what is still on it and says what is not', () => {
    const def = built('gem-dash')
    const smaller = resizeBoard(def, { id: 'field', rows: 3, cols: 5 })
    expect(smaller.lost).toBe('Off the smaller board: 1 painted space. 3 pieces moved to another space.')
    expect(rowsOf(smaller.def, 'field').filter(r => r['mud'] === true)).toHaveLength(3)
    expect(resizeBoard(def, { id: 'field', rows: 6, cols: 5 }).lost).toBe('')
  })
})

describe('fewer players, then more', () => {
  it('keeps the start squares', () => {
    const def = setStart(built('gem-dash'), { kind: 'pawn', row: 0, seat: 2, key: 'field@1,0' })
    const at = (d: Def) => d.components[0]!.items!.map(startsOf)
    expect(at(setPlayers(setPlayers(def, { min: 2, max: 2 }), { min: 2, max: 4 }))).toEqual(at(def))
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

describe('an unfinished line', () => {
  const def = built('tally')
  // "If Deck's count > ⟨nothing yet⟩ → End the turn".
  const half: Line = { kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', left: call('count', ref('deck')), op: '>', right: HOLE }] }, then: [{ do: 'pass' }] }
  const drafts = () => ({ 'actions.lay': [...linesOf(def, 'actions.lay'), half] })

  it('keeps its place when something else rewrites the ruleset', () => {
    const next = renameValue(def, { target: { on: 'property', id: 'colour', kind: 'card' }, from: 'Red', to: 'Green' })
    const rewritten = { ...next, actions: next.actions.map(a => (a.id === 'lay' ? { ...a, effect: (a.effect as unknown[]).slice(1) } : a)) } as Def
    expect(shownLines(rewritten, 'actions.lay', drafts()['actions.lay'])).toContainEqual(half)
  })

  it('still uses what it names', () => {
    const bare: Def = { ...def, procedures: [], rules: [], setup: '', actions: def.actions.map(a => ({ ...a, require: [], effect: [], params: [] })), zones: def.zones.map(z => ({ ...z, vars: [] })), vars: [], components: def.components.map(c => ({ ...c, vars: [], zone: '' })) }
    expect(remove(bare, { target: { on: 'place', id: 'deck' } })).toHaveProperty('def')
    expect(remove(withDrafts(bare, { 'actions.lay': [half] }), { target: { on: 'place', id: 'deck' } })).toEqual({ uses: ['Lay'] })
  })
})

describe('pasting rows', () => {
  const def = addProperty(addProperty(addKind(blank('g'), { name: 'Coin' }), { kind: 'coin', name: 'Title', type: 'text' }), { kind: 'coin', name: 'Points', type: 'number' })
  it('takes the place of blank rows and skips blank first lines', () => {
    const empty = setRows(def, { kind: 'coin', rows: [{}] })
    const next = pasteRows(empty, { kind: 'coin', cells: [['', ''], ['Ace', '4']], row: 1, col: 0 })
    expect(rowsOf(next, 'coin')).toEqual([expect.objectContaining({ title: 'Ace', points: 4 })])
  })
})

describe('limits on a number', () => {
  it('are kept within by the game, and go when the type does', () => {
    const def = addProperty(blank('g'), { on: 'player', name: 'Health', type: 'number', start: 5 })
    const limited = updateProperty(def, { id: 'health', min: 0, max: 10 })
    expect(limited.vars[0]).toMatchObject({ min: 0, max: 10, clamp: true })
    expect(updateProperty(limited, { id: 'health', min: null, max: null }).vars[0]).not.toHaveProperty('clamp')
    expect(updateProperty(limited, { id: 'health', type: 'text' }).vars[0]).not.toHaveProperty('max')
  })
})
