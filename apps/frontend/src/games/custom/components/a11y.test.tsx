// @vitest-environment jsdom
// The table for keyboard and screen reader users: a pressed button's choice, empty squares, owners, the live region.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, fourInARow } from '../__fixtures__/views'
import type { CustomView, LegalAction } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const host = document.createElement('div')
document.body.appendChild(host)
const root = createRoot(host)
afterEach(() => { act(() => root.render(null)) })
const show = (view: CustomView) => act(() => root.render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={() => undefined} /></MemoryRouter>))
const said = () => host.querySelector('p[role="status"]')!.textContent
const button = (words: string) => [...host.querySelectorAll('button')].find(b => b.textContent === words)!

const board = fourInARow.boards[0]
const [first, second, third] = board.spaces
const plant = (key: string): LegalAction => ({ type: 'plant', label: 'Plant', params: { target: key }, paramLabels: {}, input: { button: true } })
const owner = fourInARow.players[0].name
const piece = { id: 'w1', label: `${owner}'s Worker`, color: 'red', image: null, outline: 'round' as const, aspect: 100, rotation: 0, props: {} }
const view: CustomView = {
  ...fourInARow,
  boards: [{ ...board, spaces: board.spaces.map(s => (s === third ? { ...s, label: 'Rich ' } : s === second ? { ...s, cards: [piece], count: 1 } : s)) }, ...fourInARow.boards.slice(1)],
  legalActions: [plant(first.key)],
}

describe('the table', () => {
  it('moves to the first offered square when a button waits, says so, and comes back on Escape', () => {
    show(view)
    act(() => { button('Plant').focus(); button('Plant').click() })
    expect((document.activeElement as HTMLElement).dataset.target).toBe(first.key)
    expect(said()).toBe('Plant: choose a space, 1 offered. Escape cancels')
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
    expect(document.activeElement).toBe(button('Plant'))
  })

  it('names an empty painted square', () => {
    show(view)
    const square = host.querySelector(`[data-drop="${third.key}"]`)!
    expect(square.getAttribute('aria-hidden')).toBeNull()
    expect(square.querySelector('.sr-only')!.textContent).toMatch(/Rich, empty$/)
  })

  it('marks a piece with its owner’s seat number, as it marks their panel', () => {
    show(view)
    const square = host.querySelector(`[data-drop="${second.key}"]`)!
    expect(square.textContent).toContain('1')
    expect(square.textContent).toContain(`${owner}'s Worker`)
    expect(host.querySelector('h3 [aria-hidden="true"]:not([data-seat])')!.textContent).toBe('1')
  })

  it('says a turn change and the end of the game in its one region', () => {
    show(view)
    show({ ...view, currentPlayerId: fourInARow.players[1].id, activePlayerIds: [fourInARow.players[1].id], legalActions: [] })
    expect(said()).toContain(`${fourInARow.players[1].name}'s turn`)
    show({ ...view, result: { winners: [fourInARow.players[1].id], scores: {} }, legalActions: [] })
    expect(said()).toContain(`Game over. Winner: ${fourInARow.players[1].name}`)
    expect(host.querySelectorAll('[aria-live] [aria-live]')).toHaveLength(0)
  })
})
