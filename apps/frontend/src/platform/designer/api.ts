// Typed client for /api/designer (docs/specs/engine-core-format.md section 5).
import type { DefinitionDetail, DefinitionSummary, DefinitionVisibility, Diagnostic, GameDefinition, TableSetupRequest } from '../../engine/types'

export class ApiError extends Error {
  readonly status: number
  readonly diagnostics: Diagnostic[]
  constructor(status: number, message: string, diagnostics: Diagnostic[] = []) {
    super(message)
    this.status = status
    this.diagnostics = diagnostics
  }
}

const BASE = '/api/designer'


async function request<T>(method: string, path: string, body?: unknown, keepalive?: boolean): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    keepalive,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  let payload: unknown = null
  try { payload = await res.json() } catch { /* empty body */ }
  if (!res.ok) {
    const diagnostics = readDiagnostics(payload)
    const message = diagnostics[0]?.message ?? readMessage(payload) ?? `Request failed (${res.status})`
    throw new ApiError(res.status, message, diagnostics)
  }
  return payload as T
}

function readDiagnostics(p: unknown): Diagnostic[] {
  if (p && typeof p === 'object' && Array.isArray((p as { diagnostics?: unknown }).diagnostics)) {
    return (p as { diagnostics: Diagnostic[] }).diagnostics
  }
  return []
}

function readMessage(p: unknown): string | null {
  if (p && typeof p === 'object') {
    const o = p as { message?: unknown; error?: unknown; title?: unknown }
    for (const v of [o.message, o.error, o.title]) if (typeof v === 'string') return v
  }
  return null
}

export interface ValidateResult { diagnostics: Diagnostic[]; normalized: GameDefinition | null }
export interface SaveResult { revision: number; diagnostics: Diagnostic[] }
export interface PlayResult { roomId: string; joinCode: string }

export const designerApi = {
  list: () => request<DefinitionSummary[]>('GET', '/definitions'),
  create: (input: { name?: string; templateId?: string }) => request<{ id: string }>('POST', '/definitions', input),
  get: (id: string) => request<DefinitionDetail>('GET', `/definitions/${encodeURIComponent(id)}`),
  /** `keepalive`: sent as the page closes; a browser only finishes a small one (64 KB). */
  save: (id: string, content: GameDefinition, revision: number, keepalive?: boolean) =>
    request<SaveResult>('PUT', `/definitions/${encodeURIComponent(id)}`, { content, revision }, keepalive),
  remove: (id: string) => request<void>('DELETE', `/definitions/${encodeURIComponent(id)}`),
  validate: (content: GameDefinition) => request<ValidateResult>('POST', '/validate', { content }),
  setSharing: (id: string, body: { visibility: DefinitionVisibility; allowCopy: boolean }) =>
    request<void>('PUT', `/definitions/${encodeURIComponent(id)}/sharing`, body),
  /** Where the game being edited uses one of its pictures. */
  pictureUses: (content: unknown, name: string) => request<{ uses: string[]; usesCount: number; mayBeUsedByRules: boolean }>('POST', '/picture-uses', { content, name }),
  /** `setup` (section 16.4) is sent only when the host was asked to set up the table. */
  play: (id: string, setup?: TableSetupRequest) =>
    request<PlayResult>('POST', `/definitions/${encodeURIComponent(id)}/play`, setup),
}
