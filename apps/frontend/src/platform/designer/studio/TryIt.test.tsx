// @vitest-environment jsdom
// Try it after an edit: how far the moves so far could be replayed, and why no further.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { blank } from './model/objects'
import { TryIt } from './TryIt'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('../useTry', () => ({
  useTry: () => ({ response: null, seat: 0, moves: [], diagnostics: [], dropped: { kept: 3, total: 5, why: 'Plant: Sack is empty' } }),
}))

describe('Try it', () => {
  it('says which move could not be replayed, and why', () => {
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<TryIt def={blank('g')} onShow={() => undefined} />))
    expect(host.textContent).toContain('replayed 3 of 5 moves. Move 4 is no longer allowed (Plant: Sack is empty).')
  })

  it('starts with the most players the game allows', () => {
    const def = blank('g')
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<TryIt def={{ ...def, meta: { ...def.meta, minPlayers: 2, maxPlayers: 5 } }} onShow={() => undefined} />))
    expect(host.querySelector('select')!.value).toBe('5')
  })
})
