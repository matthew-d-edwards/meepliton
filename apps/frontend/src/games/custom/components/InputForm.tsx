import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ActionInput, Json, RouteStep } from '../../../engine/types'
import styles from '../styles.module.css'
import {
  DEFAULT_TEXT_MAX, clampInt, inputProblem, manyBounds, moveValue, numberBounds, tableInputs, toggleValue,
} from '../useActionPicker'
import type { FormState } from '../useActionPicker'
import type { TargetIndex } from '../targets'
import { RichText, spoken } from '../richText'
import { amountKinds, amountTotal, amountTotals, amountValues, roomFor, withAmount } from '../amounts'
import type { Kind } from '../amounts'
import { canSendRoute, isRoute, nextSteps, pickedLinks, routeTrail } from '../routes'

interface Props {
  form: FormState
  ix: TargetIndex
  onChange: (name: string, value: Json | undefined) => void
  onActive: (name: string) => void
  onConfirm: () => void
  onCancel: () => void
  /** What the table calls things (spaces and links by key), so a route can be read as places. */
  names?: ReadonlyMap<string, string>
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
              <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} aria-disabled={i === 0 || undefined} aria-label={`Move ${name} up, now ${i + 1} of ${chosen.length}`} onClick={() => { if (i > 0) onChange(moveValue(chosen, i, i - 1)) }}>Up</button>
              <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} aria-disabled={i === chosen.length - 1 || undefined} aria-label={`Move ${name} down, now ${i + 1} of ${chosen.length}`} onClick={() => { if (i < chosen.length - 1) onChange(moveValue(chosen, i, i + 1)) }}>Down</button>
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

interface StepperProps {
  label: string
  /** Null: nothing entered yet. */
  value: number | null
  min: number
  max: number
  /** Show the range to the browser (a number with no limits has none). */
  bounded: boolean
  /** Text under the box saying the range. */
  hint?: string
  /** What is typed is kept as it is, so that one out of range is refused rather than changed. */
  keep?: boolean
  onSet: (n: number | undefined) => void
}

