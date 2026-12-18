// @vitest-environment jsdom
// The game-over result takes focus when it opens; Escape or Close puts it on "Show result"; "Show result" opens it again with focus inside.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import CustomGame from './CustomGame'
import { FIXTURE_ME, finished } from '../__fixtures__/views'
import type { CustomView } from '../../../engine/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const view: CustomView = { ...finished, table: { areas: [], phone: null, playerPanel: null, groups: [], widgets: [{ id: 'title', type: 'title', wide: { x: 1, y: 1, w: 8, h: 4 } }] } }
const host = document.createElement('div')
document.body.appendChild(host)
const root = createRoot(host)
afterEach(() => { act(() => root.render(null)) })

const result = (): HTMLElement | null => host.querySelector<HTMLElement>('[role="dialog"][aria-label="Game over"]')
const showBtn = (): HTMLButtonElement | undefined => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Show result')
const closeBtn = (): HTMLButtonElement | undefined => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Close')

describe('Tray result focus', () => {
  it('moves focus in, then back to Show result, and never rests on a removed element', () => {
    act(() => root.render(<MemoryRouter><CustomGame state={view} players={[]} myPlayerId={FIXTURE_ME} roomId="r" dispatch={() => undefined} /></MemoryRouter>))
    expect(result()).not.toBeNull()
    expect(document.activeElement).toBe(result())

    act(() => { closeBtn()?.focus(); closeBtn()?.click() })
    expect(result()).toBeNull()
    expect(document.activeElement).toBe(showBtn())

    act(() => { showBtn()?.click() })
    expect(document.activeElement).toBe(result())

    act(() => { result()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(result()).toBeNull()
    expect(document.activeElement).toBe(showBtn())
    expect(document.body.contains(document.activeElement)).toBe(true)
  })
})
