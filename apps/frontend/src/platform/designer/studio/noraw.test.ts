// No block of a pinned game, or of a game a newcomer built, reads back as raw code or shows an internal name.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { allRefs, linesOf, type Def } from './model/objects'
import { atFor, lineWords } from './model/reach'

const games = ['__built__', '__fixtures__'].flatMap(dir => readdirSync(new URL(`./${dir}/`, import.meta.url))
  .filter(f => f.endsWith('.json') && (dir === '__built__' ? f !== 'spaces.json' : f.startsWith('newcomer-'))).map(f => `${dir}/${f}`))

describe.each(games)('%s', game => {
  const def = JSON.parse(readFileSync(new URL(`./${game}`, import.meta.url), 'utf8')) as Def
  // Ids the editor made up: a name the designer never typed.
  const ids = [...def.zones, ...def.components].map(x => x.id).filter(id => /\d$|[a-z][A-Z]/.test(id))
  it('has only ordinary blocks, in the designer\'s words', () => {
    for (const ref of allRefs(def)) for (const line of linesOf(def, ref)) {
      expect(JSON.stringify(line), ref).not.toMatch(/"(kind|do)":"raw"/)
      const words = lineWords(def, line, atFor(def, ref))
      expect(words, ref).not.toContain('Advanced')
      for (const id of ids) expect(words, ref).not.toMatch(new RegExp(`\\b${id}\\b`))
    }
  })
})
