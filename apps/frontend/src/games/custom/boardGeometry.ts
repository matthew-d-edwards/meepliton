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

/** A window onto the 0-100 plane, in percent: left, top, right, bottom. */
export interface Frame { l: number; t: number; r: number; b: number }
export const PLANE: Frame = { l: 0, t: 0, r: 100, b: 100 }

/** An axis whose spaces already cover at least this share of the plane is left as it is (so a board laid out to fill the plane is drawn exactly as authored). */
const SPANS_PLANE = 85
/** A frame is never narrower than this many of the biggest space's widths, so one lone space is not blown up to fill the box. */
const MIN_SPACES = 3

/**
 * The window a board is drawn in: the box around every space that exists, plus half a space of margin, clamped to the plane.
 * An axis that already spans the plane stays 0-100. Returns PLANE when there is nothing to fit.
 */
export function contentFrame(spaces: readonly Pick<SpaceView, 'x' | 'y' | 'w' | 'h'>[]): Frame {
  if (spaces.length === 0) return PLANE
  const axis = (pos: (s: Pick<SpaceView, 'x' | 'y' | 'w' | 'h'>) => number, size: (s: Pick<SpaceView, 'x' | 'y' | 'w' | 'h'>) => number): [number, number] => {
    let lo = Infinity, hi = -Infinity, big = 0
    for (const s of spaces) {
      lo = Math.min(lo, pos(s) - size(s) / 2)
      hi = Math.max(hi, pos(s) + size(s) / 2)
      big = Math.max(big, size(s))
    }
    if (!(big > 0) || hi - lo >= SPANS_PLANE) return [0, 100]
    lo -= big / 2; hi += big / 2
    const span = Math.min(100, Math.max(hi - lo, big * MIN_SPACES))
    const mid = (lo + hi) / 2
    const start = Math.min(Math.max(mid - span / 2, 0), 100 - span)
    return [start, start + span]
  }
  const [l, r] = axis(s => s.x, s => s.w)
  const [t, b] = axis(s => s.y, s => s.h)
  return { l, t, r, b }
}

/** The smallest window holding both. */
export const unionFrame = (a: Frame, b: Frame): Frame => ({ l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) })

export const isPlane = (f: Frame): boolean => f.l === 0 && f.t === 0 && f.r === 100 && f.b === 100

/** Maps spaces into the frame (the frame becomes the 0-100 box) and gives the new box's width / height. The plane maps to itself. */
export function fitSpaces<T extends Pick<SpaceView, 'x' | 'y' | 'w' | 'h'>>(spaces: readonly T[], frame: Frame, aspect: number): { spaces: T[]; aspect: number } {
  if (isPlane(frame)) return { spaces: spaces as T[], aspect }
  const fw = frame.r - frame.l, fh = frame.b - frame.t
  return {
    aspect: (aspect * fw) / fh,
    spaces: spaces.map(s => ({ ...s, x: ((s.x - frame.l) / fw) * 100, y: ((s.y - frame.t) / fh) * 100, w: (s.w / fw) * 100, h: (s.h / fh) * 100 })),
  }
}
