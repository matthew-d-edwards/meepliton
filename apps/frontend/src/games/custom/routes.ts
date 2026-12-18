// Route inputs (section 29.5): what a client may offer next, worked out from the view's steps alone.
// The server walks the route again, so offering too much only earns a refusal.
import type { ActionInput, Json, RouteStep } from '../../engine/types'
import { keyOf } from './targets'
import type { TargetIndex } from './targets'

/** A walked order (section 29): an order that carries `steps` where a plain order carries `candidates`. */
export const isRoute = (input: ActionInput): boolean => input.kind === 'order' && input.steps !== undefined

const stepsOf = (input: ActionInput): readonly RouteStep[] => input.steps ?? []

/** The route's bounds in links; `max` is never below `min`. */
export function routeBounds(input: ActionInput): { min: number; max: number } {
  const min = Math.max(0, Math.floor(input.min ?? 1))
  const max = Math.max(min, Math.floor(input.max ?? 60))
  return { min, max }
}

/** The links picked, as the text keys the wire carries; anything else in the value is ignored. */
export const pickedLinks = (value: Json | undefined): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []

/**
 * The spaces a list of links passes, the start first, taking each link from the space reached so far in the direction the steps give.
 * Null when the list does not follow on from itself.
 */
export function routeTrail(input: ActionInput, picked: readonly string[]): string[] | null {
  const steps = stepsOf(input)
  let here = input.from ?? ''
  const out = [here]
  for (const link of picked) {
    const step = steps.find(s => s.link === link && s.from === here)
    if (!step) return null
    here = step.to
    out.push(here)
  }
  return out
}

/** The links that may be picked next, in the order the view gives them. */
export function nextSteps(input: ActionInput, picked: readonly string[]): RouteStep[] {
  const trail = routeTrail(input, picked)
  if (!trail) return []
  const { max } = routeBounds(input)
  if (picked.length >= max) return []
  const here = trail[trail.length - 1]
  if (picked.length > 0 && (input.stops ?? []).includes(here)) return []
  return stepsOf(input).filter(s =>
    s.from === here && !picked.includes(s.link) && (input.revisit === true || !trail.includes(s.to)))
}

/** The route may be sent: long enough, and it finishes where a route may. */
export function canSendRoute(input: ActionInput, picked: readonly string[]): boolean {
  const trail = routeTrail(input, picked)
  if (!trail) return false
  const { min, max } = routeBounds(input)
  if (picked.length < min || picked.length > max) return false
  return input.ends === undefined || input.ends.includes(trail[trail.length - 1])
}

/** Why the route cannot be sent yet; null when it can. */
export function routeProblem(input: ActionInput, value: Json | undefined): string | null {
  const picked = pickedLinks(value)
  if (canSendRoute(input, picked)) return null
  const { min } = routeBounds(input)
  return picked.length < min ? `${input.label}: at least ${min} ${min === 1 ? 'link' : 'links'}` : `${input.label}: not at an end yet`
}

export interface RouteTable {
  /** Table key (a link, or a space reached by exactly one next link) -> the picked list that tapping it makes. */
  taps: Map<string, string[]>
  /** What is drawn as part of the route: its links and the spaces it has reached. */
  ids: Set<string>
}

/**
 * What the table offers while a route is built: the next links, and the spaces on the table they lead to when one
 * link leads there; the route so far; and a way back by tapping any space or link already on the route.
 */
export function routeTable(input: ActionInput, picked: readonly string[], ix: TargetIndex): RouteTable {
  const taps = new Map<string, string[]>()
  const ids = new Set<string>()
  const trail = routeTrail(input, picked)
  if (!trail) return { taps, ids }
  const on = (k: string) => keyOf(k, ix) !== null
  trail.forEach((space, i) => {
    if (!on(space)) return
    ids.add(space)
    taps.set(space, picked.slice(0, i))
  })
  // Links are marked whether or not they are places on the table: the board draws a link by its key either way.
  // (With `next` a pick is the space reached: the trail has set its way back already.)
  picked.forEach((link, i) => {
    ids.add(link)
    if (!taps.has(link)) taps.set(link, picked.slice(0, i))
  })
  const next = nextSteps(input, picked)
  const toCount = new Map<string, number>()
  for (const s of next) toCount.set(s.to, (toCount.get(s.to) ?? 0) + 1)
  for (const s of next) {
    taps.set(s.link, [...picked, s.link])
    if (on(s.to) && toCount.get(s.to) === 1 && !ids.has(s.to)) taps.set(s.to, [...picked, s.link])
  }
  return { taps, ids }
}

/** Tapping a thing on the table: the next link or space adds a step; a space or link already on the route goes back to it. */
export function routeTap(input: ActionInput, picked: readonly string[], key: string, ix: TargetIndex): string[] {
  return routeTable(input, picked, ix).taps.get(key) ?? [...picked]
}
