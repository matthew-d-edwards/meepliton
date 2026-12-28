// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { ObjectList } from './ObjectList'
import { blank, objects, type ObjRef } from './model/objects'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const start = blank('g')

describe('a button that adds a thing', () => {
  it('makes nothing until the thing is named, so a second press cannot leave a stray', () => {
    let latest = start
    function Probe() {
      const [def, setDef] = useState(start)
      const [selected, select] = useState<ObjRef>({ on: 'game' })
      latest = def
      return <ObjectList def={def} selected={selected} onSelect={select} commit={(_, next) => setDef(next)} readOnly={false} />
    }
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<Probe />))
    const press = (words: string) => [...host.querySelectorAll('button')].find(b => b.textContent === words)
    act(() => press('+ Piece kind')!.click())
    expect(press('+ Piece kind')).toBeUndefined()
    expect(latest).toBe(start)
    const field = host.querySelector<HTMLInputElement>('input[aria-label="New piece kind name"]')!
    act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'Card'); field.dispatchEvent(new Event('input', { bubbles: true })) })
    act(() => press('Add piece kind')!.click())
    expect(objects(latest).filter(o => o.ref.on === 'piece').map(o => o.name)).toEqual(['Card'])
  })
})
