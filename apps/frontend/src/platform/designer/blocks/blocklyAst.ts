// Pure, Blockly-free conversion between the rule AST and Blockly's JSON
// workspace serialization format. Implements the mapping table in
// docs/specs/engine-core-format.md section 6 exactly.
//
//   workspaceStateToAst(astToWorkspaceState(x, kind, sigs), kind, sigs) deep-equals x
//   (ignoring `id` / `note`, and normalising `else: []` to "no else").
//
// An expression slot is one value block plugged into a fixed `slot_result`
// anchor; a script slot is one statement chain inside a fixed `slot_do` anchor.

import type { Catalog, Expr, Lambda, Stmt } from '../../../engine/types'

export type SlotKind = 'expr' | 'script'
export type ParamKind = 'expr' | 'lambda'
export interface ParamSig { name: string; kind: ParamKind }
export interface Signatures {
  functions: Record<string, ParamSig[]>
  commands: Record<string, ParamSig[]>
}

export type FieldValue = string | number | boolean

export interface BlockState {
  type: string
  id?: string
  x?: number
  y?: number
  deletable?: boolean
  movable?: boolean
  fields?: Record<string, FieldValue>
  inputs?: Record<string, { block: BlockState }>
  next?: { block: BlockState }
  extraState?: { itemCount: number }
  icons?: { comment: { text: string; pinned: boolean; height: number; width: number } }
}

export interface WorkspaceState {
  blocks: { languageVersion: 0; blocks: BlockState[] }
}

export const BINARY_OPERATORS = ['+', '-', '*', '/', '%', '==', '!=', '<', '<=', '>', '>=', '&&', '||'] as const
export const UNARY_OPERATORS = ['!', '-'] as const
export const ROOT_EXPR = 'slot_result'
export const ROOT_SCRIPT = 'slot_do'

// ── signatures ───────────────────────────────────────────────────────────────

export function signaturesFromCatalog(
  catalog: Catalog,
  userFunctions: { id: string; params: string[] }[] = [],
  userProcedures: { id: string; params: string[] }[] = [],
): Signatures {
  const functions: Record<string, ParamSig[]> = {}
  const commands: Record<string, ParamSig[]> = {}
  for (const f of catalog.functions) functions[f.name] = f.params.map(p => ({ name: p.name, kind: p.kind }))
  for (const c of catalog.commands) commands[c.name] = c.params.map(p => ({ name: p.name, kind: p.kind }))
  for (const u of userFunctions) {
    if (u.id && !functions[u.id]) functions[u.id] = u.params.map(p => ({ name: p, kind: 'expr' as const }))
  }
  // A procedure is called like a command: a `do` node whose `fn` is the procedure id.
  for (const u of userProcedures) {
    if (u.id && !commands[u.id]) commands[u.id] = u.params.map(p => ({ name: p, kind: 'expr' as const }))
  }
  return { functions, commands }
}

/** Adds signatures for any call/command in the tree that is not yet known (shape inferred from the node). */
export function inferMissingSignatures(node: unknown, kind: SlotKind, sigs: Signatures): Signatures {
  const out: Signatures = { functions: { ...sigs.functions }, commands: { ...sigs.commands } }
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) { n.forEach(walk); return }
    if (n === null || typeof n !== 'object') return
    const o = n as Record<string, unknown>
    if (o.op === 'call' && typeof o.fn === 'string' && Array.isArray(o.args) && !out.functions[o.fn]) {
      out.functions[o.fn] = (o.args as unknown[]).map((a, i) => ({
        name: `arg${i + 1}`,
        kind: isLambda(a) ? 'lambda' : 'expr',
      }))
    }
    if (o.op === 'do' && typeof o.fn === 'string' && Array.isArray(o.args) && !out.commands[o.fn]) {
      out.commands[o.fn] = (o.args as unknown[]).map((_, i) => ({ name: `arg${i + 1}`, kind: 'expr' as const }))
    }
    Object.values(o).forEach(walk)
  }
  void kind
  walk(node)
  return out
}

function isLambda(a: unknown): a is Lambda {
  return typeof a === 'object' && a !== null && (a as { op?: unknown }).op === 'lambda'
}

// ── AST → workspace state ────────────────────────────────────────────────────

function withMeta(block: BlockState, node: { id?: string; note?: string }): BlockState {
  if (node.id) block.id = node.id
  if (node.note) block.icons = { comment: { text: node.note, pinned: false, height: 80, width: 160 } }
  return block
}

function value(block: BlockState): { block: BlockState } {
  return { block }
}

