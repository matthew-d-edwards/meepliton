// Undo, redo and the history list: every change is a labelled snapshot of the definition.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameDefinition } from '../../../engine/types'

export interface HistoryEntry { label: string; def: GameDefinition; at: number }

/** Where two definitions first differ, as a path ("zones.0.scope"), or '' when they match. */
export function firstChange(a: unknown, b: unknown, path = ''): string {
  if (a === b) return ''
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const x = a as Record<string, unknown>
    const y = b as Record<string, unknown>
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const at = firstChange(x[k], y[k], path ? `${path}.${k}` : k); if (at) return at }
    return ''
  }
  return path || '.'
}

/** Typing in one field is one step; a different field, or a different control, is another, so every click undoes by itself. */
export const editKey = (thing: string, before: GameDefinition, after: GameDefinition): string => `edit:${thing}:${firstChange(before, after)}`

const CAP = 200
const COALESCE_MS = 600

export interface History {
  entries: HistoryEntry[]
  index: number
  canUndo: boolean
  canRedo: boolean
  /** Record a change. Edits with the same `coalesce` key in quick succession become one step. */
  push: (label: string, def: GameDefinition, coalesce?: string) => void
  undo: () => HistoryEntry | null
  redo: () => HistoryEntry | null
  jump: (i: number) => HistoryEntry | null
  reset: (def: GameDefinition) => void
}

/** The same text for the same game whatever order the keys came in (a saved game is read back with its keys sorted). */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x))

const KEEP = 40
const KEEP_CHARS = 2_000_000

/** The saved steps of this game from earlier in this browser session, or null. They count only when they end where the game now stands. */
function restore(key: string | undefined, now: GameDefinition): { entries: HistoryEntry[]; index: number } | null {
  if (!key) return null
  try {
    const s = JSON.parse(sessionStorage.getItem(`dz-undo:${key}`) ?? 'null') as { entries: HistoryEntry[]; index: number } | null
    const at = s?.entries[s.index]
    return s && at && canon(at.def) === canon(now) ? s : null
  } catch { return null }
}

function keep(key: string | undefined, s: { entries: HistoryEntry[]; index: number }): void {
  if (!key) return
  try {
    let entries = s.entries.slice(-KEEP)
    let text = JSON.stringify({ entries, index: s.index - (s.entries.length - entries.length) })
    while (text.length > KEEP_CHARS && entries.length > 2) { entries = entries.slice(1); text = JSON.stringify({ entries, index: Math.max(0, s.index - (s.entries.length - entries.length)) }) }
    sessionStorage.setItem(`dz-undo:${key}`, text)
  } catch { /* storage full or off: undo then lasts until the page is left */ }
}

export function useHistory(initial: GameDefinition | null, storeKey?: string): History {
  const [state, setState] = useState<{ entries: HistoryEntry[]; index: number }>({ entries: [], index: -1 })
  const ref = useRef(state)
  ref.current = state
  const last = useRef<{ key: string; at: number } | null>(null)

  const reset = useCallback((def: GameDefinition) => {
    last.current = null
    setState({ entries: [{ label: 'Opened', def, at: Date.now() }], index: 0 })
  }, [])

  // Seed once the definition has loaded.
  const seeded = useRef(false)
  useEffect(() => {
    if (!initial || seeded.current) return
    seeded.current = true
    const back = restore(storeKey, initial)
    if (back) { ref.current = back; setState(back) } else reset(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, reset])
  useEffect(() => { if (seeded.current && state.entries.length > 0) keep(storeKey, state) }, [state, storeKey])

  const push = useCallback((label: string, def: GameDefinition, coalesce?: string) => {
    const now = Date.now()
    const { entries, index } = ref.current
    const merge = coalesce !== undefined && last.current?.key === coalesce && now - last.current.at < COALESCE_MS && index === entries.length - 1 && index > 0
    last.current = coalesce !== undefined ? { key: coalesce, at: now } : null
    const base = entries.slice(0, merge ? index : index + 1)
    const next = [...base, { label, def, at: now }].slice(-CAP)
    const s = { entries: next, index: next.length - 1 }
    ref.current = s
    setState(s)
  }, [])

  const go = useCallback((i: number): HistoryEntry | null => {
    const { entries } = ref.current
    if (i < 0 || i >= entries.length) return null
    last.current = null
    const s = { entries, index: i }
    ref.current = s
    setState(s)
    return entries[i]
  }, [])

  return {
    entries: state.entries, index: state.index, canUndo: state.index > 0, canRedo: state.index >= 0 && state.index < state.entries.length - 1,
    push, undo: () => go(ref.current.index - 1), redo: () => go(ref.current.index + 1), jump: go, reset,
  }
}
