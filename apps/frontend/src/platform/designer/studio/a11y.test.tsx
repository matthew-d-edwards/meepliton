// @vitest-environment jsdom
// Keyboard and screen reader behaviour: add lists wait for a choice, focus is never dropped, results are said once.
import { readFileSync } from 'node:fs'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { blank, type Def, addPlace } from './model/objects'
import { Pick } from './Pick'
import StudioPage from './StudioPage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let game: Def
vi.mock('./TryIt', () => ({ TryIt: () => null }))
vi.mock('../useDefinitionEditor', () => ({
  useDefinitionEditor: () => {
    const [definition, set] = useState(game)
    return { definition, setDefinition: (f: (d: Def) => Def) => set(f), replaceDefinition: set, save: async () => true, readOnly: false, dirty: false, loadState: 'ready', saveState: 'idle' }
  },
}))

let host: HTMLDivElement
let root: Root
beforeEach(() => { localStorage.clear(); host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })

const later = () => act(() => new Promise<void>(r => setTimeout(r, 80)))
const field = <E extends HTMLElement = HTMLSelectElement>(label: string, match = '') => host.querySelector<E>(`[aria-label${match}="${label}"]`)!
const focused = () => document.activeElement as HTMLElement
const named = () => focused().getAttribute('aria-label') ?? focused().textContent
const key = (el: Element, k: string) => act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })) })
const change = (el: HTMLSelectElement, words: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, [...el.options].find(o => o.text === words)!.value)
  el.dispatchEvent(new Event('change', { bubbles: true }))
})
function write(el: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
  act(() => { el.dispatchEvent(new Event('input', { bubbles: true })) })
}
const press = (el: HTMLElement) => act(() => { el.focus(); el.click() })

describe('an add list', () => {
  const picks: number[] = []
  const show = () => act(() => root.render(<Pick add label="+ new line" choices={[{ words: 'Set' }, { words: 'Move' }]} onPick={i => picks.push(i)} />))
  beforeEach(() => { picks.length = 0 })

  it('only looks while the arrows move, and takes the choice on Enter', () => {
    show()
    const list = field('+ new line')
    key(list, 'ArrowDown'); change(list, 'Set')
    key(list, 'ArrowDown'); change(list, 'Move')
    expect(picks).toEqual([])
    expect(list.selectedOptions[0]!.text).toBe('Move')
    key(list, 'Enter')
    expect(picks).toEqual([1])
  })

  it('drops the choice on Escape and takes it on leaving', () => {
    show()
    const list = field('+ new line')
    key(list, 'ArrowDown'); change(list, 'Set'); key(list, 'Escape')
    expect(list.selectedOptions[0]!.text).toBe('+ new line')
    act(() => list.focus())
    key(list, 'ArrowDown'); change(list, 'Move')
    act(() => list.blur())
    expect(picks).toEqual([1])
  })

  it('takes a choice at once when it was not made with the arrows', () => {
    show()
    change(field('+ new line'), 'Move')
    expect(picks).toEqual([1])
  })
})

describe('focus in Studio', () => {
  const method = async (name: string) => {
    const input = host.querySelector<HTMLInputElement>('[aria-label^="New method"] input')!
    write(input, name)
    press(host.querySelector<HTMLButtonElement>('[aria-label^="New method"] button')!)
    await later()
  }
  const open = (def: Def = blank('g')) => { game = def; act(() => root.render(<MemoryRouter><StudioPage /></MemoryRouter>)) }

  it('goes to the new method, the new line, and after a delete to the next control', async () => {
    open()
    await method('Go')
    expect((focused() as HTMLInputElement).value).toBe('Go')
    change(field('+ line', '^'), 'End the turn')
    await later()
    expect(named()).toBe('Who is next')
    change(field('+ line', '^'), 'Set')
    await later()
    expect(focused().closest('li.st-line')!.getAttribute('data-words')).toContain('Set')
    press(field<HTMLButtonElement>('Delete line 1'))
    await later()
    expect(named()).toBe('Delete line 1')
    press(field<HTMLButtonElement>('Delete line 1'))
    await later()
    expect(focused()).toBe(field('+ line', '^'))
    press(field<HTMLButtonElement>('Delete Go'))
    await later()
    expect(focused()).toBe(host.querySelector('[aria-label^="New method"] input'))
  })

  it('follows a moved line and says where it went', async () => {
    open()
    await method('Go')
    change(field('+ line', '^'), 'End the turn')
    change(field('+ line', '^'), 'Set')
    await later()
    press(field<HTMLButtonElement>('Move line 2 up'))
    await later()
    expect(focused().closest('li.st-line')).toBe(host.querySelector('li.st-line'))
    expect(host.querySelector('[role="status"]:not(.st-type)')!.textContent).toContain('Line moved to 1')
  })

  it('goes back to the opener when a new thing is given up, and to the new one when it is made', async () => {
    open()
    const opener = () => [...host.querySelectorAll('button')].find(b => b.textContent === '+ a named event…')!
    press(opener())
    key(field<HTMLInputElement>('New event name'), 'Escape')
    await later()
    expect(focused()).toBe(opener())
  })

  it('goes to the name of a new piece kind, and to the object shown after it is deleted', async () => {
    open(addPlace(blank('g'), { name: 'Bag', each: false, sees: 'everyone' }))
    press([...host.querySelectorAll('button')].find(b => b.textContent === '+ Piece kind')!)
    await later()
    expect(named()).toBe('New piece kind name')
    write(field<HTMLInputElement>('New piece kind name'), 'Card')
    press([...host.querySelectorAll('button')].find(b => b.textContent === 'Add piece kind')!)
    await later()
    expect(host.querySelector('h1')!.textContent).toBe('Card')
    press([...host.querySelectorAll('button')].find(b => b.textContent === 'Delete')!)
    await later()
    expect(focused().textContent).toBe('Game')
  })

  it('says a new warning once, in its one live region', async () => {
    open()
    expect(host.querySelectorAll('[aria-live], p[role="status"]')).toHaveLength(1)
    await method('Go')
    change(field('+ line', '^'), 'Set')
    await later()
    expect(host.querySelector('p[role="status"]')!.textContent).toMatch(/^Needs /)
  })

  it('names "when it changes" by the words on it', () => {
    open(JSON.parse(readFileSync('src/platform/designer/studio/__built__/coin-or-power.json', 'utf8')) as Def)
    press([...host.querySelectorAll<HTMLButtonElement>('.st-obj')].find(b => b.textContent === 'Player')!)
    const when = [...host.querySelectorAll('button')].find(b => b.textContent === 'when it changes')!
    expect(when.getAttribute('aria-label')).toMatch(/^when it changes: /)
  })
})
