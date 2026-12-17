import type { Json } from '../../../engine/types'
import { uniqueId } from '../fields'
import { fieldId, useFieldDiagnostics } from '../context'
import { DiagnosticList } from '../ui'

export type Scalar = string | number | boolean

export function parseScalar(raw: string): Scalar {
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (/^-?\d+$/.test(raw)) return Number(raw)
  return raw
}

/** Like parseScalar, but also understands `null` and simple lists / objects (for starting values). */
export function parseJson(raw: string): Json {
  if (raw === 'null') return null
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try { return JSON.parse(raw) as Json } catch { return raw }
  }
  return parseScalar(raw)
}

function show(v: Json): string {
  if (v === null) return 'null'
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

export function replaceAt<T>(list: T[], i: number, next: T): T[] {
  return list.map((x, j) => (j === i ? next : x))
}

export function renameKey<V>(obj: Record<string, V>, from: string, to: string): Record<string, V> {
  const out: Record<string, V> = {}
  for (const [k, v] of Object.entries(obj)) out[k === from ? to : k] = v
  return out
}

interface Props {
  path: string
  label: string
  rows: Record<string, Json>
  onChange: (next: Record<string, Json>) => void
  readOnly: boolean
  addLabel: string
  hint?: string
  /** Value a new row starts with. */
  blank?: Json
  /** Parse typed values with support for `null` and lists. */
  rich?: boolean
}

/** A name / value table used for fixed properties, changeable values and place properties. */
export function KeyValueRows({ path, label, rows, onChange, readOnly, addLabel, hint, blank = '', rich }: Props) {
  const diags = useFieldDiagnostics(path)
  const parse = rich ? parseJson : parseScalar
  return (
    <div className="dz-field" id={fieldId(path)} tabIndex={-1}>
      <span className="dz-label">{label}</span>
      {hint && <p className="dz-hint">{hint}</p>}
      <ul className="dz-rows">
        {Object.entries(rows).map(([k, v]) => (
          <li key={k} className="dz-row">
            <input aria-label={`${label}: name`} type="text" value={k} readOnly={readOnly} onChange={e => onChange(renameKey(rows, k, e.target.value))} />
            <input aria-label={`${label}: value for ${k}`} type="text" value={show(v)} readOnly={readOnly} onChange={e => onChange({ ...rows, [k]: parse(e.target.value) })} />
            {!readOnly && <button type="button" className="dz-icon-btn" aria-label={`Remove ${k}`} onClick={() => { const n = { ...rows }; delete n[k]; onChange(n) }}>{'\u2715'}</button>}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange({ ...rows, [uniqueId('name', Object.keys(rows))]: blank })}>{addLabel}</button>
      )}
      <DiagnosticList items={diags} />
    </div>
  )
}