function exprToBlock(e: Expr | Lambda, sigs: Signatures): BlockState {
  if (e === null) return { type: 'lit_null' }
  if (typeof e === 'boolean') return { type: 'lit_bool', fields: { VALUE: e ? 'true' : 'false' } }
  if (typeof e === 'number') return { type: 'lit_number', fields: { VALUE: e } }
  if (typeof e === 'string') throw new Error('Text must be converted to blocks via the parser first')
  switch (e.op) {
    case 'lit': return withMeta({ type: 'lit_text', fields: { VALUE: e.value } }, e)
    case 'ref': return withMeta({ type: 'ref', fields: { NAME: e.name } }, e)
    case 'get':
      return withMeta({ type: 'get', fields: { PROP: e.prop }, inputs: { TARGET: value(exprToBlock(e.target, sigs)) } }, e)
    case 'binary':
      return withMeta({
        type: 'binary',
        fields: { OP: e.operator },
        inputs: { LEFT: value(exprToBlock(e.left, sigs)), RIGHT: value(exprToBlock(e.right, sigs)) },
      }, e)
    case 'unary':
      return withMeta({
        type: 'unary', fields: { OP: e.operator }, inputs: { OPERAND: value(exprToBlock(e.operand, sigs)) },
      }, e)
    case 'cond':
      return withMeta({
        type: 'cond',
        inputs: {
          IF: value(exprToBlock(e.if, sigs)),
          THEN: value(exprToBlock(e.then, sigs)),
          ELSE: value(exprToBlock(e.else, sigs)),
        },
      }, e)
    case 'list': {
      const inputs: Record<string, { block: BlockState }> = {}
      e.items.forEach((it, i) => { inputs[`ITEM${i}`] = value(exprToBlock(it, sigs)) })
      return withMeta({ type: 'list', extraState: { itemCount: e.items.length }, inputs }, e)
    }
    case 'call': {
      const fields: Record<string, FieldValue> = {}
      const inputs: Record<string, { block: BlockState }> = {}
      e.args.forEach((a, i) => {
        if (isLambda(a)) {
          fields[`VAR${i}`] = a.param
          inputs[`ARG${i}`] = value(exprToBlock(a.body, sigs))
        } else {
          inputs[`ARG${i}`] = value(exprToBlock(a, sigs))
        }
      })
      const block: BlockState = { type: `fn_${e.fn}`, inputs }
      if (Object.keys(fields).length > 0) block.fields = fields
      return withMeta(block, e)
    }
    case 'lambda':
      throw new Error('A lambda can only appear as an argument of a call')
  }
}

function stmtToBlock(s: Stmt, sigs: Signatures): BlockState {
  switch (s.op) {
    case 'var':
      return withMeta({ type: 'stmt_var', fields: { NAME: s.name }, inputs: { VALUE: value(exprToBlock(s.value, sigs)) } }, s)
    case 'assign':
      return withMeta({
        type: 'stmt_assign',
        inputs: { TARGET: value(exprToBlock(s.target, sigs)), VALUE: value(exprToBlock(s.value, sigs)) },
      }, s)
    case 'if': {
      const inputs: Record<string, { block: BlockState }> = { COND: value(exprToBlock(s.cond, sigs)) }
      const then = chainToBlock(s.then, sigs)
      if (then) inputs.THEN = value(then)
      const els = s.else ? chainToBlock(s.else, sigs) : undefined
      if (els) inputs.ELSE = value(els)
      return withMeta({ type: 'stmt_if', inputs }, s)
    }
    case 'foreach': {
      const inputs: Record<string, { block: BlockState }> = { IN: value(exprToBlock(s.in, sigs)) }
      const body = chainToBlock(s.do, sigs)
      if (body) inputs.DO = value(body)
      return withMeta({ type: 'stmt_foreach', fields: { VAR: s.var }, inputs }, s)
    }
    case 'do': {
      const inputs: Record<string, { block: BlockState }> = {}
      s.args.forEach((a, i) => { inputs[`ARG${i}`] = value(exprToBlock(a, sigs)) })
      return withMeta({ type: `cmd_${s.fn}`, inputs }, s)
    }
  }
}

function chainToBlock(stmts: Stmt[], sigs: Signatures): BlockState | undefined {
  let first: BlockState | undefined
  let last: BlockState | undefined
  for (const s of stmts) {
    const b = stmtToBlock(s, sigs)
    if (!first) first = b
    else if (last) last.next = { block: b }
    last = b
  }
  return first
}

