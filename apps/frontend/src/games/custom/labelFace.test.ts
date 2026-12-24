import { describe, expect, it } from 'vitest'
import { fitFace } from './components/Cards'

const measure = (t: string, size: number) => t.length * size * 0.6
const lines = (label: string, w: number, h = 60) => fitFace(label, null, { w, h }, measure).fit?.lines

describe('a name on a small face', () => {
  it('stays whole where it fits', () => expect(lines('Red fox', 60)).toEqual(['Red', 'fox']))
  it('drops the owner, is cut once at its end, and becomes an initial when tiny', () => {
    expect(lines("Ada's Pawn", 40, 16)).toEqual(['Pawn'])
    expect(lines('Great Northern Lighthouse', 45, 16)).toEqual(['Great…'])
    expect(lines('Lighthouse keeper', 14, 16)).toEqual(['L'])
  })
})
