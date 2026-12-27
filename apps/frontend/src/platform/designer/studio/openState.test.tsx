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

describe('a test with a filter', () => {
  it('keeps its own × on its row, ahead of the filter', async () => {
    const { RulesetEditor } = await import('./RulesetEditor')
    const { atFor } = await import('./model/reach')
    const { call, lambda, lit } = await import('./model/ast')
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const def = addMethod(blank('g'), { on: { on: 'game' }, name: 'Go' })
    const any = (name: string) => ({ t: 'any' as const, not: false, set: call('pieces', lit(name)), where: { join: 'and' as const, tests: name === 'a' ? [{ t: 'cmp' as const, left: call('count', call('filter', call('pieces', lit('a')), lambda('x', lit(true)))), op: '==' as const, right: lit(1) }] : [] } })
    act(() => root.render(<RulesetEditor def={def} at={atFor(def, 'actions.go')} label="Go" onChange={() => undefined}
      lines={[{ kind: 'if', cond: { join: 'and', tests: [any('a'), any('b')] }, then: [{ do: 'pass' }] }]} />))
    const first = host.querySelector('button[aria-label="Remove test 1 of line 1"]')!
    const filter = host.querySelector('.st-filter')!
    expect(first.compareDocumentPosition(filter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(filter.querySelector('button[data-del="test"]')).toBeNull()
    act(() => root.unmount()); host.remove()
  })
})
