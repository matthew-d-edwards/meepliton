import { describe, expect, it } from 'vitest'
import { winnersWord } from './GameOverPanel'

describe('the word for who won', () => {
  it('is a tie when several win who are not a team', () => {
    expect([winnersWord([], false), winnersWord(['a'], false), winnersWord(['a', 'b'], false), winnersWord(['a', 'b'], true)])
      .toEqual(['Draw', 'Winner', 'Tie', 'Winners'])
  })
})
