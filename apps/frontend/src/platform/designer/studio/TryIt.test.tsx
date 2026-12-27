// @vitest-environment jsdom
// Try it after an edit that rules out a move already made, and the number of players it is played with.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { blank } from './model/objects'
import { TryIt } from './TryIt'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('../useTry', () => ({
  useTry: () => ({ response: null, seat: 0, moves: [], diagnostics: [], restarted: true }),
}))

describe('Try it', () => {
  it('says in a line that it started again', () => {
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<TryIt def={blank('g')} onShow={() => undefined} onPick={() => undefined} />))
    expect(host.textContent).toContain('Try it restarted: the rules changed')
  })

  it('starts with the most players the game allows', () => {
    const def = blank('g')
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<TryIt def={{ ...def, meta: { ...def.meta, minPlayers: 2, maxPlayers: 5 } }} onShow={() => undefined} onPick={() => undefined} />))
    expect(host.querySelector('select')!.value).toBe('5')
  })

  it('keeps the number of players chosen', () => {
    const def = blank('g')
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<TryIt def={{ ...def, meta: { ...def.meta, minPlayers: 2, maxPlayers: 5 } }} onShow={() => undefined} picked={3} onPick={() => undefined} />))
    expect(host.querySelector('select')!.value).toBe('3')
  })
})