export function astToWorkspaceState(node: Expr | Stmt[] | undefined, kind: SlotKind, sigs: Signatures): WorkspaceState {
  let root: BlockState
  if (kind === 'expr') {
    root = { type: ROOT_EXPR, x: 24, y: 24, deletable: false }
    if (node !== undefined) root.inputs = { VALUE: value(exprToBlock(node as Expr, sigs)) }
  } else {
    root = { type: ROOT_SCRIPT, x: 24, y: 24, deletable: false }
    if (typeof node === 'string') throw new Error('Text must be converted to blocks via the parser first')
    const chain = Array.isArray(node) ? chainToBlock(node, sigs) : undefined
    if (chain) root.inputs = { DO: value(chain) }
  }
  return { blocks: { languageVersion: 0, blocks: [root] } }
}

// ── workspace state → AST ────────────────────────────────────────────────────

export interface ToAstOptions {
  /** Block ids that should be written back as node ids (those that came from the AST). */
  keepIds?: ReadonlySet<string>
}

function str(v: FieldValue | undefined): string {
  return v === undefined ? '' : String(v)
}

function meta<T extends object>(node: T, b: BlockState, opts: ToAstOptions): T {
  const out = node as T & { id?: string; note?: string }
  if (b.id && opts.keepIds?.has(b.id)) out.id = b.id
  const note = b.icons?.comment.text
  if (note) out.note = note
  return out
}

function indexed(name: string, prefix: string): number | null {
  if (!name.startsWith(prefix)) return null
  const n = Number(name.slice(prefix.length))
  return Number.isInteger(n) && n >= 0 ? n : null
}

function blockToExpr(b: BlockState | undefined, opts: ToAstOptions): Expr {
  if (!b) return null
  const f = b.fields ?? {}
  const inp = (n: string): Expr => blockToExpr(b.inputs?.[n]?.block, opts)
  switch (b.type) {
    case 'lit_number': return Number(f.VALUE ?? 0)
    case 'lit_bool': return f.VALUE === true || f.VALUE === 'true'
    case 'lit_null': return null
    case 'lit_text': return meta({ op: 'lit' as const, value: str(f.VALUE) }, b, opts)
    case 'ref': return meta({ op: 'ref' as const, name: str(f.NAME) }, b, opts)
    case 'get': return meta({ op: 'get' as const, target: inp('TARGET'), prop: str(f.PROP) }, b, opts)
    case 'binary':
      return meta({ op: 'binary' as const, operator: str(f.OP), left: inp('LEFT'), right: inp('RIGHT') }, b, opts)
    case 'unary': return meta({ op: 'unary' as const, operator: str(f.OP), operand: inp('OPERAND') }, b, opts)
    case 'cond': return meta({ op: 'cond' as const, if: inp('IF'), then: inp('THEN'), else: inp('ELSE') }, b, opts)
    case 'list': {
      const count = b.extraState?.itemCount ?? 0
      const items: Expr[] = []
      for (let i = 0; i < count; i++) items.push(inp(`ITEM${i}`))
      return meta({ op: 'list' as const, items }, b, opts)
    }
    default:
      if (b.type.startsWith('fn_')) {
        const args = collectArgs(b, opts)
        return meta({ op: 'call' as const, fn: b.type.slice(3), args }, b, opts)
      }
      return null
  }
}

function collectArgs(b: BlockState, opts: ToAstOptions): (Expr | Lambda)[] {
  let max = -1
  for (const k of Object.keys(b.inputs ?? {})) {
    const i = indexed(k, 'ARG')
    if (i !== null && i > max) max = i
  }
  for (const k of Object.keys(b.fields ?? {})) {
    const i = indexed(k, 'VAR')
    if (i !== null && i > max) max = i
  }
  const args: (Expr | Lambda)[] = []
  for (let i = 0; i <= max; i++) {
    const body = blockToExpr(b.inputs?.[`ARG${i}`]?.block, opts)
    const param = b.fields?.[`VAR${i}`]
    args.push(param !== undefined ? { op: 'lambda', param: str(param), body } : body)
  }
  return args
}

function chainToStmts(first: BlockState | undefined, sigs: Signatures, opts: ToAstOptions): Stmt[] {
  const out: Stmt[] = []
  for (let b = first; b; b = b.next?.block) {
    const s = blockToStmt(b, sigs, opts)
    if (s) out.push(s)
  }
  return out
}

