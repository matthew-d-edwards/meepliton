// @vitest-environment jsdom
// Section 31: a seat out of turn sees its side moves, and nothing says it is that seat's turn.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, crazyEights } from '../__fixtures__/views'
import type { CustomView, LegalAction } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const offer: LegalAction = {
  type: 'offer', label: 'Offer a swap', params: {}, paramLabels: {}, also: true,
  inputs: [{ name: 'mine', label: 'You give', kind: 'amounts', min: 1, max: 2, candidates: [{ value: 'clay', label: 'clay', min: 0, max: 2 }, { value: 'reed', label: 'reed', min: 0, max: 1 }] }],
}
const widgets: NonNullable<CustomView['table']> = { areas: [], phone: null, playerPanel: null, groups: [], widgets: [
  { id: 'turn', type: 'turn', wide: { x: 1, y: 1, w: 8, h: 4 } }, { id: 'acts', type: 'actions', wide: { x: 1, y: 5, w: 8, h: 8 } },
] }
const out: CustomView = {
  ...crazyEights, table: widgets, currentPlayerId: 'p2', activePlayerIds: ['p2'], legalActions: [offer],
}
const host = document.createElement('div')
document.body.appendChild(host)
const root = createRoot(host)
afterEach(() => { act(() => root.render(null)) })
const show = (view: CustomView, dispatch: (a: unknown) => void = () => undefined) =>
  act(() => root.render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={dispatch} /></MemoryRouter>))
const button = (text: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes(text))

describe('side moves', () => {
  it('are offered to a seat that does not hold the turn, without calling it their turn', () => {
    show(out)
    expect(host.textContent).toContain("Bob's turn")
    expect(host.textContent).not.toContain('Your turn')
    expect(host.textContent).toContain('While you wait')
    expect(button('Offer a swap')).toBeDefined()
    expect(host.textContent).not.toContain('Take back')
    expect(host.querySelector('[data-tray] [class*="turnChip"]')).toBeNull()
  })

  it('open the amounts form, which sends only when the total is in range', () => {
    const sent: unknown[] = []
    show(out, a => sent.push(a))
    act(() => { button('Offer a swap')?.click() })
    const send = Array.from(host.querySelectorAll('form button[type="submit"]'))[0] as HTMLButtonElement
    expect(send.disabled).toBe(true)
    act(() => { (host.querySelector('button[aria-label="Increase clay"]') as HTMLButtonElement).click() })
    expect(send.disabled).toBe(false)
    act(() => { (host.querySelector('button[aria-label="Increase reed"]') as HTMLButtonElement).click() })
    // the total is at its most: clay and reed can go no higher, and a kind can come down
    expect((host.querySelector('button[aria-label="Increase clay"]') as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true')
    expect((host.querySelector('button[aria-label="Increase reed"]') as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true')
    act(() => { send.click() })
    expect(sent).toEqual([{ type: 'offer', params: { mine: { clay: 1, reed: 1 } } }])
  })

  it('leave the holder of the turn as before', () => {
    show({ ...out, currentPlayerId: 'p1', activePlayerIds: ['p1'], legalActions: [{ ...offer, also: undefined }] })
    expect(host.textContent).toContain('Your turn')
    expect(host.textContent).not.toContain('While you wait')
  })

  it('offer nothing to a seat with no side move', () => {
    show({ ...out, legalActions: [] })
    expect(host.textContent).not.toContain('While you wait')
    expect(host.textContent).not.toContain('Your turn')
  })
})
