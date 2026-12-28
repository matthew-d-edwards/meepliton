// @vitest-environment jsdom
// Choosing from the editor's own dropdowns gives the same lines as the built game (built.test.ts, pinned in __built__).
import { readFileSync } from 'node:fs'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addKind, blank, linesOf, rowsOf, startIn, type Def, type RulesetRef } from './model/objects'
import { Properties } from './Properties'
import { RulesetEditor } from './RulesetEditor'
import { HOLE, readScript, written, writeRuleset, type Line } from './model/lines'
import { lineWords } from './model/reach'

import { atFor } from './model/reach'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const def = JSON.parse(readFileSync('src/platform/designer/studio/__built__/coin-or-power.json', 'utf8')) as Def
let host: HTMLDivElement
let root: Root
let lines: Line[] = []

beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })

let made: Def = def

let start: Line[] = []
let startDef: Def = def
afterEach(() => { start = []; startDef = def })

function Editor({ at }: { at: RulesetRef }) {
  const [state, setState] = useState<{ def: Def; lines: Line[] }>({ def: startDef, lines: start })
  lines = state.lines
  made = state.def
  return <RulesetEditor def={state.def} at={atFor(state.def, at)} lines={state.lines} onChange={(next, d) => setState(was => ({ def: d ?? was.def, lines: next }))} label={at} />
}

