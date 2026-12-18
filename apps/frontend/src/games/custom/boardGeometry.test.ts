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
