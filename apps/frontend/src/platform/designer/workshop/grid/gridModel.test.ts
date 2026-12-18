import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition, WidgetDef, WidgetRect } from '../../../../engine/types'
import { MAX_WIDGETS } from '../../../../games/custom/widgets/grid'
import type { LayoutName } from '../../../../games/custom/widgets/grid'
import { resolveLayout } from '../../../../games/custom/widgets/layout'
import { problems } from '../../../../games/custom/widgets/testkit'
import * as G from './gridModel'
import type { GridOk, GridResult } from './gridModel'

const examples = loadExamples()

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o)
    for (const v of Object.values(o as Record<string, unknown>)) deepFreeze(v)
  }
  return o
}
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T
const example = (id: string): GameDefinition => deepFreeze(clone(examples.get(id)!))
const good = (r: GridResult): GridOk => { if (!r.ok) throw new Error(`expected ok, got ${r.reason}: ${r.message}`); return r }
const bad = (r: GridResult, reason: string): void => { expect(r.ok).toBe(false); if (!r.ok) expect(r.reason).toBe(reason) }
const rect = (x: number, y: number, w: number, h: number): WidgetRect => ({ x, y, w, h })
const wd = (id: string, type: string, wide: WidgetRect | 'hide', extra: Partial<WidgetDef> = {}): WidgetDef => ({ id, type, wide, ...extra })
const withWidgets = (def: GameDefinition, widgets: WidgetDef[]): GameDefinition => deepFreeze(clone({ ...def, table: { widgets } }))
const list = (def: GameDefinition): WidgetDef[] => def.table?.widgets ?? []
const byId = (def: GameDefinition, id: string): WidgetDef => list(def).find(w => w.id === id)!
const wideOf = (def: GameDefinition, id: string): WidgetRect => byId(def, id).wide as WidgetRect
const phoneOf = (def: GameDefinition, id: string) => byId(def, id).phone

/** A plain game with three stacked text widgets and a custom phone to play with. */
const base = (): GameDefinition => withWidgets(example('pig'), [
  wd('a', 'text', rect(1, 1, 8, 4), { text: 'a' }),
  wd('b', 'text', rect(1, 5, 8, 4), { text: 'b' }),
  wd('c', 'text', rect(1, 9, 8, 4), { text: 'c' }),
  wd('side', 'text', rect(10, 1, 6, 4), { text: 's' }),
])

function invariants(def: GameDefinition, label: string): void {
  const widgets = list(def)
  expect(widgets.length, label).toBeLessThanOrEqual(MAX_WIDGETS)
  for (const layout of ['wide', 'phone'] as const) {
    const placed = resolveLayout(widgets, layout).placed
    expect(problems(placed, layout), `${label} ${layout}`).toEqual([])
  }
  for (const w of widgets) {
    if (['board', 'zone', 'value'].includes(w.type)) {
      const there = w.type === 'board' ? (def.boards ?? []).some(b => b.id === w.of) : w.type === 'zone' ? def.zones.some(z => z.id === w.of) : def.vars.some(v => v.id === w.of)
      expect(there, `${label}: ${w.id} points at ${w.of}`).toBe(true)
    }
  }
}

describe('materialise (plan 6.4)', () => {
  it('writes the derived wide list, no phone keys', () => {
    const def = example('crazy-eights')
    const out = good(G.materialise(def)).def
    expect(list(out).length).toBeGreaterThan(5)
    expect(list(out).every(w => w.phone === undefined && typeof w.wide === 'object')).toBe(true)
    expect(G.phoneIsCustom(out)).toBe(false)
    invariants(out, 'crazy-eights')
  })
  it('removes areas, group, phone and playerPanel from table, and changes nothing else', () => {
    const def = example('euchre')
    expect(def.table?.areas).toBeDefined()
    const out = good(G.materialise(def)).def
    expect(Object.keys(out.table ?? {})).toEqual(['widgets'])
    expect({ ...out, table: undefined }).toEqual({ ...def, table: undefined })
  })
  it('is refused when the game already has widgets', () => {
    bad(G.materialise(base()), 'unchanged')
    bad(G.materialise(good(G.materialise(example('pig'))).def), 'unchanged')
  })
  it('the first edit of any kind writes the list in the same step', () => {
    const def = example('crazy-eights')
    const log = good(G.deleteWidget(def, 'log')).def
    expect(list(log).some(w => w.id === 'log')).toBe(false)
    expect(list(log).length).toBe(good(G.materialise(def)).def.table!.widgets!.length - 1)
    const moved = good(G.nudge(def, 'title', 'wide', 'right')).def
    expect(wideOf(moved, 'title').x).toBe(2)
  })
})

