// Undo, redo and the history list: every change is a labelled snapshot of the definition.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameDefinition } from '../../../engine/types'

export interface HistoryEntry { label: string; def: GameDefinition; at: number }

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

export function useHistory(initial: GameDefinition | null): History {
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
    if (initial && !seeded.current) { seeded.current = true; reset(initial) }
  }, [initial, reset])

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
