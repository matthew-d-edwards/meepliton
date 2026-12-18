import { describe, expect, it } from 'vitest'
import { pickClass, isListPick, walkItems } from './picks'
import { uniqueLabel } from '../../fields'

describe('picks', () => {
  it('tells the kinds of pick apart', () => {
    expect(pickClass({ kind: 'amounts' })).toBe('amounts')
    expect(pickClass({ kind: 'order', start: undefined })).toBe('order')
    expect(isListPick({ name: 'r', label: 'R', kind: 'pickMany' })).toBe(true)
    expect(isListPick({ name: 'p', label: 'P', kind: 'pick' })).toBe(false)
  })
  it('a walk without next is a list of links', () => {
    expect(walkItems({ name: 'w', label: 'W' })).toBe('link')
    expect(walkItems({ name: 'w', label: 'W', next: { kind: 'ref', name: 'x' } as never })).toBe('space')
  })
})

describe('uniqueLabel', () => {
  it('numbers a repeated label', () => {
    expect(uniqueLabel('Board', [])).toBe('Board')
    expect(uniqueLabel('Board', ['Board'])).toBe('Board 2')
    expect(uniqueLabel('Board', ['board', 'Board 2'])).toBe('Board 3')
  })
})
