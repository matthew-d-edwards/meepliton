// Try it: the designer plays every seat. The whole list of moves is replayed by the preview endpoint each time, so the
// server stays the only place that knows the rules. A refused move is dropped from the list and its reason is kept.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Diagnostic, GameDefinition } from '../../engine/types'
import { latestWins } from './latestWins'
import { PreviewResponse, Variant, fetchPreview, seatPlayerId, variantBody } from './previewApi'

export interface PlayedMove { seat: number; afterSeconds?: number; action: { type: string; params?: Record<string, unknown> } }
export interface Refusal { id: number; reason: string }

export interface TryState {
  response: PreviewResponse | null
  loading: boolean
  moves: PlayedMove[]
  seat: number
  setSeat: (n: number) => void
  play: (action: unknown) => void
  stepBack: () => void
  startAgain: () => void
  newShuffle: () => void
  refusal: Refusal | null
  /** The game changed and a move made so far is no longer allowed, so play started again. */
  restarted: boolean
  dismiss: () => void
  error: string | null
  diagnostics: Diagnostic[]
  seed: number
}

/** After this seat has chosen: the next one round the table that has not; NaN when there is none, or it has not. */
export function nextChooser(r: PreviewResponse, seat: number): number {
  const { activePlayerIds = [], submittedPlayerIds = [] } = r.views['0'] ?? {}
  if (!submittedPlayerIds.includes(seatPlayerId(seat))) return NaN
  const waiting = (n: number) => activePlayerIds.includes(seatPlayerId(n)) && !submittedPlayerIds.includes(seatPlayerId(n))
  return Array.from({ length: r.players }, (_, i) => (seat + i + 1) % r.players).find(waiting) ?? NaN
}

function json0(def: GameDefinition | null): string { return def ? JSON.stringify(def) : '' }

/** `keep`: where the game played so far is kept, so a reload goes on with it. */
export function useTry(def: GameDefinition | null, enabled: boolean, players: number, variant?: Variant, keep?: string): TryState {
  const [kept] = useState(() => {
    const was = JSON.parse((keep && sessionStorage.getItem(keep)) || 'null') as { moves: PlayedMove[]; seed: number; players: number } | null
    return was?.players === players ? was : { moves: [], seed: was?.seed ?? 1 }
  })
  const [moves, setMoves] = useState<PlayedMove[]>(kept.moves)
  const [seed, setSeed] = useState(kept.seed)
  useEffect(() => { if (keep) sessionStorage.setItem(keep, JSON.stringify({ moves, seed, players })) }, [keep, moves, seed]) // eslint-disable-line react-hooks/exhaustive-deps
  const [seat, setSeat] = useState(0)
  const [response, setResponse] = useState<PreviewResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [restarted, setRestarted] = useState(false)
  const lastJson = useRef(json0(def))
  const seated = useRef(players)
  const [error, setError] = useState<string | null>(null)
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([])
  const seq = useRef(0)
  // One preview on its way at a time: the server counts an abandoned one as still running.
  const [previews] = useState(() => latestWins())
  const refusalId = useRef(0)
  const follow = useRef(true)
  /** Whose turn it was when last answered. */
  const turn = useRef<string | null | undefined>(undefined)
  /** True from a click until the server has answered, so a quick second click cannot be sent as the wrong seat. */
  const pending = useRef(false)
  const json = json0(def)
  const vjson = JSON.stringify(variantBody(variant))

  useEffect(() => {
    if (!enabled || !def) return
    // Moves made by one number of players say nothing about another.
    if (seated.current !== players) { seated.current = players; if (moves.length) { setMoves([]); setRefusal(null); return } }
    const mine = ++seq.current
    if (lastJson.current !== json) { lastJson.current = json; follow.current = true; setRestarted(false); setRefusal(null) }
    const handle = window.setTimeout(() => previews.put(async giveUp => {
      if (mine !== seq.current) return false
      setLoading(true)
      try {
        const out = await fetchPreview({ content: def, seed, players, actions: moves, viewSeat: Math.min(seat, players - 1), ...variantBody(variant) })
        if (mine !== seq.current) return false
        if (!out.ok && out.status === 429 && !giveUp) return true
        const fresh = pending.current
        pending.current = false
        setLoading(false)
        if (!out.ok) { setError(out.message); setDiagnostics(out.diagnostics); return false }
        setError(null); setDiagnostics(out.response.diagnostics ?? [])
        const r = out.response
        if (r.rejection) {
          const keep = Math.max(0, r.rejection.index)
          if (fresh) { refusalId.current++; setRefusal({ id: refusalId.current, reason: r.rejection.reason }) }
          else setRestarted(true)
          setMoves(m => (fresh ? m.slice(0, keep) : []))
          return false
        }
        setResponse(r)
        if (follow.current) {
          // The seat is the designer's: it moves only when the turn does, or (choosing all at once) to who has yet to choose.
          const cur = r.views['0']?.currentPlayerId
          const to = cur !== turn.current ? Number(/^seat-(\d+)$/.exec(cur ?? '')?.[1] ?? NaN) : nextChooser(r, Math.min(seat, r.players - 1))
          if (to < r.players) setSeat(to)
          turn.current = cur
          follow.current = false
        }
      } catch {
        if (mine === seq.current) { pending.current = false; setLoading(false); setError('The table could not be drawn.') }
      }
      return false
    }), 120)
    return () => window.clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, json, seed, players, moves, vjson])

  useEffect(() => () => previews.stop(), [previews])

  const play = useCallback((action: unknown): void => {
    const a = action as PlayedMove['action']
    if (!a || typeof a.type !== 'string' || pending.current) return
    pending.current = true
    follow.current = true
    setRefusal(null); setRestarted(false)
    setMoves(m => [...m, { seat, action: { type: a.type, ...(a.params ? { params: a.params } : {}) } }])
  }, [seat])

  return {
    response, loading, moves, restarted, dismiss: () => setRestarted(false), seat, setSeat: (n: number) => { follow.current = false; setSeat(n) }, play, refusal, error, diagnostics, seed,
    stepBack: () => { pending.current = false; follow.current = true; setRefusal(null); setRestarted(false); setMoves(m => m.slice(0, -1)) },
    startAgain: () => { pending.current = false; follow.current = true; turn.current = undefined; setRefusal(null); setRestarted(false); setMoves([]) },
    newShuffle: () => { pending.current = false; follow.current = true; turn.current = undefined; setRefusal(null); setRestarted(false); setMoves([]); setSeed(s => s + 1) },
  }
}
