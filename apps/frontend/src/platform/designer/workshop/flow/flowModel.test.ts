import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { GameDefinition, PhaseDef } from '../../../../engine/types'
import { appendAfter, buildFlow, insertBefore, insertBetween, moveStage, removeStage, type EditResult, type FlowModel } from './flowModel'

const examples = loadExamples()
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

function summary(m: FlowModel): string {
  const lines = [`order: ${m.order.join(' > ')}`]
  for (const s of m.stages) {
    const flags = [s.first ? 'first' : '', s.who === 'one' ? '' : `who:${s.who}`, s.secret ? 'secret' : '', s.passThrough ? 'passes-through' : '', s.leaves ? 'leaves' : '', s.ends ? 'ends' : '', s.fromRule ? 'from-rule' : '', s.computedOut ? 'computed-out' : '', s.reached !== 'yes' ? `reached:${s.reached}` : '', s.stuck ? 'STUCK' : ''].filter(Boolean)
    lines.push(`${s.id} -> ${s.out.map(o => `${o.kind === 'enter' ? 'enter ' : ''}${o.to}${o.conditional ? '?' : ''}`).join(', ') || '(none)'}${flags.length ? `  [${flags.join(' ')}]` : ''}`)
  }
  return lines.join('\n')
}

const ok = (r: EditResult): Extract<EditResult, { ok: true }> => {
  if (!r.ok) throw new Error(`refused: ${r.reason}`)
  return r
}

describe('the flow of the 18 examples', () => {
  it('there are 19', () => { expect(examples.size).toBe(19) })

  for (const [id, def] of examples) {
    it(`${id}: drawn, nothing falsely Not reached, nothing stuck`, () => {
      const before = clone(def)
      const m = buildFlow(def)
      expect(def).toEqual(before)
      expect(m.stages.map(s => s.id)).toEqual(def.phases.map(p => p.id))
      expect(m.order.slice().sort()).toEqual(def.phases.map(p => p.id).sort())
      expect(m.badTargets).toEqual([])
      expect(m.stages.filter(s => s.reached === 'no').map(s => s.id)).toEqual([])
      expect(m.stages.filter(s => s.stuck).map(s => s.id)).toEqual([])
      expect(m.stages[0].first).toBe(true)
      expect(summary(m)).toMatchSnapshot()
    })
  }

  it('only honeycomb-hollow has a stage change that is worked out, and only some of it', () => {
    const computed = [...examples].filter(([, d]) => buildFlow(d).hasComputed).map(([id]) => id)
    expect(computed).toEqual(['honeycomb-hollow'])
    const m = buildFlow(examples.get('honeycomb-hollow') as GameDefinition)
    expect(m.edges.filter(e => e.to === null).map(e => `${e.from}:${e.cause.text}`)).toEqual(['choose:when Pick job is played'])
    expect(m.stages.filter(s => s.reached === 'maybe').map(s => s.id)).toEqual(['scout', 'hawker', 'carter', 'joiner'])
  })

  it('brownout: a goto written as goto(nextPhase) is followed through the routine call, and entered stages are read', () => {
    const m = buildFlow(examples.get('brownout') as GameDefinition)
    const step = (a: string): string[] => m.stages.find(s => s.id === a)?.out.map(o => `${o.kind}:${o.to}`) ?? []
    expect(step('turnOrder')).toEqual(['goto:auction'])
    expect(step('auction')).toEqual(expect.arrayContaining(['enter:scrap', 'goto:fuel', 'enter:bidding']))
    expect(step('fuel')).toEqual(['goto:build'])
    expect(step('build')).toEqual(['goto:supply'])
    expect(step('supply')).toEqual(['goto:upkeep'])
    expect(step('upkeep')).toEqual(['goto:turnOrder'])
    expect(m.stages.find(s => s.id === 'scrap')?.leaves).toBe(true)
  })
})

