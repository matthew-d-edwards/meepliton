// @vitest-environment jsdom
// What two newcomers met next: a method listed on a stage is its editor; warnings say what is wrong; what is typed
// is kept when the box is left.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AddForm, Namer } from './Pick'
import { ObjectPanel } from './ObjectPanel'
import { addKind, addMethod, addPlace, addProperty, addStage, allow, rowsOf, setRows, setType, updateProperty, properties, blank, startIn, type Def } from './model/objects'
import { problems } from './model/problems'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let host: HTMLDivElement, root: Root
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })

const game = () => addMethod(startIn(addKind(addPlace(blank('g'), { name: 'Board', each: false, sees: 'everyone' }), { name: 'Tile' }), { kind: 'tile', place: 'board' }), { on: { on: 'piece', id: 'tile' }, name: 'turn up', from: 'board' })
const METHOD = game().actions[0]!.id
const type = (el: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
  act(() => { el.dispatchEvent(new Event('input', { bubbles: true })) })
}
const panel = (def: Def, commit = vi.fn(), setOpen = vi.fn()) => act(() => root.render(<ObjectPanel def={def} gameId="x" object={{ on: 'stage', id: def.phases[0]!.id }} shut={[]} setOpen={setOpen} commit={commit} onRemove={vi.fn()}
  drafts={{}} setDraft={vi.fn()} onUsed={vi.fn()} onShow={vi.fn()} onNote={vi.fn()} />))

describe('a method on a stage page', () => {
  it('is its whole editor, and only the box allows it', () => {
    const commit = vi.fn(), setOpen = vi.fn()
    panel(game(), commit, setOpen)
    const row = host.querySelector(`[data-ref="actions.${METHOD}"]`)!
    expect(row.querySelector('[aria-label="+ line in turn up"]')).not.toBeNull()
    expect(row.textContent).toContain('Does nothing yet')
    act(() => { row.querySelector<HTMLButtonElement>('.st-open')!.click() })
    expect(setOpen).toHaveBeenCalledWith(`actions.${METHOD}`, false)
    expect(commit).not.toHaveBeenCalled()
    const box = row.querySelector<HTMLInputElement>('input[type=checkbox]')!
    expect(box.getAttribute('aria-label')).toBe('Tile · turn up allowed in Play')
    expect(box.closest('label')).toBeNull()
    act(() => { box.click() })
    expect(commit.mock.calls[0]![0]).toBe('Methods')
  })
})

describe('warnings say what is wrong', () => {
  it('names an empty method and one no stage allows, and leads to its editor', () => {
    const def = allow(addStage(game(), { name: 'Two' }), { stage: 'play', method: METHOD, on: false })
    const unlisted = allow(def, { stage: 'two', method: METHOD, on: false })
    const found = problems(unlisted, [{ severity: 'warning', path: 'actions[0]', message: `Action '${METHOD}' is not listed in any phase, so it can never be played.` }])
    expect(found.map(p => p.words)).toEqual(['turn up is not allowed in any stage', 'turn up does nothing yet'])
    expect(found[0]!.at).toEqual({ object: { on: 'stage', id: 'play' }, ruleset: `actions.${METHOD}` })
    expect(found[1]!.at).toEqual({ object: { on: 'piece', id: 'tile' }, ruleset: `actions.${METHOD}` })
  })
})

describe('a name typed and left', () => {
  const leave = () => act(() => { (document.activeElement as HTMLElement).blur() })
  const open = (onName: (n: string) => void) => {
    act(() => root.render(<Namer label="New piece kind" onName={onName}>+ Piece kind</Namer>))
    act(() => { host.querySelector('button')!.click() })
    return host.querySelector('input')!
  }
  it('is added once, by leaving the box or by Enter; an empty box just closes', () => {
    const made = vi.fn()
    type(open(made), 'Card')
    leave()
    expect(made.mock.calls).toEqual([['Card']])
    expect(host.querySelector('input')).toBeNull()
    made.mockClear()
    const box = open(made)
    type(box, 'Coin')
    act(() => { box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    expect(made.mock.calls).toEqual([['Coin']])
    made.mockClear()
    open(made)
    leave()
    expect(made).not.toHaveBeenCalled()
    expect(host.querySelector('input')).toBeNull()
  })
  it('is added when the page is left, and not when Escape gave it up', () => {
    const made = vi.fn()
    type(open(made), 'Card')
    act(() => { window.dispatchEvent(new Event('pagehide')) })
    expect(made.mock.calls).toEqual([['Card']])
    made.mockClear()
    const box = open(made)
    type(box, 'Coin')
    act(() => { box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(made).not.toHaveBeenCalled()
  })
  it('does not take the focus back from where the player went', async () => {
    act(() => root.render(<><Namer label="New piece kind" onName={vi.fn()}>+ Piece kind</Namer><input aria-label="Other" /></>))
    act(() => { host.querySelector('button')!.click() })
    type(host.querySelector('input')!, 'Coin')
    act(() => { host.querySelector<HTMLInputElement>('[aria-label="Other"]')!.focus() })
    await act(() => new Promise(done => setTimeout(done, 20)))
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Other')
  })
  it('waits while the focus stays in the form, or while something it needs is missing', () => {
    const made = vi.fn()
    const form = (ready: boolean) => act(() => root.render(<><AddForm label="New property" ready={ready} onAdd={made}><select aria-label="Type" /></AddForm><button type="button">away</button></>))
    form(false)
    host.querySelector('input')!.focus()
    type(host.querySelector('input')!, 'Rank')
    act(() => { host.querySelector('button:not([type=submit])')!.dispatchEvent(new Event('focus')); (host.querySelector('button[type=button]') as HTMLElement).focus() })
    expect(made).not.toHaveBeenCalled()
    form(true)
    host.querySelector('input')!.focus()
    act(() => { host.querySelector('select')!.focus() })
    expect(made).not.toHaveBeenCalled()
    act(() => { (host.querySelector('button[type=button]') as HTMLElement).focus() })
    expect(made.mock.calls).toEqual([['Rank']])
  })
})

describe('a number range', () => {
  const rank = { kind: 'card2', id: 'rank' }
  const ranked = () => {
    let def = addProperty(addKind(addPlace(blank('g'), { name: 'Deck', each: false, sees: 'nobody' }), { name: 'Card' }), { kind: rank.kind, name: 'Rank', type: 'number' })
    def = updateProperty(def, { ...rank, min: 1, max: 6 })
    return setRows(def, { kind: rank.kind, rows: [{}, {}] })
  }
  it('comes back when the property is made a list of its words and a number again', () => {
    const list = setType(ranked(), { target: { on: 'property', ...rank }, type: 'list', values: ['1', '2', '3', '4', '5', '6'] })
    if (!('def' in list)) throw new Error('refused')
    const back = setType(list.def, { target: { on: 'property', ...rank }, type: 'number' })
    if (!('def' in back)) throw new Error('refused')
    expect(properties(back.def, { on: 'piece', id: rank.kind })[0]).toMatchObject({ min: 1, max: 6 })
    expect(rowsOf(back.def, rank.kind)).toHaveLength(2)
  })
})
