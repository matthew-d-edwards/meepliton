// @vitest-environment jsdom
// The page as a whole: which games it opens, and what happens to unfinished lines.
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addKind, addMethod, addPlace, addProperty, blank, setTeams, type Def } from './model/objects'
import StudioPage from './StudioPage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let game: Def
let writes = 0
let unsaved = false
let saves = 0
vi.mock('./TryIt', () => ({ TryIt: () => null }))
vi.mock('../useDefinitionEditor', () => ({
  useDefinitionEditor: () => {
    const [definition, set] = useState(game)
    const setDefinition = (f: (d: Def) => Def) => { writes++; set(f) }
    return { definition, setDefinition, replaceDefinition: set, save: async () => { saves++; return true }, readOnly: false, dirty: unsaved, loadState: 'ready', saveState: 'idle' }
  },
}))

let host: HTMLDivElement
let root: Root
beforeEach(() => { localStorage.clear(); writes = 0; unsaved = false; saves = 0; host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })
const open = (def: Def) => { game = def; act(() => root.render(<MemoryRouter><StudioPage /></MemoryRouter>)) }

const button = (words: string) => {
  const found = [...host.querySelectorAll('button')].find(b => b.textContent === words || b.getAttribute('aria-label') === words)
  if (!found) throw new Error(`No button “${words}”`)
  return found
}
const click = (words: string) => act(() => { button(words).click() })
function type(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  act(() => { el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
}
const field = <E extends HTMLElement = HTMLInputElement>(label: string) => host.querySelector<E>(`[aria-label="${label}"]`)!

describe('the Studio page', () => {
  it('does not open a game it did not make, and writes nothing to it', () => {
    const { builder: _builder, ...foreign } = addPlace(addKind(blank('g'), { name: 'Coin' }), { name: 'Pot', each: false, sees: 'everyone' })
    open({ ...foreign, setup: 'shuffle(pot);' as unknown as Def['setup'] })
    expect(host.textContent).toContain('not made in Studio')
    expect(host.querySelector('[aria-label="Objects"]')).toBeNull()
    expect(writes).toBe(0)
  })

  // A page that is reloaded or closed right after a change has nothing left to send.
  it('saves by itself the moment something changes, and once more when left', () => {
    unsaved = true
    open(blank('g'))
    const before = saves
    expect(before).toBeGreaterThan(0)
    act(() => root.render(<MemoryRouter><p /></MemoryRouter>))
    expect(saves).toBe(before + 1)
  })

  const piece = () => addKind(addPlace(blank('g'), { name: 'Pot', each: false, sees: 'everyone' }), { name: 'Coin' })
  const method = () => {
    type(host.querySelector<HTMLInputElement>('[aria-label^="New method"] input')!, 'Go')
    act(() => { host.querySelector<HTMLButtonElement>('[aria-label^="New method"] button')!.click() })
  }

  it('keeps a block shut by its header, also for the next visit, and nothing else', () => {
    const def = addMethod(piece(), { on: { on: 'game' }, name: 'Go' })
    open(def)
    click('▾ Go')
    click('Coin')
    click('Game')
    expect(button('▸ Go').getAttribute('aria-expanded')).toBe('false')
    act(() => root.unmount())
    root = createRoot(host)
    open(def)
    click('▸ Go')
    act(() => root.unmount())
    root = createRoot(host)
    open(def)
    expect(button('▾ Go').getAttribute('aria-expanded')).toBe('true')
  })

  it('shuts a block with a line to finish when its header says so, and opens it from the line named at the top', () => {
    open(blank('g'))
    method()
    const verbs = host.querySelector<HTMLSelectElement>('[aria-label^="+ line"]')!
    type(verbs, [...verbs.options].find(o => o.text === 'Set')!.value)
    click('▾ Go')
    expect(field('What changes')).toBeNull()
    // The line to finish is named beside the state of the save, not in its place.
    expect(host.querySelector('.st-bar [role="status"]')!.textContent).toMatch(/^Sav(ed|ing…)$/)
    act(() => { [...host.querySelectorAll('button')].find(b => b.textContent!.startsWith('Go, line 1'))!.click() })
    expect(field<HTMLSelectElement>('What changes').hasAttribute('data-missing')).toBe(true)
  })

  it('says what was deleted, and takes it back', () => {
    open(blank('g'))
    method()
    click('Delete Go')
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('Deleted Go')
    // Looking elsewhere keeps it: only the next change takes it away.
    click('Player')
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('Deleted Go')
    click('Undo')
    click('Game')
    expect(host.textContent).toContain('▾ Go')
  })

  it('makes a method on a stage and writes it there', () => {
    open(piece())
    click('Play')
    click('+ method on Game')
    type(host.querySelector<HTMLInputElement>('[aria-label^="New method"] input')!, 'Wait')
    act(() => { host.querySelector<HTMLButtonElement>('[aria-label^="New method"] button')!.click() })
    expect(host.querySelector('.st-head h1')!.textContent).toBe('Play')
    expect(host.querySelector('[data-ref="actions.wait"] [aria-label^="+ line"]')).not.toBeNull()
    expect(host.querySelector('[aria-label^="New method"]')).toBeNull()
  })

  it('offers to end the turn beside a method that never does, and shows the line that still uses an ask', async () => {
    open(addProperty(blank('g'), { on: 'player', name: 'Coins', type: 'number' }))
    method()
    const pick = (el: HTMLSelectElement, words: string) => { const o = [...el.options].find(o => o.text === words); if (!o) throw new Error(`${words}: ${[...el.options].map(o => o.text).join('|')}`); type(el, o.value) }
    const select = (start: string) => [...host.querySelectorAll('select')].find(s => s.options[0]!.text.startsWith(start))!
    click('+ End the turn')
    expect(host.textContent).not.toContain('Turn stays')
    pick(select('+ ask for'), 'a number')
    pick(host.querySelector<HTMLSelectElement>('[aria-label^="+ line"]')!, 'Set')
    pick(field<HTMLSelectElement>('What changes'), 'my Coins')
    pick([...host.querySelectorAll<HTMLSelectElement>('[aria-label="Value"]')].at(-1)!, 'the chosen number')
    act(() => { [...host.querySelectorAll('button')].find(b => b.getAttribute('aria-label')?.startsWith('Stop asking for'))!.click() })
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('Still used by: Go, line 1')
    click('Show')
    await act(() => vi.waitFor(() => expect(document.activeElement!.closest('li')?.textContent).toContain('Coins')))
  })

  it('names each thing a face shows on its ×, and stops at the most a face takes', () => {
    open(addProperty(piece(), { kind: 'coin', name: 'Worth', type: 'number' }))
    click('Coin')
    for (let n = 0; n < 14; n++) click('Show something more')
    const gone = [...host.querySelectorAll('[data-del="shown"]')]
    expect(gone).toHaveLength(12)
    expect(gone.every(b => /^× \S/.test(b.textContent!))).toBe(true)
    expect((button('Show something more') as HTMLButtonElement).disabled).toBe(true)
  })

  it('counts a player’s number for their team, and keeps the player when another of their numbers is chosen', () => {
    const two = addProperty(addProperty(setTeams(blank('g'), true), { on: 'player', name: 'Coins', type: 'number' }), { on: 'player', name: 'Bid', type: 'number' })
    open(two)
    method()
    const pick = (label: string, words: string) => {
      const el = [...host.querySelectorAll<HTMLSelectElement>(`[aria-label="${label}"]`)].at(-1)!
      type(el, [...el.options].find(o => o.text === words)!.value)
    }
    const verbs = host.querySelector<HTMLSelectElement>('[aria-label^="+ line"]')!
    type(verbs, [...verbs.options].find(o => o.text === 'Set')!.value)
    pick('How it changes', 'Add')
    pick('What changes', 'a player’s Bid (team total)…')
    pick('Which player', 'me')
    pick('What changes', 'a player’s Coins (team total)…')
    expect(field<HTMLSelectElement>('What changes').selectedOptions[0]!.text).toBe('my Coins')
  })

  it('opens a stage from the object list', () => {
    open(blank('g'))
    click('Play')
    expect(host.textContent).toContain('the current player, in turn')
  })

  it('drops the unfinished lines of a deleted method, so one of the same name starts empty', () => {
    open(blank('g'))
    const add = () => {
      type(host.querySelector<HTMLInputElement>('[aria-label^="New method"] input')!, 'Go')
      act(() => { host.querySelector<HTMLButtonElement>('[aria-label^="New method"] button')!.click() })
    }
    add()
    const verbs = host.querySelector<HTMLSelectElement>('[aria-label^="+ line"]')!
    type(verbs, [...verbs.options].find(o => o.text === 'Set')!.value)
    expect(host.textContent).toContain('Needs')
    click('Delete Go')
    add()
    expect(host.textContent).not.toContain('Needs')
  })

  it('gives a button a piece to pick, which makes it a method of that kind, and takes it back', () => {
    open(addPlace(addKind(blank('g'), { name: 'Coin' }), { name: 'Pot', each: false, sees: 'everyone' }))
    type(host.querySelector<HTMLInputElement>('[aria-label^="New method"] input')!, 'Grab')
    act(() => { host.querySelector<HTMLButtonElement>('[aria-label^="New method"] button')!.click() })
    const pick = (words: string, label = 'Grab picks') => {
      const list = field<HTMLSelectElement>(label)
      type(list, [...list.options].find(o => o.text === words)!.value)
    }
    pick('a Coin from Pot', 'Grab asks for')
    expect(host.querySelector('.st-head h1')!.textContent).toBe('Coin')
    expect(field<HTMLSelectElement>('Grab picks').selectedOptions[0]!.text).toBe('a Coin from Pot')
    pick('— nothing')
    expect(host.querySelector('h1')!.textContent).toBe('Game')
    expect(host.textContent).toContain('Grab')
  })

  it('renames the game only on purpose: Esc gives up, Enter saves', () => {
    open(blank('Old'))
    const name = () => host.querySelector<HTMLInputElement>('[aria-label="Game name"] input')!
    const key = (k: string) => act(() => { name().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })) })
    click('Rename Old')
    type(name(), 'Stray')
    key('Escape')
    expect(button('Rename Old').textContent).toBe('Old')
    click('Rename Old')
    type(name(), 'New')
    key('Enter')
    expect(button('Rename New').textContent).toBe('New')
  })

  it('makes a piece kind at one press, its name typed over on its page', () => {
    open(blank('g'))
    click('+ Piece kind')
    type(field('Piece kind name'), 'Card')
    expect(host.querySelector('.st-obj[aria-current]')!.textContent).toBe('Card')
    const starts = host.querySelector<HTMLSelectElement>('select[aria-label="Starts in"]')!
    expect([...starts.options].map(o => o.textContent)).toEqual(['choose a place', 'a new place each player has'])
  })
})