describe('edits on the examples', () => {
  const pairs: { id: string; a: string; b: string }[] = []
  for (const [id, def] of examples) {
    const m = buildFlow(def)
    for (const s of m.stages) for (const o of s.out) if (o.kind === 'goto' && o.to !== s.id) pairs.push({ id, a: s.id, b: o.to })
  }

  it('there are arrows to try', () => { expect(pairs.length).toBeGreaterThan(15) })

  for (const { id, a, b } of pairs) {
    it(`${id}: ${a} to ${b}: insert then remove is a round trip, or a refusal with a reason`, () => {
      const def = examples.get(id) as GameDefinition
      const before = clone(def)
      const r = insertBetween(def, a, b)
      expect(def).toEqual(before)
      if (!r.ok) { expect(r.reason.length).toBeGreaterThan(10); return }
      const after = buildFlow(r.def)
      const added = after.stages.find(s => s.id === r.stageId) as NonNullable<ReturnType<typeof after.stages.find>>
      expect(added.reached).toBe('yes')
      expect(added.passThrough).toBe(true)
      expect(added.out.map(o => o.to)).toEqual([b])
      expect(after.stages.find(s => s.id === a)?.out.map(o => o.to)).toContain(added.id)
      expect(after.stages.filter(s => s.stuck || s.reached === 'no').map(s => s.id)).toEqual([])
      expect(r.def.phases.length).toBe(def.phases.length + 1)
      // Everything but the rewritten literal and the new stage is as it was.
      const back = ok(removeStage(r.def, r.stageId))
      expect(back.def).toEqual(def)
    })
  }

  it('brownout: a stage between turn order and auction, and one before fuel, read back as the flow', () => {
    const def = examples.get('brownout') as GameDefinition
    const m1 = ok(insertBetween(def, 'turnOrder', 'auction'))
    const f1 = buildFlow(m1.def)
    expect(f1.order.slice(0, 3)).toEqual(['turnOrder', m1.stageId, 'auction'])
    const m2 = ok(insertBetween(def, 'auction', 'fuel'))
    expect(buildFlow(m2.def).order).toContain(m2.stageId)
    const text = (d: GameDefinition): string => JSON.stringify(d)
    expect(text(m2.def)).toContain(`goto(\\"${m2.stageId}\\")`)
  })

  it('brownout: nothing can go between a stage and one that opens on top of it', () => {
    const r = insertBetween(examples.get('brownout') as GameDefinition, 'auction', 'scrap')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toMatch(/on top of/)
  })

  it('honeycomb-hollow: a stage whose way on is worked out refuses to be rewired', () => {
    const def = examples.get('honeycomb-hollow') as GameDefinition
    const r = insertBetween(def, 'choose', 'roundEnd')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toMatch(/worked out/)
    const rm = removeStage(def, 'choose')
    expect(rm.ok).toBe(false)
    const ap = appendAfter(def, 'choose')
    expect(ap.ok).toBe(false)
    const mv = moveStage(def, 'choose', 1)
    expect(mv.ok).toBe(false)
    if (!mv.ok) expect(mv.reason).toMatch(/decided by a rule/)
  })

  it('night-market: the loop deal > pick > tally can be reordered, and put back', () => {
    const def = examples.get('night-market') as GameDefinition
    const moved = ok(moveStage(def, 'pick', 1))
    const m = buildFlow(moved.def)
    expect(m.order).toEqual(['deal', 'tally', 'pick'])
    expect(moved.def.phases.map(p => p.id)).toEqual(['deal', 'tally', 'pick'])
    expect(m.stages.map(s => `${s.id}>${s.out.map(o => o.to)}`)).toEqual(['deal>tally', 'tally>pick', 'pick>deal'])
    expect(m.stages.filter(s => s.stuck || s.reached !== 'yes')).toEqual([])
    // Nothing else changed: moving it back gives the original.
    expect(ok(moveStage(moved.def, 'pick', -1)).def).toEqual(def)
    // Moving the first stage later makes the next one first.
    const first = ok(moveStage(def, 'deal', 1))
    expect(first.def.phases[0].id).toBe('pick')
    expect(buildFlow(first.def).stages.map(s => `${s.id}>${s.out.map(o => o.to)}`).sort()).toEqual(['deal>tally', 'pick>deal', 'tally>pick'])
  })

  it('a line that ends: moving past the end is refused, anything else is rewired', () => {
    const def = examples.get('ridge-lines') as GameDefinition
    expect(buildFlow(def).order).toEqual(['plan', 'walk'])
    const r = moveStage(def, 'plan', 1)
    expect(r.ok).toBe(false)
  })

  it('euchre: stages with several ways on cannot be reordered by the picture', () => {
    const r = moveStage(examples.get('euchre') as GameDefinition, 'bid1', 1)
    expect(r.ok).toBe(false)
  })

  it('removing a stage connects around it', () => {
    const def = examples.get('night-market') as GameDefinition
    const r = ok(removeStage(def, 'pick'))
    const m = buildFlow(r.def)
    expect(m.stages.map(s => `${s.id}>${s.out.map(o => o.to)}`)).toEqual(['deal>tally', 'tally>deal'])
    expect(m.stages.filter(s => s.stuck || s.reached !== 'yes')).toEqual([])
    expect(r.def.actions).toEqual(def.actions)
    const first = ok(removeStage(def, 'deal'))
    expect(first.def.phases.map(p => p.id)).toEqual(['pick', 'tally'])
    expect(buildFlow(first.def).stages.map(s => `${s.id}>${s.out.map(o => o.to)}`)).toEqual(['pick>tally', 'tally>pick'])
  })

  it('the end of the line cannot be taken out while something leads to it', () => {
    const r = removeStage(examples.get('ridge-lines') as GameDefinition, 'walk')
    expect(r.ok).toBe(false)
  })

  it('insert before a stage rewires everything that led to it', () => {
    const def = examples.get('night-market') as GameDefinition
    const r = ok(insertBefore(def, 'tally'))
    const m = buildFlow(r.def)
    expect(m.stages.find(s => s.id === 'pick')?.out.map(o => o.to)).toEqual([r.stageId])
    expect(m.stages.find(s => s.id === r.stageId)?.out.map(o => o.to)).toEqual(['tally'])
    const firstOne = ok(insertBefore(def, 'deal'))
    expect(firstOne.def.phases[0].id).toBe(firstOne.stageId)
    expect(buildFlow(firstOne.def).stages.find(s => s.id === 'tally')?.out.map(o => o.to)).toEqual([firstOne.stageId])
  })
})

