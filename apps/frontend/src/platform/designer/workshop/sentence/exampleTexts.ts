// Test helper: every expression and script in a game definition, with the names in scope where it sits. The examples keep their
// rules as source text; the parsed form comes from `fixtures/example-asts.json` (made by `scripts/genExampleAsts.ts`).
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { Env, baseEnv, envForAction, envForRule } from './env'

export interface Piece { game: string; where: string; kind: 'expr' | 'script'; text: string; env: Env }

type Rec = Record<string, unknown>
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** Every text in the definition that the server can parse, with the kind it is. */
export function piecesOf(game: string, def: GameDefinition): Piece[] {
  const out: Piece[] = []
  const add = (where: string, kind: 'expr' | 'script', text: unknown, env: Env): void => { if (isText(text)) out.push({ game, where, kind, text, env }) }
  for (const a of def.actions ?? []) {
    const env = envForAction(def, a as { params?: { name: string; label?: string; kind?: string }[] })
    add(`action ${a.id} effect`, 'script', a.effect, env)
    for (const [i, p] of (a.params ?? []).entries()) add(`action ${a.id} pick ${i}`, 'expr', p.from, env)
    for (const [i, r] of (a.require ?? []).entries()) add(`action ${a.id} only if ${i}`, 'expr', r.when, env)
  }
  for (const r of def.rules ?? []) {
    const env = envForRule(def, r)
    add(`rule ${r.id} if`, 'expr', r.if, env)
    add(`rule ${r.id} do`, 'script', r.do, env)
  }
  for (const p of def.phases ?? []) {
    const env = baseEnv(def)
    for (const k of ['onEnter', 'onExit', 'onResume', 'afterAll', 'onTimeout'] as const) add(`stage ${p.id} ${k}`, 'script', (p as unknown as Rec)[k], env)
    for (const k of ['active', 'timeLimit', 'resolveOrder'] as const) add(`stage ${p.id} ${k}`, 'expr', (p as unknown as Rec)[k], env)
  }
  for (const f of def.functions ?? []) add(`calc ${f.id}`, 'expr', f.body, baseEnv(def, { inputVars: f.params, numberVars: f.params }))
  for (const v of def.vars ?? []) add(`value ${v.id}`, 'expr', v.compute, baseEnv(def))
  for (const p of def.procedures ?? []) add(`routine ${p.id}`, 'script', p.body, baseEnv(def, { inputVars: p.params, numberVars: p.params }))
  if (def.result?.score !== undefined) add('result score', 'expr', def.result.score, baseEnv(def))
  add('setup', 'script', def.setup, baseEnv(def))
  return out
}

export type AstFixture = Record<string, Expr | Stmt[]>
export const fixtureKey = (kind: 'expr' | 'script', text: string): string => `${kind}:${text}`
