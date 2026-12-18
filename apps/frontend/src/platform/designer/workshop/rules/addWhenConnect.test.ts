import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import { appendAfter, buildFlow } from '../flow/flowModel'
import { addWhenRule, humanName } from './addWhen'
import { connectStage, withGoto } from './connect'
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

describe('When... adds a blank moved rule', () => {
  it('is a moved rule with a valid id, on the card example it reads as a card played onto the discard pile, and it is never an acted rule', () => {
    const def = examples.get('crazy-eights') as GameDefinition
    const r = addWhenRule(clone(def))
    const rule = (r.def.rules ?? [])[(def.rules ?? []).length]
    expect(rule.on).toBe('moved')
    expect(rule.id).toBe('whenACardIsPlayed')
    expect(isIdentifier(rule.id)).toBe(true)
    expect(rule.do).toEqual([])
    const ev = readEvent(r.def, rule)
    expect(ev.id).toBe('arrives')
    expect(r.select).toEqual({ kind: 'rule', id: 'whenACardIsPlayed' })
    expect((r.def.rules ?? []).some(x => x.on === 'acted' && x.id === rule.id)).toBe(false)
  })
  it('keeps ids unique when added twice', () => {
    const def = examples.get('crazy-eights') as GameDefinition
    const once = addWhenRule(clone(def)).def
    const twice = addWhenRule(once).def
    const ids = (twice.rules ?? []).map(x => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('works on every example without touching anything else', () => {
    for (const [id, def] of examples) {
      const before = clone(def)
      const r = addWhenRule(clone(def))
      expect({ ...r.def, rules: (def.rules ?? []) }, id).toEqual({ ...before, rules: before.rules ?? [] })
      expect((r.def.rules ?? []).length).toBe((def.rules ?? []).length + 1)
    }
  })
})

describe('Connect', () => {
  it('writes the goto in the form the script already has', () => {
    expect(withGoto(undefined, 'b')).toBe('goto("b");')
    expect(withGoto('x();', 'b')).toBe('x();\ngoto("b");')
    expect(withGoto([], 'b')).toEqual([{ op: 'do', fn: 'goto', args: [{ op: 'lit', value: 'b' }] }])
  })
  it('makes a step that was appended and never entered reached, on every example that can take one', () => {
    let tried = 0
    for (const [id, def] of examples) {
      const m = buildFlow(def)
      const last = m.order[m.order.length - 1]
      const added = last ? appendAfter(clone(def), last) : null
      if (!added || !added.ok) continue
      const stage = buildFlow(added.def).stages.find(s => s.id === added.stageId)
      if (stage?.reached !== 'no') continue
      tried++
      const c = connectStage(added.def, added.stageId)
      expect(c.ok, id).toBe(true)
      if (!c.ok) continue
      const after = buildFlow(c.def).stages.find(s => s.id === added.stageId)
      expect(after?.reached, id).toBe('yes')
    }
    expect(tried).toBeGreaterThan(0)
  })
  it('refuses when no step comes before', () => {
    const def = clone(examples.get('pig') as GameDefinition)
    const first = buildFlow(def).order[0]
    expect(connectStage(def, first).ok).toBe(false)
  })
})