describe('add (plan 5.2, 6.3)', () => {
  it('at a cell, at default size; pushes what is there', () => {
    const def = base()
    const r = good(G.addWidget(def, { type: 'log' }, { at: { x: 1, y: 1 } }))
    expect(wideOf(r.def, r.id!)).toEqual(rect(1, 1, 8, 8))
    expect(r.pushed.length).toBeGreaterThan(0)
    expect(wideOf(r.def, 'a').y).toBe(9)
    invariants(r.def, 'add')
  })
  it('a drop past the right edge is pulled inside', () => {
    const r = good(G.addWidget(base(), { type: 'log' }, { at: { x: 24, y: 30 } }))
    expect(wideOf(r.def, r.id!)).toEqual(rect(17, 30, 8, 8))
  })
  it('without a cell it goes to the first free spot', () => {
    const r = good(G.addWidget(base(), { type: 'title' }))
    expect(wideOf(r.def, r.id!)).toEqual(rect(16, 1, 8, 2))
    expect(r.pushed).toEqual([])
  })
  it('a widget for a thing needs the thing; others take no `of`', () => {
    bad(G.addWidget(base(), { type: 'zone', of: 'nope' }), 'unknown-thing')
    bad(G.addWidget(base(), { type: 'zone' }), 'unknown-thing')
    bad(G.addWidget(base(), { type: 'log', of: 'table' }), 'invalid')
    bad(G.addWidget(base(), { type: 'banana' }), 'invalid')
    bad(G.addWidget(base(), { type: 'button', of: 'nope' }), 'unknown-thing')
    good(G.addWidget(base(), { type: 'button', of: '$undo' }))
    good(G.addWidget(base(), { type: 'button', of: 'roll' }))
  })
  it('a thing that already has a widget is not added twice: the answer names the existing one', () => {
    const def = good(G.addWidget(base(), { type: 'zone', of: 'table' })).def
    const again = G.addWidget(def, { type: 'zone', of: 'table' })
    bad(again, 'already')
    if (!again.ok) expect(again.id).toBe('table')
  })
  it('a per-player place defaults to seat me and may have one widget per seat', () => {
    const d1 = good(G.addWidget(withWidgets(example('crazy-eights'), []), { type: 'zone', of: 'hand' })).def
    expect(byId(d1, 'hand').seat).toBe('me')
    const d2 = good(G.addWidget(d1, { type: 'zone', of: 'hand', seat: 'others', id: 'rivals' })).def
    expect(byId(d2, 'rivals').seat).toBe('others')
    bad(G.addWidget(d2, { type: 'zone', of: 'hand', seat: 'others', id: 'more' }), 'already')
  })
  it('a per-player board is the same: seat me by default, one widget per seat, and the seat can be changed', () => {
    const mat = { ...withWidgets(example('crazy-eights'), []), boards: [{ id: 'mat', scope: 'player' as const, visibility: 'owner' as const, generate: { kind: 'grid' as const, rows: 2, cols: 2 } }] }
    const d1 = good(G.addWidget(mat, { type: 'board', of: 'mat' })).def
    expect(byId(d1, 'mat').seat).toBe('me')
    const d2 = good(G.addWidget(d1, { type: 'board', of: 'mat', seat: 'others', id: 'rivals' })).def
    bad(G.addWidget(d2, { type: 'board', of: 'mat', seat: 'others', id: 'more' }), 'already')
    expect(byId(good(G.setProps(d1, 'mat', { seat: 'all' })).def, 'mat').seat).toBe('all')
  })
  it('ids are valid and unique', () => {
    let def = base()
    const ids = new Set(list(def).map(w => w.id))
    for (let i = 0; i < 4; i++) { const r = good(G.addWidget(def, { type: 'text' })); def = r.def; expect(ids.has(r.id!)).toBe(false); ids.add(r.id!) }
    bad(G.addWidget(def, { type: 'text', id: 'a' }), 'invalid')
    bad(G.addWidget(def, { type: 'text', id: 'bad id' }), 'invalid')
  })
  it('a picture goes behind by default', () => {
    expect(byId(good(G.addWidget(base(), { type: 'picture', image: 'felt', alt: '' })).def, 'picture').layer).toBe('back')
  })
  it('a back widget never pushes', () => {
    const r = good(G.addWidget(base(), { type: 'picture', image: 'x', alt: '' }, { at: { x: 1, y: 1 } }))
    expect(r.pushed).toEqual([])
    expect(wideOf(r.def, 'a')).toEqual(rect(1, 1, 8, 4))
  })
  it('stops at 150 widgets', () => {
    const many = Array.from({ length: MAX_WIDGETS }, (_, i) => wd(`w${i}`, 'text', rect((i % 12) * 2 + 1, Math.floor(i / 12) * 2 + 1, 2, 2)))
    bad(G.addWidget(withWidgets(example('pig'), many), { type: 'text' }), 'limit')
    good(G.addWidget(withWidgets(example('pig'), many.slice(1)), { type: 'text' }))
  })
  it('on Desktop while Phone is custom, the new widget gets a phone rect under everything (plan 6.3)', () => {
    const def = good(G.customisePhoneLayout(base())).def
    const r = good(G.addWidget(def, { type: 'log' }))
    const bottom = Math.max(...list(def).map(w => (w.phone as WidgetRect).y + (w.phone as WidgetRect).h - 1))
    expect(phoneOf(r.def, r.id!)).toEqual({ x: 1, y: bottom + 1, w: 8, h: 6 })
    invariants(r.def, 'phone add')
  })
  it('on Desktop while Phone is automatic, no phone key is written', () => {
    const r = good(G.addWidget(base(), { type: 'log' }))
    expect(phoneOf(r.def, r.id!)).toBeUndefined()
    expect(G.phoneIsCustom(r.def)).toBe(false)
  })
  it('on Phone the phone layout first becomes custom, the new widget goes at the cell, the wide rect at the first fit', () => {
    const def = base()
    const r = good(G.addWidget(def, { type: 'title' }, { layout: 'phone', at: { x: 1, y: 1 } }))
    expect(G.phoneIsCustom(r.def)).toBe(true)
    expect(list(r.def).every(w => w.phone !== undefined)).toBe(true)
    expect(phoneOf(r.def, r.id!)).toEqual({ x: 1, y: 1, w: 4, h: 2 })
    expect(wideOf(r.def, r.id!)).toEqual(rect(16, 1, 8, 2))
    expect(r.pushed.length).toBeGreaterThan(0)
    invariants(r.def, 'add on phone')
  })
  it('bringing a thing back from the Box restores its display', () => {
    const off = good(G.takeOff(good(G.addWidget(base(), { type: 'zone', of: 'table' })).def, 'table', 'wide')).def
    expect(off.zones.find(z => z.id === 'table')?.display).toBe('none')
    const on = good(G.addWidget(off, { type: 'zone', of: 'table' })).def
    expect(on.zones.find(z => z.id === 'table')?.display).toBeUndefined()
    expect(byId(on, 'table')).toBeDefined()
  })
})

