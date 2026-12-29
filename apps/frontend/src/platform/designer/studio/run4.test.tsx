// @vitest-environment jsdom
// What the newcomers of Pick and Pass 3 and Field Claim 4 met.
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addKind, addPlace, addProperty, addStage, blank, type Def } from './model/objects'
import { atFor, doParts, type Part } from './model/reach'
import StudioPage from './StudioPage'
import fieldClaim from './__fixtures__/field-claim.json'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let game: Def
let sent: Def
vi.mock('../useTry', () => ({ useTry: (def: Def) => { sent = def; return { response: null, diagnostics: [], moves: [], seat: 0, seed: 1, setSeat: () => undefined, startAgain: () => undefined } } }))
vi.mock('./useDry', () => ({ useDry: () => [] }))
vi.mock('../useDefinitionEditor', () => ({
  useDefinitionEditor: () => {
    const [definition, set] = useState(game)
    return { definition, setDefinition: (f: (d: Def) => Def) => set(f), replaceDefinition: set, save: async () => true, readOnly: false, dirty: false, loadState: 'ready', saveState: 'idle' }
  },
}))

let host: HTMLDivElement
let root: Root
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })
const open = (def: Def) => { game = def; act(() => root.render(<MemoryRouter><StudioPage /></MemoryRouter>)) }
const button = (words: string) => [...host.querySelectorAll('button')].find(b => b.textContent === words || b.getAttribute('aria-label') === words)!
const click = (words: string) => act(() => { button(words).click() })
function type(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  act(() => { el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
}
const key = (el: HTMLElement, name: string) => act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })) })

describe('renaming in the heading', () => {
  it('leaves the page as it was on Enter, Escape and leaving the box, for a piece kind, a place and a stage', () => {
    const made = addStage(addPlace(addKind(blank('g'), { name: 'Coin' }), { name: 'Pot', each: false, sees: 'everyone' }), { name: 'Last' })
    open(made)
    for (const [name, next] of [['Coin', 'Token'], ['Pot', 'Jar'], ['Last', 'End']] as const) {
      click(name)
      let now: string = name
      for (const [n, how] of ['Enter', 'Escape', 'leave'].entries()) {
        click(`Rename ${now}`)
        const box = host.querySelector<HTMLInputElement>('input.st-title')!
        act(() => box.focus())
        now = `${next} ${n}`
        type(box, now)
        if (how === 'leave') act(() => box.blur()); else key(box, how)
        expect(host.querySelector('.st-head h1')!.textContent).toBe(now)
      }
    }
  })
})

describe('a new piece kind', () => {
  const kinds = () => (sent.components ?? []).length
  it('is not yet checked while there is no place to start it in and nothing is said of it', () => {
    open(blank('g'))
    click('+ Piece kind')
    expect(kinds()).toBe(0)
  })
  it('is checked once something is said of it', () => {
    open(addProperty(addKind(blank('g'), { name: 'Coin' }), { kind: 'coin', name: 'Worth', type: 'number' }))
    expect(kinds()).toBe(1)
  })
})

describe('a line not finished', () => {
  it('is listed in Try it with the way to it', async () => {
    const def = structuredClone(fieldClaim) as unknown as Def
    open({ ...def, builder: { studio: { ...def.builder!.studio!, drafts: { 'actions.placeOnTheField': [{ kind: 'do', do: { do: 'end', winners: { who: 'player', player: { op: 'ref', name: '?' } } } }] } } } } as Def)
    const listed = [...host.querySelectorAll('[aria-label="Problems"] button')].map(b => b.textContent)
    expect(listed.some(w => /needs who wins/.test(w!))).toBe(true)
  })
})

describe('the winner', () => {
  it('can be whoever has the most or least of a worked-out player property', () => {
    const def = addProperty(addPlace(addKind(blank('g'), { name: 'Coin' }), { name: 'Pot', each: true, sees: 'everyone' }), { on: 'player', name: 'Score', type: 'number', worked: true })
    const [who] = doParts({ def, at: atFor(def, 'setup') }, { do: 'end', winners: { who: 'nobody' } }).filter(p => typeof p !== 'string' && 'slot' in p) as Extract<Part, { slot: 'pick' }>[]
    expect(who!.options(def).map(o => o.words)).toEqual(expect.arrayContaining(['whoever has the most Score (ties share)', 'whoever has the least Score (ties share)']))
  })
})
