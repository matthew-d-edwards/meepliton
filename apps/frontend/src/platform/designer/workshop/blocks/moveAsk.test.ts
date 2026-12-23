import { describe, expect, it } from 'vitest'
import { matchQuestion, turnQuestion } from './moveAsk'

describe('the prompt\u2019s questions', () => {
  it('writes match, which card and "if they can" with one answer, and whether the turn ends', () => {
    const q = matchQuestion(['suit', 'rank'], 'Trick')
    if (q.kind !== 'choice') throw new Error('not a choice')
    expect(q.options.map(o => o.label)).toEqual(['Any', 'Must match the suit of the first card in Trick, if they can', 'Must match the rank of the first card in Trick, if they can', 'Must match the suit or rank of the last card in Trick'])
    expect(q.options[1].set).toEqual({ match: ['suit'], at: 'first', ifCan: true })
    expect(turnQuestion.kind === 'choice' && turnQuestion.options.map(o => o.set)).toEqual([{ endsTurn: true }, { endsTurn: false }])
  })
})
