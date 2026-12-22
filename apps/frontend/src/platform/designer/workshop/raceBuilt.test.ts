import { describe, expect, it } from 'vitest'
import { touching } from './blocks/movesOf'
import { builtRace } from './raceBuilt'
import { loadExamples } from '../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../engine/types'
import { addItem } from './palette/items'
import { placementsOf, settlePlacing } from './boardEdit/placing'
import { moveToBoard, otherBoards } from './boardEdit/boardMove'
import { applyFix, problemsOf } from './problemWords'
import * as C from './commands'
import { nameOf } from './model'

describe('a rule added from a piece\u2019s When', () => {
  const d = builtRace()
  const rule = d.rules![0]
  it('is listed under the piece and under the board, and titled by its sentence', () => {
    expect(touching(d, { kind: 'piece', id: d.components[0].id }).rules.map(r => r.id)).toEqual([rule.id])
    expect(touching(d, { kind: 'board', id: d.boards![0].id }).rules.map(r => r.id)).toEqual([rule.id])
    expect(nameOf(d, { kind: 'rule', id: rule.id })).toBe('When a piece reaches the last space of Track')
  })
})

const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v)

describe('to-dos', () => {
  it('"out of date" does not come back when a saved game is read with its keys sorted', () => {
    const d = builtRace()
    const perPlayer = settlePlacing({ ...d, components: d.components.map(c => ({ ...c, scope: 'player' as const })) }, d.components[0].id)
    expect(problemsOf(perPlayer, []).some(p => p.code === 'start-out-of-date')).toBe(false)
    const reloaded = { ...perPlayer, setup: sorted(perPlayer.setup) } as GameDefinition
    expect(problemsOf(reloaded, []).some(p => p.code === 'start-out-of-date')).toBe(false)
  })
  it('a piece whose start is really out of date still says so, and Update clears it', () => {
    const d = builtRace()
    const stale = { ...d, components: d.components.map(c => ({ ...c, scope: 'player' as const })) }
    const p = problemsOf(stale, []).find(x => x.code === 'start-out-of-date')
    expect(p).toBeTruthy()
    expect(problemsOf(applyFix(stale, p!)!.def, []).some(x => x.code === 'start-out-of-date')).toBe(false)
  })
})

describe('no problem line shows a code name', () => {
  const lines = (d: GameDefinition): string[] => problemsOf(d, []).flatMap(p => [p.sentence, p.thing, p.text, p.fix?.label ?? ''])
  const code = /[a-z][A-Z]|\b[a-z]+\d+\b|#\d/
  for (const [id, def] of loadExamples()) it(`${id}`, () => { for (const l of lines(def as GameDefinition)) expect(l).not.toMatch(code) })
  it('a race built from the palette, before and after its Track is replaced', () => {
    const d = builtRace()
    for (const l of lines(d)) expect(l).not.toMatch(code)
    const two = (addItem(d, 'track') as { def: GameDefinition }).def
    const gone = C.deleteThing(two, { kind: 'board', id: d.boards![0].id })!.def
    for (const l of [...lines(two), ...lines(gone)]) expect(l).not.toMatch(code)
  })
})

describe('a fix says what it did', () => {
  it('"Pass after each move" tells the move changed', () => {
    const d = builtRace()
    const withMove = { ...d, actions: [{ id: 'roll', label: 'Roll', effect: [] }], phases: d.phases.map(p => ({ ...p, actions: ['roll'] })) } as unknown as GameDefinition
    const p = problemsOf(withMove, []).find(x => x.fix?.kind === 'passTurn')
    expect(p).toBeTruthy()
    expect(applyFix(withMove, p!)!.message).toBe('Added \u201Cpass the turn\u201D to Roll.')
    expect(applyFix(withMove, p!)!.flash).toEqual(['action:roll'])
  })
})

describe('replacing a board', () => {
  it('moves the pieces and the rules to the other board, and the old one goes', () => {
    const d = builtRace()
    const from = d.boards![0].id
    const two = (addItem(d, 'track') as { def: GameDefinition }).def
    const to = two.boards![1].id
    expect(otherBoards(two, from).map(b => b.id)).toEqual([to])
    const r = moveToBoard(two, from, to)!
    expect(r.def.boards!.map(b => b.id)).toEqual([to])
    const piece = r.def.components[0].id
    expect(placementsOf(r.def).map(p => p.board)).toEqual([to])
    expect(touching(r.def, { kind: 'piece', id: piece }).rules).toHaveLength(1)
    expect(touching(r.def, { kind: 'board', id: to }).rules).toHaveLength(1)
    expect(JSON.stringify(r.def)).not.toMatch(new RegExp(`"(id|of|name|board)":"${from}"|board == ${from}\\b`))
    expect(problemsOf(r.def, []).map(p => p.code)).not.toContain('start-out-of-date')
  })
})