describe('move, resize and the push rule (plan 5.4)', () => {
  it('moves and keeps the size; one undoable edit that touches only table.widgets', () => {
    const def = base()
    const r = good(G.move(def, 'side', 'wide', { x: 18, y: 3 }))
    expect(wideOf(r.def, 'side')).toEqual(rect(18, 3, 6, 4))
    expect({ ...r.def, table: undefined }).toEqual({ ...def, table: undefined })
    expect(list(def).find(w => w.id === 'side')!.wide).toEqual(rect(10, 1, 6, 4))
  })
  it('a target past the edge is pulled back inside', () => {
    expect(wideOf(good(G.move(base(), 'side', 'wide', { x: 40, y: -3 })).def, 'side')).toEqual(rect(19, 1, 6, 4))
  })
  it('pushes straight down by the overlap, and cascades', () => {
    const r = good(G.move(base(), 'a', 'wide', { x: 1, y: 3 }))
    expect(wideOf(r.def, 'a')).toEqual(rect(1, 3, 8, 4))
    expect(wideOf(r.def, 'b')).toEqual(rect(1, 7, 8, 4))
    expect(wideOf(r.def, 'c')).toEqual(rect(1, 11, 8, 4))
    expect(r.pushed).toEqual(['b', 'c'])
    expect(wideOf(r.def, 'side')).toEqual(rect(10, 1, 6, 4))
    invariants(r.def, 'push')
  })
  it('resizing into another widget pushes it too', () => {
    const r = good(G.resize(base(), 'a', 'wide', rect(1, 1, 8, 6)))
    expect(wideOf(r.def, 'b').y).toBe(7)
    expect(wideOf(r.def, 'c').y).toBe(11)
  })
  it('a pushed widget that would collide with the grid end is refused, the definition untouched', () => {
    const def = withWidgets(example('pig'), [wd('a', 'text', rect(1, 1, 8, 4)), wd('b', 'text', rect(1, 400, 8, 4))])
    bad(G.move(def, 'a', 'wide', { x: 1, y: 398 }), 'no-room')
  })
  it('back and front widgets neither push nor are pushed', () => {
    const def = withWidgets(example('pig'), [wd('a', 'text', rect(1, 1, 8, 4)), wd('p', 'picture', rect(1, 1, 8, 4), { layer: 'back', image: 'x', alt: '' })])
    const r = good(G.move(def, 'a', 'wide', { x: 1, y: 2 }))
    expect(r.pushed).toEqual([])
    const r2 = good(G.move(def, 'p', 'wide', { x: 1, y: 3 }))
    expect(r2.pushed).toEqual([])
    expect(wideOf(r2.def, 'a')).toEqual(rect(1, 1, 8, 4))
  })
  it('the push is deterministic and never moves anything up', () => {
    const a = good(G.move(base(), 'a', 'wide', { x: 1, y: 3 })).def
    const b = good(G.move(base(), 'a', 'wide', { x: 1, y: 3 })).def
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    for (const w of list(a)) expect((w.wide as WidgetRect).y).toBeGreaterThanOrEqual((byId(base(), w.id).wide as WidgetRect).y - 2)
  })
  it('moving onto the same spot is "unchanged"; unknown and hidden widgets are refused', () => {
    bad(G.move(base(), 'a', 'wide', { x: 1, y: 1 }), 'unchanged')
    bad(G.move(base(), 'zzz', 'wide', { x: 1, y: 1 }), 'unknown-widget')
    const hidden = good(G.setVisible(base(), 'a', 'wide', false)).def
    bad(G.move(hidden, 'a', 'wide', { x: 2, y: 2 }), 'hidden')
  })
  it('resize keeps the rect inside the grid and at least 1 by 1', () => {
    expect(wideOf(good(G.resize(base(), 'side', 'wide', rect(20, 1, 99, 0))).def, 'side')).toEqual(rect(1, 1, 24, 1))
  })
  it('keyboard nudges: one cell, four cells, resize; the edge refuses', () => {
    const def = base()
    expect(wideOf(good(G.nudge(def, 'side', 'wide', 'right')).def, 'side').x).toBe(11)
    expect(wideOf(good(G.nudge(def, 'side', 'wide', 'down', 4)).def, 'side').y).toBe(5)
    bad(G.nudge(def, 'a', 'wide', 'left'), 'out-of-grid')
    bad(G.nudge(def, 'a', 'wide', 'up'), 'out-of-grid')
    expect(wideOf(good(G.nudgeSize(def, 'side', 'wide', 1, -1)).def, 'side')).toEqual(rect(10, 1, 7, 3))
    bad(G.nudgeSize(def, 'side', 'wide', 0, -4), 'out-of-grid')
    bad(G.nudge(withWidgets(example('pig'), [wd('r', 'text', rect(19, 1, 6, 2))]), 'r', 'wide', 'right'), 'out-of-grid')
  })
  it('a nudge into a neighbour pushes it and says so', () => {
    const r = good(G.nudge(base(), 'a', 'wide', 'down'))
    expect(r.pushed).toEqual(['b', 'c'])
    expect(r.message).toMatch(/pushed/)
  })
})

