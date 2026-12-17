import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ActionInput, Json } from '../../../engine/types'
import styles from '../styles.module.css'
import {
  DEFAULT_TEXT_MAX, clampInt, inputProblem, manyBounds, moveValue, numberBounds, tableInputs, toggleValue,
} from '../useActionPicker'
import type { FormState } from '../useActionPicker'
import type { TargetIndex } from '../targets'
import { RichText, spoken } from '../richText'

interface Props {
  form: FormState
  ix: TargetIndex
  onChange: (name: string, value: Json | undefined) => void
  onActive: (name: string) => void
  onConfirm: () => void
  onCancel: () => void
  /** Replaces the action's label as the form's heading (a question's text; the buttons then say just "Answer"). */
  title?: string
}

const same = (a: Json, b: Json) => JSON.stringify(a) === JSON.stringify(b)
const asList = (v: Json | undefined): Json[] => (Array.isArray(v) ? v : [])

function labelOf(input: ActionInput, value: Json): string {
  return spoken((input.candidates ?? []).find(c => same(c.value, value))?.label ?? String(value))
}

interface FieldProps {
  input: ActionInput
  value: Json | undefined
  onChange: (value: Json | undefined) => void
  /** Offer "choose on the table" (more than one input can be tapped on the table). */
  tableToggle: { active: boolean; onActive: () => void } | null
  tapsOnTable: boolean
}

function ManyStatus({ input, n }: { input: ActionInput; n: number }) {
  const { min, max } = manyBounds(input)
  const need = n < min ? ` \u2014 at least ${min} needed` : ''
  return <p className={styles.formCount} role="status">{n} of {max} chosen{need}</p>
}

