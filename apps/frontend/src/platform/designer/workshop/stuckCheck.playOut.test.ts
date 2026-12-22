import { describe, expect, it } from 'vitest'
import { randomMove } from './stuckCheck'
import { hashText } from './useTry'
import type { PreviewResponse } from './previewApi'

const act = (type: string, params: Record<string, unknown> = {}) => ({ type, label: type, params, paramLabels: {} })
const table = (legal: ReturnType<typeof act>[], active = true): PreviewResponse => ({
  views: { '0': { legalActions: legal, activePlayerIds: active ? ['seat-0'] : [] } },
} as unknown as PreviewResponse)

describe('randomMove', () => {
  it('says stuck when nobody has a legal move, and null when it is nobody to pick for', () => {
    expect(randomMove(table([]), true)).toBe('stuck')
    expect(randomMove(table([act('draw')], false), true)).toBeNull()
  })
  it('favours a move that picks a thing over a bare one only when asked', () => {
    const t = table([act('draw'), act('play', { card: 'a' })])
    const count = (fav: boolean): number => Array.from({ length: 2000 }, () => randomMove(t, fav)).filter(m => m !== null && m !== 'stuck' && m.type === 'play').length
    expect(count(false)).toBeGreaterThan(800)
    expect(count(false)).toBeLessThan(1200)
    expect(count(true)).toBeGreaterThan(1350)
  })
})

describe('hashText', () => {
  it('tells different text apart and is steady', () => {
    expect(hashText('a')).toBe(hashText('a'))
    expect(hashText('a')).not.toBe(hashText('b'))
  })
})
