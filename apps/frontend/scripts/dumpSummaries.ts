// Writes the one-line summaries of some example games to a file, so wording changes can be read side by side.
//   npx vite-node scripts/dumpSummaries.ts /path/out.txt [game ...]
import { writeFileSync } from 'node:fs'
import { loadExamples } from './exampleGames'
import { fixtureKey, piecesOf, type AstFixture } from '../src/platform/designer/workshop/sentence/exampleTexts'
import * as W from '../src/platform/designer/workshop/sentence/words'
import type { Expr, Stmt } from '../src/engine/types'
import fixture from '../src/platform/designer/workshop/sentence/fixtures/example-asts.json'

const asts = fixture as unknown as AstFixture
const out: string[] = []
const games = process.argv.slice(3)
for (const [game, def] of loadExamples()) {
  if (games.length > 0 && !games.includes(game)) continue
  out.push(`== ${game}`)
  for (const p of piecesOf(game, def)) {
    const node = asts[fixtureKey(p.kind, p.text)]
    if (p.kind === 'script') {
      const steps = node as Stmt[]
      const { steps: said, more } = W.sayLeads(steps, p.env)
      out.push(`${p.where}: ${steps.length === 0 ? 'Does nothing yet.' : said.length === 0 ? W.sayStepBrief(steps[0], p.env) : said.join(' \u00B7 ') + (more > 0 ? ` \u00B7 ${more} more` : '')}`)
    } else {
      out.push(`${p.where}: ${W.sayExpr(node as Expr, p.env)}`)
    }
  }
}
writeFileSync(process.argv[2], out.join('\n') + '\n')
console.log(out.length, 'lines')