function PickMany({ input, value, onChange }: FieldProps) {
  const chosen = asList(value)
  const { max } = manyBounds(input)
  return (
    <>
      <ManyStatus input={input} n={chosen.length} />
      <ul className={styles.checkList}>
        {(input.candidates ?? []).map(c => {
          const on = chosen.some(v => same(v, c.value))
          const blocked = !on && chosen.length >= max
          return (
            <li key={JSON.stringify(c.value)}>
              <label className={`${styles.checkRow} ${on ? styles.checkOn : ''}`}>
                <input type="checkbox" checked={on} disabled={blocked} onChange={() => onChange(toggleValue(input, chosen, c.value))} />
                <span><RichText text={c.label} /></span>
              </label>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Order({ input, value, onChange }: FieldProps) {
  const chosen = asList(value)
  const { max } = manyBounds(input)
  const rest = (input.candidates ?? []).filter(c => !chosen.some(v => same(v, c.value)))
  return (
    <>
      <ManyStatus input={input} n={chosen.length} />
      <ol className={styles.orderList} aria-label={`${input.label}, in order`}>
        {chosen.map((v, i) => {
          const name = labelOf(input, v)
          return (
            <li key={JSON.stringify(v)} className={styles.orderRow}>
              <span className={styles.orderNo} aria-hidden="true">{i + 1}</span>
              <span className={styles.orderName}>{name}</span>
              <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} disabled={i === 0} aria-label={`Move ${name} up, now ${i + 1} of ${chosen.length}`} onClick={() => onChange(moveValue(chosen, i, i - 1))}>Up</button>
              <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} disabled={i === chosen.length - 1} aria-label={`Move ${name} down, now ${i + 1} of ${chosen.length}`} onClick={() => onChange(moveValue(chosen, i, i + 1))}>Down</button>
              <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} aria-label={`Remove ${name}`} onClick={() => onChange(chosen.filter((_, j) => j !== i))}>Remove</button>
            </li>
          )
        })}
      </ol>
      {rest.length > 0 && chosen.length < max && (
        <div className={styles.buttonRow} role="group" aria-label={`Add to ${input.label}`}>
          {rest.map(c => (
            <button key={JSON.stringify(c.value)} type="button" className={`btn btn-secondary ${styles.miniBtn}`} aria-label={`Add ${c.label} as number ${chosen.length + 1}`} onClick={() => onChange([...chosen, c.value])}>
              + <RichText text={c.label} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

function NumberField({ input, value, onChange }: FieldProps) {
  const id = useId()
  const b = numberBounds(input)
  const bounded = Number.isFinite(input.min) && Number.isFinite(input.max)
  const current = typeof value === 'number' ? value : null
  const [draft, setDraft] = useState<string>(current === null ? '' : String(current))
  const set = (n: number) => { const c = clampInt(n, b.min, b.max); setDraft(String(c)); onChange(c) }
  return (
    <div className={styles.stepper}>
      <button type="button" className={`btn btn-secondary ${styles.stepBtn}`} aria-label={`Decrease ${input.label}`} disabled={current !== null && current <= b.min} onClick={() => set((current ?? b.min) - 1)}>{'\u2212'}</button>
      <input
        id={id}
        className={styles.numInput}
        type="number"
        inputMode="numeric"
        step={1}
        min={bounded ? b.min : undefined}
        max={bounded ? b.max : undefined}
        value={draft}
        aria-label={input.label}
        aria-describedby={`${id}-range`}
        onChange={e => {
          setDraft(e.target.value)
          const n = e.target.valueAsNumber
          if (Number.isFinite(n)) onChange(clampInt(n, b.min, b.max))
          else onChange(undefined)
        }}
        onBlur={() => { if (current !== null) setDraft(String(current)) }}
      />
      <button type="button" className={`btn btn-secondary ${styles.stepBtn}`} aria-label={`Increase ${input.label}`} disabled={current !== null && current >= b.max} onClick={() => set((current ?? b.min) + 1)}>+</button>
      <span id={`${id}-range`} className={styles.formHint}>{bounded ? `From ${b.min} to ${b.max}` : 'A whole number'}</span>
    </div>
  )
}

function TextField({ input, value, onChange }: FieldProps) {
  const id = useId()
  const max = input.maxLength ?? DEFAULT_TEXT_MAX
  const text = typeof value === 'string' ? value : ''
  return (
    <div className={styles.textField}>
      <input
        id={id}
        className={styles.textInput}
        type="text"
        maxLength={max}
        value={text}
        aria-label={input.label}
        aria-describedby={`${id}-count`}
        autoComplete="off"
        onChange={e => onChange(e.target.value)}
      />
      <span id={`${id}-count`} className={styles.formHint}>{text.length} / {max} characters</span>
    </div>
  )
}

function PickOne({ input, value, onChange }: FieldProps) {
  const name = useId()
  return (
    <ul className={styles.checkList}>
      {(input.candidates ?? []).map(c => {
        const on = value !== undefined && same(value, c.value)
        return (
          <li key={JSON.stringify(c.value)}>
            <label className={`${styles.checkRow} ${on ? styles.checkOn : ''}`}>
              <input type="radio" name={name} checked={on} onChange={() => onChange(c.value)} />
              <span><RichText text={c.label} /></span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

function Field(props: FieldProps) {
  const { input, tableToggle, tapsOnTable } = props
  const body = input.kind === 'pickMany' ? <PickMany {...props} />
    : input.kind === 'order' ? <Order {...props} />
      : input.kind === 'number' ? <NumberField {...props} />
        : input.kind === 'text' ? <TextField {...props} />
          : <PickOne {...props} />
  return (
    <fieldset className={styles.field}>
      <legend className={styles.fieldLegend}><RichText text={input.label} /></legend>
      {tapsOnTable && (
        tableToggle
          ? <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} aria-pressed={tableToggle.active} onClick={tableToggle.onActive}>
              {tableToggle.active ? 'Choosing on the table' : 'Choose on the table'}
            </button>
          : <p className={styles.formHint}>You can also tap them on the table.</p>
      )}
      {body}
    </fieldset>
  )
}

/** Collects the extra input an action needs (several picks, an order, a number, some text) before it is sent. */
export function InputForm({ form, ix, onChange, onActive, onConfirm, onCancel, title }: Props) {
  const inputs = form.action.inputs ?? []
  const headRef = useRef<HTMLHeadingElement>(null)
  const problems = inputs.map(i => inputProblem(i, form.values[i.name])).filter((p): p is string => p !== null)
  const onTable = tableInputs(inputs, ix)
  const errId = useId()
  useEffect(() => { headRef.current?.focus({ preventScroll: true }) }, [])
  const submit = (e: FormEvent) => { e.preventDefault(); onConfirm() }
  return (
    <form className={styles.inputForm} onSubmit={submit} aria-labelledby={`${errId}-h`} noValidate>
      <h4 id={`${errId}-h`} ref={headRef} tabIndex={-1} className={styles.formTitle}><RichText text={title ?? form.action.label} /></h4>
      {inputs.map(i => (
        <Field
          key={i.name}
          input={i}
          value={form.values[i.name]}
          onChange={v => onChange(i.name, v)}
          tapsOnTable={onTable.some(t => t.name === i.name)}
          tableToggle={onTable.length > 1 && onTable.some(t => t.name === i.name) ? { active: form.active === i.name, onActive: () => onActive(i.name) } : null}
        />
      ))}
      {form.error && <p className={styles.formError} role="alert">{form.error}</p>}
      {problems.length > 0 && <p id={errId} className={styles.formHint}>{problems[0]}</p>}
      <div className={styles.buttonRow}>
        <button type="submit" className={`btn btn-primary ${styles.actionBtn}`} disabled={problems.length > 0} aria-describedby={problems.length > 0 ? errId : undefined}><RichText text={form.action.label} /></button>
        <button type="button" className={`btn btn-secondary ${styles.actionBtn}`} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
