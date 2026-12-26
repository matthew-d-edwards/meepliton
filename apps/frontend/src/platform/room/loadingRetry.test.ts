import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GAME_LOADING, isLoading, quietRetry } from './loadingRetry'

describe('quietRetry', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('knows the refusal inside a hub error', () => {
    expect(isLoading(new Error(`An unexpected error occurred invoking 'GetState' on the server. HubException: ${GAME_LOADING}`))).toBe(true)
    expect(isLoading(new Error('Room not found.'))).toBe(false)
  })

  it('sends again once per delay, then gives up so the message can be shown', () => {
    const retry = quietRetry([10, 20])
    const send = vi.fn()
    expect(retry.later(send)).toBe(true)
    vi.advanceTimersByTime(10)
    expect(retry.later(send)).toBe(true)
    vi.advanceTimersByTime(20)
    expect(retry.later(send)).toBe(false)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('keeps one waiting, the latest, and a reset forgets it', () => {
    const retry = quietRetry([10])
    const first = vi.fn(), second = vi.fn(), third = vi.fn()
    retry.later(first, true)
    retry.later(second, true)
    vi.advanceTimersByTime(10)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledOnce()
    retry.later(third, true)
    retry.reset()
    vi.advanceTimersByTime(100)
    expect(third).not.toHaveBeenCalled()
  })
})
