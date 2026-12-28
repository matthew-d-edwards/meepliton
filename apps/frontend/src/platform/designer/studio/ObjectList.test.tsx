// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { ObjectList } from './ObjectList'
import { blank, objects, type ObjRef } from './model/objects'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const start = blank('g')

describe('a button that adds a thing', () => {
  it('pressed again before the new one is touched, makes no second one', () => {
    let latest = start
    function Probe() {
      const [def, setDef] = useState(start)
      const [selected, select] = useState<ObjRef>({ on: 'game' })
      latest = def
      return <ObjectList def={def} selected={selected} onSelect={select} commit={(_, next) => setDef(next)} readOnly={false} />
    }
    const host = document.body.appendChild(document.createElement('div'))
    act(() => createRoot(host).render(<Probe />))
    for (const words of ['+ Piece kind', '+ Place']) {
      const press = () => act(() => [...host.querySelectorAll('button')].find(b => b.textContent === words)!.click())
      press()
      press()
    }
    expect(objects(latest).filter(o => o.ref.on === 'piece' || o.ref.on === 'place').map(o => o.name)).toEqual(['Piece', 'Place'])
  })
})
