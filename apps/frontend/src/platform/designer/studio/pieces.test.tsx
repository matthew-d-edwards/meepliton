// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Properties } from './Properties'
import { addKind, addPlace, addProperty, blank, rowsOf, setRows, startIn, updateProperty, type Def } from './model/objects'

;(globalThis as Record<string, unknown>)['IS_REACT_ACT_ENVIRONMENT'] = true
let host: HTMLDivElement, made: Def
function cards(): Def {
  let d = addKind(addPlace(blank('g'), { name: 'Deck', each: false, sees: 'nobody' }), { name: 'Card' })
  const card = d.components[0]!.id
  d = startIn(d, { kind: card, place: d.zones[0]!.id })
  d = addProperty(d, { kind: card, name: 'Colour', type: 'list', values: ['red', 'blue', 'green'] })
  d = updateProperty(addProperty(d, { kind: card, name: 'Number', type: 'number' }), { kind: card, id: 'number', min: 1, max: 4 })
  return setRows(d, { kind: card, rows: [{}] })
}
function Page({ start }: { start?: Def }) {
  const [def, setDef] = useState(start ?? cards)
  made = def
  const nothing = () => {}
  return <Properties def={def} object={{ on: 'piece', id: def.components[0]!.id }} commit={(_, next) => setDef(typeof next === 'function' ? next(def) : next)} onRemove={nothing} onUsed={nothing} onWhen={nothing} onOpen={nothing} shut={[]} working={() => null} gameId="g" onNote={nothing} />
}
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); act(() => createRoot(host).render(<Page />)) })
afterEach(() => host.remove())

describe('many similar pieces', () => {
  it('starts a new row blank and says so once', () => {
    expect(rowsOf(made, made.components[0]!.id)[0]).not.toHaveProperty('colour')
    expect(rowsOf(made, made.components[0]!.id)[0]).not.toHaveProperty('number')
    expect([...host.querySelectorAll('.st-mark')].map(m => m.textContent)).toEqual(['1 Card has no Colour, 1 Card has no Number · fill 1 to 4 for each Colour'])
  })

  it('gives each kind already there its number, without a second row', () => {
    const card = made.components[0]!.id
    act(() => [...host.querySelectorAll('button')].find(b => b.textContent!.endsWith('· fill 1 to 4 for each Colour') || b.textContent === '+ 12 pieces')!.click())
    // Twelve whole rows cover the columns, so their boxes are put away.
    expect(host.querySelectorAll('table[aria-label="Pieces"] tbody tr')).toHaveLength(0)
    expect([...host.querySelectorAll('button')].some(b => b.textContent === '▸ 12 pieces')).toBe(true)
    expect(rowsOf(made, card)).toHaveLength(12)
  })

  it('makes one of each combination in place of the blank rows', () => {
    const button = [...host.querySelectorAll('button')].find(b => b.textContent!.endsWith('· fill 1 to 4 for each Colour') || b.textContent === '+ 12 pieces')!
    act(() => button.click())
    const rows = rowsOf(made, made.components[0]!.id)
    expect(rows).toHaveLength(12)
    expect(new Set(rows.map(r => `${r['colour']} ${r['number']}`)).size).toBe(12)
    expect(host.querySelector('.st-mark')).toBeNull()
    expect([...host.querySelectorAll('button')].find(b => b.textContent === '+ 0 pieces')!.disabled).toBe(true)
  })
})

describe('a number added after the pieces', () => {
  it('is filled in by the button, which says it fills and leaves no blank', () => {
    const card = made.components[0]!.id
    act(() => [...host.querySelectorAll('button')].find(b => b.textContent!.endsWith('· fill 1 to 4 for each Colour') || b.textContent === '+ 12 pieces')!.click())
    const without = rowsOf(made, card).map(({ number: _, ...rest }) => rest)
    act(() => createRoot(host).render(<Page start={setRows(made, { kind: card, rows: [...without, { colour: 'red' }] })} />))
    expect([...host.querySelectorAll('.st-mark')].map(m => m.textContent)).toEqual([expect.stringContaining('13 Cards have no Number · fill')])
    act(() => [...host.querySelectorAll('button')].find(b => b.textContent!.startsWith('13 Cards have no Number · fill'))!.click())
    expect(host.querySelector('.st-mark')).toBeNull()
    expect(rowsOf(made, card)).toHaveLength(13)
  })
})
