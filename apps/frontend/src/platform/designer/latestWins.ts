/** A job says `true` when the server was too busy for it; `giveUp` tells it that this is the last try. */
export type Job = (giveUp: boolean) => Promise<boolean>

const WAITS_MS = [500, 1000, 2000, 4000, 8000]

/** One request on its way and one waiting, the latest; a busy server is waited out before the latest is sent. */
export function latestWins(waits: readonly number[] = WAITS_MS) {
  let next: Job | null = null
  let running = false
  async function drain() {
    running = true
    for (let tries = 0; next;) {
      const job: Job = next
      next = null
      if (await job(tries >= waits.length)) {
        next ??= job
        await new Promise(done => setTimeout(done, waits[tries++]))
      } else tries = 0
    }
    running = false
  }
  return {
    put(job: Job) { next = job; if (!running) void drain() },
    /** Forgets the one waiting. */
    stop() { next = null },
  }
}
