// The Picker's list: grouping, the row limit, Find, and what a picker draws (roles, no cut-off).
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../engine/types'
import { loadExamples } from '../../../../scripts/exampleGames'
import { Picker } from './Picker'
import { LEVEL_MAX, PickNode, findRows, flatRows, fromEntries, fromSlotItems, fromStarters, levelRows, reach, typedNumber } from './pickerModel'
import { whenMenu, conditionStarters, stepStarters } from './sentence/objectMenu'
import { envForAction } from './sentence/env'
import { slotItems } from './sentence/slotTypes'

const obj = (id: string, kind: string, verbs: string[], extra: Partial<PickNode<string>> = {}): PickNode<string> => ({ id, label: id, kind, value: id, children: verbs.map(v => ({ id: `${id}.${v}`, label: v, value: `${id}.${v}` })), ...extra })

describe('a level of ten or fewer', () => {
  it('shows flat, with no kind rows and no counts', () => {
    const nodes = [obj('Pile', 'Places', ['Shuffle', 'Deal']), obj('Hand', 'Places', ['Play']), { id: 'pass', label: 'Pass the turn', value: 'pass' }]
    const rows = levelRows(nodes, true)
    expect(rows.map(r => r.label)).toEqual(['Pile \u00B7 Shuffle', 'Pile \u00B7 Deal', 'Hand \u00B7 Play', 'Pass the turn'])
    expect(rows.every(r => r.count === undefined && r.band === undefined)).toBe(true)
  })
})

describe('a move listed at the top', () => {
  it('is not listed again under its thing', () => {
    const draw = { id: 'draw', label: 'Draw from Pile', value: 'draw', same: 'draw' }
    const nodes: PickNode<string>[] = [draw, { id: 'Pile', label: 'Pile', kind: 'Places', value: 'Pile', children: [{ ...draw, id: 'Pile.draw' }, { id: 'Pile.shuffle', label: 'Shuffle', value: 's' }] }]
    expect(levelRows(nodes, true).map(r => r.label)).toEqual(['Draw from Pile', 'Pile \u00B7 Shuffle'])
  })
})

describe('a long level', () => {
  const places = Array.from({ length: 12 }, (_, i) => obj(`Place ${i}`, 'Places', ['Shuffle', 'Deal']))
  const values = Array.from({ length: 13 }, (_, i) => obj(`Value ${i}`, 'Values', ['Change']))
  const nodes: PickNode<string>[] = [
    obj('This move', '', ['Corner', 'Huts left'], { here: true }), ...places, ...values,
    { id: 'work1', label: 'plus', kind: 'Work out', role: 'work', value: 'plus' }, { id: 'work2', label: 'minus', kind: 'Work out', role: 'work', value: 'minus' },
    { id: 'm1', label: 'Make a pile\u2026', kind: 'Make', role: 'make', value: 'm1' }, { id: 'm2', label: 'Make a value\u2026', kind: 'Make', role: 'make', value: 'm2' }, { id: 'm3', label: 'Make a die\u2026', kind: 'Make', role: 'make', value: 'm3' },
  ]
  const rows = levelRows(nodes, true)
  it('has at most ten rows: Here first, then one row per kind with its count, Work it out, and Make', () => {
    expect(rows.length).toBeLessThanOrEqual(LEVEL_MAX)
    expect(rows.slice(0, 2).map(r => [r.label, r.band])).toEqual([['Corner', 'Here'], ['Huts left', 'Here']])
    expect(rows.find(r => r.label === 'Places')?.count).toBe(12)
    expect(rows.find(r => r.label === 'Values')?.count).toBe(13)
    expect(rows.find(r => r.label === 'Work it out')?.open).toHaveLength(2)
  })
  it('keeps at most two Make rows by folding more into one', () => {
    expect(rows.filter(r => /^Make/.test(r.label)).length).toBe(1)
    expect(rows.find(r => r.label.startsWith('Make'))?.open).toHaveLength(3)
  })
  it('loses nothing: every verb is reachable, within three clicks', () => {
    const r = reach(nodes)
    expect(r.entries).toBe(2 + 12 * 2 + 13 + 2 + 3)
    expect(r.clicks).toBeLessThanOrEqual(3)
  })
  it('Find searches every level and says the path', () => {
    const f = findRows(nodes, 'place 3 deal')
    expect(f.map(x => x.label)).toEqual(['Place 3 \u00B7 Deal'])
    expect(findRows(nodes, 'shuffle').length).toBe(LEVEL_MAX)
    expect(findRows(nodes, 'zzz')).toEqual([])
  })
})

