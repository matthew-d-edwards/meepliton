// @vitest-environment jsdom
// Pieces nobody can see are chosen as one: the back of the place they are in, not a button for each.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, crazyEights } from '../__fixtures__/views'
import type { CustomView, LegalAction, ZoneView } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const bag: ZoneView = { key: 'bag', id: 'bag', label: 'Bag', owner: null, layout: 'pile', visibility: 'hidden', count: 9, cards: null }
const take = (token: string): LegalAction => ({ type: 'take', label: 'Take', params: { card: token }, paramLabels: { card: 'a hidden piece in Bag' }, backs: { card: 'bag' } })
const view: CustomView = { ...crazyEights, boards: [], zones: [bag], legalActions: ['~a', '~b', '~c'].map(take) }

describe('a face-down pile', () => {
  it('is one back to press, which sends one of its pieces', () => {
    const sent: unknown[] = []
    const host = document.createElement('div')
    document.body.appendChild(host)
    act(() => createRoot(host).render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={a => sent.push(a)} /></MemoryRouter>))
    const backs = [...host.querySelectorAll<HTMLButtonElement>('button[aria-label^="Bag: a face-down piece"]')]
    expect(backs).toHaveLength(1)
    expect([...host.querySelectorAll('button')].filter(b => b.textContent?.includes('hidden piece'))).toHaveLength(0)
    act(() => backs[0]!.click())
    expect(sent).toEqual([{ type: 'take', params: { card: '~a' } }])
  })
})
