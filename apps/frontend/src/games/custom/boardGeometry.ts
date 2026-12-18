import type { Json, LinkView, PlayerView, SpaceView } from '../../engine/types'

/** The palette the engine's `seatColor` gives, by seat (section 12.5; Functions.SeatColors). */
export const SEAT_COLORS = ['red', 'blue', 'green', 'gold', 'dark', 'plain'] as const

/** Section 27.5: a corner is a small round target drawn above the area spaces. */
export const isPoint = (s: Pick<SpaceView, 'outline'>): boolean => s.outline === 'point'

/** The smallest a tap target may be, in px, whatever the drawn size of the thing under it. */
export const MIN_TAP = 44


export function seatColor(players: readonly Pick<PlayerView, 'id' | 'seat'>[], id: string): string | null {
  const p = players.find(x => x.id === id)
  return p ? SEAT_COLORS[((p.seat % SEAT_COLORS.length) + SEAT_COLORS.length) % SEAT_COLORS.length] : null
}

/**
 * Turns the line's angle into the nearest reading angle (-90, 90], so a piece lying along a side is never upside down.
 * Pieces rotate with this, the hit bar with the raw angle.
 */
export function uprightAngle(deg: number): number {
  let a = deg % 180
  if (a > 90) a -= 180
  if (a <= -90) a += 180
  return a
}

/** Midpoint, length (in height-percent units) and angle (degrees) of a segment between two space centres on a board of the given aspect. */
export function segment(a: Pick<SpaceView, 'x' | 'y'>, b: Pick<SpaceView, 'x' | 'y'>, aspect: number): { mx: number; my: number; len: number; angle: number } {
  const dx = (b.x - a.x) * aspect
  const dy = b.y - a.y
  return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, len: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI }
}

/** The hit box of a space of `sizePx` drawn pixels: never smaller than MIN_TAP. */
export const hitSize = (sizePx: number): number => Math.max(sizePx, MIN_TAP)

/** "side between corner 1, 2 and corner 2, 3" and "link A to B": what a link is called aloud. */
export function linkSpeech(kind: string, from: string, to: string): string {
  return kind === 'side' ? `side between ${from} and ${to}` : `${kind !== 'link' ? `${kind} ` : ''}link ${from} to ${to}`
}

export interface LinkValues {
  /** Palette name of the seat holding the link, when one of its values is a player. */
  owner: string | null
  ownerId: string | null
  /** Short text for numbers on the link ("2" or "2·1"), null when it has none. */
  chip: string | null
  /** All values in words, for the accessible name. */
  words: string
}

const say = (v: Json): string => v === true ? 'yes' : v === false ? 'no' : v === null ? 'none' : typeof v === 'object' ? JSON.stringify(v) : String(v)

/** What a link's declared values show: an owner colour when a value holds a player, a count for numbers that are not zero (section 25). */
export function linkValues(link: Pick<LinkView, 'state'>, players: readonly Pick<PlayerView, 'id' | 'name' | 'seat'>[]): LinkValues {
  const state = link.state
  if (!state) return { owner: null, ownerId: null, chip: null, words: '' }
  let owner: string | null = null
  let ownerId: string | null = null
  const numbers: number[] = []
  const words: string[] = []
  for (const [k, v] of Object.entries(state)) {
    const p = typeof v === 'string' ? players.find(x => x.id === v) : undefined
    if (p) {
      if (owner === null) { owner = seatColor(players, p.id); ownerId = p.id }
      words.push(`${k}: ${p.name}`)
    } else {
      if (typeof v === 'number' && v !== 0) numbers.push(v)
      words.push(`${k}: ${say(v)}`)
    }
  }
  return { owner, ownerId, chip: numbers.length > 0 ? numbers.join('\u00b7') : null, words: words.join(', ') }
}
