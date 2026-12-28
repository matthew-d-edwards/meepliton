// @vitest-environment jsdom
// A typed number is taken whole: nothing is applied while it is being typed.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { NumberInput } from './Pick'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

it('takes a number on Enter or on leaving the field, not on each key', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const taken: number[] = []
  act(() => createRoot(host).render(<NumberInput label="Rows" min={1} value={5} onCommit={n => taken.push(n)} />))
  const input = host.querySelector('input')!
  const type = (value: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    act(() => { input.dispatchEvent(new Event('input', { bubbles: true })) })
  }
  const enter = () => act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
  const leave = () => act(() => { input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
  type('1'); type('10')
  expect(taken).toEqual([])
  enter()
  expect(taken).toEqual([10])
  type('2'); type('20'); leave()
  type(''); leave()
  expect(taken).toEqual([10, 20])
  // Or a moment after the typing stops, so Try it is never a number behind.
  vi.useFakeTimers()
  type('4'); type('42')
  act(() => { vi.advanceTimersByTime(500) })
  expect(taken).toEqual([10, 20, 42])
  vi.useRealTimers()
})

it('selects what is there on focus, so that typing replaces it', () => {
  const host = document.body.appendChild(document.createElement('div'))
  act(() => createRoot(host).render(<NumberInput label="Amount" value={1} onCommit={() => {}} />))
  const input = host.querySelector('input')!
  const select = vi.spyOn(input, 'select')
  act(() => { input.focus() })
  expect(select).toHaveBeenCalled()
})
