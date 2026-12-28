// What a line says and what its controls show come from the same parts, in every line the built games hold and every new one.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { conditionLefts, endWinners } from '../testkit/options'
import { ref } from './model/ast'
import { kindIn } from './model/events'
import { moveStep } from './model/lineEdits'
import type { Line } from './model/lines'
import { allRefs, linesOf, type Def } from './model/objects'
import { atFor, doParts, inEach, lineCond, lineWords, type At, type Part } from './model/reach'

const dir = new URL('./__built__/', import.meta.url)
const games = readdirSync(dir).map(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Def).filter(def => !!def.components)

/** Every dropdown of a ruleset's lines, and the line it stands in. */
function slots(def: Def, lines: Line[], at: At, seen: (p: Extract<Part, { slot: 'pick' }>, line: Line) => void) {
  for (const line of lines) {
    if (line.kind === 'raw') continue
    const walk = (parts: Part[]) => parts.forEach(p => {
      if (typeof p === 'string') return
      if ('row' in p) walk(p.row)
      else if ('slot' in p && p.slot === 'pick' && !p.hidden) seen(p, line)
    })
    if (line.kind !== 'do') walk(lineCond({ def, at }, line, 'line 1'))
    for (const d of line.kind === 'do' ? [line.do] : line.kind === 'if' ? line.then : []) {
      walk(doParts({ def, at, line }, d))
      if (d.do === 'each') slots(def, d.lines, inEach(at, d.each), seen)
      if (d.do === 'if') slots(def, d.lines, at, seen)
    }
  }
}

describe('controls and sentence', () => {
  it('no dropdown marks a choice other than the one its line is made of, and a filled one is in the sentence', () => {
    const wrong: string[] = []
    for (const def of games) for (const r of allRefs(def)) {
      const at = atFor(def, r)
      slots(def, linesOf(def, r), at, (p, line) => {
        const marked = p.options(def).filter(o => p.is(o.ast, o.words))
        const of = `${def.meta.name} ${r} ${p.label}`
        if (new Set(marked.map(o => JSON.stringify(o.ast))).size > 1) wrong.push(`${of}: marks ${marked.map(o => o.words).join(' / ')}`)
        const listed = p.options(def).map(o => `${o.group}: ${o.words}`)
        for (const twice of listed.filter((w, i) => listed.indexOf(w) !== i)) wrong.push(`${of}: ${twice} is listed twice`)
        // A sentence of a line inside another is read with that one.
        if (line.kind === 'if' && p.label === 'its …' && p.said && !lineWords(def, line, at).includes(p.said)) wrong.push(`${r}: “${p.said}” is not said`)
      })
    }
    expect([...new Set(wrong)]).toEqual([])
  })
})

describe('a filter', () => {
  const def = games.find(d => d.meta.name === 'Lead') ?? games[0]!
  const at = atFor(def, `actions.${def.actions[0]!.id}`)
  const hand = def.zones.find(z => z.scope === 'player')!.id

  it('asks only about each one it is filtering, and none is written for the designer', () => {
    const words = conditionLefts(def, { ...at, within: kindIn(ref(hand), def.components[0]!.id) }).map(o => o.words)
    expect(words.length).toBeGreaterThan(0)
    expect(words.filter(w => !/^(its |who played it|it is )/.test(w))).toEqual([])
    const winner = endWinners(def, at).find(o => o.words === 'who played the highest…')!
    expect(JSON.stringify(winner.apply())).not.toContain('"name":"?"},"op":"binary"')
  })
})

describe('a step inside a branch', () => {
  const line: Line = { kind: 'if', cond: { join: 'and', tests: [] }, then: [{ do: 'run', ruleset: 'a' }, { do: 'run', ruleset: 'b' }, { do: 'end', winners: { who: 'nobody' } }] }
  it('changes places with its neighbour, but not with what ends the game', () => {
    expect((moveStep(line, 0, 1) as Extract<Line, { kind: 'if' }>).then.map(d => (d as { ruleset?: string }).ruleset)).toEqual(['b', 'a', undefined])
    expect([moveStep(line, 0, -1), moveStep(line, 1, 1), moveStep(line, 2, -1)]).toEqual([null, null, null])
  })
})