describe('Phone: custom on first edit, reset, tidy (plan 3.1)', () => {
  it('the first phone edit writes every phone rect as derived, then applies the edit', () => {
    const def = example('crazy-eights')
    expect(G.phoneIsCustom(def)).toBe(false)
    const r = good(G.move(def, 'me', 'phone', { x: 1, y: 40 }))
    expect(G.phoneIsCustom(r.def)).toBe(true)
    expect(list(r.def).every(w => w.phone !== undefined)).toBe(true)
    expect((byId(r.def, 'me').phone as WidgetRect).y).toBe(40)
    // the wide layout is the derived one, untouched by the phone edit
    expect(list(r.def).map(w => w.wide)).toEqual(list(good(G.materialise(def)).def).map(w => w.wide))
    invariants(r.def, 'phone edit')
  })
  it('Reset phone removes every phone key', () => {
    const custom = good(G.move(example('crazy-eights'), 'me', 'phone', { x: 1, y: 40 })).def
    const reset = good(G.resetPhone(custom)).def
    expect(list(reset).every(w => w.phone === undefined)).toBe(true)
    expect(G.phoneIsCustom(reset)).toBe(false)
    bad(G.resetPhone(reset), 'unchanged')
    expect(list(reset)).toEqual(list(custom).map(w => { const { phone: _p, ...rest } = w; void _p; return rest }))
  })
  it('Hide and Show per layout; hiding on phone leaves wide alone', () => {
    const def = base()
    const hidden = good(G.setVisible(def, 'a', 'phone', false)).def
    expect(byId(hidden, 'a').phone).toBe('hide')
    expect(wideOf(hidden, 'a')).toEqual(rect(1, 1, 8, 4))
    expect(list(hidden).filter(w => w.id !== 'a').every(w => typeof w.phone === 'object')).toBe(true)
    bad(G.setVisible(hidden, 'a', 'phone', false), 'unchanged')
    const shown = good(G.setVisible(hidden, 'a', 'phone', true)).def
    expect(typeof byId(shown, 'a').phone).toBe('object')
    invariants(shown, 'show')
    const wideHidden = good(G.setVisible(def, 'a', 'wide', false)).def
    expect(byId(wideHidden, 'a').wide).toBe('hide')
    const back = good(G.setVisible(wideHidden, 'a', 'wide', true)).def
    expect(wideOf(back, 'a')).toEqual(rect(1, 1, 6, 2))
    bad(G.setVisible(def, 'a', 'wide', true), 'unchanged')
  })
  it('Tidy packs upward, keeps columns and sizes, leaves layered widgets alone', () => {
    const def = withWidgets(example('pig'), [
      wd('a', 'text', rect(1, 5, 8, 4)), wd('b', 'text', rect(1, 20, 8, 4)), wd('c', 'text', rect(10, 9, 6, 2)),
      wd('p', 'picture', rect(1, 30, 8, 4), { layer: 'back', image: 'x', alt: '' }),
    ])
    const out = good(G.tidy(def, 'wide')).def
    expect(wideOf(out, 'a')).toEqual(rect(1, 1, 8, 4))
    expect(wideOf(out, 'b')).toEqual(rect(1, 5, 8, 4))
    expect(wideOf(out, 'c')).toEqual(rect(10, 1, 6, 2))
    expect(wideOf(out, 'p')).toEqual(rect(1, 30, 8, 4))
    bad(G.tidy(out, 'wide'), 'unchanged')
  })
  it('Tidy on an automatic phone layout is refused; on a custom one it packs', () => {
    bad(G.tidy(base(), 'phone'), 'unchanged')
    const custom = good(G.move(base(), 'c', 'phone', { x: 1, y: 60 })).def
    const out = good(G.tidy(custom, 'phone')).def
    expect((byId(out, 'c').phone as WidgetRect).y).toBeLessThan(60)
    invariants(out, 'tidy phone')
  })
})

