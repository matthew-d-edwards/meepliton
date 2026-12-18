// @vitest-environment jsdom
// Section 32.2: a per-player board is one BoardView for each player, told apart by key and owner; on one the viewer may not look
// into, the places say how many pieces they hold and nothing else.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, crazyEights, fourInARow } from '../__fixtures__/views'
import type { BoardView, CustomView, SpaceView, WidgetView } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const host = document.createElement('div')
document.body.appendChild(host)
const root = createRoot(host)
afterEach(() => { act(() => root.render(null)) })
const show = (view: CustomView) =>
  act(() => root.render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={() => undefined} /></MemoryRouter>))
const spaceKeys = () => Array.from(host.querySelectorAll('[data-drop]')).map(e => e.getAttribute('data-drop'))

const space = (key: string, id: string, extra: Partial<SpaceView>): SpaceView =>
  ({ key, id, label: id, x: 50, y: 50, w: 100, h: 100, outline: 'rect', cards: [], count: 0, ...extra })
const mat = (owner: string, spaceExtra: Partial<SpaceView>): BoardView => ({
  key: `mat|${owner}`, id: 'mat', owner, visibility: 'owner', label: 'Mat', aspect: 1, links: [],
  spaces: [space(`mat|${owner}@0,0`, '0,0', spaceExtra)],
})
const piece = { id: 'k1', label: '3', color: 'plain', image: null, outline: 'rect' as const, aspect: 70, rotation: 0, props: {} }
const boards = [mat('p1', { cards: [piece], count: 1 }), mat('p2', { cards: null, count: 1 })]
const withWidgets = (widgets: WidgetView[]): CustomView => ({
  ...crazyEights, zones: [], boards, legalActions: [],
  table: { areas: [], phone: null, playerPanel: null, groups: [], widgets },
})
const board = (seat?: WidgetView['seat']): WidgetView => ({ id: 'mat', type: 'board', of: 'mat', ...(seat ? { seat } : {}), wide: { x: 1, y: 1, w: 12, h: 10 } })

describe('a board that belongs to each player', () => {
  it('shows my copy by default, and not the others', () => {
    show(withWidgets([board()]))
    expect(spaceKeys()).toEqual(['mat|p1@0,0'])
    expect(host.textContent).toContain('3')
  })
  it('shows only the others with seat others: their pieces face down, with the number', () => {
    show(withWidgets([board('others')]))
    expect(spaceKeys()).toEqual(['mat|p2@0,0'])
    expect(host.querySelector('[class*="faceDown"]')?.textContent).toBe('1')
    expect(host.textContent).not.toContain('3')
  })
  it('shows everyone\'s with seat all, one panel for each player', () => {
    show(withWidgets([board('all')]))
    expect(spaceKeys()).toEqual(['mat|p1@0,0', 'mat|p2@0,0'])
    expect(host.querySelectorAll('[class*="faceDown"]').length).toBe(1)
  })
})

describe('a shared board, which carries no key or owner', () => {
  it('is drawn as before', () => {
    show({ ...fourInARow, table: { areas: [], phone: null, playerPanel: null, groups: [], widgets: [{ id: 'grid', type: 'board', of: 'grid', wide: { x: 1, y: 1, w: 12, h: 10 } }] } })
    expect(spaceKeys().length).toBe(42)
  })
})