function blockToStmt(b: BlockState, sigs: Signatures, opts: ToAstOptions): Stmt | null {
  const f = b.fields ?? {}
  const inp = (n: string): Expr => blockToExpr(b.inputs?.[n]?.block, opts)
  switch (b.type) {
    case 'stmt_var': return meta({ op: 'var' as const, name: str(f.NAME), value: inp('VALUE') }, b, opts)
    case 'stmt_assign': return meta({ op: 'assign' as const, target: inp('TARGET'), value: inp('VALUE') }, b, opts)
    case 'stmt_if': {
      const node: Stmt = { op: 'if', cond: inp('COND'), then: chainToStmts(b.inputs?.THEN?.block, sigs, opts) }
      const els = chainToStmts(b.inputs?.ELSE?.block, sigs, opts)
      if (els.length > 0) node.else = els
      return meta(node, b, opts)
    }
    case 'stmt_foreach':
      return meta({
        op: 'foreach' as const, var: str(f.VAR), in: inp('IN'), do: chainToStmts(b.inputs?.DO?.block, sigs, opts),
      }, b, opts)
    default:
      if (b.type.startsWith('cmd_')) {
        const n = sigs.commands[b.type.slice(4)]?.length ?? -1
        let max = n - 1
        for (const k of Object.keys(b.inputs ?? {})) {
          const i = indexed(k, 'ARG')
          if (i !== null && i > max) max = i
        }
        const args: Expr[] = []
        for (let i = 0; i <= max; i++) args.push(inp(`ARG${i}`))
        return meta({ op: 'do' as const, fn: b.type.slice(4), args }, b, opts)
      }
      return null
  }
}

export function workspaceStateToAst(
  state: WorkspaceState,
  kind: SlotKind,
  sigs: Signatures = { functions: {}, commands: {} },
  opts: ToAstOptions = {},
): Expr | Stmt[] {
  const roots = state.blocks?.blocks ?? []
  const wanted = kind === 'expr' ? ROOT_EXPR : ROOT_SCRIPT
  const root = roots.find(r => r.type === wanted)
  if (kind === 'expr') return blockToExpr(root?.inputs?.VALUE?.block, opts)
  return chainToStmts(root?.inputs?.DO?.block, sigs, opts)
}

/** Ids of every node in the AST that carries one (so they can be written back). */
export function collectIds(node: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(node)) node.forEach(n => collectIds(n, into))
  else if (node !== null && typeof node === 'object') {
    const o = node as Record<string, unknown>
    if (typeof o.id === 'string') into.add(o.id)
    Object.values(o).forEach(v => collectIds(v, into))
  }
  return into
}

// ── problems (stray blocks, empty sockets) ───────────────────────────────────

function requiredValueInputs(b: BlockState, sigs: Signatures): string[] {
  switch (b.type) {
    case ROOT_EXPR: return ['VALUE']
    case 'get': return ['TARGET']
    case 'binary': return ['LEFT', 'RIGHT']
    case 'unary': return ['OPERAND']
    case 'cond': return ['IF', 'THEN', 'ELSE']
    case 'list': return Array.from({ length: b.extraState?.itemCount ?? 0 }, (_, i) => `ITEM${i}`)
    case 'stmt_var': return ['VALUE']
    case 'stmt_assign': return ['TARGET', 'VALUE']
    case 'stmt_if': return ['COND']
    case 'stmt_foreach': return ['IN']
    default:
      if (b.type.startsWith('fn_')) return (sigs.functions[b.type.slice(3)] ?? []).map((_, i) => `ARG${i}`)
      if (b.type.startsWith('cmd_')) return (sigs.commands[b.type.slice(4)] ?? []).map((_, i) => `ARG${i}`)
      return []
  }
}

/** Human-readable problems that the AST silently normalises away. */
export function findProblems(state: WorkspaceState, kind: SlotKind, sigs: Signatures): string[] {
  const problems: string[] = []
  const wanted = kind === 'expr' ? ROOT_EXPR : ROOT_SCRIPT
  const roots = state.blocks?.blocks ?? []
  const strays = roots.filter(r => r.type !== wanted).length
  if (strays > 0) {
    problems.push(`${strays} loose block${strays === 1 ? '' : 's'} not attached to the rule will be ignored.`)
  }
  let empty = 0
  const visit = (b: BlockState | undefined): void => {
    for (let cur = b; cur; cur = cur.next?.block) {
      for (const name of requiredValueInputs(cur, sigs)) {
        if (!cur.inputs?.[name]) empty++
      }
      for (const input of Object.values(cur.inputs ?? {})) visit(input.block)
    }
  }
  roots.filter(r => r.type === wanted).forEach(r => visit(r))
  if (empty > 0) problems.push(`${empty} empty slot${empty === 1 ? '' : 's'} will be treated as "nothing".`)
  return problems
}