function type(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  act(() => { el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
  // A number is taken on leaving its field.
  if (el instanceof HTMLInputElement && el.type === 'number') act(() => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
}

const click = (el: HTMLElement) => act(() => { el.click() })

/** The control with that label in line `n` (from 1), or in the add row with n = 0. */
function control<E extends Element = HTMLSelectElement>(n: number, label: string, nth = 0, within: Element = host): E {
  const list = within.querySelector(':scope > .st-ruleset') ?? within.querySelector(':scope .st-ruleset')!
  const scope = n === 0 ? list.querySelector(':scope > .st-add-line')! : list.querySelectorAll(':scope > .st-lines > li')[n - 1]!
  const found = scope.querySelectorAll(`[aria-label${label === '+ line' ? '^' : ''}="${label}"]`)[nth]
  if (!found) throw new Error(`No “${label}” in line ${n}: ${scope.innerHTML}`)
  return found as E
}

const texts = (select: HTMLSelectElement) => [...select.options].map(o => o.text)

function choose(n: number, label: string, words: string, nth = 0, within?: Element) {
  const select = control<HTMLSelectElement>(n, label, nth, within)
  const option = [...select.options].find(o => o.text === words && !o.disabled)
  if (!option) throw new Error(`No “${words}” among: ${texts(select).join(' | ')}`)
  type(select, option.value)
}

const add = (verb: string, within?: Element) => choose(0, '+ line', verb, 0, within)
/** Types a number into the `nth` value slot of a line: "typed number" first, then the field beside it. */
function number(n: number, value: string, nth = 0, within?: Element) {
  const line = (within ?? host).querySelector(':scope .st-ruleset')!.querySelectorAll(':scope > .st-lines > li')[n - 1]!
  const select = line.querySelectorAll<HTMLSelectElement>('[aria-label="Value"], [aria-label="Compared with"]')[nth]!
  type(select, [...select.options].find(o => o.text === 'typed number')!.value)
  const fields = (within ?? host).querySelector(':scope .st-ruleset')!.querySelectorAll(':scope > .st-lines > li')[n - 1]!.querySelectorAll<HTMLInputElement>('input[aria-label]')
  type(fields[fields.length - 1]!, value)
}
const open = (at: RulesetRef) => act(() => root.render(<Editor key={at} at={at} />))

describe('the ruleset editor', () => {
  it('offers + and and + or on a requirement from the start, before its first test is filled in', () => {
    open('actions.spend')
    add('Refuse when… (checked first)')
    expect(host.querySelector('[aria-label="+ and: add a test to line 1"]')).not.toBeNull()
    click(host.querySelector<HTMLElement>('[aria-label="+ and: add a test to line 1"]')!)
    expect(lines[0]).toMatchObject({ kind: 'refuse', cond: { join: 'and', tests: [{}, {}] } })
  })

  it("asks whose partner, and takes any player for it", () => {
    startDef = { ...def, meta: { ...def.meta, teams: 'seatParity', minPlayers: 4, maxPlayers: 4 } }
    open('actions.spend')
    add('Add')
    choose(1, 'What changes', 'a player’s Points (team total)…')
    choose(1, 'Which player', 'a player’s partner…')
    // Whose partner is still to choose: it has its own dropdown, and is not said as a finished name.
    expect(texts(control(1, 'What changes'))[control<HTMLSelectElement>(1, 'What changes').selectedIndex]).not.toContain('…')
    choose(1, 'Which player', 'the current player')
    number(1, '1')
    expect(written(lines)).toHaveLength(1)
    expect(lineWords(made, lines[0]!, atFor(made, 'actions.spend'))).toBe("Add 1 to the current player's partner's Points")
  })

  it('leaves the first test alone when the next one is chosen, told apart by where it stands', () => {
    open('actions.spend')
    add('Refuse when… (checked first)')
    choose(1, 'What is tested', 'my Coins this turn')
    click(host.querySelector<HTMLElement>('[aria-label="+ and: add a test to line 1"]')!)
    choose(1, 'What is tested', "this Item's Cost", 1)
    const tests = (lines[0] as unknown as { cond: { tests: { left: unknown }[] } }).cond.tests
    expect(JSON.stringify(tests[0]!.left)).toContain('me')
    expect(JSON.stringify(tests[1]!.left)).toContain('this')
  })

  it('starts a line with a verb, its slots empty and marked', () => {
    open('actions.spend')
    expect(texts(control(0, '+ line'))).toEqual(['+ line in actions.spend', 'If…', 'Refuse when… (checked first)', 'Set', 'Add', 'Subtract', 'Move', 'Remove', 'Turn face up or down', 'Shuffle', 'Run', 'Raise', 'End the turn', 'A player loses', 'End the game', 'For each'])
    add('Add')
    expect(host.querySelector('li')!.textContent).toContain('Needs')
    expect(written(lines)).toEqual([])
    expect(texts(control(1, 'What changes'))).toEqual(['what to change…', 'my Points', 'my Coins this turn', 'a player’s Points…', 'a player’s Coins this turn…', 'New player property…', 'New game property…'])
    choose(1, 'What changes', 'my Points')
    expect(written(lines)).toEqual([])
    number(1, '2')
    expect(written(lines)).toHaveLength(1)
    expect(host.querySelector('li')!.textContent).not.toContain('Needs')
  })

  it('builds Spend', () => {
    open('actions.spend')
    add('Add')
    choose(1, 'What changes', 'my Coins this turn')
    choose(1, 'Value', "this Item's Coins")
    add('Move')
    choose(2, 'What moves', 'this Item')
    choose(2, 'Where it goes', 'Discard')
    expect(lines).toEqual(linesOf(def, 'actions.spend'))
  })

  it('builds Play, with the Refuse line', () => {
    open('actions.play')
    add('Refuse when… (checked first)')
    choose(1, 'What is tested', 'my Coins this turn')
    choose(1, 'Compare', '<')
    choose(1, 'Compared with', "this Item's Cost")
    type(control<HTMLInputElement>(1, 'Reason the player sees'), 'Needs more coins')
    add('Subtract')
    choose(2, 'What changes', 'my Coins this turn')
    choose(2, 'Value', "this Item's Cost")
    add('Move')
    choose(3, 'What moves', 'this Item')
    choose(3, 'Where it goes', 'Discard')
    add('If…')
    choose(4, 'What is tested', "this Item's Power")
    choose(4, 'Compared with', 'Gain 2 points')
    choose(4, 'then… what happens to line 4', 'Add')
    choose(4, 'What changes', 'my Points')
    number(4, '2', 1)
    add('If…')
    choose(5, 'What is tested', "this Item's Power")
    choose(5, 'Compared with', 'Draw a card')
    choose(5, 'then… what happens to line 5', 'Move')
    choose(5, 'What moves', 'the top Item of Draw pile')
    choose(5, 'Where it goes', 'my Hand')
    expect(lines).toEqual(linesOf(def, 'actions.play'))
  })

  it('builds End turn', () => {
    open('actions.endTurn')
    add('Set')
    choose(1, 'What changes', 'my Coins this turn')
    number(1, '0')
    add('If…')
    choose(2, 'What is tested', 'Items in Draw pile')
    choose(2, 'There is, or the number of', 'the number of')
    choose(2, 'Compare', '>')
    number(2, '0')
    choose(2, 'then… what happens to line 2', 'Move')
    choose(2, 'What moves', 'the top Item of Draw pile')
    choose(2, 'Where it goes', 'my Hand')
    add('Run')
    choose(3, 'Ruleset', 'After a turn')
    expect(lines).toEqual(linesOf(def, 'actions.endTurn'))
  })

  it('builds Game starts, with For each', () => {
    open('setup')
    add('Shuffle')
    choose(1, 'Place', 'Draw pile')
    add('For each')
    choose(2, 'Each', 'each player')
    const each = host.querySelector(':scope > .st-ruleset > .st-lines > li:nth-child(2) .st-line-body')!
    add('Move', each)
    choose(1, 'What moves', 'the top Item of Draw pile', 0, each)
    expect(texts(control(1, 'Where it goes', 0, each))).not.toContain("the current player's Hand")
    choose(1, 'Where it goes', 'their Hand', 0, each)
    type(control<HTMLInputElement>(1, 'How many number', 0, each), '3')
    expect(lines).toEqual(linesOf(def, 'setup'))
  })

  it('copies a line under itself', () => {
    open('setup')
    add('Shuffle')
    choose(1, 'Place', 'Draw pile')
    click(host.querySelector<HTMLButtonElement>('[aria-label="Copy line 1"]')!)
    expect(lines).toEqual([lines[0], lines[0]])
  })

  it('builds After a turn', () => {
    open('procedures.afterATurn')
    add('If…')
    choose(1, 'What is tested', 'players')
    choose(1, 'There is, or the number of', 'there is a')
    click(control<HTMLButtonElement>(1, 'add a filter to players'))
    choose(1, 'their …', 'their Points')
    choose(1, 'Compare', '≥')
    number(1, '20')
    choose(1, 'then… what happens to line 1', 'End the game')
    choose(1, 'Who wins', 'that player')
    add('If…')
    choose(2, 'What is tested', 'Items in Draw pile')
    choose(2, 'There is, or the number of', 'the number of')
    number(2, '0')
    choose(2, 'then… what happens to line 2', 'End the game')
    choose(2, 'Who wins', 'whoever has the most Points (ties share)')
    add('End the turn')
    choose(3, 'Who is next', 'the next player')
    expect(lines).toEqual(linesOf(def, 'procedures.afterATurn'))
  })

  it('calls the looped player "each player", and writes them as the winner', () => {
    open('setup')
    add('For each')
    choose(1, 'Each', 'each player')
    const each = host.querySelector(':scope > .st-ruleset > .st-lines > li .st-line-body')!
    add('If…', each)
    choose(1, 'What is tested', 'their Points', 0, each)
    choose(1, 'Compare', '≥', 0, each)
    number(1, '4', 0, each)
    choose(1, 'then… what happens to line 1', 'End the game', 0, each)
    choose(1, 'Who wins', 'that player', 0, each)
    const stmts = writeRuleset(written(lines))
    expect(stmts).toMatchObject([{ op: 'foreach', var: 'each', do: [{ op: 'if', then: [{ op: 'do', fn: 'endGame', args: [{ op: 'list', items: [{ op: 'ref', name: 'each' }] }] }] }] }])
    expect(readScript(stmts)).toEqual(written(lines))
    expect(lineWords(def, lines[0]!, atFor(def, 'setup'))).toBe('For each player (they) → If their Points ≥ 4 → End the game, that player wins')
  })

  it('keeps the other slots when one changes and they still fit', () => {
    open('actions.play')
    add('If…')
    choose(1, 'What is tested', 'my Points')
    choose(1, 'Compare', '≥')
    number(1, '4')
    const test = () => (lines[0] as { cond: { tests: unknown[] } }).cond.tests[0]
    choose(1, 'What is tested', 'my Coins this turn')
    expect(test()).toMatchObject({ op: '>=', right: 4 })
    choose(1, 'What is tested', "this Item's Power")
    expect(test()).toMatchObject({ op: '==', right: HOLE })
  })

  it('shows empty slots as empty after a reload, when they are new objects', () => {
    const empty = { op: 'ref', name: '?' }
    start = JSON.parse(JSON.stringify([
      { kind: 'do', do: { do: 'each', var: 'each', each: HOLE, lines: [] } },
      { kind: 'do', do: { do: 'set', target: empty, how: 'to', value: empty } },
      { kind: 'if', cond: { join: 'and', tests: [{ t: 'cmp', left: empty, op: '==', right: empty }] }, then: [] },
    ])) as Line[]
    open('actions.spend')
    expect(host.querySelectorAll('.st-ruleset')).toHaveLength(1)
    expect(host.querySelector('[aria-label="Compared with"]')).toBeNull()
    expect(host.querySelector('[aria-label="Value"]')).toBeNull()
  })

  it('chooses a property named Value when it is made from a dropdown', () => {
    open('actions.spend')
    add('Set')
    choose(1, 'What changes', 'New player property…')
    type(control<HTMLInputElement>(1, 'New player property name'), 'Value')
    click(control<HTMLElement>(1, 'New player property').querySelector<HTMLButtonElement>('button')!)
    expect(lineWords(made, lines[0]!, atFor(made, 'actions.spend'))).toContain('my Value')
  })

  it('makes what a dropdown needs, and chooses it', () => {
    open('actions.spend')
    add('Move')
    choose(1, 'What moves', 'this Item')
    // Places are made in the Places list only.
    expect(texts(control(1, 'Where it goes'))).not.toContain('New place…')
    choose(1, 'Where it goes', 'Draw pile')
    add('Run')
    choose(2, 'Ruleset', 'New ruleset…')
    type(control<HTMLInputElement>(2, 'New ruleset name'), 'Tidy')
    click(control<HTMLElement>(2, 'New ruleset').querySelector<HTMLButtonElement>('button')!)
    expect(lines.map(l => lineWords(made, l, atFor(made, 'actions.spend')))).toEqual(['Move this Item to Draw pile', 'Run “Tidy”'])
  })
})

describe('the piece table', () => {
  it('edits typed cells', () => {
    let next = def
    const render = () => act(() => root.render(<Properties def={next} object={{ on: 'piece', id: 'item' }} commit={(_, d) => { next = typeof d === 'function' ? d(next) : d }} onRemove={() => undefined} onUsed={() => undefined} onWhen={() => undefined} onOpen={() => undefined} shut={[]} working={() => null} gameId="g" onNote={() => undefined} />))
    render()
    const at = <E extends Element>(label: string) => host.querySelector<E>(`[aria-label="${label}"]`)!
    type(at<HTMLInputElement>('Cost, row 1'), '7'); render()
    type(at<HTMLSelectElement>('Power, row 1'), 'Draw a card'); render()
    type(at<HTMLInputElement>('Name, row 1'), 'Anvil'); render()
    expect(rowsOf(next, 'item')[0]).toMatchObject({ name: 'Anvil', cost: 7, coins: 1, power: 'Draw a card' })
    expect([...at<HTMLSelectElement>('Power, row 1').options].map(o => o.text)).toEqual(['Gain 2 points', 'Draw a card', 'None'])
  })

  it('asks how many of identical pieces, not for a row each', () => {
    let next: Def = startIn(addKind(blank('g'), { name: 'Stone' }), { kind: 'stone', place: 'bag' })
    const render = () => act(() => root.render(<Properties def={next} object={{ on: 'piece', id: 'stone' }} commit={(_, d) => { next = typeof d === 'function' ? d(next) : d; render() }} onRemove={() => undefined} onUsed={() => undefined} onWhen={() => undefined} onOpen={() => undefined} shut={[]} working={() => null} gameId="g" onNote={() => undefined} />))
    render()
    type(host.querySelector<HTMLInputElement>('[aria-label="How many"]')!, '6')
    expect(rowsOf(next, 'stone')).toHaveLength(6)
    expect(host.textContent).not.toContain('+ Row')
  })
})
