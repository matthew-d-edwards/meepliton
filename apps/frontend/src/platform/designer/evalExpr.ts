// A small, client-side reader for the simplest rule expressions. It is only used for previews
// (which options switch an element off, what a card face will roughly look like). Anything it
// does not understand throws `Unknown`, and the caller then says "cannot tell" instead of guessing.
import type { Expr, Json } from '../../engine/types'

export class Unknown extends Error {}

export type Env = Record<string, Json | undefined>

interface LambdaNode { op: 'lambda'; param: string; body: Expr }
type Node = Expr | LambdaNode

// ── text → nodes ─────────────────────────────────────────────────────────────

type Tok = { t: 'num' | 'str' | 'id' | 'op'; v: string }

function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) { i++; continue }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue }
    if (/[0-9]/.test(c)) { let j = i; while (j < src.length && /[0-9]/.test(src[j])) j++; out.push({ t: 'num', v: src.slice(i, j) }); i = j; continue }
    if (c === '"') {
      let j = i + 1
      let s = ''
      while (j < src.length && src[j] !== '"') { if (src[j] === '\\' && j + 1 < src.length) j++; s += src[j]; j++ }
      if (j >= src.length) throw new Unknown('unterminated string')
      out.push({ t: 'str', v: s }); i = j + 1; continue
    }
    if (/[A-Za-z_]/.test(c)) { let j = i; while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++; out.push({ t: 'id', v: src.slice(i, j) }); i = j; continue }
    const two = src.slice(i, i + 2)
    if (['==', '!=', '<=', '>=', '&&', '||', '=>'].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue }
    if ('+-*/%<>!?:,()[].'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue }
    throw new Unknown(`unexpected ${c}`)
  }
  return out
}

class Parser {
  private p = 0
  constructor(private readonly toks: Tok[]) {}
  private peek(): Tok | undefined { return this.toks[this.p] }
  private isOp(v: string): boolean { const t = this.peek(); return t?.t === 'op' && t.v === v }
  private isWord(v: string): boolean { const t = this.peek(); return t?.t === 'id' && t.v === v }
  private eat(v: string): void { if (!this.isOp(v)) throw new Unknown(`expected ${v}`); this.p++ }

  parseTop(): Node {
    const n = this.parseArg()
    if (this.p < this.toks.length) throw new Unknown('extra text')
    return n
  }

  private parseArg(): Node {
    const t = this.peek()
    const n = this.toks[this.p + 1]
    if (t?.t === 'id' && n?.t === 'op' && n.v === '=>') {
      this.p += 2
      return { op: 'lambda', param: t.v, body: this.expr() }
    }
    return this.expr()
  }

  private expr(): Expr {
    const c = this.or()
    if (this.isOp('?')) {
      this.p++
      const a = this.expr()
      this.eat(':')
      const b = this.expr()
      return { op: 'cond', if: c, then: a, else: b }
    }
    return c
  }
  private bin(next: () => Expr, ops: string[], words: Record<string, string> = {}): Expr {
    let l = next()
    for (;;) {
      const t = this.peek()
      if (!t) break
      const sym = t.t === 'op' && ops.includes(t.v) ? t.v : t.t === 'id' && words[t.v] ? words[t.v] : null
      if (!sym) break
      this.p++
      if (sym === '==' && t.t === 'id' && this.isWord('not')) { this.p++; l = { op: 'binary', operator: '!=', left: l, right: next() }; continue }
      l = { op: 'binary', operator: sym, left: l, right: next() }
    }
    return l
  }
  private or(): Expr { return this.bin(() => this.and(), ['||'], { or: '||' }) }
  private and(): Expr { return this.bin(() => this.eq(), ['&&'], { and: '&&' }) }
  private eq(): Expr { return this.bin(() => this.rel(), ['==', '!='], { is: '==' }) }
  private rel(): Expr { return this.bin(() => this.add(), ['<', '<=', '>', '>=']) }
  private add(): Expr { return this.bin(() => this.mul(), ['+', '-']) }
  private mul(): Expr { return this.bin(() => this.unary(), ['*', '/', '%']) }
  private unary(): Expr {
    if (this.isOp('!') || this.isWord('not')) { this.p++; return { op: 'unary', operator: '!', operand: this.unary() } }
    if (this.isOp('-')) {
      this.p++
      const t = this.peek()
      if (t?.t === 'num') { this.p++; return -Number(t.v) }
      return { op: 'unary', operator: '-', operand: this.unary() }
    }
    return this.postfix()
  }
  private postfix(): Expr {
    let e = this.primary()
    while (this.isOp('.')) {
      this.p++
      const t = this.peek()
      if (t?.t !== 'id') throw new Unknown('expected a name')
      this.p++
      e = { op: 'get', target: e, prop: t.v }
    }
    return e
  }
  private primary(): Expr {
    const t = this.peek()
    if (!t) throw new Unknown('unexpected end')
    this.p++
    if (t.t === 'num') return Number(t.v)
    if (t.t === 'str') return { op: 'lit', value: t.v }
    if (t.t === 'op' && t.v === '(') { const e = this.expr(); this.eat(')'); return e }
    if (t.t === 'op' && t.v === '[') {
      const items: Expr[] = []
      while (!this.isOp(']')) { items.push(this.expr()); if (this.isOp(',')) this.p++; else break }
      this.eat(']')
      return { op: 'list', items }
    }
    if (t.t === 'id') {
      if (t.v === 'true') return true
      if (t.v === 'false') return false
      if (t.v === 'null') return null
      if (this.isOp('(')) {
        this.p++
        const args: (Expr | LambdaNode)[] = []
        while (!this.isOp(')')) { args.push(this.parseArg() as Expr | LambdaNode); if (this.isOp(',')) this.p++; else break }
        this.eat(')')
        return { op: 'call', fn: t.v, args: args as Expr[] }
      }
      return { op: 'ref', name: t.v }
    }
    throw new Unknown('unexpected symbol')
  }
}

