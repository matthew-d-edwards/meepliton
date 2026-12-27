// @vitest-environment jsdom
// Saying where pieces start: nothing is in hand until chosen, a player's set can start on its own side, and a shared set
// takes one space each, shuffled if asked.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { StartSquares } from './Board'
import { addKind, addPlace, blank, setCount, startIn, linesOf, type Def } from './model/objects'
import { startsOf as startOf } from './model/boards'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let host: HTMLDivElement
let def: Def
afterEach(() => { act(() => root!.unmount()); host.remove() })

function draw(start: Def, kind: string) {
  def = start
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  const render = () => act(() => root!.render(<StartSquares def={def} kind={kind} commit={(_, next) => { def = next; render() }} />))
  render()
}
const button = (words: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === words || b.getAttribute('aria-label')?.startsWith(words))!
const box = (words: string) => [...host.querySelectorAll('label')].find(l => l.textContent === words)!.querySelector('input')!
const press = (words: string) => act(() => button(words).click())
const places = () => def.components[0]!.items!.map(i => startOf(i as never))

const frogs = () => {
  const board = addPlace(blank('g'), { name: 'Board', each: false, sees: 'everyone', layout: 'hex', rows: 5, cols: 5 })
  return startIn(setCount(addKind(board, { name: 'Frog' }), 'frog', 4), { kind: 'frog', place: 'board' })
}

describe('where pieces start', () => {
  it('moves nothing by a press until a piece is chosen', () => {
    draw(frogs(), 'frog')
    const before = JSON.stringify(def)
    press('row 3, column 3')
    expect(JSON.stringify(def)).toBe(before)
  })

  it('puts a set for each player on its own side the moment there is one for each', () => {
    draw(frogs(), 'frog')
    act(() => box('one set for each player').click())
    expect(places().map(k => k.slice(0, 2))).toEqual([['board@4,0', 'board@0,0'], ['board@4,1', 'board@0,1'], ['board@4,2', 'board@0,2'], ['board@4,3', 'board@0,3']])
    expect(box('their nearest row').checked).toBe(true)
  })

  it('gives each shared piece a space, and shuffles them at the start if asked', () => {
    draw(frogs(), 'frog')
    press('One on each space, in order')
    expect(new Set(def.components[0]!.items!.map(i => (i as { at?: string }).at)).size).toBe(4)
    act(() => box('shuffled when the game starts').click())
    expect(linesOf(def, 'setup')).toEqual([{ kind: 'do', do: { do: 'shuffle', place: { op: 'ref', name: 'board' } } }])
    act(() => box('shuffled when the game starts').click())
    expect(linesOf(def, 'setup')).toEqual([])
  })
})
