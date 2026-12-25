import { describe, expect, it } from 'vitest'
import { ApiError } from './api'
import { whenNotBusy } from './useDefinitionEditor'

describe('a save the server is too busy for', () => {
  const busy = (times: number) => {
    let left = times
    return async () => { if (left-- > 0) throw new ApiError(429, 'busy'); return 'saved' }
  }
  it('is tried again until it is taken', async () => {
    await expect(whenNotBusy(busy(3), [0, 0, 0])).resolves.toBe('saved')
  })
  it('is given up after the last wait, and any other failure at once', async () => {
    await expect(whenNotBusy(busy(3), [0, 0])).rejects.toThrow('busy')
    let sent = 0
    await expect(whenNotBusy(async () => { sent++; throw new ApiError(500, 'broken') }, [0])).rejects.toThrow('broken')
    expect(sent).toBe(1)
  })
})
