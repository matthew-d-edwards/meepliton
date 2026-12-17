// Helpers for options and "only included when" conditions (docs/specs/engine-core-format.md 15.4, 16.2).
import type { Expr, GameDefinition, Json, OptionDef, OptionValue } from '../../engine/types'
import { Unknown, evalExpr, isTruthy, parseText } from './evalExpr'

export type OptionValues = Record<string, OptionValue>

export function defaultValues(options: OptionDef[]): OptionValues {
  const out: OptionValues = {}
  for (const o of options) if (o.id) out[o.id] = o.default
  return out
}

/** Options of an expansion are its base's options plus its own (own ones win on the same id). */
export function allOptions(def: GameDefinition, base: GameDefinition | null): OptionDef[] {
  const own = def.options ?? []
  const inherited = (base?.options ?? []).filter(b => !own.some(o => o.id === b.id))
  return [...inherited, ...own]
}

export function valueLabel(o: OptionDef, v: OptionValue | undefined): string {
  if (v === undefined) return ''
  if (o.kind === 'toggle') return v === true ? 'on' : 'off'
  if (o.kind === 'choice') return o.choices?.find(c => c.value === v)?.label || String(v)
  return String(v)
}

/** "Harbour buildings is on", "Game length is Short" — used in badges, previews and problems. */
export function settingText(o: OptionDef | undefined, id: string, v: OptionValue): string {
  if (!o) return `${id} is ${String(v)}`
  return `${o.label || o.id} is ${valueLabel(o, v)}`
}

export type WhenState = 'included' | 'excluded' | 'unknown'

/** Works out one `when` for the previewed option values (nothing is said about `playerCount`). */
export function whenState(when: Expr | undefined, values: OptionValues): WhenState {
  if (when === undefined || when === '') return 'included'
  try {
    return isTruthy(evalExpr(when, { option: values as unknown as Json })) ? 'included' : 'excluded'
  } catch (e) {
    if (e instanceof Unknown) return 'unknown'
    return 'unknown'
  }
}

// ── the simple forms the designer can show as a sentence ─────────────────────

export type WhenChoice =
  | { kind: 'always' }
  | { kind: 'toggle'; option: string; on: boolean }
  | { kind: 'choice'; option: string; value: string }
  | { kind: 'atLeast'; option: string; n: number }
  | { kind: 'custom' }

function optionRef(n: unknown): string | null {
  if (n && typeof n === 'object' && (n as { op?: string }).op === 'get') {
    const g = n as { target: unknown; prop: string }
    if (g.target && typeof g.target === 'object' && (g.target as { op?: string; name?: string }).op === 'ref' && (g.target as { name?: string }).name === 'option') return g.prop
  }
  return null
}

export function readWhen(when: Expr | undefined, options: OptionDef[]): WhenChoice {
  if (when === undefined || when === '') return { kind: 'always' }
  let node: unknown
  try { node = typeof when === 'string' ? parseText(when) : when } catch { return { kind: 'custom' } }
  const known = (id: string | null): OptionDef | undefined => options.find(o => o.id === id)
  const direct = optionRef(node)
  if (direct && known(direct)?.kind === 'toggle') return { kind: 'toggle', option: direct, on: true }
  if (node && typeof node === 'object') {
    const n = node as { op?: string; operator?: string; operand?: unknown; left?: unknown; right?: unknown }
    if (n.op === 'unary' && n.operator === '!') {
      const id = optionRef(n.operand)
      if (id && known(id)?.kind === 'toggle') return { kind: 'toggle', option: id, on: false }
    }
    if (n.op === 'binary') {
      const id = optionRef(n.left)
      const o = known(id)
      const r = n.right
      if (id && o && n.operator === '==' && o.kind === 'choice' && r && typeof r === 'object' && (r as { op?: string }).op === 'lit') {
        return { kind: 'choice', option: id, value: String((r as { value: string }).value) }
      }
      if (id && o && n.operator === '>=' && o.kind === 'number' && typeof r === 'number') return { kind: 'atLeast', option: id, n: r }
    }
  }
  return { kind: 'custom' }
}

export function writeWhen(c: WhenChoice): Expr | undefined {
  switch (c.kind) {
    case 'always': return undefined
    case 'toggle': return c.on ? `option.${c.option}` : `!option.${c.option}`
    case 'choice': return `option.${c.option} == ${JSON.stringify(c.value)}`
    case 'atLeast': return `option.${c.option} >= ${c.n}`
    case 'custom': return ''
  }
}

/** A sentence for badges: "Harbour buildings is on", or "a rule you wrote". */
export function describeWhen(when: Expr | undefined, options: OptionDef[]): string {
  const c = readWhen(when, options)
  const o = (id: string): OptionDef | undefined => options.find(x => x.id === id)
  switch (c.kind) {
    case 'always': return ''
    case 'toggle': return settingText(o(c.option), c.option, c.on)
    case 'choice': return settingText(o(c.option), c.option, c.value)
    case 'atLeast': return `${o(c.option)?.label || c.option} is at least ${c.n}`
    case 'custom': return 'a rule you wrote'
  }
}

export function hasWhen(when: Expr | undefined): boolean {
  return when !== undefined && when !== '' && !(Array.isArray(when) && when.length === 0)
}

export function numberInRange(o: OptionDef, v: number): number {
  const lo = o.min ?? Number.NEGATIVE_INFINITY
  const hi = o.max ?? Number.POSITIVE_INFINITY
  return Math.min(hi, Math.max(lo, v))
}

/** Every element of a definition that carries a `when`, with a short name for it. */
export function conditionalElements(def: GameDefinition): { name: string; when: Expr }[] {
  const out: { name: string; when: Expr }[] = []
  const add = (kind: string, id: string | undefined, when: Expr | undefined): void => { if (hasWhen(when)) out.push({ name: `${kind} ${id ?? ''}`.trim(), when: when as Expr }) }
  for (const s of def.components) {
    add('piece type', s.id, s.when)
    for (const it of s.items ?? []) add('item', it.id, it.when)
    for (const r of s.rules ?? []) add('piece rule', r.id, r.when)
    for (const it of s.items ?? []) for (const r of it.rules ?? []) add('piece rule', r.id, r.when)
  }
  for (const b of def.boards ?? []) add('board', b.id, b.when)
  for (const z of def.zones) add('zone', z.id, z.when)
  for (const v of def.vars) add('variable', v.id, v.when)
  for (const p of def.procedures ?? []) add('reusable step', p.id, p.when)
  for (const r of def.rules ?? []) add('rule', r.id, r.when)
  for (const p of def.phases) add('stage', p.id, p.when)
  for (const a of def.actions) add('action', a.id, a.when)
  return out
}

export function countExcluded(def: GameDefinition, values: OptionValues): number {
  return conditionalElements(def).filter(e => whenState(e.when, values) === 'excluded').length
}
