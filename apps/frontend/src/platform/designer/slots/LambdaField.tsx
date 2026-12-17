import type { Expr } from '../../../engine/types'
import { fieldId, useDesigner, useFieldDiagnostics } from '../context'
import { DiagnosticList, InfoButton } from '../ui'

const LAMBDA = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=>\s*([\s\S]*)$/

interface Props {
  path: string
  label: string
  hint?: string
  value: Expr | undefined
  /** Name of the one input, used when the field is empty (for example `v` or `part`). */
  param: string
  /** Plain-words explanation of the input name. */
  paramHelp: string
  /** Optional fields clear to `undefined` when emptied. */
  optional?: boolean
  onChange: (v: Expr | undefined) => void
}

/**
 * A one-line formula such as `v => v - 1`, edited as just the part after the arrow.
 * The text is stored as `name => formula`, which is what the engine reads.
 */
export function LambdaField({ path, label, hint, value, param, paramHelp, optional, onChange }: Props) {
  const { readOnly } = useDesigner()
  const diags = useFieldDiagnostics(path)
  const id = fieldId(path)
  const text = typeof value === 'string' ? value : ''
  const m = LAMBDA.exec(text)
  const name = m ? m[1] : param
  const body = m ? m[2] : text
  const written = value !== undefined && typeof value !== 'string'
  const hintId = `${id}-hint`
  return (
    <div className={`dz-field${diags.some(d => d.severity === 'error') ? ' dz-field-invalid' : ''}`}>
      <span className="dz-label-row"><label className="dz-label" htmlFor={id}>{label}</label><InfoButton text={`${paramHelp}${hint ? ` ${hint}` : ''}`} label={`About ${label}`} /></span>
      <div className="dz-lambda">
        <code className="dz-name-chip" aria-hidden="true">{name} {'\u2192'}</code>
        <input
          id={id} type="text" value={written ? 'Written with blocks. Edit it in the JSON tab.' : body}
          readOnly={readOnly || written} spellCheck={false} autoComplete="off"
          aria-describedby={hintId}
          aria-invalid={diags.some(d => d.severity === 'error') || undefined}
          onChange={e => {
            const b = e.target.value
            if (b.trim() === '') { onChange(optional ? undefined : ''); return }
            onChange(m || b.includes('=>') ? (m ? `${name} => ${b}` : b) : `${name} => ${b}`)
          }}
        />
      </div>
      <span id={hintId} hidden>{paramHelp}{hint ? ` ${hint}` : ''}</span>
      <DiagnosticList items={diags} />
    </div>
  )
}
