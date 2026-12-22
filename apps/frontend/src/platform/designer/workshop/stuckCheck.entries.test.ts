import { describe, expect, it } from 'vitest'
import type { GameDefinition, SimulationReport } from '../../../engine/types'
import { checkEntries, type StuckCheck } from './stuckCheck'

const blank = { schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], vars: [], actions: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] } as unknown as GameDefinition
const limited = (): StuckCheck => ({ state: 'done', runs: [{ players: 2, report: { games: 30, deadEnds: 0, limitHits: 30, ruleErrors: [] } as unknown as SimulationReport }] })

describe('what the bar counts from the check', () => {
  it('does not list a limit again when a listed problem already says why (a game with no end)', () => {
    expect(checkEntries(limited(), blank)).toEqual([])
  })
})
