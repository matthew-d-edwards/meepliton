// "Other…" is not a way out of any menu: every thing a slot can take is in its one menu, found by typing.
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const OTHER = 'Other\u2026'
const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [] })

describe('workshop menus', () => {
  it('has no "Other…" entry anywhere in the Workshop', () => {
    const root = join(__dirname, '..')
    const bad = walk(root).filter(f => !f.endsWith('menusNoOther.test.ts')).filter(f => { const t = readFileSync(f, 'utf8'); return t.includes(OTHER) || t.includes('Other\\u2026') })
    expect(bad).toEqual([])
  })
})
