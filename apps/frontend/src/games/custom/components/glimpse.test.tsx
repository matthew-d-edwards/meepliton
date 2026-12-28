// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CustomView } from '../../../engine/types'
import { useGlimpse, withGlimpses } from '../useGlimpse'

const card = { id: 'glimpsed-0', label: 'Star', color: 'red', image: null, outline: 'rect' as const, aspect: 70, rotation: 0, props: {} }
const view = (seq?: number) => ({
  zones: [{ key: 'row', cards: [] }], boards: [],
  ...(seq === undefined ? {} : { glimpsed: { seq, pieces: [{ at: 'row', down: true, card }] } }),
}) as unknown as CustomView

function Probe({ of }: { of: CustomView }) {
  const g = useGlimpse(of)
  return <button onClick={g.skip}>{g.shown.zones[0].cards?.map(c => c.label).join() || 'down'}</button>
}

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const host = document.body.appendChild(document.createElement('div'))
const root = createRoot(host)
const draw = (of: CustomView) => act(() => root.render(<Probe of={of} />))
const button = () => host.querySelector('button')!

describe('a face the move showed and hid', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); act(() => root.render(null)) })

  it('is put back where it was', () => {
    expect(withGlimpses(view(1)).zones[0].cards).toEqual([card])
  })

  it('is held for a moment, once for each move that shows something', () => {
    draw(view())
    draw(view(1))
    expect(button().textContent).toBe('Star')
    act(() => { vi.advanceTimersByTime(1500) })
    expect(button().textContent).toBe('down')
    draw(view(2))
    expect(button().textContent).toBe('Star')
    act(() => button().click())
    expect(button().textContent).toBe('down')
  })

  it('is not held with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    draw(view(1))
    expect(button().textContent).toBe('down')
    vi.unstubAllGlobals()
  })
})