describe('Off, Count, Delete (plan 5.4, open question 1)', () => {
  const crazy = () => good(G.materialise(example('crazy-eights'))).def
  it('Desktop Off on a shared place takes the widget away and sets display none (it goes to the Box)', () => {
    const def = crazy()
    const out = good(G.takeOff(def, 'deck', 'wide')).def
    expect(list(out).some(w => w.of === 'deck')).toBe(false)
    expect(out.zones.find(z => z.id === 'deck')?.display).toBe('none')
    expect(out.zones.find(z => z.id === 'discard')).toEqual(def.zones.find(z => z.id === 'discard'))
    expect(out.zones.some(z => z.id === 'deck')).toBe(true)
  })
  it('Off on Desktop for a table-only widget hides it on Desktop; on Phone it hides on Phone only', () => {
    const def = crazy()
    expect(byId(good(G.takeOff(def, 'log', 'wide')).def, 'log').wide).toBe('hide')
    const phone = good(G.takeOff(def, 'deck', 'phone')).def
    expect(byId(phone, 'deck').phone).toBe('hide')
    expect(wideOf(phone, 'deck')).toEqual(wideOf(def, 'deck'))
    expect(phone.zones).toEqual(def.zones)
  })
  it('Off on a per-player place only hides it', () => {
    const def = good(G.addWidget(crazy(), { type: 'zone', of: 'hand', id: 'handw' })).def
    const out = good(G.takeOff(def, 'handw', 'wide')).def
    expect(byId(out, 'handw').wide).toBe('hide')
    expect(out.zones).toEqual(def.zones)
  })
  it('Off also removes the thing from tabs lists, and drops a tabs left empty', () => {
    const def = withWidgets(example('crazy-eights'), [
      wd('deck', 'zone', rect(1, 1, 4, 5), { of: 'deck' }),
      wd('t', 'tabs', rect(5, 1, 12, 8), { show: ['deck', 'discard'] }),
      wd('t2', 'tabs', rect(5, 10, 12, 8), { show: ['deck'] }),
    ])
    const out = good(G.takeOff(def, 'deck', 'wide')).def
    expect(byId(out, 't').show).toEqual(['discard'])
    expect(list(out).some(w => w.id === 't2')).toBe(false)
  })
  it('Count toggles the thing between full and count', () => {
    const def = crazy()
    const c = good(G.setCount(def, 'deck', true)).def
    expect(c.zones.find(z => z.id === 'deck')?.display).toBe('count')
    expect(list(c)).toEqual(list(def))
    const full = good(G.setCount(c, 'deck', false)).def
    expect(full.zones).toEqual(def.zones)
    bad(G.setCount(def, 'deck', false), 'unchanged')
    bad(G.setCount(def, 'log', true), 'unsupported')
  })
  it('Delete removes the widget only', () => {
    const def = crazy()
    const out = good(G.deleteWidget(def, 'deck')).def
    expect(list(out).some(w => w.id === 'deck')).toBe(false)
    expect(out.zones).toEqual(def.zones)
    bad(G.deleteWidget(def, 'nope'), 'unknown-widget')
  })
  it('Delete with the thing removes the place from the game, every widget for it, and its tab entries', () => {
    const def = withWidgets(example('crazy-eights'), [
      wd('deck', 'zone', rect(1, 1, 4, 5), { of: 'deck' }),
      wd('deck2', 'zone', rect(5, 1, 4, 5), { of: 'deck', label: 'again' }),
      wd('t', 'tabs', rect(5, 10, 12, 8), { show: ['deck', 'discard'] }),
    ])
    const out = good(G.deleteWithThing(def, 'deck')).def
    expect(out.zones.some(z => z.id === 'deck')).toBe(false)
    expect(out.zones.length).toBe(def.zones.length - 1)
    expect(list(out).map(w => w.id)).toEqual(['t'])
    expect(byId(out, 't').show).toEqual(['discard'])
    expect({ ...out, zones: 0, table: 0 }).toEqual({ ...def, zones: 0, table: 0 })
  })
  it('Delete with the thing works for a board and a value; any other widget is just removed', () => {
    const chk = good(G.materialise(example('checkers'))).def
    const bw = list(chk).find(w => w.type === 'board')!
    const out = good(G.deleteWithThing(chk, bw.id)).def
    expect(out.boards).toEqual([])
    expect(list(out).some(w => w.type === 'board')).toBe(false)
    const v = good(G.addWidget(chk, { type: 'value', of: 'quiet' })).def
    const vo = good(G.deleteWithThing(v, 'quiet')).def
    expect(vo.vars.some(x => x.id === 'quiet')).toBe(false)
    const lo = good(G.deleteWithThing(chk, 'log')).def
    expect(lo.zones).toEqual(chk.zones)
  })
})

