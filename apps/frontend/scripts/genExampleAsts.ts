// Makes src/platform/designer/workshop/sentence/fixtures/example-asts.json: the parsed form of every expression and script in
// the 18 example games, asked of the running API (the parser lives on the server).
//   API=http://localhost:5000 npx vite-node scripts/genExampleAsts.ts
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadExamples } from './exampleGames'
import { fixtureKey, piecesOf, type AstFixture } from '../src/platform/designer/workshop/sentence/exampleTexts'

const API = process.env['API'] ?? 'http://localhost:5000'
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/platform/designer/workshop/sentence/fixtures/example-asts.json')
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

async function main(): Promise<void> {
  const login = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'bob@dev.local', password: 'BobPass1' }) })
  if (!login.ok) throw new Error(`login ${login.status}`)
  const cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
  const texts = new Map<string, { kind: 'expr' | 'script'; text: string }>()
  for (const [game, def] of loadExamples()) for (const p of piecesOf(game, def)) texts.set(fixtureKey(p.kind, p.text), p)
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
  writeFileSync(OUT, JSON.stringify(out))
  console.log('wrote', Object.keys(out).length)
}
void main()
