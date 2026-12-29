// @vitest-environment jsdom
// What an independent review found: a Move that gave the first player everything, a reserved name, a look lost when a word
// list became a number, pieces that set out together, and a Delete beside a stage's "allowed here" box.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { doParts } from '../testkit/options'
import { ObjectPanel } from './ObjectPanel'
import { HOLE, ref } from './model/ast'
import { readRuleset, writeRuleset, type Line } from './model/lines'
import { showsOf } from './model/looks'
import { addKind, addMethod, addPlace, addProperty, asNumber, blank, properties, setCount, setRows, startIn, type Def } from './model/objects'
import { atFor, lineWords, type At, type Part } from './model/reach'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let host: HTMLDivElement, root: Root
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })

type Move = Extract<Line, { kind: 'do' }>
const empty: Move = { kind: 'do', do: { do: 'move', what: HOLE, to: HOLE } }
const slot = (def: Def, at: At, line: Line, label: string) => doParts({ def, at, line }, (line as Move).do).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label) as Extract<Part, { slot: 'pick' }>
const words = (def: Def, at: At, line: Line, label: string) => slot(def, at, line, label).options(def).map(o => o.words)
const pick = (def: Def, at: At, line: Line, label: string, of: string): Line => {
  const found = slot(def, at, line, label).options(def).find(o => o.words === of)
  if (!found) throw new Error(`no ${of} among ${words(def, at, line, label).join(' | ')}`)
  return found.apply(line)
}

describe('everything in a place is never moved to each player', () => {
  let def = addPlace(addPlace(blank('g'), { name: 'Deck', each: false, sees: 'nobody' }), { name: 'Hand', each: true, sees: 'owner' })
  def = startIn(addKind(def, { name: 'Card' }), { kind: 'card', place: 'deck' })
  const at = atFor(def, 'setup')
  const toEach = pick(def, at, empty, 'Where it goes', 'each player’s Hand')
  const whole = (line: Line) => {
    expect((line as Move).do).toMatchObject({ do: 'move', what: ref('deck'), to: HOLE })
    expect(lineWords(def, line, at)).not.toContain('each player')
    expect(JSON.stringify(writeRuleset([line]))).not.toContain('foreach')
  }
  it('where it goes is asked again when everything is chosen after each player’s', () => whole(pick(def, at, toEach, 'What moves', 'everything in Deck')))
  it('and when the top of it becomes everything', () => {
    const dealt = pick(def, at, toEach, 'What moves', 'the top Card of Deck')
    expect(readRuleset(writeRuleset([dealt]))).toEqual([dealt])
    expect(writeRuleset([dealt])).toMatchObject([{ op: 'foreach', in: ref('players') }])
    whole(pick(def, at, dealt, 'What moves', 'everything in Deck'))
  })
  it('each player’s is not offered once everything is chosen', () => {
    const all = pick(def, at, empty, 'What moves', 'everything in Deck')
    expect(words(def, at, all, 'Where it goes')).not.toContain('each player’s Hand')
    expect(words(def, at, pick(def, at, empty, 'What moves', 'the top Card of Deck'), 'Where it goes')).toContain('each player’s Hand')
  })
})

describe('names and looks', () => {
  it('gives no property the name a Move of many goes by', () => {
    const def = addProperty(blank('g'), { on: 'player', name: 'Moved each', type: 'number' })
    expect(properties(def, { on: 'player' }).map(p => p.id)).not.toContain('movedEach')
  })
  it('keeps a piece’s name and face when its word list becomes a number', () => {
    let def = addProperty(addKind(addPlace(blank('g'), { name: 'Pot', each: false, sees: 'everyone' }), { name: 'Coin' }), { kind: 'coin', name: 'Worth', type: 'list', values: ['1', '5', '10'] })
    const id = properties(def, { on: 'piece', id: 'coin' })[0]!.id
    def = setRows(def, { kind: 'coin', rows: ['1', '5', '10'].map(v => ({ [id]: v })) })
    const made = asNumber(def, 'coin', id)!
    expect(properties(made, { on: 'piece', id: 'coin' })[0]).toMatchObject({ type: 'number' })
    expect(made.view!.card!.label).toEqual(def.view!.card!.label)
    expect(JSON.stringify(def.view!.card!.label)).toContain(' Coin')
    expect(showsOf(made, 'coin')).toEqual(showsOf(def, 'coin'))
    // A number that never was a word list is drawn as numbers are.
    const plain = addProperty(addKind(blank('g'), { name: 'Coin' }), { kind: 'coin', name: 'Worth', type: 'number' })
    expect(showsOf(plain, 'coin')).toMatchObject([{ as: 'badge' }])
  })
})

describe('new pieces on a grid', () => {
  const field = () => setCount(addKind(addPlace(blank('g'), { name: 'Field', each: false, sees: 'everyone', layout: 'square', rows: 2, cols: 3 }), { name: 'Coin' }), 'coin', 3)
  const at = (def: Def) => def.components[0]!.items!.map(it => it.at as unknown as string)
  const put = (def: Def, squares: string[]): Def => ({ ...def, components: def.components.map(c => ({ ...c, zone: squares[0]!, items: c.items!.map((it, i) => ({ ...it, at: squares[i]! })) })) })
  it('join the others where those all set out together', () => {
    const b = field().boards![0]!.id
    const together = put(field(), [`${b}@0,1`, `${b}@0,1`, `${b}@0,1`])
    expect(at(setCount(together, 'coin', 4))).toEqual(Array(4).fill(`${b}@0,1`))
  })
  it('take a free square where they do not', () => {
    const b = field().boards![0]!.id
    const apart = put(field(), [`${b}@0,0`, `${b}@0,0`, `${b}@0,1`])
    expect(new Set(at(setCount(apart, 'coin', 4))).size).toBe(3)
  })
})

describe('a method on a stage page', () => {
  const def = addMethod(startIn(addKind(addPlace(blank('g'), { name: 'Board', each: false, sees: 'everyone' }), { name: 'Tile' }), { kind: 'tile', place: 'board' }), { on: { on: 'piece', id: 'tile' }, name: 'turn up', from: 'board' })
  const panel = (object: { on: 'stage'; id: string } | { on: 'piece'; id: string }) => act(() => root.render(<ObjectPanel def={def} gameId="x" object={object} shut={[]} setOpen={vi.fn()} commit={vi.fn()} onRemove={vi.fn()}
    drafts={{}} setDraft={vi.fn()} onUsed={vi.fn()} onShow={vi.fn()} onNote={vi.fn()} />))
  const row = () => host.querySelector(`[data-ref="actions.${def.actions[0]!.id}"]`)!
  it('has the box that allows it there and no Delete', () => {
    panel({ on: 'stage', id: def.phases[0]!.id })
    expect(row().querySelector('input[type=checkbox]')).not.toBeNull()
    expect(row().querySelector('[data-del="rule"]')).toBeNull()
  })
  it('keeps its Delete on its own page', () => {
    panel({ on: 'piece', id: 'tile' })
    expect(row().querySelector('[data-del="rule"]')).not.toBeNull()
  })
})
