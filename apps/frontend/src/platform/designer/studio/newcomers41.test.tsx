// @vitest-environment jsdom
// What the Market Day and Risky Rolls newcomers met: a Move of many stays one line, no choice turns it into a For each,
// Otherwise opens its picker, typed boxes have no cut-off words, and a player's page shows no empty Methods.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { doParts } from '../testkit/options'
import { ObjectPanel } from './ObjectPanel'
import { RulesetEditor } from './RulesetEditor'
import { HOLE, ref } from './model/ast'
import { readRuleset, writeRuleset, type Line } from './model/lines'
import { addKind, addMethod, addPlace, addProperty, blank, startIn, type Def, type ObjRef } from './model/objects'
import { atFor, inEach, lineWords, type At, type Part } from './model/reach'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let host: HTMLDivElement, root: Root
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })

const game = (): Def => {
  let def = addPlace(blank('g'), { name: 'Board', each: false, sees: 'everyone', layout: 'square', rows: 1, cols: 5 })
  def = addPlace(def, { name: 'Supply', each: true, sees: 'everyone' })
  def = startIn(addKind(def, { name: 'Worker' }), { kind: 'worker', place: 'supply' })
  def = addProperty(def, { on: 'player', name: 'Coins', type: 'number' })
  return addMethod(def, { on: { on: 'piece', id: 'worker' }, name: 'Place', from: 'supply' })
}
type Move = Extract<Line, { kind: 'do' }>
const empty: Move = { kind: 'do', do: { do: 'move', what: HOLE, to: HOLE } }
const slot = (def: Def, at: At, line: Line, label: string) => doParts({ def, at, line }, (line as Move).do).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === label) as Extract<Part, { slot: 'pick' }>
const words = (def: Def, at: At, line: Line, label: string) => slot(def, at, line, label).options(def).map(o => o.words)
const pick = (def: Def, at: At, line: Line, label: string, of: string): Line => {
  const found = slot(def, at, line, label).options(def).find(o => o.words === of)
  if (!found) throw new Error(`no ${of} among ${words(def, at, line, label).join(' | ')}`)
  return found.apply(line)
}

describe('moving many pieces back to their owners', () => {
  const def = game()
  const at = atFor(def, 'actions.place')
  const line = pick(def, at, pick(def, at, empty, 'What moves', 'everything on Board'), 'Where it goes', 'its owner’s Supply')

  it('is one Move line, said as one sentence', () => {
    expect(line).toMatchObject({ kind: 'do', do: { do: 'move' } })
    expect(lineWords(def, line, at)).toBe('Move everything on Board to its owner’s Supply')
  })
  it('is stored as each going to its own, and read back as the same line', () => {
    const stored = writeRuleset([line])
    expect(stored).toMatchObject([{ op: 'foreach', in: ref('board') }])
    expect(readRuleset(stored)).toEqual([line])
  })
  it('leaves a For each the designer added as a For each', () => {
    const mine = writeRuleset([line]).map(s => JSON.parse(JSON.stringify(s).split('movedEach').join('each')))
    expect(readRuleset(mine)).toMatchObject([{ kind: 'do', do: { do: 'each' } }])
  })
  it('stays a Move when what moves is then one piece', () => {
    const one = pick(def, at, line, 'What moves', 'this Worker')
    expect(writeRuleset([one])).toMatchObject([{ op: 'do', fn: 'move' }])
    expect(readRuleset(writeRuleset([one]))).toEqual([one])
    const again = pick(def, at, one, 'What moves', 'everything on Board')
    expect(again).toEqual(line)
  })
  it('never nests a For each inside one: the one gone through goes to its owner', () => {
    const loop = inEach(at, ref('board'))
    const it_ = pick(def, loop, empty, 'What moves', words(def, loop, empty, 'What moves').find(w => w === 'it' || w === 'that Worker' || w === 'each Worker')!)
    expect(words(def, loop, it_, 'Where it goes')).not.toContain('each player’s Supply')
    expect(pick(def, loop, it_, 'Where it goes', 'its owner’s Supply')).toMatchObject({ kind: 'do', do: { do: 'move' } })
  })
  it('deals from the top to each player in one line too', () => {
    const setup = atFor(def, 'setup')
    const dealt = pick(def, setup, pick(def, setup, empty, 'Where it goes', 'each player’s Supply'), 'What moves', "the top Worker of the current player's Supply")
    expect(dealt).toMatchObject({ kind: 'do', do: { do: 'move', top: 1 } })
    expect(readRuleset(writeRuleset([dealt]))).toEqual([dealt])
  })
})

describe('the editor', () => {
  const show = (lines: Line[], def = game()) => act(() => root.render(<RulesetEditor def={def} at={atFor(def, 'actions.place')} lines={lines} onChange={vi.fn()} label="Place" />))
  it('gives a typed number box its slot as name and no words to be cut off', () => {
    show([{ kind: 'do', do: { do: 'set', how: 'to', target: { op: 'get', target: ref('me'), prop: 'coins' }, value: 3 } }])
    const box = host.querySelector('input[type=number]')!
    expect([box.getAttribute('aria-label'), box.getAttribute('placeholder')]).toEqual(['Value number', null])
  })
  it('says what the box after an If does', () => {
    show([{ kind: 'if', cond: { join: 'and', tests: [] }, then: [{ do: 'pass', next: 'usual' }] }])
    expect(host.textContent).toContain('stop here')
  })
  const panel = (object: ObjRef) => act(() => root.render(<ObjectPanel def={game()} gameId="x" object={object} shut={[]} setOpen={vi.fn()} commit={vi.fn()} onRemove={vi.fn()}
    drafts={{}} setDraft={vi.fn()} onUsed={vi.fn()} onShow={vi.fn()} onNote={vi.fn()} />))
  it('shows no Methods heading where none can be added', () => {
    panel({ on: 'player' })
    expect(host.querySelector('section[aria-label="Methods"]')).toBeNull()
    panel({ on: 'game' })
    expect(host.querySelector('section[aria-label="Methods"]')).not.toBeNull()
  })
})
