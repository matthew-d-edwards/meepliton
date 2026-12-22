// The preview endpoint (POST /api/designer/preview). The whole wire shape lives in this one file.
import type { CustomView, Diagnostic, GameDefinition, OptionValue } from '../../../engine/types'
import { ApiError } from '../api'
import { phaseScript } from '../../../engine/phaseRules'

export interface PreviewRequest {
  content: GameDefinition
  players?: number
  seed?: number | string
  actions?: { seat: number; afterSeconds?: number; action: { type: string; params?: Record<string, unknown> } }[]
  viewSeat?: number
  /** Section 16: the variant to look at. Preview and simulate take the same two fields as "play". */
  options?: Record<string, OptionValue>
  expansions?: string[]
}

/** The variant being looked at: option values and the add-ons ticked. */
export interface Variant { options: Record<string, OptionValue>; expansions: string[] }

/** Only the fields that carry something, so a game without options sends exactly what it always did. */
export function variantBody(v: Variant | undefined): Pick<PreviewRequest, 'options' | 'expansions'> {
  if (!v) return {}
  return {
    ...(Object.keys(v.options).length > 0 ? { options: v.options } : {}),
    ...(v.expansions.length > 0 ? { expansions: v.expansions } : {}),
  }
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
  /** The virtual clock after the last move (ISO time). */
  now?: string
  /** What the rules did for each move, in order. `index` is the position of the move in the request. */
  trace?: TraceEntry[]
  /** For every seat and action: can it be done now, and if not, why. */
  explain?: ExplainEntry[]
}

export type TraceStep = 'check' | 'do' | 'react' | 'settle' | 'advance' | 'finish'

export interface TraceEntry {
  index: number
  seat: number
  step: TraceStep
  kind: string
  ruleId: string | null
  /** Where in the game this came from, e.g. `actions[0].effect`. */
  path: string | null
  text: string
}

export interface ExplainEntry {
  seat: number
  action: string
  label: string
  available: boolean
  kind: string | null
  reason: string | null
  path: string | null
  ruleId: string | null
  param: string | null
  text: string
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

/**
 * A stage with no moves is a to-do, not an error: the table is still drawn. The copy sent to be drawn gives such a stage one move that
 * does nothing; the saved game is untouched.
 */
export function previewable(def: GameDefinition): GameDefinition {
  const empty = def.phases.filter(p => (p.actions ?? []).length === 0 && phaseScript(p, 'entered') === undefined)
  if (empty.length === 0) return def
  const id = def.actions.some(a => a.id === 'todo') ? '$todo' : 'todo'
  return {
    ...def,
    actions: [...def.actions, { id, label: 'No moves yet', params: [], require: [], effect: [] }],
    phases: def.phases.map(p => (empty.includes(p) ? { ...p, actions: [id] } : p)),
  }
}
