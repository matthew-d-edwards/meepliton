// Try it: the designer plays every seat. The whole list of moves is replayed by the preview endpoint each time, so the
// server stays the only place that knows the rules. A refused move is dropped from the list and its reason is kept.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Diagnostic, GameDefinition } from '../../../engine/types'
import { PreviewResponse, Variant, fetchPreview, variantBody } from './previewApi'
import { forPreview, withoutHidden } from './try/freeMove'

export interface PlayedMove { seat: number; afterSeconds?: number; action: { type: string; params?: Record<string, unknown> } }
export interface Refusal { id: number; reason: string }

export interface TryState {
  response: PreviewResponse | null
  loading: boolean
  moves: PlayedMove[]
  seat: number
  setSeat: (n: number) => void
  play: (action: unknown) => void
  /** Make the last move this one instead (a designer's free move that became a real move). */
  swapLast: (type: string) => void
  /** Move the game's clock on and let anything that is due go off. */
  letTimePass: (seconds: number) => void
  stepBack: () => void
  startAgain: () => void
  newShuffle: () => void
  /** Replay a game that was found elsewhere (the stuck check): same shuffle, same moves. */
  load: (seed: number, moves: PlayedMove[]) => void
  /** The game as it was left before a reload (same game, same settings), or null. */
  saved: () => { seed: number; moves: PlayedMove[] } | null
  refusal: Refusal | null
  /** Set when the game changed and the moves made so far were replayed only up to the first one that is no longer allowed. */
  dropped: { kept: number; total: number; /** The move that was refused and why. */ why?: string } | null
  error: string | null
  diagnostics: Diagnostic[]
  seed: number
}

const SAVE = 'meepliton.try.'

/** A short fingerprint of some text (to tell one game and its settings from another). */
export function hashText(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return h.toString(36)
}

/** Survives a reload of the page (not a new tab): one game per key, which names the game and everything that decides how it plays. */
function readSaved(key: string | null): { seed: number; moves: PlayedMove[] } | null {
  if (!key) return null
  try {
    const v = JSON.parse(sessionStorage.getItem(SAVE + key) ?? 'null') as { seed?: unknown; moves?: unknown } | null
    return v && typeof v.seed === 'number' && Array.isArray(v.moves) ? { seed: v.seed, moves: v.moves as PlayedMove[] } : null
  } catch { return null }
}

function json0(def: GameDefinition | null): string { return def ? JSON.stringify(def) : '' }

export function useTry(def: GameDefinition | null, enabled: boolean, players: number, variant?: Variant, saveKey: string | null = null): TryState {
  const [moves, setMoves] = useState<PlayedMove[]>([])
  const [seed, setSeed] = useState(1)
  const [seat, setSeat] = useState(0)
  const [response, setResponse] = useState<PreviewResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [dropped, setDropped] = useState<TryState['dropped']>(null)
  const lastJson = useRef(json0(def))
  const [error, setError] = useState<string | null>(null)
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([])
  const seq = useRef(0)
  const ctrl = useRef<AbortController | null>(null)
  const refusalId = useRef(0)
  const follow = useRef(true)
  /** True from a click until the server has answered, so a quick second click cannot be sent as the wrong seat. */
  const pending = useRef(false)
  /** The game just put back from storage: not written again until the state shows it. */
  const restored = useRef<{ seed: number; moves: PlayedMove[] } | null>(null)
  const json = json0(def)
  const vjson = JSON.stringify(variantBody(variant))

  useEffect(() => {
    if (!enabled || !def) return
    const mine = ++seq.current
    if (lastJson.current !== json) { lastJson.current = json; follow.current = true; setDropped(null); setRefusal(null) }
    const handle = window.setTimeout(() => {
      ctrl.current?.abort()
      const c = new AbortController()
      ctrl.current = c
      setLoading(true)
      const sent = forPreview(def, moves)
      fetchPreview({ content: sent.def, seed, players, actions: moves, viewSeat: Math.min(seat, players - 1), ...variantBody(variant) }, c.signal).then(out => {
        if (mine !== seq.current) return
        const fresh = pending.current
        pending.current = false
        setLoading(false)
        if (!out.ok) { setError(out.message); setDiagnostics(out.diagnostics); return }
        setError(null); setDiagnostics(out.response.diagnostics ?? [])
        const r = withoutHidden(out.response, sent.hidden)
        if (r.rejection) {
          const keep = Math.max(0, r.rejection.index)
          if (fresh) { refusalId.current++; setRefusal({ id: refusalId.current, reason: r.rejection.reason }) }
          else { const type = moves[keep]?.action.type; const name = def.actions.find(a => a.id === type)?.label; setDropped({ kept: keep, total: moves.length, why: `${name ? `${name}: ` : ''}${r.rejection.reason}` }) }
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

  useEffect(() => {
    if (!enabled || !saveKey) return
    const r = restored.current
    if (r && (r.seed !== seed || r.moves !== moves)) return
    restored.current = null
    try { sessionStorage.setItem(SAVE + saveKey, JSON.stringify({ seed, moves })) } catch { /* storage full or off: the game just does not survive a reload */ }
  }, [enabled, saveKey, seed, moves])

  const play = useCallback((action: unknown): void => {
    const a = action as PlayedMove['action']
    if (!a || typeof a.type !== 'string' || pending.current) return
    pending.current = true
    follow.current = true
    setRefusal(null); setDropped(null)
    setMoves(m => [...m, { seat, action: { type: a.type, ...(a.params ? { params: a.params } : {}) } }])
  }, [seat])

  const swapLast = useCallback((type: string): void => { setMoves(m => m.length === 0 ? m : [...m.slice(0, -1), { ...m[m.length - 1], action: { type } }]) }, [])

  const letTimePass = useCallback((seconds: number): void => {
    if (pending.current) return
    pending.current = true
    follow.current = false
    setRefusal(null)
    setMoves(m => [...m, { seat, afterSeconds: Math.max(0, Math.min(604800, Math.ceil(seconds))), action: { type: '$tick' } }])
  }, [seat])

  return {
    response, letTimePass, swapLast, loading, moves, dropped, seat, setSeat: (n: number) => { follow.current = false; setSeat(n) }, play, refusal, error, diagnostics, seed,
    stepBack: () => { pending.current = false; follow.current = true; setRefusal(null); setDropped(null); setMoves(m => m.slice(0, -1)) },
    startAgain: () => { pending.current = false; follow.current = true; setRefusal(null); setDropped(null); setMoves([]) },
    load: (sd: number, mv: PlayedMove[]) => { pending.current = false; follow.current = true; setRefusal(null); setDropped(null); restored.current = { seed: sd, moves: mv }; setSeed(sd); setMoves(mv) },
    saved: () => readSaved(saveKey),
    newShuffle: () => { pending.current = false; follow.current = true; setRefusal(null); setDropped(null); setMoves([]); setSeed(s => s + 1) },
  }
}