/** Parses source text; throws `Unknown` when it is not something this small reader handles. */
export function parseText(src: string): Node {
  return new Parser(tokenize(src)).parseTop()
}

// ── evaluation ───────────────────────────────────────────────────────────────

function truthy(v: Json | undefined): boolean { return v !== null && v !== undefined && v !== false && v !== 0 && v !== '' }

const same = (a: Json | undefined, b: Json | undefined): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

function evalNode(n: Node, env: Env): Json {
  if (n === null || typeof n === 'number' || typeof n === 'boolean') return n
  if (typeof n === 'string') return evalNode(parseText(n), env)
  switch (n.op) {
    case 'lit': return n.value
    case 'ref': {
      if (!Object.prototype.hasOwnProperty.call(env, n.name)) throw new Unknown(`unknown name ${n.name}`)
      const v = env[n.name]
      if (v === undefined) throw new Unknown(`no value for ${n.name}`)
      return v
    }
    case 'get': {
      const t = evalNode(n.target, env)
      if (t !== null && typeof t === 'object' && !Array.isArray(t) && Object.prototype.hasOwnProperty.call(t, n.prop)) return (t as Record<string, Json>)[n.prop]
      throw new Unknown(`no ${n.prop}`)
    }
    case 'unary': {
      const v = evalNode(n.operand, env)
      if (n.operator === '!') return !truthy(v)
      if (typeof v === 'number') return -v
      throw new Unknown('bad minus')
    }
    case 'cond': return truthy(evalNode(n.if, env)) ? evalNode(n.then, env) : evalNode(n.else, env)
    case 'list': return n.items.map(i => evalNode(i, env))
    case 'binary': {
      if (n.operator === '&&') { const l = evalNode(n.left, env); return truthy(l) ? truthy(evalNode(n.right, env)) : false }
      if (n.operator === '||') { const l = evalNode(n.left, env); return truthy(l) ? true : truthy(evalNode(n.right, env)) }
      const l = evalNode(n.left, env)
      const r = evalNode(n.right, env)
      switch (n.operator) {
        case '==': return same(l, r)
        case '!=': return !same(l, r)
        case '+': return typeof l === 'number' && typeof r === 'number' ? l + r : `${display(l)}${display(r)}`
        case '-': case '*': case '/': case '%': case '<': case '<=': case '>': case '>=': {
          if (typeof l !== 'number' || typeof r !== 'number') throw new Unknown('numbers needed')
          switch (n.operator) {
            case '-': return l - r
            case '*': return l * r
            case '/': return r === 0 ? 0 : Math.trunc(l / r)
            case '%': return r === 0 ? 0 : l % r
            case '<': return l < r
            case '<=': return l <= r
            case '>': return l > r
            default: return l >= r
          }
        }
        default: throw new Unknown(`operator ${n.operator}`)
      }
    }
    case 'call': {
      const args = n.args as Node[]
      if (n.fn === 'count' && args.length === 1) { const v = evalNode(args[0], env); if (Array.isArray(v)) return v.length }
      if (n.fn === 'length' && args.length === 1) { const v = evalNode(args[0], env); if (typeof v === 'string') return v.length }
      if (n.fn === 'lower' && args.length === 1) { const v = evalNode(args[0], env); if (typeof v === 'string') return v.toLowerCase() }
      if (n.fn === 'upper' && args.length === 1) { const v = evalNode(args[0], env); if (typeof v === 'string') return v.toUpperCase() }
      throw new Unknown(`function ${n.fn}`)
    }
    default: throw new Unknown('lambda here')
  }
}

function display(v: Json): string {
  if (v === null) return ''
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

/** Evaluates an expression (text or AST). Throws `Unknown` when it cannot be worked out here. */
export function evalExpr(e: Expr | undefined, env: Env): Json {
  if (e === undefined) throw new Unknown('empty')
  return evalNode(e, env)
}

/** Evaluates `x => body` (text or lambda) once with `x` bound to `value`. */
export function evalLambda(src: Expr | undefined, value: Json, env: Env = {}): Json {
  if (typeof src !== 'string') throw new Unknown('not text')
  const node = parseText(src)
  if (typeof node === 'object' && node !== null && !Array.isArray(node) && node.op === 'lambda') {
    return evalNode(node.body, { ...env, [node.param]: value })
  }
  throw new Unknown('not a lambda')
}

export function isTruthy(v: Json | undefined): boolean { return truthy(v) }
