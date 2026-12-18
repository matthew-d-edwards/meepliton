import { describe, expect, it } from 'vitest'
import { coverOf } from './cover'
import { r, wd } from './testkit'
import type { Placed } from './order'

const placed = (...w: ReturnType<typeof wd>[]): Placed[] => w.map(widget => ({ widget, rect: r(1, 1, 4, 2) }))

describe('plan 4.4: what a widget in the layout already covers', () => {
  it('nothing drawn: nothing is covered, so everything playable goes to the tray', () => {
    const c = coverOf([])
    expect(c.actions).toBe(false)
    expect(c.turn).toBe(false)
    expect(c.buttons.size).toBe(0)
    expect(c.shared('deck')).toBe(false)
    expect(c.mine('hand')).toBe(false)
    expect(c.others('hand')).toBe(false)
  })
  it('actions and turn widgets', () => {
    const c = coverOf(placed(wd('a', 'actions', undefined), wd('t', 'turn', undefined)))
    expect(c.actions).toBe(true)
    expect(c.turn).toBe(true)
  })
  it('a button covers its action, undo and end turn included', () => {
    const c = coverOf(placed(wd('u', 'button', undefined, { of: '$undo' }), wd('d', 'button', undefined, { of: 'draw' })))
    expect([...c.buttons].sort()).toEqual(['$undo', 'draw'])
  })
  it('a shared zone or board is covered by its widget or by a tab', () => {
    const c = coverOf(placed(wd('z', 'zone', undefined, { of: 'deck' }), wd('b', 'board', undefined, { of: 'land' }), wd('t', 'tabs', undefined, { show: ['market'] })))
    expect(['deck', 'land', 'market'].map(c.shared)).toEqual([true, true, true])
    expect(c.shared('discard')).toBe(false)
  })
  it('my zones: a me widget (all, or those in show) or a zone widget for me or everyone; not "others"', () => {
    expect(coverOf(placed(wd('m', 'me', undefined))).mine('hand')).toBe(true)
    expect(coverOf(placed(wd('m', 'me', undefined, { show: ['score'] }))).mine('hand')).toBe(false)
    expect(coverOf(placed(wd('z', 'zone', undefined, { of: 'hand' }))).mine('hand')).toBe(true) // seat defaults to me
    expect(coverOf(placed(wd('z', 'zone', undefined, { of: 'hand', seat: 'all' }))).mine('hand')).toBe(true)
    expect(coverOf(placed(wd('z', 'zone', undefined, { of: 'hand', seat: 'others' }))).mine('hand')).toBe(false)
  })
  it('the others\' zones: a players widget or a zone widget for others or everyone', () => {
    expect(coverOf(placed(wd('p', 'players', undefined))).others('hand')).toBe(true)
    expect(coverOf(placed(wd('z', 'zone', undefined, { of: 'hand', seat: 'others' }))).others('hand')).toBe(true)
    expect(coverOf(placed(wd('z', 'zone', undefined, { of: 'hand', seat: 'me' }))).others('hand')).toBe(false)
  })
  it('a per-player board is covered by a board widget for its seat; a me or players widget does not draw boards', () => {
    expect(coverOf(placed(wd('b', 'board', undefined, { of: 'mat' }))).mineBoard('mat')).toBe(true) // seat defaults to me
    expect(coverOf(placed(wd('b', 'board', undefined, { of: 'mat' }))).othersBoard('mat')).toBe(false)
    expect(coverOf(placed(wd('b', 'board', undefined, { of: 'mat', seat: 'all' }))).othersBoard('mat')).toBe(true)
    expect(coverOf(placed(wd('b', 'board', undefined, { of: 'mat', seat: 'others' }))).mineBoard('mat')).toBe(false)
    const none = coverOf(placed(wd('m', 'me', undefined), wd('p', 'players', undefined)))
    expect([none.mineBoard('mat'), none.othersBoard('mat')]).toEqual([false, false])
  })
})