describe('properties', () => {
  it('sets and clears label, frame, fit, layer, text; key order follows the contract', () => {
    const def = base()
    const r = good(G.setProps(def, 'a', { label: false, frame: 'plain', fit: 'fit', text: 'hello' })).def
    expect(Object.keys(byId(r, 'a'))).toEqual(['id', 'type', 'label', 'frame', 'fit', 'wide', 'text'])
    const clear = good(G.setProps(r, 'a', { label: null, frame: null })).def
    expect(byId(clear, 'a').frame).toBeUndefined()
    bad(G.setProps(clear, 'a', { label: null }), 'unchanged')
  })
  it('refuses settings the type does not have, bad values and unknown things', () => {
    const def = good(G.addWidget(base(), { type: 'zone', of: 'table' })).def
    bad(G.setProps(def, 'a', { status: true }), 'unsupported')
    bad(G.setProps(def, 'a', { text: 'x'.repeat(1001) }), 'invalid')
    bad(G.setProps(def, 'table', { seat: 'me' }), 'unsupported') // a shared place has no seat
    bad(G.setProps(def, 'a', { show: ['x'] }), 'unsupported')
    bad(G.setProps(def, 'table', { of: 'nope' }), 'unknown-thing')
    bad(G.setProps(def, 'zzz', { label: 'x' }), 'unknown-widget')
  })
  it('show lists must name what the widget can show', () => {
    const def = withWidgets(example('crazy-eights'), [wd('t', 'tabs', rect(1, 1, 12, 8)), wd('m', 'me', rect(1, 10, 14, 7)), wd('v', 'values', rect(1, 20, 12, 2))])
    expect(byId(good(G.setProps(def, 't', { show: ['deck', 'discard'] })).def, 't').show).toEqual(['deck', 'discard'])
    bad(G.setProps(def, 't', { show: ['hand'] }), 'unknown-thing')
    good(G.setProps(def, 'm', { show: ['hand'] }))
    good(G.setProps(def, 'v', { show: ['activeSuit'] }))
    bad(G.setProps(def, 'v', { show: ['deck'] }), 'unknown-thing')
  })
  it('turning a back widget normal makes room for it in the layouts', () => {
    const def = withWidgets(example('pig'), [wd('a', 'text', rect(1, 1, 8, 4)), wd('p', 'picture', rect(1, 1, 8, 4), { layer: 'back', image: 'x', alt: '' })])
    const r = good(G.setProps(def, 'p', { layer: null }))
    expect(r.pushed).toEqual(['a'])
    expect(wideOf(r.def, 'a').y).toBe(5)
    invariants(r.def, 'layer')
  })
})

