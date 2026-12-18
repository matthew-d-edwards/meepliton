import { describe, expect, it } from 'vitest'
import type { ActionInput } from '../../engine/types'
import { canSendRoute, nextSteps, routeProblem, routeTable, routeTap, routeTrail } from './routes'
import type { TargetIndex } from './targets'

// The view of RouteTests: A-B-C and a way round B-E-F-D, with towns C and D that stop a route.
const step = (link: string, from: string, to: string) => ({ link: `map@~${link}`, from: `map@${from}`, to: `map@${to}`, label: `${from} - ${to}` })
const input: ActionInput = {
  name: 'path', label: 'Route', kind: 'route', min: 1, max: 4, from: 'map@a',
  steps: [step('ab', 'a', 'b'), step('bc', 'b', 'c'), step('be', 'b', 'e'), step('be', 'e', 'b'), step('ef', 'e', 'f'), step('fd', 'f', 'd')],
  stops: ['map@c', 'map@d'], ends: ['map@c', 'map@d'],
}
const ab = 'map@~ab', bc = 'map@~bc', be = 'map@~be', ef = 'map@~ef', fd = 'map@~fd'
const ix: TargetIndex = { ids: new Set(['map@a', 'map@b', 'map@c', 'map@d', 'map@e', 'map@f', ab, bc, be, ef, fd]), parts: new Set() }
const links = (steps: { link: string }[]) => steps.map(s => s.link)

describe('route steps', () => {
  it('start from the first space and follow each link in the direction the steps give', () => {
    expect(links(nextSteps(input, []))).toEqual([ab])
    expect(routeTrail(input, [ab, be, ef])).toEqual(['map@a', 'map@b', 'map@e', 'map@f'])
    expect(routeTrail(input, [bc])).toBeNull()
  })

  it('offer the links out of the space reached, never one already used or a way back to a space passed', () => {
    expect(links(nextSteps(input, [ab]))).toEqual([bc, be])
    // B-E walked from E would lead back to B, which was passed
    expect(links(nextSteps(input, [ab, be]))).toEqual([ef])
  })

  it('allow a space to be passed again only when revisit is set', () => {
    const again: ActionInput = { ...input, steps: [...input.steps ?? [], step('eb2', 'e', 'b')] }
    expect(links(nextSteps(again, [ab, be]))).toEqual([ef])
    expect(links(nextSteps({ ...again, revisit: true }, [ab, be]))).toEqual([ef, 'map@~eb2'])
    // the same link is never used twice, even with revisit
    expect(links(nextSteps({ ...again, revisit: true }, [ab, be]))).not.toContain(be)
  })

  it('stop at a stop space unless nothing is picked yet, and at the most links', () => {
    expect(nextSteps(input, [ab, bc])).toEqual([])
    const startsAtStop: ActionInput = { ...input, from: 'map@c', stops: ['map@c'], steps: [step('cd', 'c', 'd')] }
    expect(links(nextSteps(startsAtStop, []))).toEqual(['map@~cd'])
    expect(nextSteps({ ...input, max: 2 }, [ab, be])).toEqual([])
  })
})

describe('sending a route', () => {
  it('needs at least min links and a finish where a route may finish', () => {
    expect(canSendRoute(input, [])).toBe(false)
    expect(canSendRoute(input, [ab])).toBe(false)
    expect(canSendRoute(input, [ab, bc])).toBe(true)
    expect(canSendRoute(input, [ab, be, ef, fd])).toBe(true)
    expect(canSendRoute(input, [ab, be, ef])).toBe(false)
  })

  it('may finish anywhere when the view has no ends, and may be empty when min is 0', () => {
    const { ends: _ends, ...open } = input
    expect(canSendRoute(open, [ab])).toBe(true)
    expect(canSendRoute({ ...open, min: 0 }, [])).toBe(true)
  })

  it('says briefly why not', () => {
    expect(routeProblem(input, [])).toBe('Route: at least 1 link')
    expect(routeProblem(input, [ab])).toBe('Route: not at an end yet')
    expect(routeProblem(input, [ab, bc])).toBeNull()
  })
})

describe('route on the table', () => {
  it('offers the next links and the spaces one link leads to, and marks the route so far', () => {
    const t = routeTable(input, [ab], ix)
    expect([...t.taps.keys()].sort()).toEqual(['map@a', 'map@b', bc, be, ab, 'map@c', 'map@e'].sort())
    expect([...t.ids].sort()).toEqual(['map@a', 'map@b', ab])
  })

  it('adds a step on a next link or its space, and goes back on a space or link already on the route', () => {
    expect(routeTap(input, [ab], 'map@e', ix)).toEqual([ab, be])
    expect(routeTap(input, [ab], bc, ix)).toEqual([ab, bc])
    expect(routeTap(input, [ab, be, ef], 'map@b', ix)).toEqual([ab])
    expect(routeTap(input, [ab, be], be, ix)).toEqual([ab])
    expect(routeTap(input, [ab], 'map@a', ix)).toEqual([])
    expect(routeTap(input, [ab], 'map@f', ix)).toEqual([ab])
  })

  it('leaves out spaces that are not on the table, and marks links the board draws without making them places', () => {
    const noLinks: TargetIndex = { ids: new Set(['map@a', 'map@b']), parts: new Set() }
    const t = routeTable(input, [ab], noLinks)
    expect([...t.taps.keys()].sort()).toEqual(['map@a', 'map@b', ab, bc, be].sort())
    expect(t.ids.has(ab)).toBe(true)
  })

  it('does not tap a space that two links lead to', () => {
    const twin: ActionInput = { ...input, steps: [step('ab', 'a', 'b'), { ...step('ab2', 'a', 'b') }] }
    const t = routeTable(twin, [], { ids: new Set(['map@a', 'map@b', 'map@~ab', 'map@~ab2']), parts: new Set() })
    expect(t.taps.has('map@b')).toBe(false)
    expect(t.taps.has('map@~ab2')).toBe(true)
  })
})
