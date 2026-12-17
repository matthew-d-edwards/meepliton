// Prints each example game's derived wide and phone layout as an ASCII grid: `npm run derived -- <outDir>`.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deriveTable } from '../src/games/custom/widgets/derive'
import { inventoryFromDefinition } from '../src/games/custom/widgets/inventory'
import { resolveLayout } from '../src/games/custom/widgets/layout'
import { asciiGrid, loadExamples } from './exampleGames'

const out = process.argv[2] ?? '/tmp/derived'
mkdirSync(out, { recursive: true })
for (const [id, def] of loadExamples()) {
  const t = deriveTable(inventoryFromDefinition(def))
  const o = { phonePreferred: t.phonePreferred }
  const text = [
    `# ${id}: ${def.table ? 'section 18 table (case B)' : 'no table (case A)'}`,
    '',
    asciiGrid('WIDE', 24, resolveLayout(t.widgets, 'wide', o).placed),
    asciiGrid('PHONE', 8, resolveLayout(t.widgets, 'phone', o).placed),
  ].join('\n')
  writeFileSync(join(out, `${id}.txt`), text)
}
console.log(`wrote ${out}`)
