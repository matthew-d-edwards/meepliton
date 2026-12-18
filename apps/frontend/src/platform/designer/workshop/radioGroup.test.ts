import { afterEach, describe, expect, it, vi } from 'vitest'
import type { KeyboardEvent } from 'react'
import { radioArrows } from './radioGroup'

// The tests run without a browser, so a radio is a small stand-in that records focus and clicks.
interface FakeRadio { id: string; focus: () => void; click: () => void }
const log: string[] = []
const radio = (id: string): FakeRadio => ({ id, focus: () => { active = id; log.push(`focus ${id}`) }, click: () => { log.push(`click ${id}`) } })
let active = ''

function press(key: string, ids: string[], from: string | null, mods: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey', boolean>> = {}) {
  log.length = 0
  const radios = ids.map(radio)
  active = from ?? ''
  vi.stubGlobal('document', { get activeElement() { return radios.find(r => r.id === active) ?? null } })
  const calls = { prevent: 0, stop: 0 }
  const e = {
    key, altKey: false, ctrlKey: false, metaKey: false, ...mods,
    currentTarget: { querySelectorAll: () => radios },
    preventDefault: () => { calls.prevent++ }, stopPropagation: () => { calls.stop++ },
  } as unknown as KeyboardEvent<HTMLElement>
  radioArrows(e)
  return calls
}
afterEach(() => vi.unstubAllGlobals())

describe('radioArrows', () => {
  const ids = ['a', 'b', 'c']
  it('moves to the next radio and chooses it', () => {
    const c = press('ArrowRight', ids, 'a')
    expect(log).toEqual(['focus b', 'click b'])
    expect(c).toEqual({ prevent: 1, stop: 1 })
  })
  it('treats down like right and up like left', () => {
    press('ArrowDown', ids, 'b'); expect(log).toEqual(['focus c', 'click c'])
    press('ArrowUp', ids, 'b'); expect(log).toEqual(['focus a', 'click a'])
    press('ArrowLeft', ids, 'b'); expect(log).toEqual(['focus a', 'click a'])
  })
  it('wraps around at both ends', () => {
    press('ArrowRight', ids, 'c'); expect(log).toEqual(['focus a', 'click a'])
    press('ArrowLeft', ids, 'a'); expect(log).toEqual(['focus c', 'click c'])
  })
  it('goes to the first and last with Home and End', () => {
    press('Home', ids, 'b'); expect(log).toEqual(['focus a', 'click a'])
    press('End', ids, 'b'); expect(log).toEqual(['focus c', 'click c'])
  })
  it('starts from the first when no radio has focus', () => {
    press('ArrowRight', ids, null); expect(log).toEqual(['focus a', 'click a'])
    press('ArrowLeft', ids, null); expect(log).toEqual(['focus c', 'click c'])
  })
  it('ignores other keys without swallowing them', () => {
    const c = press('Enter', ids, 'a')
    expect(log).toEqual([])
    expect(c).toEqual({ prevent: 0, stop: 0 })
  })
  it('leaves keys with a modifier alone', () => {
    for (const mod of ['altKey', 'ctrlKey', 'metaKey'] as const) {
      const c = press('ArrowRight', ids, 'a', { [mod]: true })
      expect(log).toEqual([])
      expect(c.prevent).toBe(0)
    }
  })
  it('does nothing when the group has no radio that can be chosen', () => {
    const c = press('ArrowRight', [], null)
    expect(log).toEqual([])
    expect(c.prevent).toBe(0)
  })
  it('stays on a lone radio', () => {
    press('ArrowRight', ['only'], 'only'); expect(log).toEqual(['focus only', 'click only'])
  })
})