// ── Invariants after random sequences ────────────────────────────────────────

function rng(seed: number): () => number {
  let a = seed
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

const THING_CHANGING = new Set(['takeOff', 'setCount', 'deleteWithThing', 'addWidget'])
const TYPES = ['board', 'zone', 'value', 'tabs', 'me', 'players', 'values', 'turn', 'title', 'clock', 'log', 'actions', 'button', 'text', 'picture']

function step(def: GameDefinition, rand: () => number): { name: string; run: () => GridResult } {
  const int = (n: number) => Math.floor(rand() * n)
  const pick = <T,>(l: readonly T[]): T => l[int(l.length)]
  const widgets = list(def)
  const layout: LayoutName = rand() < 0.35 ? 'phone' : 'wide'
  const w = widgets.length > 0 ? pick(widgets) : undefined
  const id = w?.id ?? 'none'
  const things = (type: string): string[] => type === 'board' ? (def.boards ?? []).map(b => b.id) : type === 'zone' ? def.zones.map(z => z.id) : type === 'value' ? def.vars.map(v => v.id) : ['$undo', '$endTurn', ...def.actions.map(a => a.id)]
  const cell = () => ({ x: 1 + int(layout === 'wide' ? 26 : 10), y: 1 + int(40) })
  switch (int(16)) {
    case 0: case 1: case 2: {
      const type = pick(TYPES)
      const ofs = things(type)
      const of = type === 'board' || type === 'zone' || type === 'value' || type === 'button' ? pick(ofs) : undefined
      return { name: 'addWidget', run: () => G.addWidget(def, { type, ...(of !== undefined ? { of } : {}), ...(type === 'picture' ? { image: 'x', alt: '' } : {}) }, { layout, ...(rand() < 0.6 ? { at: cell() } : {}) }) }
    }
    case 3: case 4: return { name: 'move', run: () => G.move(def, id, layout, cell()) }
    case 5: case 6: return { name: 'resize', run: () => { const c = cell(); return G.resize(def, id, layout, { ...c, w: 1 + int(layout === 'wide' ? 16 : 8), h: 1 + int(10) }) } }
    case 7: return { name: 'nudge', run: () => G.nudge(def, id, layout, pick(['left', 'right', 'up', 'down'] as const), rand() < 0.3 ? 4 : 1) }
    case 8: return { name: 'nudgeSize', run: () => G.nudgeSize(def, id, layout, int(5) - 2, int(5) - 2) }
    case 9: return { name: 'takeOff', run: () => G.takeOff(def, id, layout) }
    case 10: return { name: 'setVisible', run: () => G.setVisible(def, id, layout, rand() < 0.5) }
    case 11: { const thing = rand() < 0.5; return { name: thing ? 'deleteWithThing' : 'deleteWidget', run: () => (thing ? G.deleteWithThing(def, id) : G.deleteWidget(def, id)) } }
    case 12: return { name: 'setCount', run: () => G.setCount(def, id, rand() < 0.5) }
    case 13: return { name: 'setProps', run: () => G.setProps(def, id, pick([{ layer: 'back' as const }, { layer: null }, { layer: 'front' as const }, { label: 'x' }, { frame: 'plain' as const }])) }
    case 14: return { name: 'tidy', run: () => G.tidy(def, layout) }
    default: { const reset = rand() < 0.3; return { name: reset ? 'resetPhone' : 'customisePhone', run: () => (reset ? G.resetPhone(def) : G.customisePhoneLayout(def)) } }
  }
}

const REAL = ['crazy-eights', 'checkers', 'euchre', 'brownout', 'honeycomb-hollow', 'snakes-and-ladders', 'ridge-lines']

describe.each(REAL)('random edits on %s', gameId => {
  const play = (seed: number): { def: GameDefinition; ok: number; trace: string[] } => {
    const rand = rng(seed)
    let def = example(gameId)
    let okCount = 0
    const trace: string[] = []
    for (let i = 0; i < 120; i++) {
      const { name, run } = step(def, rand)
      const before = JSON.stringify(def)
      const out = run()
      expect(JSON.stringify(def), `${name} mutated its input`).toBe(before)
      if (!out.ok) continue
      okCount++
      trace.push(name)
      const next = deepFreeze(out.def)
      invariants(next, `${gameId} #${i} ${name}`)
      // Everything outside table.widgets is untouched, except what the operation is defined to change.
      const strip = (d: GameDefinition, things: boolean) => ({ ...d, table: undefined, ...(things ? { boards: 0, zones: 0, vars: 0 } : {}) })
      expect(strip(next, THING_CHANGING.has(name)), `${gameId} #${i} ${name}`).toEqual(strip(def, THING_CHANGING.has(name)))
      if (name !== 'addWidget' && name !== 'deleteWithThing') {
        // zones, boards, vars: only `display` may differ, and only for takeOff and setCount
        const noDisplay = <T extends { display?: unknown }>(l: T[] | undefined) => (l ?? []).map(x => { const { display: _d, ...rest } = x; void _d; return rest })
        expect(noDisplay(next.zones)).toEqual(noDisplay(def.zones))
        expect(noDisplay(next.boards)).toEqual(noDisplay(def.boards))
      }
      expect(Object.keys(next.table ?? {}).filter(k => k !== 'widgets')).toEqual([])
      def = next
    }
    return { def, ok: okCount, trace }
  }

  it.each([1, 2, 3])('seed %i keeps every invariant (no overlaps, in the grid, unique ids, things exist, rest of the definition untouched)', seed => {
    const r = play(seed)
    expect(r.ok).toBeGreaterThan(30)
  })
  it('is deterministic: the same edits give the same definition', () => {
    expect(JSON.stringify(play(7).def)).toBe(JSON.stringify(play(7).def))
  })
  it('every successful edit is undone by putting the previous definition back (inputs are frozen, outputs are new objects)', () => {
    const rand = rng(11)
    let def = example(gameId)
    for (let i = 0; i < 60; i++) {
      const before = def
      const { run } = step(def, rand)
      const out = run()
      if (!out.ok) continue
      expect(out.def).not.toBe(before)
      expect(out.def.table).not.toBe(before.table)
      def = deepFreeze(out.def)
    }
  })
})

describe('no example game is changed by reading', () => {
  it('layoutOf does not write', () => {
    const def = example('euchre')
    expect(G.layoutOf(def, 'wide').length).toBeGreaterThan(3)
    expect(def.table?.widgets).toBeUndefined()
  })
})
