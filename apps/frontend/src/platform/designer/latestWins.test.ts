import { describe, expect, it } from 'vitest'
import { latestWins } from './latestWins'

const settle = () => new Promise(done => setTimeout(done, 20))

describe('requests while editing fast', () => {
  it('are one on its way and one waiting, the latest', async () => {
    const queue = latestWins()
    const sent: number[] = []
    let release = () => {}
    const job = (n: number) => async () => { sent.push(n); if (n === 1) await new Promise<void>(done => { release = done }); return false }
    ;[1, 2, 3, 4].forEach(n => queue.put(job(n)))
    expect(sent).toEqual([1])
    release()
    await settle()
    expect(sent).toEqual([1, 4])
  })
  it('wait out a busy server, then say it is the last try', async () => {
    const queue = latestWins([0, 0])
    const tries: boolean[] = []
    queue.put(async giveUp => { tries.push(giveUp); return !giveUp })
    await settle()
    expect(tries).toEqual([false, false, true])
  })
})
