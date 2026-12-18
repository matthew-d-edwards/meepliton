// Typed client for /api/designer (docs/specs/engine-core-format.md section 5).
import type {
  AssetInfo, Catalog, DefinitionDetail, DefinitionMember, DefinitionSummary, DefinitionVisibility, Diagnostic, Expr, GameDefinition,
  OptionValue, SimulationReport, Stmt, TableSetupRequest,
} from '../../engine/types'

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

/** The definition format this build writes (engine-core-format 32.1 and 35). */
export const SCHEMA_VERSION = 5

export const ASSET_LIMITS = { maxFileBytes: 3 * 1024 * 1024, maxFiles: 120, maxTotalBytes: 40 * 1024 * 1024 } as const
export { assetUrl } from '../../games/custom/images'

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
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
export interface ParseResult { node: Expr | Stmt[] | null; diagnostics: Diagnostic[] }
export interface SaveResult { revision: number; diagnostics: Diagnostic[] }
export interface UpgradeResult { definition: GameDefinition; from: number; to: number }
export interface PlayResult { roomId: string; joinCode: string }

/** True when the definition states a version older than this build writes (anything else is left to validate). */
export function isOlder(def: GameDefinition): boolean {
  const v = (def as unknown as { schemaVersion?: unknown }).schemaVersion
  return typeof v === 'number' && v < SCHEMA_VERSION
}

/** The definition at the current version: asked of the server, and only when it is older. A refusal is an ApiError. */
export async function upgraded(def: GameDefinition): Promise<GameDefinition> {
  return isOlder(def) ? (await designerApi.upgrade(def)).definition : def
}

export const designerApi = {
  catalog: () => request<Catalog>('GET', '/catalog'),
  list: () => request<DefinitionSummary[]>('GET', '/definitions'),
  create: (input: { name?: string; templateId?: string }) => request<{ id: string }>('POST', '/definitions', input),
  /** The one place a stored definition comes in: a game saved in an older version is upgraded by the server. */
  get: async (id: string): Promise<DefinitionDetail> => {
    const detail = await request<DefinitionDetail>('GET', `/definitions/${encodeURIComponent(id)}`)
    return { ...detail, content: await upgraded(detail.content) }
  },
  upgrade: (definition: GameDefinition) => request<UpgradeResult>('POST', '/upgrade', { definition }),
  save: (id: string, content: GameDefinition, revision: number) =>
    request<SaveResult>('PUT', `/definitions/${encodeURIComponent(id)}`, { content, revision }),
  remove: (id: string) => request<void>('DELETE', `/definitions/${encodeURIComponent(id)}`),
  validate: (content: GameDefinition) => request<ValidateResult>('POST', '/validate', { content }),
  parse: (text: string, kind: 'expr' | 'script') => request<ParseResult>('POST', '/parse', { text, kind }),
  format: (node: Expr | Stmt[], kind: 'expr' | 'script') => request<{ text: string }>('POST', '/format', { node, kind }),
  /** `options` (section 16.2): the option values to test with; omitted when the game declares none. */
  simulate: (content: GameDefinition, players: number, games: number, options?: Record<string, OptionValue>) =>
    request<SimulationReport>('POST', '/simulate', options && Object.keys(options).length > 0 ? { content, players, games, options } : { content, players, games }),
  listAssets: (id: string) => request<AssetInfo[]>('GET', `/definitions/${encodeURIComponent(id)}/assets`),
  uploadAsset: async (id: string, file: File, name: string): Promise<AssetInfo> => {
    const form = new FormData()
    form.append('file', file)
    form.append('name', name)
    const res = await fetch(`${BASE}/definitions/${encodeURIComponent(id)}/assets`, { method: 'POST', credentials: 'include', body: form })
    let payload: unknown = null
    try { payload = await res.json() } catch { /* empty */ }
    if (!res.ok) throw new ApiError(res.status, readMessage(payload) ?? `Upload failed (${res.status})`, readDiagnostics(payload))
    return payload as AssetInfo
  },
  /** Replace an image's bytes in place: same id and name, so every reference keeps working. */
  replaceAsset: async (id: string, assetId: string, file: File): Promise<AssetInfo> => {
    const form = new FormData()
    form.append('file', file)
    const res = await fetch(`${BASE}/definitions/${encodeURIComponent(id)}/assets/${encodeURIComponent(assetId)}`, { method: 'PUT', credentials: 'include', body: form })
    let payload: unknown = null
    try { payload = await res.json() } catch { /* empty */ }
    if (!res.ok) throw new ApiError(res.status, readMessage(payload) ?? `Replacing failed (${res.status})`, readDiagnostics(payload))
    return payload as AssetInfo
  },
  deleteAsset: (id: string, assetId: string) =>
    request<void>('DELETE', `/definitions/${encodeURIComponent(id)}/assets/${encodeURIComponent(assetId)}`),
  setSharing: (id: string, body: { visibility: DefinitionVisibility; allowCopy: boolean }) =>
    request<void>('PUT', `/definitions/${encodeURIComponent(id)}/sharing`, body),
  listMembers: (id: string) => request<DefinitionMember[]>('GET', `/definitions/${encodeURIComponent(id)}/members`),
  addMember: (id: string, body: { email: string; role: 'editor' | 'tester' }) =>
    request<DefinitionMember>('POST', `/definitions/${encodeURIComponent(id)}/members`, body),
  removeMember: (id: string, userId: string) =>
    request<void>('DELETE', `/definitions/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`),
  /** `setup` (section 16.4) is sent only when the host was asked to set up the table. */
  play: (id: string, setup?: TableSetupRequest) =>
    request<PlayResult>('POST', `/definitions/${encodeURIComponent(id)}/play`, setup),
  /**
   * Make an expansion of `base` (section 16.3) using only the endpoints that exist:
   * create a blank game, then save it with `extends` set and empty sections.
   */
  makeExpansion: async (base: { id: string; name: string; minPlayers: number; maxPlayers: number }): Promise<{ id: string }> => {
    const name = `${base.name} add-on`
    const { id } = await request<{ id: string }>('POST', '/definitions', { name })
    const created = await request<DefinitionDetail>('GET', `/definitions/${encodeURIComponent(id)}`)
    const content: GameDefinition = {
      ...created.content,
      meta: { ...created.content.meta, name, description: `An add-on for ${base.name}.`, minPlayers: base.minPlayers, maxPlayers: base.maxPlayers },
      extends: base.id,
      components: [], zones: [], vars: [], phases: [], actions: [],
    }
    // Nothing from the blank starter may remain: an add-on's `view`, `style`, `result` and `setup` are laid over the base game's.
    delete content.setup; delete content.view; delete content.result; delete content.style; delete content.options; delete content.table
    content.rules = []; content.boards = []; content.functions = []; content.procedures = []; content.assets = []
    await request<SaveResult>('PUT', `/definitions/${encodeURIComponent(id)}`, { content, revision: created.revision })
    return { id }
  },
}
