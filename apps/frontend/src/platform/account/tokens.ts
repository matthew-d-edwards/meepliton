export interface TokenRow {
  id: string
  name: string
  prefix: string
  createdAt: string
  expiresAt: string
  lastUsedAt: string | null
}

export interface CreatedToken {
  id: string
  name: string
  prefix: string
  expiresAt: string
  token: string
}

export const EXPIRY_OPTIONS = [30, 90, 365] as const
export type ExpiryDays = (typeof EXPIRY_OPTIONS)[number]
export const MAX_TOKENS = 5
export const NAME_MAX = 60

const DAY_MS = 86_400_000

export function mcpUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/api/mcp`
}

/** JSON config for an MCP client using HTTP transport with a bearer header. */
export function buildSnippet(url: string, token: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        meepliton: {
          type: 'http',
          url,
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    null,
    2,
  )
}

/** Hides everything after the prefix, for display or screenshots. */
export function maskToken(token: string, visible = 12): string {
  return token.slice(0, visible) + '…'
}

export function formatExpiry(iso: string, now: Date = new Date()): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  const days = Math.ceil((t - now.getTime()) / DAY_MS)
  if (days <= 0) return 'Expired'
  if (days === 1) return '1 day left'
  if (days < 60) return `${days} days left`
  return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function formatLastUsed(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'Never used'
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return 'Never used'
  const mins = Math.floor((now.getTime() - t) / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days} d ago`
  return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/** Moves a radio selection by arrow key; returns the new index or null if the key is not handled. */
export function nextRadioIndex(key: string, index: number, count: number): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}
