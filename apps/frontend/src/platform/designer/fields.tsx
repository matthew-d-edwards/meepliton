import { useHelp } from './helpText'
import { ReactNode, useEffect, useState } from 'react'
import { DiagnosticList, Field, InfoButton } from './ui'
import { useDesigner, useFieldDiagnostics } from './context'
import { IconInsert } from './workshop/art/IconInsert'

export const SLUG = /^[a-z][A-Za-z0-9]*$/

export function uniqueId(base: string, existing: string[]): string {
  if (!existing.includes(base)) return base
  let n = 2
  while (existing.includes(`${base}${n}`)) n++
  return `${base}${n}`
}

/** A label no other has yet: "Board", then "Board 2", "Board 3". */
export function uniqueLabel(base: string, existing: (string | undefined)[]): string {
  const taken = new Set(existing.map(x => (x ?? '').trim().toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  let n = 2
  while (taken.has(`${base} ${n}`.toLowerCase())) n++
  return `${base} ${n}`
}

interface TextProps {
  path: string
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  /** Validate as an id: letters and digits, starting with a lower-case letter. */
  slug?: boolean
  className?: string
}

export function TextField({ path, label, hint, value, onChange, placeholder, slug, className }: TextProps) {
  const bad = slug && value !== '' && !SLUG.test(value)
  const { definition } = useDesigner()
  return (
    <Field path={path} label={label} hint={hint} className={className}>
      {a => (
        <>
          <input
            id={a.id}
            type="text"
            value={value}
            placeholder={placeholder}
            readOnly={a.readOnly}
            aria-invalid={a.invalid || bad || undefined}
            aria-describedby={a.describedBy}
            autoComplete="off"
            spellCheck={false}
            onChange={e => onChange(e.target.value)}
          />
          {!slug && <IconInsert def={definition} inputId={a.id} value={value} onChange={onChange} readOnly={a.readOnly} />}
          {bad && (
            <p className="dz-diag dz-diag-error">
              <span aria-hidden="true">{'\u2716'} </span>Error: Use letters and numbers only, starting with a lower-case letter (for example hand2).
            </p>
          )}
        </>
      )}
    </Field>
  )
}

export function TextAreaField({ path, label, hint, value, onChange }: Omit<TextProps, 'slug' | 'placeholder'>) {
  const { definition } = useDesigner()
  return (
    <Field path={path} label={label} hint={hint}>
      {a => (
        <>
          <textarea
            id={a.id}
            className="dz-textarea"
            rows={3}
            value={value}
            readOnly={a.readOnly}
            aria-invalid={a.invalid || undefined}
            aria-describedby={a.describedBy}
            onChange={e => onChange(e.target.value)}
          />
          <IconInsert def={definition} inputId={a.id} value={value} onChange={onChange} readOnly={a.readOnly} />
        </>
      )}
    </Field>
  )
}

interface NumberProps {
  path: string
  label: string
  hint?: string
  /** Undefined shows an empty box. */
  value: number | undefined
  required?: boolean
  min?: number
  max?: number
  onChange: (v: number) => void
}

export function NumberField({ path, label, hint, value, required, min, max, onChange }: NumberProps) {
  const [draft, setDraft] = useState(value === undefined ? '' : String(value))
  useEffect(() => {
    setDraft(prev => (Number(prev) === value ? prev : value === undefined ? '' : String(value)))
  }, [value])
  return (
    <Field path={path} label={label} hint={hint}>
      {a => (
        <input
          id={a.id}
          type="number"
          inputMode="numeric"
          value={draft}
          min={min}
          max={max}
          readOnly={a.readOnly}
          required={required}
          aria-required={required || undefined}
          aria-invalid={a.invalid || (required && value === undefined) || undefined}
          aria-describedby={a.describedBy}
          onChange={e => {
            setDraft(e.target.value)
            const n = Number(e.target.value)
            if (e.target.value !== '' && Number.isFinite(n)) onChange(Math.trunc(n))
          }}
        />
      )}
    </Field>
  )
}

export interface Option<T extends string> { value: T; label: string; disabled?: boolean }

interface SelectProps<T extends string> {
  path: string
  label: string
  hint?: string
  value: T
  options: Option<T>[]
  onChange: (v: T) => void
}

export function SelectField<T extends string>({ path, label, hint, value, options, onChange }: SelectProps<T>) {
  return (
    <Field path={path} label={label} hint={hint}>
      {a => (
        <select
          id={a.id}
          value={value}
          disabled={a.readOnly}
          aria-invalid={a.invalid || undefined}
          aria-describedby={a.describedBy}
          onChange={e => onChange(e.target.value as T)}
        >
          {options.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
        </select>
      )}
    </Field>
  )
}

interface SegProps<T extends string> {
  path: string
  label: string
  hint?: string
  value: T
  options: Option<T>[]
  onChange: (v: T) => void
  readOnly: boolean
  children?: ReactNode
}

/** Radio group styled as a segmented control. */
export function SegField<T extends string>({ path, label, hint, value, options, onChange, readOnly }: SegProps<T>) {
  const diags = useFieldDiagnostics(path)
  const name = `seg-${path}`
  return (
    <fieldset className="dz-field dz-fieldset" id={`dz-f-${path.replace(/[^A-Za-z0-9]+/g, '-').replace(/-$/, '')}`} tabIndex={-1}>
      <legend className="dz-label">{label}{hint && <InfoButton text={hint} label={`About ${label}`} />}</legend>
      <div className="dz-seg">
        {options.map(o => (
          <label key={o.value} className={`dz-seg-opt${value === o.value ? ' on' : ''}${o.disabled ? ' off' : ''}`}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              disabled={readOnly || o.disabled}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
      <DiagnosticList items={diags} />
    </fieldset>
  )
}

export function CheckField({ path, label, title, checked, onChange, readOnly }: {
  path: string; label: string; /** The long form, shown on hover and read after the label. */ title?: string; checked: boolean; onChange: (v: boolean) => void; readOnly: boolean
}) {
  const diags = useFieldDiagnostics(path)
  const help = useHelp(title)
  return (
    <div className="dz-field">
      <label className="dz-check" title={title}>
        <input type="checkbox" checked={checked} disabled={readOnly} aria-describedby={help.id} onChange={e => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      {help.node}
      <DiagnosticList items={diags} />
    </div>
  )
}
