// Input mappings (section 21.3): what dragging, a key or a gesture can do, worked out from the legal actions alone.
// Nothing here changes what is legal: every result is one of the legal actions the table already offers.
import type { Json, LegalAction } from '../../engine/types'
import { keyOf, valueOfKey } from './targets'
import type { TargetIndex } from './targets'
import type { Selection } from './useActionPicker'

type DragMap = NonNullable<NonNullable<LegalAction['input']>['drag']>

const dragOf = (a: LegalAction): DragMap | undefined => a.input?.drag

/** Where a drag of this action would end: the key of its `to` parameter, or its fixed place. */
function dropKey(a: LegalAction, d: DragMap, ix: TargetIndex): string | null {
  if (d.place !== undefined) return d.place
  if (d.to === undefined || !(d.to in a.params)) return null
  // A place (not a space or a piece) is not something to pick, but it can be dropped on: its key is its name.
  const v = a.params[d.to]
  return keyOf(v, ix) ?? (typeof v === 'string' ? v : null)
}

const pieceKey = (a: LegalAction, name: string, ix: TargetIndex): string | null =>
  name in a.params ? keyOf(a.params[name], ix) : null

/** Keys of everything that can be picked up right now. */
export function dragSources(legal: readonly LegalAction[], ix: TargetIndex): Set<string> {
  const out = new Set<string>()
  for (const a of legal) {
    const d = dragOf(a)
    if (!d) continue
    const k = pieceKey(a, d.piece, ix)
    if (k !== null && dropKey(a, d, ix) !== null) out.add(k)
  }
  return out
}

/** Keys of the places the picked-up piece can be dropped on. */
export function dropTargets(legal: readonly LegalAction[], source: string, ix: TargetIndex): Set<string> {
  const out = new Set<string>()
  for (const a of legal) {
    const d = dragOf(a)
    if (!d || pieceKey(a, d.piece, ix) !== source) continue
    const k = dropKey(a, d, ix)
    if (k !== null) out.add(k)
  }
  return out
}

export interface Dropped {
  /** Exactly one legal action fits: send it. */
  send: LegalAction | null
  /** Several fit (a choice remains, such as a suit): the picks made so far, so the action bar offers the rest. */
  select: Selection[]
}

/** What dropping `source` on `target` does: the same actions picking the piece and then the place would reach. */
export function dropAction(legal: readonly LegalAction[], source: string, target: string, ix: TargetIndex): Dropped {
  const fits = legal.filter(a => {
    const d = dragOf(a)
    return d !== undefined && pieceKey(a, d.piece, ix) === source && dropKey(a, d, ix) === target
  })
  if (fits.length === 1) return { send: fits[0], select: [] }
  if (fits.length === 0) return { send: null, select: [] }
  const d = dragOf(fits[0]) as DragMap
  const select: Selection[] = [{ param: d.piece, value: valueOfKey(source), key: source }]
  if (d.place === undefined && d.to !== undefined) select.push({ param: d.to, value: valueOfKey(target), key: target })
  return { send: null, select }
}

export type GestureKind = 'doubleClick' | 'longPress'

/** Whether some legal action answers this gesture on this piece. */
export function gestureKinds(legal: readonly LegalAction[], ix: TargetIndex): Map<string, Set<GestureKind>> {
  const out = new Map<string, Set<GestureKind>>()
  for (const a of legal) {
    const g = a.input?.gesture
    if (!g) continue
    const k = pieceKey(a, g.piece, ix)
    if (k === null) continue
    const set = out.get(k) ?? new Set<GestureKind>()
    set.add(g.kind)
    out.set(k, set)
  }
  return out
}

/** What a gesture on a piece does: one action to send, or the pick to make first when several fit. */
export function gestureAction(legal: readonly LegalAction[], kind: GestureKind, key: string, ix: TargetIndex): Dropped {
  const fits = legal.filter(a => a.input?.gesture?.kind === kind && pieceKey(a, a.input.gesture.piece, ix) === key)
  if (fits.length === 1) return { send: fits[0], select: [] }
  if (fits.length === 0) return { send: null, select: [] }
  const g = fits[0].input?.gesture
  return { send: null, select: g ? [{ param: g.piece, value: valueOfKey(key), key }] : [] }
}

const deepEqual = (a: Json | undefined, b: Json | undefined) => JSON.stringify(a) === JSON.stringify(b)

export type KeyChoice =
  | { kind: 'none' }
  | { kind: 'send'; action: LegalAction }
  | { kind: 'choose' }

/**
 * The action a pressed key takes. One legal action: that one. Several: the piece already selected, else the piece with focus,
 * narrows them down; if that does not settle it the player is asked to choose a piece first.
 */
export function keyAction(
  legal: readonly LegalAction[],
  pressed: string,
  selected: readonly Selection[],
  focusedKey: string | null,
  ix: TargetIndex,
): KeyChoice {
  let fits = legal.filter(a => a.input?.key === pressed)
  if (fits.length === 0) return { kind: 'none' }
  if (fits.length === 1) return { kind: 'send', action: fits[0] }
  if (selected.length > 0) fits = fits.filter(a => selected.every(s => s.param in a.params && deepEqual(a.params[s.param], s.value)))
  if (fits.length === 1) return { kind: 'send', action: fits[0] }
  if (focusedKey !== null && fits.length > 1) {
    const here = fits.filter(a => Object.values(a.params).some(v => keyOf(v, ix) === focusedKey))
    if (here.length === 1) return { kind: 'send', action: here[0] }
  }
  return { kind: 'choose' }
}

/** The key as a KeyboardEvent names it: a space is ' '. */
export const pressedName = (e: Pick<KeyboardEvent, 'key'>): string => (e.key === ' ' ? 'Space' : e.key)

const ARROWS: Record<string, string> = { ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192' }
const ARROW_WORDS: Record<string, string> = { ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow' }

/** Short form for a key cap beside a button. */
export const keyCap = (k: string): string => ARROWS[k] ?? (k.length === 1 ? k.toUpperCase() : k)
/** Spoken or listed form of a key. */
export const keyWords = (k: string): string => ARROW_WORDS[k] ?? (k.length === 1 ? k.toUpperCase() : k)
/** Value for aria-keyshortcuts: a single letter in lower case ("d"), other keys by their KeyboardEvent name. */
export const ariaKey = (k: string): string => (k.length === 1 ? k.toLowerCase() : k)
