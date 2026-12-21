// Typed arithmetic for a number box: whole numbers, names of the game's own values, + − × ÷ and brackets. Nothing else can be typed here,
// so the parser can only ever make arithmetic. `parseArith` writes the tree; `printArith` reads it back as the same text (or says it cannot).
import type { Expr } from '../../../../engine/types'
import { bin, isBin, keyOf } from './ast'
import { type Env } from './env'
import { thingEntries } from './slotTypes'

/** A name the box accepts: the label of a number the slot's own menu offers. */
export interface ArithName { label: string; node: Expr }

const spaceOut = (id: string): string => id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ')
/** The numbers by name that a number box can use: the menu's own things (values, picks, steps above, players' values) and calculations with no inputs. */
export function arithNames(env: Env): ArithName[] {
  const seen = new Set<string>()
  const out: ArithName[] = []
  const add = (label: string, node: Expr): void => { const k = keyOf(node); if (!seen.has(k)) { seen.add(k); out.push({ label, node }) } }
  for (const i of thingEntries(env, 'number')) if (i.node !== undefined) add(i.label, i.node)
  for (const f of env.def.functions ?? []) {
    if (f.params.length === 0 && f.id) add(spaceOut(f.id).replace(/^./, c => c.toUpperCase()), { op: 'call', fn: f.id, args: [] })
  }
  return out
}
/** Labels of things that are not numbers ("Suit to match"), to say so rather than "nothing called". */
function otherLabels(env: Env, numbers: ArithName[]): string[] {
  const have = new Set(numbers.map(n => keyOf(n.node)))
  return thingEntries(env, 'any').filter(i => i.node !== undefined && !have.has(keyOf(i.node))).map(i => i.label)
}

const norm = (s: string): string => s.replace(/[\u2019\u2018]/g, "'").toLowerCase()
const OPS: Record<string, string> = { '+': '+', '-': '-', '\u2212': '-', '\u2013': '-', '*': '*', '\u00D7': '*', '/': '/', '\u00F7': '/' }
const GLYPH: Record<string, string> = { '+': '+', '-': '\u2212', '*': '\u00D7', '/': '\u00F7' }
export const ONLY = 'Only numbers, names and + \u2212 \u00D7 \u00F7 ( ) can go here.'

type Tok = { t: 'num'; v: number } | { t: 'name'; node: Expr } | { t: 'op'; v: string; shown: string } | { t: 'lp' } | { t: 'rp' }
export type ArithResult = { node: Expr } | { error: string }

function tokenize(text: string, names: ArithName[], others: string[]): Tok[] | { error: string } {
  const out: Tok[] = []
  // A name may also be typed without its leading "your", "the" or "a": "turn total" for "your turn total".
  const spoken: { text: string; node: Expr }[] = []
  for (const n of names) {
    spoken.push({ text: n.label, node: n.node })
    const short = n.label.replace(/^(your|the|a|an|its)\s+/i, '')
    if (short !== n.label && !names.some(o => norm(o.label) === norm(short))) spoken.push({ text: short, node: n.node })
  }
  const byLength = spoken.sort((a, b) => b.text.length - a.text.length)
  const lowered = norm(text)
  const isWord = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}_']/u.test(c)
  const prevIsValue = (): boolean => { const p = out[out.length - 1]; return p !== undefined && (p.t === 'num' || p.t === 'name' || p.t === 'rp') }
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (/\s/.test(c)) { i++; continue }
    if (/\d/.test(c)) {
      let j = i
      while (j < text.length && /\d/.test(text[j])) j++
      if (text[j] === '.' || text[j] === ',') return { error: 'Whole numbers only.' }
      out.push({ t: 'num', v: Number(text.slice(i, j)) })
      i = j
      continue
    }
    if (c === '(') { out.push({ t: 'lp' }); i++; continue }
    if (c === ')') { out.push({ t: 'rp' }); i++; continue }
    if (OPS[c] !== undefined) { out.push({ t: 'op', v: OPS[c], shown: GLYPH[OPS[c]] }); i++; continue }
    // A lone "x" between two terms is times.
    if ((c === 'x' || c === 'X') && !isWord(text[i + 1]) && prevIsValue() && !names.some(n => norm(n.label) === 'x')) { out.push({ t: 'op', v: '*', shown: '\u00D7' }); i++; continue }
    const hit = byLength.find(n => lowered.startsWith(norm(n.text), i) && !isWord(text[i + n.text.length]))
    if (hit) { out.push({ t: 'name', node: hit.node }); i += hit.text.length; continue }
    // Something we do not know: the words up to the next number, operator or bracket.
    let j = i
    while (j < text.length && !/[\d()+\-*/\u2212\u2013\u00D7\u00F7]/.test(text[j])) j++
    const word = text.slice(i, j).trim()
    if (/[<>=!&|%"{}[\];:,.?@#$^~`\\]/.test(word) || text[j] === '(' || word === '') return { error: ONLY }
    const other = others.find(o => norm(o) === norm(word))
    return { error: other ? `\u201C${other}\u201D is not a number.` : `Nothing called \u201C${word}\u201D.` }
  }
  return out
}

