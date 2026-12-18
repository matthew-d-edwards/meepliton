import { describe, expect, it } from 'vitest'
import { buildSnippet, formatExpiry, formatLastUsed, maskToken, mcpUrl, nextRadioIndex } from './tokens'

const now = new Date('2026-01-01T00:00:00Z')

describe('tokens helpers', () => {
  it('builds the mcp url without double slashes', () => {
    expect(mcpUrl('https://x.test/')).toBe('https://x.test/api/mcp')
  })
  it('builds a snippet with url and bearer header', () => {
    const s = JSON.parse(buildSnippet('https://x.test/api/mcp', 'DUMMY')) as {
      mcpServers: { meepliton: { type: string; url: string; headers: { Authorization: string } } }
    }
    expect(s.mcpServers.meepliton.type).toBe('http')
    expect(s.mcpServers.meepliton.url).toBe('https://x.test/api/mcp')
    expect(s.mcpServers.meepliton.headers.Authorization).toBe('Bearer DUMMY')
  })
  it('masks a token', () => {
    expect(maskToken('abcdefghijklmnopqrstuvwxyz')).toBe('abcdefghijkl…')
  })
  it('formats expiry', () => {
    expect(formatExpiry('2025-12-31T00:00:00Z', now)).toBe('Expired')
    expect(formatExpiry('2026-01-02T00:00:00Z', now)).toBe('1 day left')
    expect(formatExpiry('2026-01-11T00:00:00Z', now)).toBe('10 days left')
    expect(formatExpiry('nope', now)).toBe('')
  })
  it('formats last used', () => {
    expect(formatLastUsed(null, now)).toBe('Never used')
    expect(formatLastUsed('2025-12-31T23:30:00Z', now)).toBe('30 min ago')
    expect(formatLastUsed('2025-12-31T20:00:00Z', now)).toBe('4 h ago')
    expect(formatLastUsed('2025-12-25T00:00:00Z', now)).toBe('7 d ago')
  })
  it('moves radio selection with arrows and wraps', () => {
    expect(nextRadioIndex('ArrowRight', 2, 3)).toBe(0)
    expect(nextRadioIndex('ArrowLeft', 0, 3)).toBe(2)
    expect(nextRadioIndex('End', 0, 3)).toBe(2)
    expect(nextRadioIndex('a', 0, 3)).toBeNull()
  })
})
