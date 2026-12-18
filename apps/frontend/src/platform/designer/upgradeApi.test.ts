import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameDefinition } from '../../engine/types'
import { ApiError, designerApi, isOlder, upgraded } from './api'

const def = (v: number): GameDefinition => ({ schemaVersion: v, meta: { name: 'T' } }) as unknown as GameDefinition
const reply = (status: number, body: unknown): void => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ status, ok: status < 400, json: async () => body })))
}
afterEach(() => vi.unstubAllGlobals())

describe('bringing an older definition up to date', () => {
  it('asks only when the version is below the current one', async () => {
    expect(isOlder(def(3))).toBe(true)
    expect(isOlder(def(5))).toBe(false)
    reply(200, { definition: def(5), from: 3, to: 5 })
    expect(await upgraded(def(5))).toEqual(def(5))
    expect(fetch).not.toHaveBeenCalled()
  })
  it('posts the definition and takes the answer', async () => {
    reply(200, { definition: def(5), from: 3, to: 5 })
    expect(await upgraded(def(3))).toEqual(def(5))
    const [url, init] = (fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0]
    expect(url).toBe('/api/designer/upgrade')
    expect(JSON.parse(init.body as string)).toEqual({ definition: def(3) })
  })
  it('turns a refusal into an ApiError with its problem list', async () => {
    reply(400, { message: 'That definition cannot be brought up to date.', diagnostics: [{ severity: 'error', path: 'x', message: 'bad' }] })
    const e = await designerApi.upgrade(def(3)).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ApiError)
    expect((e as ApiError).diagnostics[0].message).toBe('bad')
  })
})