/** Text to a tree. `+ − × ÷` and brackets, × ÷ before + −, left to right. */
export function parseArith(text: string, env: Env, namesIn?: ArithName[]): ArithResult {
  const names = namesIn ?? arithNames(env)
  const toks = tokenize(text, names, otherLabels(env, names))
  if (!Array.isArray(toks)) return toks
  if (toks.length === 0) return { error: 'Type a number or a name.' }
  let at = 0
  let err: string | null = null
  const fail = (m: string): null => { if (err === null) err = m; return null }
  const peek = (): Tok | undefined => toks[at]
  const missingAfter = (shown: string): null => fail(`Something is missing after ${shown}.`)

  const factor = (): Expr | null => {
    const t = toks[at++]
    if (t === undefined) return fail('Something is missing at the end.')
    if (t.t === 'num') return t.v
    if (t.t === 'name') return t.node
    if (t.t === 'op' && t.v === '-') {
      const inner = factor()
      if (inner === null) return null
      return typeof inner === 'number' ? -inner : bin('-', 0, inner)
    }
    if (t.t === 'lp') {
      const inner = sum()
      if (inner === null) return null
      if (peek()?.t !== 'rp') return fail('A bracket is not closed.')
      at++
      return inner
    }
    if (t.t === 'rp') return fail('A bracket is not opened.')
    return fail(`Something is missing before ${(t as { shown: string }).shown}.`)
  }
  const product = (): Expr | null => {
    let left = factor()
    for (;;) {
      const t = peek()
      if (left === null || t === undefined || t.t !== 'op' || (t.v !== '*' && t.v !== '/')) return left
      at++
      if (peek() === undefined) return missingAfter(t.shown)
      const right = factor()
      if (right === null) return null
      if (t.v === '/' && right === 0) return fail('Can\u2019t divide by 0.')
      left = bin(t.v, left, right)
    }
  }
  function sum(): Expr | null {
    let left = product()
    for (;;) {
      const t = peek()
      if (left === null || t === undefined || t.t !== 'op' || (t.v !== '+' && t.v !== '-')) return left
      at++
      if (peek() === undefined) return missingAfter(t.shown)
      const right = product()
      if (right === null) return null
      left = bin(t.v, left, right)
    }
  }
  const node = sum()
  if (node !== null && at < toks.length) {
    const t = toks[at]
    return { error: t.t === 'rp' ? 'A bracket is not opened.' : 'Two values need + \u2212 \u00D7 or \u00F7 between them.' }
  }
  if (node === null) return { error: err ?? ONLY }
  return { node }
}

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 }

/** A tree back to text with the box's own names, or null when a part is not whole numbers, names and + − × ÷ (a "how many" block, a %, a test). */
export function printArith(node: Expr, env: Env, namesIn?: ArithName[]): string | null {
  const names = namesIn ?? arithNames(env)
  const byKey = new Map(names.map(n => [keyOf(n.node), n.label]))
  const go = (n: Expr, parent: number, right: boolean): string | null => {
    if (typeof n === 'number') return Number.isInteger(n) ? (n < 0 && parent > 0 ? `(${n})` : String(n)) : null
    const name = byKey.get(keyOf(n))
    if (name !== undefined) return name
    if (!isBin(n) || PREC[n.operator] === undefined) return null
    const p = PREC[n.operator]
    if (n.operator === '-' && n.left === 0 && typeof n.right !== 'number') { const r = go(n.right, 3, false); return r === null ? null : `\u2212${r}` }
    const l = go(n.left, p, false)
    const r = go(n.right, p, true)
    if (l === null || r === null) return null
    const s = `${l} ${GLYPH[n.operator]} ${r}`
    return p < parent || (p === parent && right && (n.operator === '-' || n.operator === '/')) ? `(${s})` : s
  }
  return go(node, 0, false)
}

/** Does this node's every leaf print: is it something the number box can show? */
export const isTypedArith = (node: Expr, env: Env, names?: ArithName[]): boolean => printArith(node, env, names) !== null

/** The word being typed at the caret (after the last number, operator or bracket) and where it starts. */
export function wordAt(text: string, caret: number): { word: string; from: number } {
  let from = caret
  while (from > 0 && !/[\d()+\-*/\u2212\u2013\u00D7\u00F7]/.test(text[from - 1])) from--
  const raw = text.slice(from, caret)
  const lead = raw.length - raw.trimStart().length
  return { word: raw.trimStart(), from: from + lead }
}

