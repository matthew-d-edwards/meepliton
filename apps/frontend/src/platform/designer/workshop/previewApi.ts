// The preview endpoint (POST /api/designer/preview). The whole wire shape lives in this one file.
import type { CustomView, Diagnostic, GameDefinition } from '../../../engine/types'
import { ApiError } from '../api'

export interface PreviewRequest {
  content: GameDefinition
  players?: number
  seed?: number | string
  actions?: { seat: number; action: { type: string; params?: Record<string, unknown> } }[]
  viewSeat?: number
}

export interface PreviewResponse {
  seed: number | string
  players: number
  applied: number
  rejection: { index: number; seat: number; reason: string } | null
  /** One view per seat, keyed "0", "1", ... Each view has that seat's own legal actions. */
  views: Record<string, CustomView>
  log: string[]
  over: boolean
  diagnostics: Diagnostic[]
  /** Empty for now; shown when the server starts filling them. */
  trace?: unknown[]
  explain?: unknown[]
}

/** The renderer is told who is looking with this id: the preview names its fake players `seat-N`. */
export const seatPlayerId = (seat: number): string => `seat-${seat}`

export type PreviewOutcome =
  | { ok: true; response: PreviewResponse }
  | { ok: false; diagnostics: Diagnostic[]; message: string; status: number }

export async function fetchPreview(req: PreviewRequest, signal?: AbortSignal): Promise<PreviewOutcome> {
  let res: Response
  try {
    res = await fetch('/api/designer/preview', {
      method: 'POST', credentials: 'include', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    return { ok: false, diagnostics: [], message: 'The table could not be drawn (no connection).', status: 0 }
  }
  let payload: unknown = null
  try { payload = await res.json() } catch { /* empty */ }
  if (res.ok) return { ok: true, response: payload as PreviewResponse }
  const p = (payload ?? {}) as { diagnostics?: Diagnostic[]; message?: string }
  const message = res.status === 429 ? 'Too many previews at once. Trying again shortly.'
    : res.status === 408 ? 'The preview took too long.'
    : res.status === 413 ? 'This game is too big to preview.'
    : p.message ?? (p.diagnostics?.[0]?.message ?? `Preview failed (${res.status})`)
  return { ok: false, diagnostics: p.diagnostics ?? [], message, status: res.status }
}

export { ApiError }
