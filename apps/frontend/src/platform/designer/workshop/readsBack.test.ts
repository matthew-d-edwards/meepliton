// What the Workshop writes for Blackjack must read back as a sentence: no "worked out by hand", no "Not written in a way the game understands".
import { describe, expect, it } from 'vitest'
import type { GameDefinition, RuleDef, Stmt } from '../../../engine/types'
import { applyEnd } from './afterAll'
import { eventWords, readEvent } from './rules/events'
import { envForRule } from './sentence/env'
import { sayCondBrief, sayLeads, sayStepBrief } from './sentence/words'
import { isBlank } from './problemWords'
import raw from './fixtures/twentyOneNewcomer.json'

const mine = raw as unknown as GameDefinition
const BAD = /worked out by hand|Not written in a way/i

function sentencesOf(def: GameDefinition): string[] {
  const out: string[] = []
  for (const r of def.rules ?? []) {
    const env = envForRule(def, r)
    const e = readEvent(def, r)
    out.push(e.id === 'other' ? `other:${r.id}` : eventWords(def, e).phrase)
    if (e.rest !== undefined && typeof e.rest === 'object' && e.rest !== null) out.push(sayCondBrief(e.rest, env))
    if (Array.isArray(r.do)) { const l = sayLeads(r.do as Stmt[], env); out.push(...(l.steps.length ? l.steps : (r.do as Stmt[]).slice(0, 1).map(s => sayStepBrief(s, env)))) }
  }
  return out
}

describe('what the Workshop wrote for Blackjack reads back', () => {
  const made = applyEnd({ ...mine, rules: (mine.rules ?? []).slice(0, 2), builder: { v: 1, blocks: (mine.builder?.blocks ?? []).filter(b => b.kind === 'move') } }, { place: 'hand2', n: 17, end: true, win: { label: 'Everyone who beats', set: { who: 'beats', of: 'total', against: 'total2', over: true } } })
  if ('error' in made) throw new Error(made.error)
  it('every rule with steps or a condition in the game says a sentence', () => {
    const lines = sentencesOf(made.def)
    expect(lines.length).toBeGreaterThan(4)
    for (const l of lines) expect(l).not.toMatch(BAD)
  })
  it('the turn rule reads "Everyone is finished for this round", with no If row of its own', () => {
    const r = (made.def.rules ?? []).find((x: RuleDef) => x.on === 'turn')!
    const e = readEvent(made.def, r)
    expect(eventWords(made.def, e).phrase).toBe('Everyone is finished for this round')
    expect(e.rest).toBeUndefined()
  })
  it('an empty condition the Workshop made says it is empty, not that it is unreadable', () => {
    expect(isBlank({ ...mine, rules: [{ id: 'x', on: 'always', if: '', do: [] }] } as unknown as GameDefinition, 'rules[0].if')).toBe(true)
  })
})
