import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { allRefs, linesOf, type Def } from '../studio/model/objects'
import { atFor, lineWords } from '../studio/model/reach'
import { rules } from './writer'
// Every plain ruleset of a pinned game, written again from its own sentences, is the same ruleset.
const load = (n: string) => JSON.parse(readFileSync(new URL(`../studio/__built__/${n}.json`, import.meta.url), 'utf8')) as Def
it.each(['coin-or-power', 'harvest', 'keeper', 'relay', 'tally'])('%s', n => {
  const def = load(n)
  const bad: string[] = []
  for (const ref of allRefs(def)) {
    const ls = linesOf(def, ref)
    if (!ls.length || ref.startsWith('worked.') || ls.some(l => l.kind === 'raw' || (l.kind === 'do' && l.do.do === 'each') || (l.kind==='if' && l.then.some(d => d.do==='each'||d.do==='if')))) continue
    const says = ls.map(l => lineWords(def, l, atFor(def, ref), ls.length === 1))
    try {
      const again = rules(def, ref, ...says)
      if (JSON.stringify(linesOf(again, ref)) !== JSON.stringify(ls)) bad.push(`${ref}: differs`)
    } catch (e) { bad.push(`${ref}: ${(e as Error).message.slice(0, 300)}`) }
  }
  expect(bad).toEqual([])
}, 100000)
