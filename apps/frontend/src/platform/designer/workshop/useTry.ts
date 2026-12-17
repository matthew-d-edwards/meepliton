// Try it: the designer plays every seat. The whole list of moves is replayed by the preview endpoint each time, so the
// server stays the only place that knows the rules. A refused move is dropped from the list and its reason is kept.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import { PreviewResponse, Variant, fetchPreview, variantBody } from './previewApi'

export interface PlayedMove { seat: number; afterSeconds?: number; action: { type: string; params?: Record<string, unknown> } }
export interface Refusal { id: number; reason: string }

export interface TryState {
  response: PreviewResponse | null
  loading: boolean
  moves: PlayedMove[]
  seat: number
  setSeat: (n: number) => void
  play: (action: unknown) => void
  /** Move the game's clock on and let anything that is due go off. */
  letTimePass: (seconds: number) => void
  stepBack: () => void
  startAgain: () => void
  newShuffle: () => void
  /** Replay a game that was found elsewhere (the stuck check): same shuffle, same moves. */
  load: (seed: number, moves: PlayedMove[]) => void
  refusal: Refusal | null
  error: string | null
  diagnostics: Diagnostic[]
  seed: number
}

export function useTry(def: GameDefinition | null, enabled: boolean, players: number, variant?: Variant): TryState {
  const [moves, setMoves] = useState<PlayedMove[]>([])
  const [seed, setSeed] = useState(1)
  const [seat, setSeat] = useState(0)
  const [response, setResponse] = useState<PreviewResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([])
  const seq = useRef(0)
  const ctrl = useRef<AbortController | null>(null)
  const refusalId = useRef(0)
  const follow = useRef(true)
  /** True from a click until the server has answered, so a quick second click cannot be sent as the wrong seat. */
  const pending = useRef(false)
  const json = def ? JSON.stringify(def) : ''
  const vjson = JSON.stringify(variantBody(variant))

  useEffect(() => {
    if (!enabled || !def) return
    const mine = ++seq.current
    const handle = window.setTimeout(() => {
      ctrl.current?.abort()
      const c = new AbortController()
      ctrl.current = c
      setLoading(true)
      fetchPreview({ content: def, seed, players, actions: moves, viewSeat: seat, ...variantBody(variant) }, c.signal).then(out => {
        if (mine !== seq.current) return
        pending.current = false
        setLoading(false)
        if (!out.ok) { setError(out.message); setDiagnostics(out.diagnostics); return }
        setError(null); setDiagnostics(out.response.diagnostics ?? [])
        const r = out.response
        if (r.rejection) {
          const keep = Math.max(0, r.rejection.index)
          refusalId.current++
          setRefusal({ id: refusalId.current, reason: r.rejection.reason })
          setMoves(m => m.slice(0, keep))
          return
        }
        setResponse(r)
        if (follow.current) {
          const cur = r.views['0']?.currentPlayerId ?? r.views[String(seat)]?.currentPlayerId
          const m = /^seat-(\d+)$/.exec(cur ?? '')
          if (m && Number(m[1]) < r.players) setSeat(Number(m[1]))
          follow.current = false
        }
      }).catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        if (mine === seq.current) { pending.current = false; setLoading(false); setError('The table could not be drawn.') }
      })
    }, 120)
    return () => window.clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, json, seed, players, moves, vjson])

  useEffect(() => () => ctrl.current?.abort(), [])

  const play = useCallback((action: unknown): void => {
    const a = action as PlayedMove['action']
    if (!a || typeof a.type !== 'string' || pending.current) return
    pending.current = true
    follow.current = true
    setRefusal(null)
    setMoves(m => [...m, { seat, action: { type: a.type, ...(a.params ? { params: a.params } : {}) } }])
  }, [seat])

  const letTimePass = useCallback((seconds: number): void => {
    if (pending.current) return
    pending.current = true
    follow.current = false
    setRefusal(null)
    setMoves(m => [...m, { seat, afterSeconds: Math.max(0, Math.min(604800, Math.ceil(seconds))), action: { type: '$tick' } }])
  }, [seat])

  return {
    response, letTimePass, loading, moves, seat, setSeat: (n: number) => { follow.current = false; setSeat(n) }, play, refusal, error, diagnostics, seed,
    stepBack: () => { pending.current = false; follow.current = true; setRefusal(null); setMoves(m => m.slice(0, -1)) },
    startAgain: () => { pending.current = false; follow.current = true; setRefusal(null); setMoves([]) },
    load: (sd: number, mv: PlayedMove[]) => { pending.current = false; follow.current = true; setRefusal(null); setSeed(sd); setMoves(mv) },
    newShuffle: () => { pending.current = false; follow.current = true; setRefusal(null); setMoves([]); setSeed(s => s + 1) },
  }
}
