// Questions: who is asked, where they are asked from, and the tiles for what they answer with. Pure functions over the 18 example games.
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Script, Stmt } from '../../../engine/types'
import { loadExamples } from '../../../../scripts/exampleGames'
import fixture from './sentence/__fixtures__/example-asts.json'
import * as P from './promptModel'

const examples = loadExamples()
const texts = (fixture as unknown as { texts: Record<string, Expr | Stmt[]> }).texts
// Piece abilities are not in the fixture: a lone `prompt(who, "id", value);` is read by hand there.
const lone = (text: string): Stmt[] | null => {
  const m = /^prompt\((\w+), "(\w+)"(?:, (\w+))?\);$/.exec(text.trim())
  return m ? [{ op: 'do', fn: 'prompt', args: [{ op: 'ref', name: m[1] }, { op: 'lit', value: m[2] }, ...(m[3] ? [{ op: 'ref', name: m[3] } as Expr] : [])] }] : null
}
const parse: P.Parser = async text => (texts[`script\u0000${text}`] as Stmt[] | undefined) ?? lone(text)
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const text = (v: Script | undefined): string => (typeof v === 'string' ? v : JSON.stringify(v))

describe('every question of the 18 examples reads', () => {
  it('finds each prompt() and hold() call the game text holds', async () => {
    let found = 0
    let expected = 0
    for (const [name, def] of examples) {
      for (const q of def.prompts ?? []) {
        const sites = await P.readSites(def, q.id, parse)
        for (const s of sites) {
          expect(s.steps, `${name} ${q.id} ${s.path.join('.')}`).not.toBeNull()
          expect(s.asks.length, `${name} ${q.id} ${s.path.join('.')}`).toBeGreaterThan(0)
          found += s.asks.length
        }
      }
      for (const s of P.collectScripts(def)) expected += (text(s.value).match(/\bprompt\(/g) ?? []).length
    }
    expect(found).toBeGreaterThan(0)
    expect(found).toBe(expected)
  })
  it('reads the asking player and says where it is asked from', async () => {
    const hh = examples.get('honeycomb-hollow') as GameDefinition
    const sites = await P.readSites(hh, 'useBox', parse)
    expect(sites.map(s => s.kind)).toContain('piece')
    expect(sites[0].asks[0].target).toEqual({ op: 'ref', name: 'me' })
    expect(P.whoOf(sites[0].asks[0].target, sites[0].ctx).id).toBe('actor')
    const eu = examples.get('euchre') as GameDefinition
    const e = (await P.readSites(eu, 'discardDown', parse))[0]
    expect(e.kind).toBe('move')
    // A player kept in a value is not one of the plain choices: shown in words and left alone.
    expect(P.whoOf(e.asks[0].target, e.ctx).id).toBe('custom')
  })
  it('a question asked from one answer of another is listed with that answer', async () => {
    const hh = examples.get('honeycomb-hollow') as GameDefinition
    const sites = await P.readSites(hh, 'keepHive', parse)
    expect(sites.some(s => s.kind === 'question')).toBe(true)
  })
})

describe('who is asked', () => {
  const ctx: P.WhoCtx = { me: true, chosen: ['victim'], seats: 4, teams: true, actorLabel: 'The player who moved' }
  const ctxStep: P.WhoCtx = { me: false, chosen: [], seats: 4, teams: false, actorLabel: 'The current player' }
  const all: P.Who[] = [{ id: 'actor' }, { id: 'next' }, { id: 'others' }, { id: 'everyone' }, { id: 'chosen', arg: 'victim' }, { id: 'current' }, { id: 'seat', arg: 3 }, { id: 'team' }]
  it('each choice writes what the format reference says', () => {
    expect(P.whoExpr({ id: 'actor' }, ctx)).toEqual({ op: 'ref', name: 'me' })
    expect(P.whoExpr({ id: 'next' }, ctx)).toEqual({ op: 'call', fn: 'next', args: [{ op: 'ref', name: 'me' }] })
    expect(P.whoExpr({ id: 'others' }, ctx)).toEqual({ op: 'call', fn: 'opponents', args: [{ op: 'ref', name: 'me' }] })
    expect(P.whoExpr({ id: 'everyone' }, ctx)).toEqual({ op: 'ref', name: 'players' })
    expect(P.whoExpr({ id: 'chosen', arg: 'victim' }, ctx)).toEqual({ op: 'ref', name: 'victim' })
    expect(P.whoExpr({ id: 'seat', arg: 3 }, ctx)).toEqual({ op: 'call', fn: 'at', args: [{ op: 'ref', name: 'players' }, 2] })
    expect(P.whoExpr({ id: 'team' }, ctx)).toEqual({ op: 'call', fn: 'teammates', args: [{ op: 'ref', name: 'me' }] })
    // Where no player acted, the current player stands in for them.
    expect(P.whoExpr({ id: 'actor' }, ctxStep)).toEqual({ op: 'ref', name: 'current' })
    expect(P.whoExpr({ id: 'next' }, ctxStep)).toEqual({ op: 'call', fn: 'next', args: [{ op: 'ref', name: 'current' }] })
    expect(P.whoText({ id: 'next' }, ctx)).toBe('next(me)')
    expect(P.whoText({ id: 'others' }, ctxStep)).toBe('opponents(current)')
  })
  it('what is written reads back as the same choice, as steps and as text', () => {
    for (const w of all) {
      expect(P.whoOf(P.whoExpr(w, ctx), ctx), w.id).toEqual(w)
      expect(P.whoOf(P.whoText(w, ctx), ctx), w.id).toEqual(w)
    }
    expect(P.whoOf(P.whoExpr({ id: 'next' }, ctxStep), ctxStep)).toEqual({ id: 'next' })
    expect(P.whoOf({ op: 'call', fn: 'first', args: [{ op: 'ref', name: 'players' }] }, ctx).id).toBe('custom')
  })
  it('retargeting the asking call changes only that call', async () => {
    const hh = examples.get('honeycomb-hollow') as GameDefinition
    const site = (await P.readSites(hh, 'useBox', parse))[0]
    const steps = site.steps as Stmt[]
    const at = site.asks[0].at
    for (const w of all) {
      const target = P.whoExpr(w, site.ctx)
      const out = P.setAskTarget(clone(steps), at, target)
      const before = clone(steps)
      expect(P.findAsks(out, 'useBox')[0].target).toEqual(target)
      // The values passed to the question are kept.
      const a = P.findAsks(out, 'useBox')[0].at
      const stmt = (out as Stmt[])[a[0] as number]
      expect(stmt.op === 'do' && stmt.args.slice(1)).toEqual((before[at[0] as number] as Extract<Stmt, { op: 'do' }>).args.slice(1))
      expect(out.length).toBe(before.length)
    }
  })
  it('retargets a call inside an if and leaves the other branch alone', () => {
    const ask = (who: string): Stmt => ({ op: 'do', fn: 'prompt', args: [{ op: 'ref', name: who }, { op: 'lit', value: 'q' }] })
    const steps: Stmt[] = [{ op: 'if', cond: true, then: [ask('me')], else: [ask('current')] }]
    const asks = P.findAsks(steps, 'q')
    expect(asks.map(a => a.at)).toEqual([[0, 'then', 0], [0, 'else', 0]])
    const out = P.setAskTarget(steps, asks[0].at, P.whoExpr({ id: 'next' }, { me: true, chosen: [], seats: 2, teams: false, actorLabel: '' }))
    expect(P.findAsks(out, 'q').map(a => (a.target as { op: string }).op)).toEqual(['call', 'ref'])
    expect(P.removeAsk(out, asks[1].at)[0]).toMatchObject({ op: 'if', else: [] })
  })
})

describe('asking from a move, a rule or a step', () => {
  const crazy = (): GameDefinition => {
    const d = clone(examples.get('crazy-eights') as GameDefinition)
    d.prompts = [...(d.prompts ?? []), P.newPrompt(d, 'yesno')]
    return d
  }
  it('lists the moves, the When rules and the step starts', () => {
    const places = P.askPlaces(crazy())
    expect(places.filter(x => x.kind === 'move').length).toBeGreaterThan(0)
    expect(places.filter(x => x.kind === 'step').length).toBeGreaterThan(0)
    expect(places.find(x => x.kind === 'step')?.ctx.me).toBe(false)
  })
  it('puts the asking call at the end of the move, to the player chosen', () => {
    const d = crazy()
    const qid = (d.prompts ?? [])[(d.prompts ?? []).length - 1].id
    const place = P.askPlaces(d).find(x => x.kind === 'move' && /play/i.test(x.id)) ?? P.askPlaces(d).filter(x => x.kind === 'move')[0]
    const out = P.askFrom(d, place, qid, { id: 'next' })
    expect(out).not.toBeNull()
    const effect = P.getAt(out?.def, place.path) as Script
    const before = P.getAt(d, place.path) as Script
    if (typeof effect === 'string') {
      expect(effect.endsWith(`prompt(next(me), "${qid}");`)).toBe(true)
      expect(effect.startsWith(String(before).trim())).toBe(true)
    } else {
      const last = effect[effect.length - 1]
      expect(last).toMatchObject({ op: 'do', fn: 'prompt' })
    }
    // Nothing else in the game changed.
    expect(JSON.stringify(P.setAt(out?.def, place.path, before))).toBe(JSON.stringify(d))
  })
  it('puts it into a step start with the current player, and into steps written as steps', () => {
    const d = crazy()
    const qid = (d.prompts ?? [])[(d.prompts ?? []).length - 1].id
    const step = P.askPlaces(d).find(x => x.kind === 'step') as P.AskPlace
    const out = P.askFrom(d, step, qid, { id: 'actor' })
    expect(text(P.getAt(out?.def, step.path) as Script)).toContain(`prompt(current, "${qid}")`)
    const asSteps = P.setAt(d, ['actions', 0, 'effect'], [{ op: 'do', fn: 'log', args: [{ op: 'lit', value: 'hi' }] }])
    const place = P.askPlaces(asSteps).filter(x => x.kind === 'move')[0]
    const o2 = P.askFrom(asSteps, place, qid, { id: 'others' })
    const eff = P.getAt(o2?.def, place.path) as Stmt[]
    expect(eff[1]).toEqual({ op: 'do', fn: 'prompt', args: [{ op: 'call', fn: 'opponents', args: [{ op: 'ref', name: 'me' }] }, { op: 'lit', value: qid }] })
  })
  it('a call just put in is found again, with the same player', async () => {
    const d = crazy()
    const qid = (d.prompts ?? [])[(d.prompts ?? []).length - 1].id
    const asSteps = P.setAt(d, ['actions', 0, 'effect'], [{ op: 'do', fn: 'log', args: [{ op: 'lit', value: 'hi' }] }])
    const place = P.askPlaces(asSteps).filter(x => x.kind === 'move')[0]
    const out = P.askFrom(asSteps, place, qid, { id: 'next' })?.def as GameDefinition
    const [site] = await P.readSites(out, qid, parse)
    expect(P.whoOf(site.asks[0].target, site.ctx)).toEqual({ id: 'next' })
  })
})

describe('the tiles for what the player answers with', () => {
  const d = examples.get('crazy-eights') as GameDefinition
  it('a player pick is a pick over players', () => {
    const q = P.changeTile(P.newPrompt(d, 'yesno'), 'player')
    expect(P.tileOfPrompt(q)).toBe('player')
    expect(q.pick).toMatchObject({ from: 'opponents(me)', count: 1 })
    expect(P.tileOfPrompt(P.changeTile(q, 'piece'))).toBe('piece')
    expect(P.tileOfPrompt(P.changeTile(q, 'number'))).toBe('number')
    expect(P.tileOfPrompt(P.changeTile(P.changeTile(q, 'number'), 'yesno'))).toBe('yesno')
  })
  it('every example question lands on a tile', () => {
    for (const def of examples.values()) for (const q of def.prompts ?? []) expect(['yesno', 'choices', 'piece', 'player', 'number', 'text', 'order']).toContain(P.tileOfPrompt(q))
  })
})

describe('taking an ask away', () => {
  it('puts the script back as it was, and drops a start script left empty', async () => {
    const d = clone(examples.get('crazy-eights') as GameDefinition)
    d.prompts = [...(d.prompts ?? []), P.newPrompt(d, 'yesno')]
    const qid = (d.prompts ?? [])[(d.prompts ?? []).length - 1].id
    const step = P.askPlaces(d).find(x => x.kind === 'step') as P.AskPlace
    const withAsk = P.askFrom(d, step, qid, { id: 'actor' })?.def as GameDefinition
    const [site] = await P.readSites(withAsk, qid, async t => (t === `prompt(current, "${qid}");` ? [{ op: 'do', fn: 'prompt', args: [{ op: 'ref', name: 'current' }, { op: 'lit', value: qid }] }] : null))
    expect(site.asks).toHaveLength(1)
    const change = await P.editSite(site, steps => P.removeAsk(steps, site.asks[0].at), async () => '')
    expect(JSON.stringify(change(withAsk))).toBe(JSON.stringify(d))
    // A script changed by someone else in the meantime is left alone.
    expect(change(P.setAt(withAsk, step.path, 'log("x");'))).toEqual(P.setAt(withAsk, step.path, 'log("x");'))
  })
})
