// What happened between two views of one seat, in words: a screen reader cannot see pieces move or turn up. Read off the
// viewer's own views, so nothing is said that the table does not already show them.
import type { CardView, CustomView } from '../../engine/types'
import { linkValues } from './boardGeometry'
import { describeCard } from './components/Cards'
import { spoken } from './richText'

interface Place { name: string; total: number; seen: number; state: string }

function read(view: CustomView) {
  const places = new Map<string, Place>()
  const pieces = new Map<string, { name: string; place: string }>()
  const add = (key: string, name: string, cards: CardView[] | null, count: number | null | undefined, state = '') => {
    const seen = cards ?? []
    places.set(key, { name: spoken(name), total: count ?? seen.length, seen: seen.length, state })
    const each = (c: CardView) => {
      pieces.set(c.id, { name: spoken(describeCard(c)) || 'a piece', place: key })
      c.on?.forEach(each)
    }
    seen.forEach(each)
  }
  const who = (id: string | null | undefined) => view.players.find(p => p.id === id)?.name
  for (const z of view.zones) add(`${z.key}|${z.owner ?? ''}`, z.owner ? `${who(z.owner)}'s ${z.label}` : z.label, z.cards, z.count)
  for (const b of view.boards) {
    const on = b.owner ? `${who(b.owner)}'s ${b.label}` : b.label
    for (const s of b.spaces) add(`${b.key ?? b.id}|${s.id}`, `${on} ${s.label || s.id}`, s.cards, s.count, linkValues(s, view.players).words)
    for (const l of b.links) add(`${b.key ?? b.id}|~${l.id}`, `${on} link ${l.from} to ${l.to}`, l.cards, l.count, linkValues(l, view.players).words)
  }
  return { places, pieces }
}

const MOST = 6

// The words the engine writes where a mover's name would be (AutoLog.TimeRanOut and AutoLog.EveryoneChose).
const NOBODY = ['Time ran out', 'Everyone chose']

/**
 * Whether a new log line already says what changed: the line about somebody else's move, or about nobody's (time running
 * out, choices made together), is worked out by the server from this viewer's own table ("Ann: Pawn, Path 1 → Path 4"), so it is not said a second time.
 */
export const saysTheChange = (lines: string[], others: string[]): boolean =>
  lines.some(line => line.includes('\u2192') && [...NOBODY, ...others].some(who => line.startsWith(`${who}: `)))

export function viewChanges(before: CustomView, after: CustomView): string[] {
  const [was, is] = [read(before), read(after)]
  const out: string[] = []
  const told = new Set<string>()
  for (const [id, now] of is.pieces) {
    const old = was.pieces.get(id)
    const place = is.places.get(now.place)!
    if (old?.place === now.place) {
      if (old.name !== now.name) out.push(`${old.name} in ${place.name} is now ${now.name}`)
      continue
    }
    // One that was out of sight either came here or was turned up where it lay.
    const came = !!old || place.total > (was.places.get(now.place)?.total ?? 0)
    out.push(came ? `${now.name} moved to ${place.name}` : `${now.name} shown in ${place.name}`)
    told.add(now.place)
  }
  for (const [key, now] of is.places) {
    const old = was.places.get(key)
    if (!old) continue
    // Pieces that went out of sight are counted: what they are is not said.
    if (old.total !== now.total && !told.has(key) && (now.total > now.seen || old.total > old.seen || now.total === 0))
      out.push(`${now.name}: ${now.total === 0 ? 'empty' : `${now.total} ${now.total === 1 ? 'piece' : 'pieces'}`}`)
    if (old.state !== now.state) out.push(`${now.name}: ${now.state || 'cleared'}`)
  }
  return out.length > MOST ? [...out.slice(0, MOST), `and ${out.length - MOST} more changes`] : out
}
