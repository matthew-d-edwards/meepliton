// @vitest-environment jsdom
// The one Picker closes on a press outside it and on Escape, and puts nothing over the page.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Picker } from './Picker'
import type { PickNode } from './pickerModel'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const nodes: PickNode<string>[] = [{ id: 'a', label: 'Alpha', value: 'a' }]
const host = document.createElement('div')
document.body.appendChild(host)
const root = createRoot(host)
afterEach(() => { act(() => root.render(null)) })

function open(): { onClose: ReturnType<typeof vi.fn> } {
  const onClose = vi.fn()
  act(() => root.render(<Picker title="Test" nodes={nodes} at={{ x: 10, y: 10 }} onPick={() => undefined} onClose={onClose} />))
  return { onClose }
}

describe('Picker closing', () => {
  it('closes on a press outside, not on a press inside', () => {
    const { onClose } = open()
    act(() => { host.querySelector('.dz-pk')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
    expect(onClose).not.toHaveBeenCalled()
    act(() => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
  it('closes on Escape from inside or outside', () => {
    const { onClose } = open()
    act(() => { host.querySelector('input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(onClose).toHaveBeenCalledTimes(2)
  })
  it('puts no layer over the page: the list is the only thing it adds', () => {
    open()
    expect(host.children.length).toBe(1)
    expect(host.firstElementChild?.classList.contains('dz-pk')).toBe(true)
  })
})
