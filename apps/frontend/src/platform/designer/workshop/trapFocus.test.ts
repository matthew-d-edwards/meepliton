import { afterEach, describe, expect, it, vi } from 'vitest'
import type { KeyboardEvent } from 'react'
import { trapTab } from './trapFocus'

interface Stop { id: string; offsetParent: object | null; tabIndex: number; focus: () => void }
let focused = ''

function setup(stops: { id: string; visible?: boolean; tabIndex?: number }[], active: string | 'outside', key: string, shiftKey = false) {
  focused = ''
  const items: Stop[] = stops.map(s => ({ id: s.id, offsetParent: s.visible === false ? null : {}, tabIndex: s.tabIndex ?? 0, focus: () => { focused = s.id } }))
  const activeEl = items.find(i => i.id === active) ?? { id: 'outside' }
  vi.stubGlobal('document', { activeElement: activeEl })
  let prevented = 0
  const e = {
    key, shiftKey,
    currentTarget: { querySelectorAll: () => items, contains: (x: unknown) => items.includes(x as Stop) },
    preventDefault: () => { prevented++ },
  } as unknown as KeyboardEvent<HTMLElement>
  trapTab(e)
  return { focused, prevented }
}
afterEach(() => vi.unstubAllGlobals())

const three = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

describe('trapTab', () => {
  it('wraps Tab from the last stop to the first', () => {
    expect(setup(three, 'c', 'Tab')).toEqual({ focused: 'a', prevented: 1 })
  })
  it('wraps Shift+Tab from the first stop to the last', () => {
    expect(setup(three, 'a', 'Tab', true)).toEqual({ focused: 'c', prevented: 1 })
  })
  it('lets Tab move normally in the middle, and Shift+Tab too', () => {
    expect(setup(three, 'b', 'Tab')).toEqual({ focused: '', prevented: 0 })
    expect(setup(three, 'b', 'Tab', true)).toEqual({ focused: '', prevented: 0 })
  })
  it('does not wrap Tab from the first stop or Shift+Tab from the last', () => {
    expect(setup(three, 'a', 'Tab')).toEqual({ focused: '', prevented: 0 })
    expect(setup(three, 'c', 'Tab', true)).toEqual({ focused: '', prevented: 0 })
  })
  it('pulls focus back in from outside the surface, to the first or last by direction', () => {
    expect(setup(three, 'outside', 'Tab')).toEqual({ focused: 'a', prevented: 1 })
    expect(setup(three, 'outside', 'Tab', true)).toEqual({ focused: 'c', prevented: 1 })
  })
  it('ignores every other key', () => {
    expect(setup(three, 'c', 'Enter')).toEqual({ focused: '', prevented: 0 })
  })
  it('skips stops that are hidden or taken out of the tab order', () => {
    const stops = [{ id: 'a' }, { id: 'hidden', visible: false }, { id: 'skip', tabIndex: -1 }, { id: 'z' }]
    expect(setup(stops, 'z', 'Tab')).toEqual({ focused: 'a', prevented: 1 })
    expect(setup(stops, 'a', 'Tab', true)).toEqual({ focused: 'z', prevented: 1 })
  })
  it('does nothing when the surface has nothing to focus', () => {
    expect(setup([], 'outside', 'Tab')).toEqual({ focused: '', prevented: 0 })
  })
  it('keeps focus on a lone stop', () => {
    expect(setup([{ id: 'only' }], 'only', 'Tab')).toEqual({ focused: 'only', prevented: 1 })
    expect(setup([{ id: 'only' }], 'only', 'Tab', true)).toEqual({ focused: 'only', prevented: 1 })
  })
})
