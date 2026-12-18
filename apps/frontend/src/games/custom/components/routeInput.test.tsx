// @vitest-environment jsdom
// Section 29: a route is picked on the board, link by link, or from the list of next steps.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, crazyEights } from '../__fixtures__/views'
import type { BoardView, CustomView, LegalAction, LinkView, SpaceView } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const sp = (id: string, label: string, x: number): SpaceView => ({ key: `map@${id}`, id, label, x, y: 50, w: 12, h: 24, outline: 'round', cards: [] })
const ln = (id: string, from: string, to: string): LinkView => ({ key: `map@~${id}`, id, from, to, kind: 'rail', label: `${from} - ${to}`, color: null, drawn: true, cards: [] })
const board: BoardView = {
  key: 'map', owner: null, id: 'map', label: 'Map', aspect: 2,
  spaces: [sp('a', 'Ayr', 10), sp('b', 'Bath', 40), sp('c', 'Crewe', 70), sp('d', 'Deal', 90)],
  links: [ln('ab', 'a', 'b'), ln('bc', 'b', 'c'), ln('cd', 'c', 'd')],
}
const step = (id: string, from: string, to: string) => ({ link: `map@~${id}`, from: `map@${from}`, to: `map@${to}`, label: `${from} - ${to}` })
const deliver: LegalAction = {
  type: 'deliver', label: 'Deliver', params: {}, paramLabels: {},
  inputs: [{ name: 'path', label: 'Route', kind: 'route', min: 2, max: 3, from: 'map@a', stops: ['map@d'], ends: ['map@c', 'map@d'],
    steps: [step('ab', 'a', 'b'), step('bc', 'b', 'c'), step('cd', 'c', 'd')] }],
}
const view: CustomView = {
  ...crazyEights, boards: [board], zones: [], legalActions: [deliver],
  table: { areas: [], phone: null, playerPanel: null, groups: [], widgets: [
    { id: 'map', type: 'board', of: 'map', wide: { x: 1, y: 1, w: 8, h: 6 } }, { id: 'acts', type: 'actions', wide: { x: 1, y: 7, w: 8, h: 8 } },
  ] },
}
const host = document.createElement('div')
document.body.appendChild(host)
const root = createRoot(host)
afterEach(() => { act(() => root.render(null)) })
const sent: unknown[] = []
const show = () => act(() => root.render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={a => sent.push(a)} /></MemoryRouter>))
const button = (text: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === text)
const sendBtn = () => host.querySelector('form button[type="submit"]') as HTMLButtonElement
const route = () => host.querySelector('form [role="status"]')?.textContent

describe('route input', () => {
  it('is built by tapping the board, goes back one step, and sends only when it may', () => {
    sent.length = 0
    show()
    act(() => { button('Deliver')?.click() })
    expect(route()).toBe('Ayr')
    expect(sendBtn().disabled).toBe(true)
    // the next link on the board, by its name
    const hit = (name: string) => Array.from(host.querySelectorAll<HTMLButtonElement>('button[aria-label]')).find(b => b.getAttribute('aria-label')?.includes(name))
    act(() => { hit('Ayr to Bath')?.click() })
    expect(route()).toBe('Ayr \u2192 Bath')
    expect(sendBtn().disabled).toBe(true)
    act(() => { hit('Bath to Crewe')?.click() })
    expect(route()).toBe('Ayr \u2192 Bath \u2192 Crewe. Ready')
    expect(sendBtn().disabled).toBe(false)
    act(() => { button('Back')?.click() })
    expect(route()).toBe('Ayr \u2192 Bath')
    // by the space it leads to
    act(() => { hit('Crewe')?.click() })
    expect(route()).toBe('Ayr \u2192 Bath \u2192 Crewe. Ready')
    act(() => { sendBtn().click() })
    expect(sent).toEqual([{ type: 'deliver', params: { path: ['map@~ab', 'map@~bc'] } }])
  })

  it('is also built from the list of next steps, with the route read out in a status line', () => {
    show()
    act(() => { button('Deliver')?.click() })
    act(() => { button('\u2192 Bath')?.click() })
    expect(route()).toBe('Ayr \u2192 Bath')
    expect(host.querySelector('[role="group"][aria-label="Next on Route"]')?.textContent).toBe('\u2192 Crewe')
    act(() => { button('Clear')?.click() })
    expect(route()).toBe('Ayr')
    expect(button('Back')?.hasAttribute('disabled')).toBe(true)
  })
})
