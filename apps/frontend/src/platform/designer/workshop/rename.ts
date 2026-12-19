// Rename everywhere: when a thing's id changes, every rule that names it follows. Whole identifiers only.
import type { GameDefinition } from '../../../engine/types'
import { SECTIONS, ThingKind } from './model'

const RESERVED = new Set(['var', 'if', 'else', 'foreach', 'in', 'true', 'false', 'null', 'and', 'or', 'not', 'is', 'me', 'current', 'players', 'phase', 'order'])
export const isIdentifier = (s: string): boolean => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) && !RESERVED.has(s)

/** Pieces, stages and actions are named in rules by a quoted word; places, values, calculations, routines and boards by a plain name (and a quoted word for a place). */
const NAMED_BY_IDENTIFIER: ThingKind[] = ['place', 'value', 'calc', 'routine', 'board', 'option']

const SKIP_KEYS = new Set(['layout', 'visibility', 'scope', 'mode', 'active', 'on', 'display', 'teams', 'kind', 'id', 'label', 'description', 'prompt', 'message', 'deny', 'name', 'meta', 'product', 'props', 'initial', 'style', 'assets', 'note'])
const KEYED_EXACT: Record<string, ThingKind[]> = { zone: ['place'], var: ['value'], action: ['action'], timer: [] }

function escapeRe(s: string): string { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }

function inText(text: string, from: string, to: string, byName: boolean, hit: () => void): string {
  const word = new RegExp(`(?<![A-Za-z0-9_])${escapeRe(from)}(?![A-Za-z0-9_])`, 'g')
  let out = ''
  let last = 0
  for (const m of text.matchAll(/"(?:[^"\\]|\\.)*"/g)) {
    const idx = m.index ?? 0
    out += byName ? text.slice(last, idx).replace(word, () => { hit(); return to }) : text.slice(last, idx)
    out += m[0] === `"${from}"` ? (hit(), `"${to}"`) : m[0]
    last = idx + m[0].length
  }
  out += byName ? text.slice(last).replace(word, () => { hit(); return to }) : text.slice(last)
  return out
}

export function renameRefs(def: GameDefinition, kind: ThingKind, from: string, to: string): { def: GameDefinition; count: number } {
  if (!from || !to || from === to) return { def, count: 0 }
  let count = 0
  const hit = (): void => { count++ }
  const byName = NAMED_BY_IDENTIFIER.includes(kind)

  const walk = (v: unknown, key: string, parent: Record<string, unknown> | null): unknown => {
    if (typeof v === 'string') {
      if (SKIP_KEYS.has(key)) return v
      if (key in KEYED_EXACT && (key !== 'var' || (parent && 'on' in parent))) { if (KEYED_EXACT[key].includes(kind) && v === from) { hit(); return to } return v }
      return inText(v, from, to, byName, hit)
    }
    if (Array.isArray(v)) {
      if (key === 'actions' && kind === 'action') return v.map(x => (x === from ? (hit(), to) : x))
      return v.map(x => walk(x, key, parent))
    }
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      if (typeof o.op === 'string') {
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) {
          if (k === 'name' && o.op === 'ref' && byName && x === from) { hit(); out[k] = to }
          else if (k === 'prop' && o.op === 'get' && byName && x === from) { hit(); out[k] = to }
          else if (k === 'fn' && byName && x === from) { hit(); out[k] = to }
          else if (k === 'value' && o.op === 'lit' && x === from) { hit(); out[k] = to }
          else if (k === 'name' || k === 'id' || k === 'param' || k === 'note' || (k === 'var' && o.op === 'foreach')) out[k] = x
          else out[k] = walk(x, k, o)
        }
        return out
      }
      const out: Record<string, unknown> = {}
      for (const [k, x] of Object.entries(o)) out[k] = walk(x, k, o)
      return out
    }
    return v
  }

  const next: Record<string, unknown> = {}
  for (const [k, x] of Object.entries(def as unknown as Record<string, unknown>)) next[k] = SKIP_KEYS.has(k) ? x : walk(x, k, null)
  return count === 0 ? { def, count: 0 } : { def: next as unknown as GameDefinition, count }
}

/** The one thing whose id changed between two definitions, if exactly one did. */
export function findRename(prev: GameDefinition, next: GameDefinition): { kind: ThingKind; index: number; from: string; to: string } | null {
  let found: { kind: ThingKind; index: number; from: string; to: string } | null = null
  for (const sec of SECTIONS) {
    if (sec.kind === 'rule' || sec.kind === 'option') continue
    const a = (prev[sec.root] as unknown as { id: string }[] | undefined) ?? []
    const b = (next[sec.root] as unknown as { id: string }[] | undefined) ?? []
    if (a.length !== b.length) continue
    for (let i = 0; i < a.length; i++) {
      if (a[i].id !== b[i].id) { if (found) return null; found = { kind: sec.kind, index: i, from: a[i].id, to: b[i].id } }
    }
  }
  return found
}

/** A calculation's or routine's own body with one of its inputs renamed: the plain name in text, and every `ref` of it in steps. Quoted words are left alone. */
export function renameInBody<T>(body: T, from: string, to: string): T {
  if (!from || !to || from === to) return body
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v.split(/("(?:[^"\\]|\\.)*")/).map((part, k) => (k % 2 === 1 ? part : part.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRe(from)}(?![A-Za-z0-9_])`, 'g'), to))).join('')
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      if (o.op === 'ref' && o.name === from) return { ...o, name: to }
      return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, k === 'note' || k === 'id' ? x : walk(x)]))
    }
    return v
  }
  return walk(body) as T
}
