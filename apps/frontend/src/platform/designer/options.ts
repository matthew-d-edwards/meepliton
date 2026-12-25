// Helpers for options and "only included when" conditions (docs/specs/engine-core-format.md 15.4, 16.2).
import type { Expr, OptionDef, OptionValue } from '../../engine/types'
import { bin, get, lit, not, ref } from './studio/model/ast'

export type OptionValues = Record<string, OptionValue>

export function defaultValues(options: OptionDef[]): OptionValues {
  const out: OptionValues = {}
  for (const o of options) if (o.id) out[o.id] = o.default
  return out
}

export function valueLabel(o: OptionDef, v: OptionValue | undefined): string {
  if (v === undefined) return ''
  if (o.kind === 'toggle') return v === true ? 'on' : 'off'
  if (o.kind === 'choice') return o.choices?.find(c => c.value === v)?.label || String(v)
  return String(v)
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
  if (typeof when === 'string') return { kind: 'custom' }
  const node: unknown = when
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

/** The tree `readWhen` reads. */
export function writeWhen(c: WhenChoice): Expr | undefined {
  if (c.kind === 'always' || c.kind === 'custom') return undefined
  const is = get(ref('option'), c.option)
  return c.kind === 'toggle' ? (c.on ? is : not(is)) : c.kind === 'choice' ? bin('==', is, lit(c.value)) : bin('>=', is, lit(c.n))
}

/** Whether a value picked earlier is still one the option takes. */
export function fitsOption(o: OptionDef, v: OptionValue | undefined): boolean {
  if (o.kind === 'toggle') return typeof v === 'boolean'
  if (o.kind === 'choice') return !!o.choices?.some(c => c.value === v)
  return typeof v === 'number' && numberInRange(o, v) === v
}

export function numberInRange(o: OptionDef, v: number): number {
  const lo = o.min ?? Number.NEGATIVE_INFINITY
  const hi = o.max ?? Number.POSITIVE_INFINITY
  return Math.min(hi, Math.max(lo, v))
}
