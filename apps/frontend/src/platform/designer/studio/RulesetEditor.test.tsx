// @vitest-environment jsdom
// Choosing from the editor's own dropdowns gives the same lines as the built game (built.test.ts, pinned in __built__).
import { readFileSync } from 'node:fs'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { linesOf } from './ObjectPanel'
import { PieceTable } from './PieceTable'
import { RulesetEditor } from './RulesetEditor'
import type { Line } from './model/lines'
import { rowsOf, type Def, type RulesetRef } from './model/objects'
import { atFor } from './model/reach'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const def = JSON.parse(readFileSync('src/platform/designer/studio/__built__/coin-or-power.json', 'utf8')) as Def
let host: HTMLDivElement
let root: Root
let lines: Line[] = []

beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })

function Editor({ at }: { at: RulesetRef }) {
  const [state, setState] = useState<Line[]>([])
  lines = state
  return <RulesetEditor def={def} at={atFor(def, at)} lines={state} onChange={setState} label={at} />
}

function type(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  act(() => { el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
}

/** The control with that label in line `n` (from 1), or in the add row with n = 0. */
function control<E extends Element = HTMLSelectElement>(n: number, label: string, nth = 0, within: Element = host): E {
  const list = within.querySelector(':scope > .st-ruleset') ?? within.querySelector(':scope .st-ruleset')!
  const scope = n === 0 ? list.querySelector(':scope > .st-add-line')! : list.querySelectorAll(':scope > .st-lines > li')[n - 1]!
  const found = scope.querySelectorAll(`[aria-label="${label}"]`)[nth]
  if (!found) throw new Error(`No “${label}” in line ${n}: ${scope.innerHTML}`)
  return found as E
}

function choose(n: number, label: string, words: string, nth = 0, within?: Element) {
  const select = control<HTMLSelectElement>(n, label, nth, within)
  const option = [...select.options].find(o => o.text === words)
  if (!option) throw new Error(`No “${words}” among: ${[...select.options].map(o => o.text).join(' | ')}`)
  type(select, option.value)
}

const open = (at: RulesetRef) => act(() => root.render(<Editor key={at} at={at} />))

describe('the ruleset editor', () => {
  it('builds Spend', () => {
    open('actions.spend')
    choose(0, '+ Do', 'my Coins this turn')
    choose(1, 'How it changes', 'Add')
    choose(1, 'Value', "this Item's Coins")
    choose(0, '+ Do', 'this Item')
    choose(2, 'Where it goes', 'Discard')
    expect(lines).toEqual(linesOf(def, 'actions.spend'))
  })

  it('builds Play, with the Refuse line', () => {
    open('actions.play')
    choose(0, '+ If', 'my Coins this turn')
    choose(1, 'Compare', '<')
    choose(1, 'Value', "this Item's Cost")
    choose(1, 'Exit', 'Refuse')
    type(control<HTMLInputElement>(1, 'Reason the player sees'), 'Needs more coins')
    choose(0, '+ Do', 'my Coins this turn')
    choose(2, 'How it changes', 'Subtract')
    choose(2, 'Value', "this Item's Cost")
    choose(0, '+ Do', 'this Item')
    choose(3, 'Where it goes', 'Discard')
    choose(0, '+ If', "this Item's Power")
    choose(4, 'then…', 'my Points')
    choose(4, 'How it changes', 'Add')
    type(control<HTMLInputElement>(4, 'Number'), '2')
    choose(0, '+ If', "this Item's Power")
    choose(5, 'Value', 'Draw a card')
    choose(5, 'then…', 'the top of Draw pile')
    choose(5, 'Where it goes', 'my Hand')
    expect(lines).toEqual(linesOf(def, 'actions.play'))
  })

  it('builds End turn', () => {
    open('actions.endTurn')
    choose(0, '+ Do', 'my Coins this turn')
    choose(0, '+ If', "Draw pile's count")
    choose(2, 'Compare', '>')
    choose(2, 'then…', 'the top of Draw pile')
    choose(2, 'Where it goes', 'my Hand')
    choose(0, '+ Do', 'After a turn')
    expect(lines).toEqual(linesOf(def, 'actions.endTurn'))
  })

  it('builds Game starts, with For each', () => {
    open('setup')
    choose(0, '+ Do', 'Draw pile')
    choose(0, '+ For each', 'player')
    const each = host.querySelector(':scope > .st-ruleset > .st-lines > li:nth-child(2) .st-line-body')!
    choose(0, '+ Do', 'the top of Draw pile', 0, each)
    choose(1, 'Where it goes', 'their Hand', 0, each)
    type(control<HTMLInputElement>(1, 'How many', 0, each), '3')
    expect(lines).toEqual(linesOf(def, 'setup'))
  })

  it('builds After a turn', () => {
    open('procedures.afterATurn')
    choose(0, '+ If', 'any player…')
    choose(1, 'What is tested', 'their Points', 1)
    choose(1, 'Compare', '≥')
    type(control<HTMLInputElement>(1, 'Number'), '20')
    choose(1, 'then…', 'that player')
    choose(1, 'Exit', 'Stop')
    choose(0, '+ If', "Draw pile's count")
    choose(2, 'then…', 'the player with the most Points')
    choose(2, 'Exit', 'Stop')
    choose(0, '+ Do', "the game's current player")
    expect(lines).toEqual(linesOf(def, 'procedures.afterATurn'))
  })
})

describe('the piece table', () => {
  it('edits typed cells', () => {
    let next = def
    const render = () => act(() => root.render(<PieceTable def={next} kind="item" commit={(_, d) => { next = d }} onRemove={() => undefined} />))
    render()
    const at = <E extends Element>(label: string) => host.querySelector<E>(`[aria-label="${label}"]`)!
    type(at<HTMLInputElement>('Cost, row 1'), '7'); render()
    type(at<HTMLSelectElement>('Power, row 1'), 'Draw a card'); render()
    type(at<HTMLInputElement>('Name, row 1'), 'Anvil'); render()
    expect(rowsOf(next, 'item')[0]).toEqual({ name: 'Anvil', cost: 7, coins: 1, power: 'Draw a card' })
    expect([...at<HTMLSelectElement>('Power, row 1').options].map(o => o.text)).toEqual(['Gain 2 points', 'Draw a card', 'None'])
  })
})
