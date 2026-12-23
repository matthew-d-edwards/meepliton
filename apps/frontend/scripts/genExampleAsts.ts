// Makes src/platform/designer/workshop/sentence/fixtures/example-asts.json: the parsed form of every expression and script in
// the example games, asked of the running API (the parser lives on the server).
// Also the games builtGames.test.ts writes to __built__/ (their ASTs go beside them).
//   API=http://localhost:5000 npx vite-node scripts/genExampleAsts.ts
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadExamples } from './exampleGames'
import type { GameDefinition } from '../src/engine/types'
import { fixtureKey, piecesOf, type AstFixture } from '../src/platform/designer/workshop/sentence/exampleTexts'

const API = process.env['API'] ?? 'http://localhost:5000'
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/platform/designer/workshop/sentence/fixtures/example-asts.json')
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

async function main(): Promise<void> {
  const login = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'bob@dev.local', password: 'BobPass1' }) })
  if (!login.ok) throw new Error(`login ${login.status}`)
  const cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
  const built = join(dirname(OUT), '../../__built__')
  await write(cookie, OUT, loadExamples())
  await write(cookie, join(built, 'asts.json'), readdirSync(built).filter(f => f.endsWith('.json') && f !== 'asts.json').map(f => [f.slice(0, -5), JSON.parse(readFileSync(join(built, f), 'utf8')) as GameDefinition]))
}

async function write(cookie: string, file: string, games: Iterable<[string, GameDefinition]>): Promise<void> {
  const texts = new Map<string, { kind: 'expr' | 'script'; text: string }>()
  for (const [game, def] of games) for (const p of piecesOf(game, def)) texts.set(fixtureKey(p.kind, p.text), p)
  const out: AstFixture = {}
  let n = 0
  for (const [key, { kind, text }] of texts) {
    for (let tries = 0; ; tries++) {
      const r = await fetch(`${API}/api/designer/parse`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ text, kind }) })
      if (r.status === 429 && tries < 20) { await sleep(1500); continue }
      if (!r.ok) throw new Error(`parse ${r.status} for ${text.slice(0, 60)}`)
      const j = (await r.json()) as { node: AstFixture[string] | null }
      if (j.node === null) throw new Error(`no node for ${text.slice(0, 60)}`)
      out[key] = j.node
      break
    }
    if (++n % 50 === 0) { console.log(n, '/', texts.size); await sleep(200) }
  }
  writeFileSync(file, JSON.stringify(out))
  console.log('wrote', Object.keys(out).length, file)
}
void main()
