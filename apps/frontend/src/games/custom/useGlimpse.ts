import { useEffect, useState } from 'react'
import type { CardView, CustomView } from '../../engine/types'

const HOLD_MS = 1500

/** The view with each face the last move showed and hid put back where it was. */
export function withGlimpses(view: CustomView): CustomView {
  const at = new Map<string, CardView[]>()
  for (const p of view.glimpsed?.pieces ?? []) at.set(p.at, [...(at.get(p.at) ?? []), p.card])
  const put = <T extends { key: string | null; cards: CardView[] | null }>(place: T): T => {
    const cards = place.key === null ? undefined : at.get(place.key)
    return cards ? { ...place, cards: [...(place.cards ?? []), ...cards] } : place
  }
  return { ...view, zones: view.zones.map(put), boards: view.boards.map(b => ({ ...b, spaces: b.spaces.map(put), links: b.links.map(put) })) }
}

/**
 * A move can show faces and hide them again in one step (format reference, 41.6). The table draws them for a moment before
 * the state after; a click ends it. With reduced motion nothing is held: the log line says what was shown.
 */
export function useGlimpse(view: CustomView): { shown: CustomView; holding: boolean; skip: () => void } {
  const seq = view.glimpsed?.seq ?? null
  const [seen, setSeen] = useState<number | null>(null)
  if (seq === null && seen !== null) setSeen(null)
  const still = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const holding = seq !== null && seq !== seen && !still
  useEffect(() => {
    if (!holding) return
    const timer = setTimeout(() => setSeen(seq), HOLD_MS)
    return () => clearTimeout(timer)
  }, [holding, seq])
  return { shown: holding ? withGlimpses(view) : view, holding, skip: () => setSeen(seq) }
}
