/** What the server says when it will not load a game just now: the answer is to ask again shortly. */
export const GAME_LOADING = 'The game is being loaded. Try again in a moment.'

export const isLoading = (e: unknown) => String(e).includes(GAME_LOADING)

/** Puts a refused request off and sends it again: one at a time, the latest wins. */
export function quietRetry(delays: number[]) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let tries = 0
  return {
    /** A new request, or an answer: whatever was waiting is forgotten. */
    reset() { clearTimeout(timer); tries = 0 },
    /** Sends `again` later. False when the delays are used up, unless `forever` repeats the last one. */
    later(again: () => void, forever = false) {
      if (!forever && tries >= delays.length) return false
      clearTimeout(timer)
      timer = setTimeout(again, delays[Math.min(tries, delays.length - 1)])
      tries++
      return true
    },
    get tries() { return tries },
  }
}
