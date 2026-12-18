// Makes src/platform/designer/workshop/menus.catalogue.fixture.json from the example games as they are now. Run after an example
// gains or loses a thing, and read the diff: a command id that disappears is a regression, not a fixture change.
//   npx vite-node scripts/genMenuCatalogue.ts
import { writeFileSync } from 'node:fs'
import { loadExamples } from './exampleGames'
import { buildMenu, MenuEntry } from '../src/platform/designer/workshop/menus'
import { GAME, listThings } from '../src/platform/designer/workshop/model'

const flat = (es: MenuEntry[], pre = ''): string[] => es.flatMap(e => [`${pre}${e.id}`, ...(e.children ? flat(e.children, `${pre}${e.id}/`) : [])])
const lists: string[][] = []
const seen = new Map<string, number>()
const things: Record<string, number> = {}
const add = (key: string, ids: string[]): void => {
  const k = JSON.stringify(ids)
  if (!seen.has(k)) { seen.set(k, lists.length); lists.push(ids) }
  things[key] = seen.get(k)!
}
for (const [name, def] of loadExamples()) {
  add(`${name}|game`, flat(buildMenu(def, GAME, {})))
  for (const r of listThings(def)) add(`${name}|${r.thing.kind}:${r.thing.id}`, flat(buildMenu(def, r.thing, {})))
}
writeFileSync(new URL('../src/platform/designer/workshop/menus.catalogue.fixture.json', import.meta.url), JSON.stringify({ lists, things }))
console.log(`wrote ${Object.keys(things).length} things, ${lists.length} lists`)
