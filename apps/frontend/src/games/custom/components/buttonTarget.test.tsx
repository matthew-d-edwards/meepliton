// @vitest-environment jsdom
// A move with a button, a space and something to tick: the space is pressed first, never taken for the player.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, fourInARow } from '../__fixtures__/views'
import type { CustomView, LegalAction, SpaceView } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const space = (col: number) => ({ key: `grid@0,${col}`, row: 0, col, cards: [], count: 0 }) as unknown as SpaceView
const claim = (col: number): LegalAction => ({
  type: 'claim', label: 'Claim', params: { target: `grid@0,${col}` }, paramLabels: { target: `space ${col + 1}` }, input: { button: true },
  inputs: [{ name: 'pay', label: 'Tickets', kind: 'pickMany', min: 1, max: 1, candidates: [{ value: 't1', label: 'Red Ticket' }] }],
})
const view: CustomView = { ...fourInARow, zones: [], boards: [{ ...fourInARow.boards[0]!, id: 'grid', spaces: [space(0), space(1)] }], legalActions: [claim(0), claim(1)] }

describe('a button move with a space and a choice', () => {
  it('asks for the space before the rest', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    act(() => createRoot(host).render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={() => {}} /></MemoryRouter>))
    const button = () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Claim')!
    act(() => button().click())
    expect(host.textContent).not.toContain('Red Ticket')
    const targets = host.querySelectorAll<HTMLButtonElement>('button[aria-label$=", Claim"]')
    expect(targets).toHaveLength(2)
    act(() => targets[0]!.click())
    expect(host.textContent).toContain('Red Ticket')
  })
})
