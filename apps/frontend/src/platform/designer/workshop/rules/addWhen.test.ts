import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import { addEventRule, humanName } from './addWhen'
import { readEvent } from './events'
import { isIdentifier } from '../rename'

const examples = loadExamples()
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

describe('a readable name for an id', () => {
  it('splits camel case into plain words', () => {
    expect(humanName('whenACardIsPlayed')).toBe('When a card is played')
    expect(humanName('afterPlayCard')).toBe('After play card')
    expect(humanName('emptyHand')).toBe('Empty hand')
    expect(humanName('win')).toBe('win')
  })
})

describe('a rule made from an event', () => {
  it('is a moved rule with a valid id titled from the event, and never an acted rule', () => {
    const def = examples.get('crazy-eights') as GameDefinition
    const r = addEventRule(clone(def), { id: 'arrives', place: 'discard' })
    const rule = (r.def.rules ?? [])[(def.rules ?? []).length]
    expect(rule.on).toBe('moved')
    expect(rule.id).toBe('whenACardIsPlayedOntoDiscardPile')
    expect(isIdentifier(rule.id)).toBe(true)
    expect(rule.do).toEqual([])
    expect(readEvent(r.def, rule)).toMatchObject({ id: 'arrives', place: 'discard' })
    expect(r.select).toEqual({ kind: 'rule', id: rule.id })
    expect((r.def.rules ?? []).some(x => x.on === 'acted' && x.id === rule.id)).toBe(false)
  })
  it('keeps ids unique when added twice', () => {
    const def = examples.get('crazy-eights') as GameDefinition
    const once = addEventRule(clone(def), { id: 'turn' }).def
    const twice = addEventRule(once, { id: 'turn' }).def
    const ids = (twice.rules ?? []).map(x => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('works on every example without touching anything else', () => {
    for (const [id, def] of examples) {
      const before = clone(def)
      const r = addEventRule(clone(def), { id: 'moves' })
      expect({ ...r.def, rules: (def.rules ?? []) }, id).toEqual({ ...before, rules: before.rules ?? [] })
      expect((r.def.rules ?? []).length).toBe((def.rules ?? []).length + 1)
    }
  })
})
