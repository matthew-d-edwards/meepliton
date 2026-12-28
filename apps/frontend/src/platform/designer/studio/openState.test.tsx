// @vitest-environment jsdom
// A block is open until its own header closes it: no line added, taken off or finished, and no press inside, shuts it.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ObjectPanel, type Drafts } from './ObjectPanel'
import { addAsk, addKind, addMethod, addPlace, blank, startIn } from './model/objects'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('a block of lines', () => {
  it('opens and shuts only by its header: "+ test" on a second chosen piece keeps it open and adds the row', () => {
    let def = addPlace(addKind(blank('g'), { name: 'Frog' }), { name: 'Board', each: false, sees: 'everyone', layout: 'hex' })
    def = startIn(def, { kind: 'frog', place: 'board' })
    def = addMethod(def, { on: { on: 'piece', id: 'frog' }, name: 'Jump', from: 'board' })
    def = addAsk(def, { method: 'jump', sort: 'piece', kind: 'frog', place: 'board' })
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const setOpen = vi.fn()
    let drafts: Drafts = {}
    const draw = () => act(() => root.render(<ObjectPanel def={def} gameId="g" object={{ on: 'piece', id: 'frog' }} shut={[]} setOpen={setOpen} commit={(_, next) => { def = typeof next === 'function' ? next(def) : next }} onRemove={() => undefined}
      drafts={drafts} setDraft={(at, lines) => { drafts = { ...drafts, [at]: lines } }} onUsed={() => undefined} onShow={() => undefined} onNote={() => undefined} />))
    const press = (words: string) => { act(() => [...host.querySelectorAll('button')].find(b => b.textContent === words)!.click()); draw() }
    draw()
    const block = () => host.querySelector('[data-ref="actions.jump"]')!
    expect(block().getAttribute('data-open')).toBe('true')
    // With its one test taken off, the row is "Any Frog … + test".
    act(() => host.querySelector<HTMLButtonElement>('[data-ref="ask.jump.askPiece_frog"] button[aria-label^="Remove test 1"]')!.click()); draw()
    press('+ test')
    expect(setOpen).not.toHaveBeenCalled()
    expect(block().getAttribute('data-open')).toBe('true')
    expect(host.querySelector('[data-ref="ask.jump.askPiece_frog"] [aria-label="What is tested"]')).not.toBeNull()
    press('▾ Jump')
    expect(setOpen).toHaveBeenCalledWith('actions.jump', false)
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
      lines={[{ kind: 'if', cond: { join: 'and', tests: [any('a'), any('b')] }, then: [{ do: 'pass', next: 'usual' }] }]} />))
    const first = host.querySelector('button[aria-label="Remove test 1 of line 1"]')!
    const filter = host.querySelector('.st-filter')!
    expect(first.compareDocumentPosition(filter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(filter.querySelector('button[aria-label$="of line 1"]')).toBeNull()
    expect(filter.querySelector('button[aria-label^="Remove test 1 of the filter"]')).not.toBeNull()
    act(() => root.unmount()); host.remove()
  })
})
