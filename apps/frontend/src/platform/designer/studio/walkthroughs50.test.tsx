// @vitest-environment jsdom
// What the next two newcomers met: a name is a box only while renamed; the second thing to choose is beside the first;
// a count is said to be one; a place keeps its room while empty; the about line never shrinks under a pointer.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AboutStrip } from '../../../games/custom/components/Detail'
import { ZoneView } from '../../../games/custom/components/ZoneView'
import type { ZoneView as Zone } from '../../../engine/types'
import { ObjectPanel } from './ObjectPanel'
import { addKind, addMethod, addPlace, blank, startIn, type Def, type ObjRef } from './model/objects'
import { atFor, doParts } from './model/reach'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let host: HTMLDivElement, root: Root
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })

const game = () => addMethod(startIn(addKind(addPlace(blank('g'), { name: 'Board', each: false, sees: 'everyone' }), { name: 'Tile' }), { kind: 'tile', place: 'board' }), { on: { on: 'piece', id: 'tile' }, name: 'turn up', from: 'board' })
const panel = (def: Def, object: ObjRef, naming?: object, commit = vi.fn()) => act(() => root.render(<ObjectPanel def={def} gameId="x" object={object} naming={naming} shut={[]} setOpen={vi.fn()} commit={commit} onRemove={vi.fn()}
  drafts={{}} setDraft={vi.fn()} onUsed={vi.fn()} onShow={vi.fn()} onNote={vi.fn()} />))
const head = () => host.querySelector('.st-head h1')!

describe('the name of a kind', () => {
  const kind: ObjRef = { on: 'piece', id: 'tile' }
  it('is a heading, so the first box on the page is not it; pressed it is a box, and Enter puts the heading back', () => {
    panel(game(), kind)
    expect(head().querySelector('input')).toBeNull()
    expect(head().textContent).toBe('Tile')
    act(() => { head().querySelector('button')!.click() })
    const box = head().querySelector('input')!
    expect([box.getAttribute('aria-label'), document.activeElement === box]).toEqual(['Piece kind name', true])
    act(() => { box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    expect(head().querySelector('input')).toBeNull()
  })
  it('opens as a box, its name selected, on a thing just made', () => {
    panel(game(), kind, {})
    const box = head().querySelector('input')!
    expect([document.activeElement === box, box.selectionStart, box.selectionEnd]).toEqual([true, 0, 4])
  })
})

describe('a second thing to choose', () => {
  it('is added from the line of the first choice', () => {
    panel(game(), { on: 'piece', id: 'tile' })
    const add = host.querySelector('select[aria-label="turn up asks for"]')!
    expect(add.closest('li')!.querySelector('[aria-label="turn up picks"]')).not.toBeNull()
    expect(add.querySelector('option')!.textContent).toBe('+ and…')
    expect([...add.querySelectorAll('option')].map(o => o.textContent)).toContain('another Tile from Board')
  })
})

describe('moving several from the top', () => {
  it('says the number is how many', () => {
    const def = game()
    const line = { kind: 'do' as const, do: { do: 'move' as const, what: { op: 'ref' as const, name: 'board' }, top: 6, to: { op: 'ref' as const, name: 'board' } } }
    const parts = doParts({ def, at: atFor(def, 'setup'), line }, line.do)
    expect(parts.some(p => typeof p !== 'string' && 'word' in p && p.word === 'how many')).toBe(true)
  })
})

describe('the table stays put', () => {
  const zone = (layout: Zone['layout'], count: number): Zone => ({ id: 'won', key: 'won', label: 'Won', layout, owner: null, count, cards: [], visibility: 'public' }) as unknown as Zone
  const draw = (z: Zone) => act(() => root.render(<ZoneView zone={z} selectable={new Map()} selectedIds={new Set()} dimUnselectable={false} onPick={vi.fn()} />))
  it('keeps the room of a piece in an empty row or hand', () => {
    draw(zone('fan', 0))
    expect(host.querySelector('h3')!.textContent).toBe('Won: empty')
    expect(host.querySelector('[data-pieces="fan"] [data-size="hand"]')).not.toBeNull()
  })
  it('never shortens the about line', () => {
    const all = [{ name: 'A', detail: 'long' }]
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    const line = () => host.querySelector('p')!.style.minHeight
    height.mockReturnValue(40)
    act(() => root.render(<AboutStrip shown={null} all={all} />))
    expect(line()).toBe('40px')
    // offsetHeight counts the minimum already set, so a shorter line measures the same.
    act(() => root.render(<AboutStrip shown={all[0]!} all={all} />))
    expect(line()).toBe('40px')
    height.mockRestore()
  })
})