describe('the real menus', () => {
  const examples = loadExamples()
  for (const [name, move] of [['fenlight', 'Raise a hut'], ['brownout', 'Put up for auction'], ['crazy-eights', '']] as const) {
    it(`${name}: Add step, Add condition, When and a number slot show ten rows or fewer and lose nothing`, () => {
      const def = examples.get(name)!
      const env = envForAction(def, def.actions.find(a => (a.label ?? '') === move) ?? def.actions[0])
      const menus: Record<string, PickNode<unknown>[]> = {
        step: fromStarters(stepStarters(env)), cond: fromStarters(conditionStarters(env)), when: fromEntries(whenMenu(def).entries), number: fromSlotItems(slotItems(env, 'number')),
      }
      const count = (ns: PickNode<unknown>[]): number => ns.reduce((n, x) => n + (x.children?.length ? count(x.children) : 1), 0)
      for (const [k, nodes] of Object.entries(menus)) {
        const r = reach(nodes)
        expect(r.top, `${name} ${k}`).toBeLessThanOrEqual(LEVEL_MAX)
        expect(r.entries, `${name} ${k}`).toBe(count(nodes))
      }
    })
  }
})

describe('a test under If\u2026', () => {
  for (const [name, move] of [['fenlight', 'Raise a hut'], ['brownout', 'Put up for auction'], ['crazy-eights', ''], ['checkers', '']] as const) {
    it(`${name}: If\u2026 is on the first level and opens onto the objects, so a test is three picks away`, () => {
      const def = loadExamples().get(name)!
      const env = envForAction(def, def.actions.find(a => (a.label ?? '') === move) ?? def.actions[0])
      const nodes = fromStarters(stepStarters(env))
      const top = levelRows(nodes, true)
      const iff = top.find(r => r.label.startsWith('If'))
      expect(iff?.open).toBeDefined()
      expect(iff?.flat).toBe(true)
      expect(flatRows(iff!.open!).filter(r => r.open).length).toBeGreaterThan(2)
      expect(reach(nodes).clicks).toBeLessThanOrEqual(3)
      expect(top.length).toBeLessThanOrEqual(LEVEL_MAX)
    })
  }
})

describe('the Here band', () => {
  it('lists a thing the move already uses, after what the move is about', () => {
    const def = loadExamples().get('fenlight')!
    const move = def.actions.find(a => (a.label ?? '') === 'Raise a hut')!
    const env = envForAction(def, move)
    const here = fromStarters(stepStarters(env)).filter(n => n.here).map(n => n.label)
    const used = new Set(env.used)
    expect(here.length).toBeGreaterThan(0)
    const rows = levelRows(fromStarters(stepStarters(env)), true)
    expect(rows.filter(r => r.band === 'Here').length).toBeLessThanOrEqual(3)
    for (const n of fromStarters(stepStarters(env)).filter(x => x.here && x.id !== 'obj-this-this')) expect(used.has(n.id.replace(/^obj-[a-z]+-/, ''))).toBe(true)
  })
})

describe('the Picker drawn', () => {
  const nodes = fromSlotItems(slotItems(envForAction(loadExamples().get('crazy-eights')!, loadExamples().get('crazy-eights')!.actions[0]), 'place'))
  const html = renderToStaticMarkup(<Picker title="Place" nodes={nodes} at={{ x: 0, y: 0 }} onPick={() => undefined} onClose={() => undefined} />)
  it('has a Find combobox that controls the listbox of options', () => {
    expect(html).toMatch(/role="combobox"[^>]*aria-controls="([^"]+)"/)
    const id = /aria-controls="([^"]+)"/.exec(html)![1]
    expect(html).toContain(`id="${id}" role="listbox"`)
    expect(html).toMatch(/role="option"/)
    expect(html).toMatch(/aria-activedescendant="[^"]+-r0"/)
  })
})

describe('a number typed into Find', () => {
  it('is a Use row on a slot that takes a number, and nowhere else', () => {
    const def = loadExamples().get('crazy-eights') as GameDefinition
    const env = envForAction(def, { id: '$new' })
    const num = typedNumber(slotItems(env, 'number', {}))?.('7')
    expect(num?.label).toBe('Use 7')
    expect(num?.value.node).toBe(7)
    expect(typedNumber(slotItems(env, 'number', {}))?.('seven')).toBeNull()
    expect(typedNumber(slotItems(env, 'place', {}))).toBeUndefined()
  })
})
