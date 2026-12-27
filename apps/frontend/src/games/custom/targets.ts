// What on the table can be chosen: pieces, places and the parts of a piece's face.
import type { CardView, CustomView, Json, LegalAction } from '../../engine/types'

/** Prefix of the key a part's value answers to (a part has no id of its own). */
export const PART_PREFIX = '\u0001part:'

export const partKey = (value: Json): string => PART_PREFIX + JSON.stringify(value)

export interface TargetIndex {
  /** Piece ids and place keys (spaces, link places, `on@<pieceId>`). */
  ids: ReadonlySet<string>
  /** Part values as JSON text. */
  parts: ReadonlySet<string>
}

/** The key a parameter value answers to on the table, or null when it is not on the table. */
export function keyOf(value: Json, ix: TargetIndex): string | null {
  if (typeof value === 'string' && ix.ids.has(value)) return value
  const j = JSON.stringify(value)
  return j !== undefined && ix.parts.has(j) ? PART_PREFIX + j : null
}

/** The parameter value a key stands for. */
export function valueOfKey(key: string): Json {
  return key.startsWith(PART_PREFIX) ? (JSON.parse(key.slice(PART_PREFIX.length)) as Json) : key
}

export const onKey = (pieceId: string): string => `on@${pieceId}`

/** A piece and everything on it, depth first. */
export function walk(cards: readonly CardView[], visit: (card: CardView, depth: number) => void, depth = 0): void {
  for (const c of cards) {
    visit(c, depth)
    if (c.on && c.on.length > 0) walk(c.on, visit, depth + 1)
  }
}

/** Number of pieces in a list including everything carried. */
export function countPieces(cards: readonly CardView[]): number {
  let n = 0
  walk(cards, () => { n++ })
  return n
}

export function maxDepth(card: CardView): number {
  let d = 0
  for (const c of card.on ?? []) d = Math.max(d, 1 + maxDepth(c))
  return d
}

export interface Targets { labels: Map<string, string>; index: TargetIndex }

/** Every visible piece id, place key (including `on@id`) and part value of the view. */
/** Hidden pieces in one place cannot be told apart, so choices that differ only in which of them are one choice. */
export function oneBack(actions: LegalAction[]): LegalAction[] {
  const seen = new Set<string>()
  return actions.filter(a => {
    if (!a.backs) return true
    const key = JSON.stringify([a.type, Object.entries(a.params).map(([n, v]) => [n, a.backs![n] ?? v]), a.inputs])
    return !seen.has(key) && !!seen.add(key)
  })
}

export function collectTargets(view: CustomView, describe: (c: CardView) => string): Targets {
  const labels = new Map<string, string>()
  const parts = new Set<string>()
  const addCards = (cards: readonly CardView[]) => walk(cards, c => {
    labels.set(c.id, describe(c))
    labels.set(onKey(c.id), `on ${describe(c)}`)
    for (const p of c.parts ?? []) {
      const j = JSON.stringify(p.value)
      if (j !== undefined) { parts.add(j); if (!labels.has(PART_PREFIX + j)) labels.set(PART_PREFIX + j, p.label || String(p.value)) }
    }
  })
  for (const z of view.zones) addCards(z.cards ?? [])
  for (const b of view.boards) {
    const spaceName = (id: string) => b.spaces.find(s => s.id === id)?.label || id
    for (const sp of b.spaces) { labels.set(sp.key, sp.label || sp.id); addCards(sp.cards ?? []) }
    for (const l of b.links) {
      if (l.key !== null) labels.set(l.key, `${spaceName(l.from)} to ${spaceName(l.to)}${l.label ? ` (${l.label})` : ''}`)
      addCards(l.cards ?? [])
    }
  }
  // A piece nobody can see is chosen by pressing the back of the place it is in.
  for (const a of view.legalActions) for (const [name, place] of Object.entries(a.backs ?? {})) {
    const zone = view.zones.find(z => z.key === place)?.label
    labels.set(String(a.params[name]), zone ? `hidden piece in ${zone}` : 'face-down piece')
  }
  const ids = new Set<string>()
  for (const k of labels.keys()) if (!k.startsWith(PART_PREFIX)) ids.add(k)
  return { labels, index: { ids, parts } }
}
