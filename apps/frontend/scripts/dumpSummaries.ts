// Writes the one-line summaries of some example games to a file, so wording changes can be read side by side.
//   npx vite-node scripts/dumpSummaries.ts /path/out.txt [game ...]
import { writeFileSync } from 'node:fs'
import { loadExamples } from './exampleGames'
import { fixtureKey, piecesOf, type AstFixture } from '../src/platform/designer/workshop/sentence/exampleTexts'
import * as W from '../src/platform/designer/workshop/sentence/words'
import type { Expr, Stmt } from '../src/engine/types'
import fixture from '../src/platform/designer/workshop/sentence/fixtures/example-asts.json'

const asts = fixture as unknown as AstFixture
const lead = (W as unknown as { sayLead?: (s: Stmt[], e: unknown) => string }).sayLead
const more = (n: number): string => (n > 0 ? `, and ${n} more step${n === 1 ? '' : 's'}` : '')
const out: string[] = []
const games = process.argv.slice(3)
for (const [game, def] of loadExamples()) {
  if (games.length > 0 && !games.includes(game)) continue
  out.push(`== ${game}`)
  for (const p of piecesOf(game, def)) {
    const node = asts[fixtureKey(p.kind, p.text)]
    if (p.kind === 'script') {
      const steps = node as Stmt[]
      const first = steps.length === 0 ? 'Does nothing yet.' : lead ? lead(steps, p.env) : W.sayStepBrief(W.leadStep(steps) ?? steps[0], p.env)
      out.push(`${p.where}: ${first}${steps.length === 0 ? '' : more(steps.length - 1)}`)
    } else {
      out.push(`${p.where}: ${W.sayExpr(node as Expr, p.env)}`)
    }
  }
}
writeFileSync(process.argv[2], out.join('\n') + '\n')
console.log(out.length, 'lines')
