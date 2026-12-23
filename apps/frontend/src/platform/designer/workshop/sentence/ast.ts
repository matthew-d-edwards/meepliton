// Small helpers over the rule AST (docs/specs/engine-core-format.md section 1). The server parses and prints; this file only builds and compares nodes.
import type { Expr, Lambda, Stmt } from '../../../../engine/types'
import { designerApi } from '../../api'
export type Arg = Expr | Lambda

export const reEscape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const ref = (name: string): Expr => ({ op: 'ref', name })
export const lit = (value: string): Expr => ({ op: 'lit', value })
export const get = (target: Expr, prop: string): Expr => ({ op: 'get', target, prop })
export const call = (fn: string, ...args: Arg[]): Expr => ({ op: 'call', fn, args })
export const bin = (operator: string, left: Expr, right: Expr): Expr => ({ op: 'binary', operator, left, right })
export const not = (operand: Expr): Expr => ({ op: 'unary', operator: '!', operand })
export const lambda = (param: string, body: Expr): Lambda => ({ op: 'lambda', param, body })
export const cmd = (fn: string, ...args: Expr[]): Stmt => ({ op: 'do', fn, args })
/** A place with nothing in it, and one with something in it: `count(place) == 0` and `count(place) > 0`. */
export const isNothing = (place: Expr): Expr => bin('==', call('count', place), 0)
export const isSomething = (place: Expr): Expr => bin('>', call('count', place), 0)
/** A space with one of `who`'s on it: something is there, and the last piece's owner is `who`. */
export const hasOneOf = (space: Expr, who: Expr): Expr => bin('&&', isSomething(space), bin('==', get(call('last', space), 'owner'), who))
export const hasOneOfYours = (space: Expr): Expr => hasOneOf(space, ref('me'))
/** The space and the player of a test made by `hasOneOf`. */
export function readHasOneOf(n: unknown): { space: Expr; who: Expr } | null {
  if (!isBin(n, '&&')) return null
  const some = readEmptiness(n.left)
  if (!some || some.empty || !isBin(n.right, '==')) return null
  const g = n.right.left as unknown as { op?: string; prop?: string; target?: unknown }
  if (g.op !== 'get' || g.prop !== 'owner' || !isCall(g.target, 'last') || g.target.args.length !== 1 || keyOf(g.target.args[0] as Expr) !== keyOf(some.place)) return null
  return { space: some.place, who: n.right.right }
}
/** The place of a test that was made by `isNothing` or `isSomething`, and which of the two it was. Also reads `count(x) != 0` and `!(count(x) == 0)`. */
export function readEmptiness(n: unknown): { place: Expr; empty: boolean } | null {
  if (isNot(n)) { const r = readEmptiness(n.operand); return r ? { ...r, empty: !r.empty } : null }
  if (isBin(n, '==') && isCall(n.left, 'count') && n.left.args.length === 1 && n.right === 0) return { place: n.left.args[0] as Expr, empty: true }
  if ((isBin(n, '>') || isBin(n, '!=')) && isCall(n.left, 'count') && n.left.args.length === 1 && n.right === 0) return { place: n.left.args[0] as Expr, empty: false }
  return null
}
/** `who.col == last(place).col` (or `first(place)`): one column the same as the top (or first) card of a place. */
export function readSameAsTop(n: unknown): { who: Expr; col: string; place: Expr; end: 'first' | 'last' } | null {
  if (!isBin(n, '==') || !isGet(n.left) || !isGet(n.right) || n.left.prop !== n.right.prop) return null
  const top = n.right.target
  return (isCall(top, 'last') || isCall(top, 'first')) && top.args.length === 1 ? { who: n.left.target, col: n.left.prop, place: top.args[0] as Expr, end: top.fn as 'first' | 'last' } : null
}
/** An "or" of columns the same as the top of one place, with any other alternatives left over: how a card is allowed onto a pile. */
export function readMatchTop(n: unknown): { who: Expr; cols: string[]; place: Expr; end: 'first' | 'last'; rest: Expr[] } | null {
  const terms: Expr[] = []
  const flat = (x: unknown): void => { if (isBin(x, '||')) { flat(x.left); flat(x.right) } else terms.push(x as Expr) }
  flat(n)
  const hits = terms.map(readSameAsTop)
  const first = hits.find(h => h !== null)
  if (!first) return null
  const same = hits.filter((h): h is NonNullable<typeof h> => h !== null && keyOf(h.who) === keyOf(first.who) && keyOf(h.place) === keyOf(first.place) && h.end === first.end)
  return { who: first.who, cols: same.map(h => h.col), place: first.place, end: first.end, rest: terms.filter((_, i) => !hits[i] || !same.includes(hits[i] as NonNullable<typeof first>)) }
}
export const assign = (target: Expr, value: Expr): Stmt => ({ op: 'assign', target, value })

