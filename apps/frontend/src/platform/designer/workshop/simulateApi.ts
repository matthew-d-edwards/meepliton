// The simulate endpoint (POST /api/designer/simulate), with a way to cancel it. It returns counts only: no seed and no
// list of moves, so a stuck game it found cannot be replayed from its answer (see stuckCheck.ts for how "Show me one" works).
import type { Diagnostic, GameDefinition, SimulationReport } from '../../../engine/types'
import { Variant, variantBody } from './previewApi'

export type SimOutcome =
  | { ok: true; report: SimulationReport }
  | { ok: false; status: number; message: string; diagnostics: Diagnostic[] }

export async function fetchSimulate(content: GameDefinition, players: number, games: number, variant: Variant | undefined, signal: AbortSignal): Promise<SimOutcome> {
  let res: Response
  try {
    res = await fetch('/api/designer/simulate', {
      method: 'POST', credentials: 'include', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, players, games, ...variantBody(variant) }),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    return { ok: false, status: 0, message: 'No connection.', diagnostics: [] }
  }
  let payload: unknown = null
  try { payload = await res.json() } catch { /* empty */ }
  if (res.ok) return { ok: true, report: payload as SimulationReport }
  const p = (payload ?? {}) as { diagnostics?: Diagnostic[]; message?: string }
  return { ok: false, status: res.status, message: p.message ?? p.diagnostics?.[0]?.message ?? `Check failed (${res.status})`, diagnostics: p.diagnostics ?? [] }
}
