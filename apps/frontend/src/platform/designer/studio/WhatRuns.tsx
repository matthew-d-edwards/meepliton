// The order of things, read only: what the start of the game does, who runs or raises what, and who listens.
import { namedEvents } from './model/events'
import type { Line } from './model/lines'
import { linesOf, namedRulesets, rulesetName, uses, allRefs, type Def } from './model/objects'
import { atFor } from './model/reach'
import { lineWords, sayDo } from './model/words'

const calls = (def: Def, at: string, lines: Line[]): string[] => lines.flatMap(line => {
  if (line.kind === 'each') return calls(def, at, line.lines)
  const dos = line.kind === 'do' ? [line.do] : line.kind === 'if' ? line.then : []
  return dos.filter(d => d.do === 'run' || d.do === 'raise').map(d => sayDo(def, d, atFor(def, at)))
})

export function WhatRuns({ def }: { def: Def }) {
  const rows: [string, string[]][] = [
    ['Game starts', linesOf(def, 'setup').map(l => lineWords(def, l, atFor(def, 'setup')))],
    ...allRefs(def).filter(at => at !== 'setup').map((at): [string, string[]] => [rulesetName(def, at), calls(def, at, linesOf(def, at))]).filter(r => r[1].length),
    ...namedEvents(def).map((e): [string, string[]] => [`“${e.name}” happens`, e.listeners.length ? e.listeners.map(l => rulesetName(def, l)) : ['Nothing listens']]),
    ...namedRulesets(def).filter(r => uses(def, { on: 'ruleset', ref: r.ref }).length === 0).map((r): [string, string[]] => [r.name, ['Nothing runs this']]),
  ]
  return (
    <dl className="st-flow">
      {rows.map(([name, does], i) => (
        <div key={i}>
          <dt>{name}</dt>
          <dd>{does.length ? does.join(', then ') : '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
