// Test and tooling helper (node only): reads the example games from disk and resolves an expansion against its base
// the same way the app does, in the parts that matter to the table (elements merged by id, `table` overlaid key by key).
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { GameDefinition } from '../src/engine/types'
import type { Placed } from '../src/games/custom/widgets/order'

export const EXAMPLES_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../src/Meepliton.Engine/Examples')

const SECTIONS = ['components', 'boards', 'zones', 'vars', 'functions', 'procedures', 'prompts', 'rules', 'phases', 'actions'] as const

export function loadExampleFiles(): Map<string, GameDefinition> {
  const out = new Map<string, GameDefinition>()
  for (const f of readdirSync(EXAMPLES_DIR).filter(n => n.endsWith('.json')).sort()) {
    out.set(f.slice(0, -5), JSON.parse(readFileSync(join(EXAMPLES_DIR, f), 'utf8')) as GameDefinition)
  }
  return out
}

type Rec = Record<string, unknown>

/** An expansion on top of its base: lists merge by `id` (the expansion's element wins), `meta` and `table` overlay key by key. */
export function resolveExtends(def: GameDefinition, files: ReadonlyMap<string, GameDefinition>): GameDefinition {
  if (!def.extends) return def
  const baseFile = def.extends.replace(/^example-/, '')
  const base = files.get(baseFile)
  if (!base) throw new Error(`base game ${def.extends} not found`)
  const b = resolveExtends(base, files) as unknown as Rec
  const d = def as unknown as Rec
  const out: Rec = { ...b, ...d }
  for (const s of SECTIONS) {
    const merged = new Map<string, unknown>()
    for (const e of [...((b[s] as Rec[] | undefined) ?? []), ...((d[s] as Rec[] | undefined) ?? [])]) merged.set(String(e['id']), e)
    out[s] = [...merged.values()]
  }
  out['meta'] = { ...(b['meta'] as Rec), ...(d['meta'] as Rec) }
  if (b['table'] || d['table']) out['table'] = { ...(b['table'] as Rec | undefined), ...(d['table'] as Rec | undefined) }
  delete out['extends']
  return out as unknown as GameDefinition
}

export function loadExamples(): Map<string, GameDefinition> {
  const files = loadExampleFiles()
  return new Map([...files].map(([id, d]) => [id, resolveExtends(d, files)]))
}

const SYMBOLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

/** One line per grid row, three characters per cell, a legend under it. */
export function asciiGrid(title: string, cols: number, placed: readonly Placed[]): string {
  const rows = placed.reduce((m, p) => Math.max(m, p.rect.y + p.rect.h - 1), 0)
  const grid: string[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => '.'))
  const legend: string[] = []
  placed.forEach((p, i) => {
    const sym = SYMBOLS[i % SYMBOLS.length]
    const r = p.rect
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) grid[y - 1][x - 1] = grid[y - 1][x - 1] === '.' ? sym : '#'
    legend.push(`${sym} ${p.widget.id} (${p.widget.type}${p.widget.of ? ' ' + p.widget.of : ''}${p.widget.seat ? ' seat ' + p.widget.seat : ''}) x${r.x} y${r.y} ${r.w}x${r.h}`)
  })
  const header = Array.from({ length: cols }, (_, i) => String((i + 1) % 10).padStart(3)).join('')
  const lines = grid.map((row, i) => `${String(i + 1).padStart(3)} ${row.map(c => ` ${c} `).join('')}`)
  return [`${title} (${cols} columns, ${rows} rows; # = overlap)`, '    ' + header, ...lines, '', ...legend, ''].join('\n')
}
