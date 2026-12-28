// A refused or broken move is said in the designer's words: the method, the line and why, and none of the engine's own words.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import before from './__fixtures__/blankRank.json'
import { problems, plain, refused, unfilledIn } from './model/problems'
import { setRows, rowsOf, type Def } from './model/objects'

const INTERNAL = /\w\(\)|\b(max|min|maxBy|minBy|sortBy)\b|\bnull\b|\bundefined\b|'current'|\bcurrent ==|\bphases?\b/i

// A newcomer's trick game, as left: Rank was added after the cards were made, so none has one.
const def = before as unknown as Def
const card = def.components[0]!.id
const stuck = "Rule error: The game is stuck: nobody is left to act in phase 'play' (it is nobody's turn: 'current' was set to nothing by action 'playCard'), and nothing is waiting. Add a rule for when that happens (on \"turn\" with current == null, or a standing rule), or end the game."

describe('what a designer is told', () => {
  it.each([
    ['Rule error: max() needs a number, not nothing.', 'highest needs a number, not nothing.'],
    ['Rule error: move() needs a component, not nothing.', 'move needs a piece, not nothing.'],
    ["Rule error: enter() needs a current phase to start on top of.", 'enter needs a current stage to start on top of.'],
    ["Rule error: 'current' must be a player, not nothing.", 'nobody is next.'],
    ["'current' must be a player, not a number.", 'the turn must be a player, not a number.'],
    ['eliminate() needs a player.', 'putting a player out needs a player.'],
  ])('%s', (engine, said) => expect(plain(engine)).toBe(said))

  it('keeps the engine\'s own words out of every error rules can raise', () => {
    const root = '../../src/Meepliton.Engine'
    const files = ['Language', 'Runtime', 'Model'].flatMap(d => readdirSync(`${root}/${d}`).filter(f => f.endsWith('.cs')).map(f => readFileSync(`${root}/${d}/${f}`, 'utf8')))
    const said = files.flatMap(s => [...s.matchAll(/new (?:RuleException|StuckException|RuleLimitException)\(\$?"((?:[^"\\]|\\.)*)"/g)].map(m => m[1]!
      .replace(/\{fn\}/g, 'max').replace(/\{(?:cmd|d\.Fn|call\.Fn)\}/g, 'endGame').replace(/\{Values\.TypeName\([^}]*\}/g, 'nothing').replace(/\{[^{}]*\}/g, 'x').replace(/\\"/g, '"')))
    expect(said.length).toBeGreaterThan(100)
    expect(said.map(plain).filter(s => INTERNAL.test(s))).toEqual([])
  })

  it('names the method, the line and what is blank when nobody is next', () => {
    expect(refused(def, stuck)).toBe('Card · Play card, line 4: nobody is next — 24 Cards have no Rank')
  })

  it('names what was not there once nothing is blank; an "Otherwise" belongs to its If\'s line', () => {
    const filled = setRows(def, { kind: card, rows: rowsOf(def, card).map((r, i) => ({ ...r, rank: (i % 8) + 1 })) })
    expect(refused(filled, stuck)).toMatch(/^Card · Play card, line 4: nobody is next — there is no one for “who played the highest Rank Card in Trick where .*Led suit”$/)
    expect(refused(filled, "Rule error: Division by zero. (action 'playCard', line 3)")).toBe('Card · Play card, line 4: Division by zero.')
  })

  it('warns of a number the rules compare and some pieces never got', () => {
    expect(unfilledIn(def, card).map(b => b.words)).toEqual(['24 Cards have no Rank'])
    expect(problems(def, []).map(p => p.words)).toContain('24 Cards have no Rank')
  })
})