/** A whole number with a minus and a plus (44 px targets): the number input, and one row of an amounts input. */
function Stepper({ label, value, min, max, bounded, hint, keep, onSet }: StepperProps) {
  const id = useId()
  const [draft, setDraft] = useState<string>(value === null ? '' : String(value))
  // The value can change from outside (a total used up elsewhere): the box follows unless it is being typed into.
  useEffect(() => { if (value !== null && Number(draft) !== value) setDraft(String(value)) }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (n: number) => { const c = clampInt(n, min, max); setDraft(String(c)); onSet(c) }
  return (
    <div className={styles.stepper}>
      <button type="button" className={`btn btn-secondary ${styles.stepBtn}`} aria-label={`Decrease ${label}`} aria-disabled={(value !== null && value <= min) || undefined} onClick={() => { if (value === null || value > min) set((value ?? min) - 1) }}>{'\u2212'}</button>
      <input
        className={styles.numInput}
        type="number"
        inputMode="numeric"
        step={1}
        min={bounded ? min : undefined}
        max={bounded ? max : undefined}
        value={draft}
        aria-label={label}
        aria-describedby={hint ? `${id}-range` : undefined}
        aria-invalid={(value !== null && (value < min || value > max)) || undefined}
        onChange={e => {
          setDraft(e.target.value)
          const n = e.target.valueAsNumber
          if (Number.isFinite(n)) onSet(keep ? Math.round(n) : clampInt(n, min, max))
          else onSet(undefined)
        }}
        onBlur={() => { if (value !== null) setDraft(String(value)) }}
      />
      <button type="button" className={`btn btn-secondary ${styles.stepBtn}`} aria-label={`Increase ${label}`} aria-disabled={(value !== null && value >= max) || undefined} onClick={() => { if (value === null || value < max) set((value ?? min) + 1) }}>+</button>
      {hint && <span id={`${id}-range`} className={styles.formHint}>{hint}</span>}
    </div>
  )
}

function NumberField({ input, value, onChange }: FieldProps) {
  const b = numberBounds(input)
  const bounded = Number.isFinite(input.min) && Number.isFinite(input.max)
  return (
    <Stepper
      label={input.label}
      value={typeof value === 'number' ? value : null}
      min={b.min}
      max={b.max}
      bounded={bounded}
      hint={bounded ? `From ${b.min} to ${b.max}` : 'A whole number'}
      keep
      onSet={onChange}
    />
  )
}

/** Amounts (section 30): one stepper for each kind, and a running total against what it must come to. */
function AmountsField({ input, value, onChange }: FieldProps) {
  const kinds = amountKinds(input)
  const { min, max } = amountTotals(input, kinds)
  const total = amountTotal(value)
  const have = amountValues(value)
  const goal = min === max ? String(max) : `${min}\u2013${max}`
  return (
    <>
      <p className={styles.formCount} role="status">{total} of {goal}</p>
      <ul className={styles.kindList}>
        {kinds.map((k: Kind) => {
          const n = have[k.key] ?? 0
          return (
            <li key={k.key} className={styles.kindRow}>
              <span className={styles.kindName}><RichText text={k.label} /></span>
              <Stepper
                label={spoken(k.label)}
                value={n}
                min={k.min}
                max={n + roomFor(input, value, k)}
                bounded
                onSet={v => onChange(withAmount(value, k, v ?? 0))}
              />
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** The text on a next-step button: where it leads, with the link's name when two links lead to the same place. */
function stepText(step: RouteStep, all: readonly RouteStep[], names: ReadonlyMap<string, string>): string {
  const to = names.get(step.to) ?? step.to
  const twin = all.some(o => o !== step && o.to === step.to)
  return twin && step.label ? `${to} (${step.label})` : to
}

/** A route (section 29): the places so far, the links that can come next as buttons, a step back, and a clear. On the table the links can be tapped instead. */
function RouteField({ input, value, onChange, names }: FieldProps & { names: ReadonlyMap<string, string> }) {
  const picked = pickedLinks(value)
  const trail = routeTrail(input, picked) ?? [input.from ?? '']
  const next = nextSteps(input, picked)
  const placeName = (k: string) => spoken(names.get(k) ?? k)
  const ready = canSendRoute(input, picked)
  const line = trail.map(placeName).join(' \u2192 ')
  return (
    <>
      <p className={styles.formCount} role="status" aria-live="polite" aria-atomic="true">{line}{ready ? '. Ready' : ''}</p>
      {next.length > 0 && (
        <div className={styles.buttonRow} role="group" aria-label={`Next on ${input.label}`}>
          {next.map(step => {
            const text = stepText(step, next, names)
            return (
              <button key={`${step.link}|${step.to}`} type="button" className={`btn btn-secondary ${styles.miniBtn}`} aria-label={`Go on to ${spoken(text)}`} onClick={() => onChange([...picked, step.link])}>
                {'\u2192'} <RichText text={text} />
              </button>
            )
          })}
        </div>
      )}
      <div className={styles.buttonRow}>
        <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} aria-disabled={picked.length === 0 || undefined} aria-label="Back one step" onClick={() => { if (picked.length > 0) onChange(picked.slice(0, -1)) }}>Back</button>
        <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} aria-disabled={picked.length === 0 || undefined} aria-label="Clear the route" onClick={() => { if (picked.length > 0) onChange([]) }}>Clear</button>
      </div>
    </>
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

const NO_NAMES: ReadonlyMap<string, string> = new Map()

function Field(props: FieldProps & { names: ReadonlyMap<string, string> }) {
  const { input, tableToggle, tapsOnTable } = props
  const walked = isRoute(input)
  const body = walked ? <RouteField {...props} />
    : input.kind === 'pickMany' ? <PickMany {...props} />
      : input.kind === 'order' ? <Order {...props} />
        : input.kind === 'number' ? <NumberField {...props} />
          : input.kind === 'amounts' ? <AmountsField {...props} />
            : input.kind === 'text' ? <TextField {...props} />
              : <PickOne {...props} />
  return (
    <fieldset className={styles.field}>
      <legend className={styles.fieldLegend}><RichText text={input.label} /></legend>
      {tapsOnTable && !walked && (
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
export function InputForm({ form, ix, names = NO_NAMES, onChange, onActive, onConfirm, onCancel, title }: Props) {
  const inputs = form.action.inputs ?? []
  const headRef = useRef<HTMLHeadingElement>(null)
  const problems = inputs.map(i => inputProblem(i, form.values[i.name])).filter((p): p is string => p !== null)
  const onTable = tableInputs(inputs, ix)
  const refused = inputs.some(i => i.kind === 'number' && typeof form.values[i.name] === 'number' && inputProblem(i, form.values[i.name]) !== null)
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
          names={names}
          value={form.values[i.name]}
          onChange={v => onChange(i.name, v)}
          tapsOnTable={onTable.some(t => t.name === i.name)}
          tableToggle={onTable.length > 1 && onTable.some(t => t.name === i.name) ? { active: form.active === i.name, onActive: () => onActive(i.name) } : null}
        />
      ))}
      {form.error && <p className={styles.formError} role="alert">{form.error}</p>}
      {problems.length > 0 && <p id={errId} className={refused ? styles.formError : styles.formHint} role={refused ? 'alert' : undefined}>{problems[0]}</p>}
      <div className={styles.buttonRow}>
        <button type="submit" className={`btn btn-primary ${styles.actionBtn}`} disabled={problems.length > 0} aria-describedby={problems.length > 0 ? errId : undefined}><RichText text={form.action.label} /></button>
        <button type="button" className={`btn btn-secondary ${styles.actionBtn}`} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