describe('edits on a definition with scripts in the AST form', () => {
  const lit = (value: string) => ({ op: 'lit' as const, value })
  const go = (fn: string, ...to: string[]) => ({ op: 'do' as const, fn, args: to.map(lit) })
  const base = (): GameDefinition => ({
    schemaVersion: 3,
    meta: { name: 't', description: '', minPlayers: 2, maxPlayers: 2 },
    components: [], zones: [], vars: [], actions: [{ id: 'pass', label: 'Pass', effect: [{ op: 'if', cond: true, then: [go('goto', 'b')] }] }],
    phases: [
      { id: 'a', actions: ['pass'] },
      { id: 'b', onEnter: [go('goto', 'c')] },
      { id: 'c', onEnter: [go('endGame')] },
    ] as PhaseDef[],
  })

  it('reads the arrows, marks the conditional one, and rewrites only the literal', () => {
    const def = base()
    const m = buildFlow(def)
    expect(m.stages.map(s => `${s.id}>${s.out.map(o => `${o.to}${o.conditional ? '?' : ''}`)}`)).toEqual(['a>b?', 'b>c', 'c>'])
    expect(m.stages[2].ends).toBe(true)
    const r = ok(insertBetween(def, 'a', 'b'))
    const after = r.def.actions[0].effect as { then: { args: { value: string }[] }[] }[]
    expect(after[0].then[0].args[0].value).toBe(r.stageId)
    expect(ok(removeStage(r.def, r.stageId)).def).toEqual(def)
    expect(buildFlow(r.def).stages.filter(s => s.stuck || s.reached !== 'yes')).toEqual([])
  })

  it('a stage with no way on and nothing that ends the game is stuck; a stage nothing leads to is not reached', () => {
    const def = base()
    def.phases = [...def.phases, { id: 'd', actions: [] }]
    def.phases[2] = { id: 'c', actions: [] }
    const m = buildFlow(def)
    expect(m.stages.find(s => s.id === 'c')?.stuck).toBe(true)
    expect(m.stages.find(s => s.id === 'd')?.reached).toBe('no')
  })
})

describe('a blank game', () => {
  const blank = (): GameDefinition => ({
    schemaVersion: 3,
    meta: { name: 't', description: '', minPlayers: 2, maxPlayers: 2 },
    components: [], zones: [], vars: [], actions: [{ id: 'pass', label: 'Pass', effect: 'current = next(me);' }],
    phases: [{ id: 'play', label: 'Play', active: 'current', actions: ['pass'] }],
  })

  it('appending to a stage with no way on adds a stage nothing leads to, and says so; it can be reordered like a list', () => {
    const def = blank()
    const r = ok(appendAfter(def, 'play'))
    expect(r.message).toMatch(/Nothing leads to it/)
    const m = buildFlow(r.def)
    expect(m.stages.map(s => s.reached)).toEqual(['yes', 'no'])
    const mv = ok(moveStage(r.def, r.stageId, -1))
    expect(mv.def.phases.map(p => p.id)).toEqual([r.stageId, 'play'])
    expect(ok(moveStage(mv.def, r.stageId, 1)).def).toEqual(r.def)
    expect(ok(removeStage(r.def, r.stageId)).def).toEqual(def)
  })

  it('insertBefore the only stage makes the new one first and leads it to the old', () => {
    const r = ok(insertBefore(blank(), 'play'))
    expect(r.def.phases.map(p => p.id)).toEqual([r.stageId, 'play'])
    expect(buildFlow(r.def).stages[0].passThrough).toBe(true)
  })

  it('an expansion is not edited from here', () => {
    const d = { ...blank(), extends: 'example-x' }
    expect(appendAfter(d, 'play').ok).toBe(false)
  })
})
