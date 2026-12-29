// The engine's rule AST (format reference 1.2, 1.3): builders, paths and deep equality.
import type { Expr, Lambda, Stmt } from '../../../../engine/types'
export type { Expr, Lambda, Stmt }

export type Scalar = number | string | boolean | null
export type Arg = Expr | Lambda

/** A literal. In a definition a bare string is source text, so text is a `lit` node. */
export const lit = (v: Scalar): Expr => (typeof v === 'string' ? { op: 'lit', value: v } : v)
export const ref = (name: string): Expr => ({ op: 'ref', name })
export const get = (target: Expr, prop: string): Expr => ({ op: 'get', target, prop })
/** A player's partner, or something of theirs: one step from a name, and said like one ("my partner's Pile"). */
export const viaPartner = (e: Arg | undefined): boolean => e !== undefined && isNode(e) && (e.op === 'get' ? viaPartner(e.target)
  // Nobody chosen yet is no name: the choice of whose must stay on the screen.
  : e.op === 'call' && e.fn === 'first' && isNode(e.args[0]!) && e.args[0].op === 'call' && e.args[0].fn === 'teammates' && !holes(e.args[0].args[0]) && pathOf(e.args[0].args[0] as Expr) !== null)
export const path = (root: string, ...props: string[]): Expr => props.reduce(get, ref(root))
export const bin = (operator: string, left: Expr, right: Expr): Expr => ({ op: 'binary', operator, left, right })
export const not = (operand: Expr): Expr => ({ op: 'unary', operator: '!', operand })
export const call = (fn: string, ...args: Arg[]): Expr => ({ op: 'call', fn, args: args as Expr[] })
export const lambda = (param: string, body: Expr): Lambda => ({ op: 'lambda', param, body })
export const list = (...items: Expr[]): Expr => ({ op: 'list', items })
export const cmd = (fn: string, ...args: Expr[]): Stmt => ({ op: 'do', fn, args })

export type Node = Exclude<Expr, number | boolean | string | null> | Lambda
export const isNode = (e: unknown): e is Node => typeof e === 'object' && e !== null && 'op' in e

/** `['me', 'hand']` for `me.hand`; null when the expression is not a plain path. */
export function pathOf(e: Arg): string[] | null {
  if (!isNode(e)) return null
  if (e.op === 'ref') return [e.name]
  if (e.op !== 'get') return null
  const head = pathOf(e.target)
  return head && [...head, e.prop]
}

/** The value of a literal expression; undefined when it is not one. */
export function litOf(e: Arg): Scalar | undefined {
  if (typeof e === 'number' || typeof e === 'boolean' || e === null) return e
  return isNode(e) && e.op === 'lit' ? e.value : undefined
}

/** Deep equality of JSON values: key order does not matter, a missing key equals an undefined one. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>]
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every(k => same(x[k], y[k]))
}

/** A slot nothing has been chosen for. A line that has one is kept by the editor and not written. */
export const HOLE: Expr = { op: 'ref', name: '?' }
export const isHole = (v: unknown): boolean => same(v, HOLE)
/** Whether anything in it is still to choose; a list to pick among with nothing in it is too. */
export const holes = (v: unknown): boolean => isHole(v) || (typeof v === 'object' && v !== null
  && (Object.values(v).some(holes) || ((v as { fn?: string }).fn === 'contains' && same((v as { args: unknown[] }).args[0], list()))))
export const lambdaBody = (a: Arg | undefined): Expr | undefined => (a !== undefined && isNode(a) && a.op === 'lambda' ? a.body : undefined)

/**
 * A thing a method asks the player for, told by its parameter's name (besides `this` piece and the `target` space): a number,
 * a player, one of a list, one of the places with no spaces, one piece of a kind (`askPiece_<kind>`) or several (`askSeveral_<kind>`). `n` counts those of one sort, from 1.
 */
export type AskSort = 'number' | 'player' | 'choice' | 'place' | 'several' | 'piece'
export function askOf(name: string): { sort: AskSort; n: number; kind?: string } | null {
  const m = /^ask(Number|Player|Choice|Place|Several|Piece)(\d*)(?:_(.+))?$/.exec(name)
  return m ? { sort: m[1]!.toLowerCase() as AskSort, n: Number(m[2] || 1), ...(m[3] ? { kind: m[3] } : {}) } : null
}

/** A Move's "its owner's" (`?own.<place>`) or "each player's" (`?each.<place>`): many pieces, each its own way, in one line (`lines.ts` stores a For each). */
export const handed = (e: Expr) => { const m = /^\?(own|each)\.(.+)$/.exec(pathOf(e)?.join('.') ?? ''); return m && { own: m[1] === 'own', zone: m[2]! } }
