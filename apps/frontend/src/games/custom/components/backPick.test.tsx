// @vitest-environment jsdom
// Pieces nobody can see are chosen as one: the back of the place they are in, not a button for each.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, crazyEights, fourInARow } from '../__fixtures__/views'
import type { CustomView, LegalAction, SpaceView, ZoneView } from '../../../engine/types'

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

describe('a face-down piece on a board space', () => {
  const space = (row: number): SpaceView => ({ key: `grid@0,${row}`, row: 0, col: row, cards: [], count: 1 }) as unknown as SpaceView
  const flip = (row: number): LegalAction => ({ type: 'flip', label: 'Flip', params: { card: `~${row}` }, paramLabels: { card: 'face-down piece' }, backs: { card: `grid@0,${row}` } })

  it('is pressed where it stands', () => {
    const sent: unknown[] = []
    const host = document.createElement('div')
    document.body.appendChild(host)
    const boards = [{ ...fourInARow.boards[0]!, id: 'grid', spaces: [space(0), space(1)] }]
    const state: CustomView = { ...view, boards, zones: [], legalActions: [flip(0), flip(1)] }
    act(() => createRoot(host).render(<MemoryRouter><CustomGame state={state} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={a => sent.push(a)} /></MemoryRouter>))
    const backs = [...host.querySelectorAll<HTMLButtonElement>('button[aria-label$=", Flip"]')]
    expect(backs).toHaveLength(2)
    act(() => backs[1]!.click())
    expect(sent).toEqual([{ type: 'flip', params: { card: '~1' } }])
  })
})
