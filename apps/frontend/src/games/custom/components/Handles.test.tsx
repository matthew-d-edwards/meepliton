// @vitest-environment jsdom
// A part being arranged keeps its place in the document, so the pointer and the keyboard stay on it.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { Handles, type Handle } from './Handles'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const at = (id: string, x: number): Handle => ({ id, name: id, rect: { x, y: 1, w: 1, h: 1 } })

describe('arranging handles', () => {
  it('are not moved in the document when the parts change places', () => {
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const draw = (handles: Handle[]) => act(() => root.render(<Handles handles={handles} onPlace={() => {}} onHide={() => {}} />))
    const listed = () => [...host.querySelectorAll('[data-handle]')].map(h => h.getAttribute('data-handle'))
    draw([at('a', 1), at('b', 2)])
    draw([at('b', 1), at('a', 2)])
    expect(listed()).toEqual(['a', 'b'])
    draw([at('c', 1), at('b', 2)])
    expect(listed()).toEqual(['b', 'c'])
    act(() => root.unmount())
    host.remove()
  })
})
