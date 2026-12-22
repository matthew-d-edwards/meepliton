// Keeps the live table up to date: debounced, one request at a time, and always remembers the last good table.
import { useEffect, useRef, useState } from 'react'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import { PreviewResponse, Variant, fetchPreview, previewable, variantBody } from './previewApi'

export interface PreviewState {
  /** The last table that worked; kept on screen while a new one loads or when the game is broken. */
  good: PreviewResponse | null
  loading: boolean
  /** True when the definition currently has errors, so `good` is older than the editor. */
  stale: boolean
  message: string | null
  /** The server could not be reached: the edits are kept and the table is asked for again every few seconds. */
  offline: boolean
  diagnostics: Diagnostic[]
}

const DEBOUNCE_MS = 350
const RETRY_MS = 3000

export function usePreview(def: GameDefinition | null, seed: number, players: number, enabled: boolean, variant?: Variant): PreviewState {
  const [state, setState] = useState<PreviewState>({ good: null, loading: false, stale: false, message: null, offline: false, diagnostics: [] })
  const [tick, setTick] = useState(0)
  const json = def ? JSON.stringify(def) : ''
  const vjson = JSON.stringify(variantBody(variant))
  const seq = useRef(0)
  const ctrl = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!def || !enabled) return
    const mine = ++seq.current
    const handle = window.setTimeout(() => {
      ctrl.current?.abort()
      const c = new AbortController()
      ctrl.current = c
      setState(s => ({ ...s, loading: true }))
      fetchPreview({ content: previewable(def), seed, players, ...variantBody(variant) }, c.signal)
        .then(out => {
          if (mine !== seq.current) return
          if (out.ok) setState({ good: out.response, loading: false, stale: false, message: null, offline: false, diagnostics: out.response.diagnostics ?? [] })
          else setState(s => ({ ...s, loading: false, stale: out.status === 400, message: out.message, offline: out.status === 0, diagnostics: out.diagnostics }))
        })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') return
          if (mine === seq.current) setState(s => ({ ...s, loading: false, message: 'The table could not be drawn.', offline: true }))
        })
    }, DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json, seed, players, enabled, vjson, tick])

  // Without a connection, ask again every few seconds (the definition itself is untouched).
  useEffect(() => {
    if (!state.offline || state.loading) return
    const h = window.setTimeout(() => setTick(t => t + 1), RETRY_MS)
    return () => window.clearTimeout(h)
  }, [state.offline, state.loading])
  useEffect(() => () => { ctrl.current?.abort() }, [])
  return state
}
