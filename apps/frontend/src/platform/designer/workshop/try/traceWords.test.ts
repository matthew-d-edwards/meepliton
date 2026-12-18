// Real preview traces (captured from POST /api/designer/preview on the example games) turned into plain lines.
import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import type { TraceEntry } from '../previewApi'
import { lastMoveTrace } from '../TryTable'
import { traceWords } from './traceWords'
import crazy from './fixtures/crazy-eights.json'
import checkers from './fixtures/checkers.json'
import snakes from './fixtures/snakes-and-ladders.json'
import brownout from './fixtures/brownout.json'
import coinRush from './fixtures/pig-coin-rush.json'
import dominoes from './fixtures/dominoes.json'

interface Fx { content: unknown; trace: TraceEntry[] }
const run = (fx: Fx): ReturnType<typeof traceWords> => traceWords(fx.content as GameDefinition, fx.trace)
const texts = (fx: Fx): string[] => run(fx).map(l => l.text)

describe('traceWords', () => {
  it('crazy eights: each move is one line, naming the player and the move, opening the action', () => {
    const lines = run(crazy as Fx)
    expect(lines).toHaveLength(10)
    expect(lines[0]).toMatchObject({ kind: 'move', text: 'Player 1: Play an 8', path: null, ruleId: 'playEight' })
    expect(lines[1].text).toBe('Player 2: Play')
    expect(lines[3].text).toBe('Player 2: Draw a card')
  })
  it('checkers: a held turn and its end are said as asking and ending, without ids', () => {
    expect(texts(checkers as Fx).slice(0, 3)).toEqual(['Player 1: Move', 'Player 1 can end the turn', 'Player 1 ended the turn'])
    expect(texts(checkers as Fx)).toContain('Player 1 ended the turn')
  })
  it('snakes and ladders: the rule that fired is named and opens that rule', () => {
    const rule = run(snakes as Fx).find(l => l.kind === 'rule')
    expect(rule).toMatchObject({ text: 'Rule: jump', ruleId: 'jump', path: null })
  })
  it('brownout: entering a stage reads as the stage label', () => {
    const step = run(brownout as Fx).find(l => l.kind === 'step')
    expect(step?.text).toBe('Now: Bidding')
    expect(step?.text).not.toMatch(/phases|\[/)
  })
  it('dominoes: only the last move is listed when lastMoveTrace picks it', () => {
    const fx = dominoes as Fx
    const last = traceWords(fx.content as GameDefinition, lastMoveTrace(fx.trace))
    expect(last).toEqual([expect.objectContaining({ kind: 'move', text: 'Player 2: Play a tile' })])
  })
  it('a game that extends another: names come from the server sentence, not from an index into the editor\'s own actions', () => {
    const lines = run(coinRush as Fx)
    expect(lines[0].text).toBe('Player 1: Roll the die')
    expect(lines[0].path).toBeNull()
  })
  it('never shows ids, paths or JSON', () => {
    for (const fx of [crazy, checkers, snakes, brownout, dominoes, coinRush] as Fx[])
      for (const t of texts(fx)) expect(t).not.toMatch(/[a-z][A-Z]|\[\d|\{|"|=>|\w+\.\w+/)
  })
  it('says a refusal, a game end and a draw', () => {
    const def = (crazy as Fx).content as GameDefinition
    const e = (step: TraceEntry['step'], kind: string, text: string): TraceEntry => ({ index: 0, seat: 0, step, kind, ruleId: null, path: null, text })
    expect(traceWords(def, [e('check', 'refused', 'Refused: It is not your turn.')])[0]).toMatchObject({ kind: 'refused', text: 'Not allowed: It is not your turn.' })
    expect(traceWords(def, [e('finish', 'gameOver', 'The game ended. Winner: Player 2.')])[0].text).toBe('Game over. Won by Player 2')
    expect(traceWords(def, [e('finish', 'gameOver', 'The game ended in a draw.')])[0].text).toBe('Game over. A draw')
  })
})
