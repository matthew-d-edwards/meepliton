import { describe, expect, it } from 'vitest'
import { MIN_TAP, hitSize, linkSpeech, linkValues, seatColor, segment, uprightAngle } from './boardGeometry'

const players = [{ id: 'bob', name: 'Bob', seat: 0 }, { id: 'jan', name: 'Jan', seat: 1 }]

describe('a segment between two centres', () => {
  it('has its midpoint halfway and its length in height units', () => {
    const s = segment({ x: 10, y: 20 }, { x: 30, y: 20 }, 2)
    expect(s.mx).toBe(20)
    expect(s.my).toBe(20)
    expect(s.len).toBe(40)
    expect(s.angle).toBe(0)
  })
  it('turns with the board shape: the same two points are steeper on a tall board', () => {
    expect(segment({ x: 0, y: 0 }, { x: 10, y: 10 }, 1).angle).toBeCloseTo(45)
    expect(segment({ x: 0, y: 0 }, { x: 10, y: 10 }, 0.5).angle).toBeCloseTo(Math.atan2(10, 5) * 180 / Math.PI)
  })
})

describe('the angle pieces lie at along a side', () => {
  it('is never upside down', () => {
    expect(uprightAngle(0)).toBe(0)
    expect(uprightAngle(90)).toBe(90)
    expect(uprightAngle(120)).toBe(-60)
    expect(uprightAngle(-120)).toBe(60)
    expect(uprightAngle(180)).toBe(0)
    expect(uprightAngle(-90)).toBe(90)
    expect(uprightAngle(-30)).toBe(-30)
  })
})

describe('tap targets', () => {
  it('are never smaller than 44px however small the drawn point', () => {
    expect(MIN_TAP).toBe(44)
    expect(hitSize(8)).toBe(44)
    expect(hitSize(60)).toBe(60)
  })
})

describe('what a link is called aloud', () => {
  it('names a side by its two corners and any other link as before', () => {
    expect(linkSpeech('side', 'corner 1, 2', 'corner 2, 3')).toBe('side between corner 1, 2 and corner 2, 3')
    expect(linkSpeech('link', 'A', 'B')).toBe('link A to B')
    expect(linkSpeech('road', 'A', 'B')).toBe('road link A to B')
  })
})

describe('link values', () => {
  it('gives the seat colour of the player a value holds', () => {
    expect(seatColor(players, 'jan')).toBe('blue')
    const v = linkValues({ state: { owner: 'bob', built: 0 } }, players)
    expect(v.owner).toBe('red')
    expect(v.ownerId).toBe('bob')
    expect(v.chip).toBeNull()
    expect(v.words).toBe('owner: Bob, built: 0')
  })
  it('shows numbers that are not zero as a small count', () => {
    expect(linkValues({ state: { built: 2 } }, players).chip).toBe('2')
    expect(linkValues({ state: { built: 2, toll: 1 } }, players).chip).toBe('2\u00b71')
  })
  it('shows nothing for a link without values, and no owner for a value that is not a player', () => {
    expect(linkValues({}, players)).toEqual({ owner: null, ownerId: null, chip: null, words: '' })
    expect(linkValues({ state: { owner: null } }, players).owner).toBeNull()
  })
})

import { PLANE, contentFrame, fitSpaces, unionFrame } from './boardGeometry'
describe('fitting a board to the spaces that exist', () => {
  const sp = (x: number, y: number, w = 1, h = 1) => ({ x, y, w, h })
  it('maps a board whose spaces span the plane to itself', () => {
    const cells = [sp(6.25, 6.25, 12.5, 12.5), sp(93.75, 93.75, 12.5, 12.5)]
    const f = contentFrame(cells)
    expect(f).toEqual(PLANE)
    const out = fitSpaces(cells, f, 1)
    expect(out.spaces).toBe(cells)
    expect(out.aspect).toBe(1)
  })
  it('does not blow one lone space up to the whole box', () => {
    const f = contentFrame([sp(50, 50)])
    expect(f.r - f.l).toBeCloseTo(3)
    expect((f.l + f.r) / 2).toBeCloseTo(50)
    const out = fitSpaces([sp(50, 50)], f, 1)
    expect(out.spaces[0].x).toBeCloseTo(50)
    expect(out.spaces[0].w).toBeCloseTo(100 / 3)
  })
  it('fits a long thin map and keeps its true shape', () => {
    const row = [sp(45, 50), sp(46, 50), sp(47, 50), sp(48, 50), sp(49, 50), sp(50, 50), sp(51, 50), sp(52, 50), sp(53, 50), sp(54, 50)]
    const f = contentFrame(row)
    expect(f.r - f.l).toBeCloseTo(11) // 10 spaces plus half a space each side
    expect(f.b - f.t).toBeCloseTo(3)
    const out = fitSpaces(row, f, 1)
    expect(out.aspect).toBeCloseTo(11 / 3)
    expect(out.spaces[0].x).toBeCloseTo((1 / 11) * 100) // half a space margin + half a space
    expect(out.spaces[0].w).toBeCloseTo(100 / 11)
    expect(out.spaces[0].h).toBeCloseTo(100 / 3)
    // a space stays square on screen: w * aspect === h
    expect((out.spaces[0].w * out.aspect) / 100).toBeCloseTo(out.spaces[0].h / 100)
  })
  it('never leaves the plane, and a frame only grows when joined', () => {
    const f = contentFrame([sp(1, 1), sp(2, 1)])
    expect(f.l).toBe(0)
    expect(f.t).toBe(0)
    const u = unionFrame({ l: 40, t: 40, r: 60, b: 60 }, { l: 45, t: 30, r: 70, b: 55 })
    expect(u).toEqual({ l: 40, t: 30, r: 70, b: 60 })
  })
})
