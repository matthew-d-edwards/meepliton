// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ObjectList } from './ObjectList'
import { blank, objects, withStudio, type Def, type ObjRef } from './model/objects'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const start = blank('g')

describe('a button that adds a thing', () => {
  it('makes it at one press, named, and a second press with nothing done goes back to that name', () => {
    let latest: Def = start
    const chosen = vi.fn()
    function Probe() {
      const [def, setDef] = useState<Def>(start)
      const [selected, select] = useState<ObjRef>({ on: 'game' })
      latest = def
      return <ObjectList def={def} selected={selected} onSelect={(ref, naming) => { select(ref); chosen(ref, naming) }} commit={(_, next) => setDef(withStudio(next, {}))} readOnly={false} />
    }
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<Probe />))
    const press = (words: string) => act(() => [...host.querySelectorAll('button')].find(b => b.textContent === words)!.click())
    const pieces = () => objects(latest).filter(o => o.ref.on === 'piece').map(o => o.name)
    press('+ Piece kind')
    expect(pieces()).toEqual(['Piece'])
    expect(chosen).toHaveBeenLastCalledWith(expect.objectContaining({ on: 'piece' }), true)
    press('+ Piece kind')
    expect(pieces()).toEqual(['Piece'])
    expect(chosen).toHaveBeenCalledTimes(2)
    // Something else was made since: the button makes another.
    press('+ Place')
    press('+ Piece kind')
    expect(pieces()).toEqual(['Piece', 'Piece 2'])
    expect(host.querySelector('input')).toBeNull()
  })
})