const rec = (n: unknown): Record<string, unknown> | null => (n && typeof n === 'object' ? (n as Record<string, unknown>) : null)
export const isObj = (n: unknown): n is { op: string } => rec(n)?.op !== undefined
export const isRef = (n: unknown, name?: string): n is { op: 'ref'; name: string } => rec(n)?.op === 'ref' && (name === undefined || rec(n)?.name === name)
export const isCall = (n: unknown, fn?: string): n is { op: 'call'; fn: string; args: Arg[] } => rec(n)?.op === 'call' && (fn === undefined || rec(n)?.fn === fn)
export const isGet = (n: unknown): n is { op: 'get'; target: Expr; prop: string } => rec(n)?.op === 'get'
export const isLit = (n: unknown): n is { op: 'lit'; value: string } => rec(n)?.op === 'lit'
export const isBin = (n: unknown, op?: string): n is { op: 'binary'; operator: string; left: Expr; right: Expr } => rec(n)?.op === 'binary' && (op === undefined || rec(n)?.operator === op)
export const isNot = (n: unknown): n is { op: 'unary'; operator: string; operand: Expr } => rec(n)?.op === 'unary' && rec(n)?.operator === '!'
export const isLambda = (n: unknown): n is Lambda => rec(n)?.op === 'lambda'
/** A node as text for comparing: the same whatever order its keys came in (the server writes them in its own order). */
export const keyOf = (n: unknown): string => JSON.stringify(n, (k, v) => (k === 'id' || k === 'note' ? undefined : v !== null && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v))

// ── Server round trips, cached by text ───────────────────────────────────────

const parseCache = new Map<string, Promise<{ node: Expr | Stmt[] | null; error: string | null }>>()
const formatCache = new Map<string, Promise<string>>()

export function parseText(text: string, kind: 'expr' | 'script'): Promise<{ node: Expr | Stmt[] | null; error: string | null }> {
  const k = `${kind}:${text}`
  let p = parseCache.get(k)
  if (!p) {
    p = designerApi.parse(text, kind).then(r => {
      const err = r.diagnostics.find(d => d.severity === 'error')
      return { node: err || r.node === null ? null : r.node, error: err ? err.message : r.node === null ? 'This could not be read.' : null }
    }).catch(() => ({ node: null, error: 'The server could not be reached to read this.' }))
    if (parseCache.size > 400) parseCache.clear()
    parseCache.set(k, p)
  }
  return p
}

export function primeParse(text: string, kind: 'expr' | 'script', node: Expr | Stmt[]): void {
  parseCache.set(`${kind}:${text}`, Promise.resolve({ node, error: null }))
}

export function formatNode(node: Expr | Stmt[], kind: 'expr' | 'script'): Promise<string> {
  const k = `${kind}:${JSON.stringify(node)}`
  let p = formatCache.get(k)
  if (!p) {
    p = designerApi.format(node, kind).then(r => r.text)
    p.catch(() => formatCache.delete(k))
    if (formatCache.size > 400) formatCache.clear()
    formatCache.set(k, p)
  }
  return p
}

/** Text that holds a comment cannot go through the AST without losing it, so cards leave it alone. */
export const hasComment = (text: string): boolean => /\/\//.test(text.replace(/"(?:[^"\\]|\\.)*"/g, '""'))

/** Set by patterns.ts: an `&&` that one pattern row reads whole (so it is one line, not two). */
export const AND_HOOK: { whole?: (e: Expr) => boolean } = {}

/** Flatten `a && b && c` into a list. */
export function andList(e: Expr): Expr[] {
  if (isBin(e, '&&') && !readHasOneOf(e) && !AND_HOOK.whole?.(e)) return [...andList(e.left), ...andList(e.right)]
  return [e]
}
export function andJoin(list: Expr[]): Expr {
  if (list.length === 0) return ''
  return list.slice(1).reduce<Expr>((acc, x) => bin('&&', acc, x), list[0])
}
export function orList(e: Expr): Expr[] {
  if (isBin(e, '||')) return [...orList(e.left), ...orList(e.right)]
  return [e]
}
export function orJoin(list: Expr[]): Expr {
  return list.slice(1).reduce<Expr>((acc, x) => bin('||', acc, x), list[0])
}

/** `base`, else the first of base2, base3… no one has. */
export function uniqueId(base: string, existing: string[]): string {
  if (!existing.includes(base)) return base
  let n = 2
  while (existing.includes(`${base}${n}`)) n++
  return `${base}${n}`
}
