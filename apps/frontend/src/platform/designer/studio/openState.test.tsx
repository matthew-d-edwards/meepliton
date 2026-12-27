// @vitest-environment jsdom
// A method shown open only because a line was unfinished must not shut when that line is finished.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ObjectPanel } from './ObjectPanel'
import { addMethod, blank } from './model/objects'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('a ruleset being written', () => {
  it('is made the open one by a change to its lines', () => {
    const def = addMethod(blank('g'), { on: { on: 'game' }, name: 'Go' })
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const setOpen = vi.fn()
    act(() => root.render(<ObjectPanel def={def} gameId="g" object={{ on: 'game' }} open={null} setOpen={setOpen} commit={() => undefined} onRemove={() => undefined}
      drafts={{ 'actions.go': [{ kind: 'do', do: { do: 'move', what: { op: 'ref', name: '?' }, to: { op: 'ref', name: '?' } } }] } as never}
      setDraft={() => undefined} onUsed={() => undefined} onShow={() => undefined} onNote={() => undefined} />))
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Delete line 1"]')!.click())
    expect(setOpen).toHaveBeenCalledWith('actions.go')
    act(() => root.unmount()); host.remove()
  })
})
