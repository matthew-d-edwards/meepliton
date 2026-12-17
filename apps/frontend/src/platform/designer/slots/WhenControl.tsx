import { useState } from 'react'
import type { Expr, OptionDef } from '../../../engine/types'
import { fieldId, useDesigner, useFieldDiagnostics } from '../context'
import { readWhen, writeWhen } from '../options'
import type { WhenChoice } from '../options'
import { DiagnosticList, InfoButton } from '../ui'
import { ExprSlot } from './RuleSlot'

interface Props {
  /** Path of the element's `when`, for example `zones[2].when`. */
  path: string
  when: Expr | undefined
  onChange: (v: Expr | undefined) => void
  /** What this is, for the help text: "piece type", "zone", "rule"... */
  noun: string
}

const CUSTOM = 'custom'

function encode(c: WhenChoice): string {
  switch (c.kind) {
    case 'always': return 'always'
    case 'toggle': return `t:${c.option}:${c.on ? 1 : 0}`
    case 'choice': return `c:${c.option}:${c.value}`
    case 'atLeast': return `n:${c.option}`
    case 'custom': return CUSTOM
  }
}

function decode(v: string, options: OptionDef[], keepN: number): WhenChoice {
  if (v === 'always') return { kind: 'always' }
  if (v === CUSTOM) return { kind: 'custom' }
  const [k, option, rest] = [v.slice(0, 1), v.slice(2).split(':')[0], v.slice(2).split(':').slice(1).join(':')]
  if (k === 't') return { kind: 'toggle', option, on: rest === '1' }
  if (k === 'c') return { kind: 'choice', option, value: rest }
  const o = options.find(x => x.id === option)
  return { kind: 'atLeast', option, n: keepN || (o?.min ?? 1) }
}

/** "Only included when…": the declared options first, then a rule slot for anything more complex. */
export function WhenControl({ path, when, onChange, noun }: Props) {
  const { options, readOnly } = useDesigner()
  const diags = useFieldDiagnostics(path)
  const [customMode, setCustomMode] = useState(false)
  const read = readWhen(when, options)
  const choice: WhenChoice = customMode ? { kind: 'custom' } : read
  const isCustom = choice.kind === 'custom'
  const id = fieldId(path)
  const selectId = isCustom ? `${id}-choice` : id
  const hintId = `${id}-hint`
  const declared = options.filter(o => o.id)

  const entries: { value: string; label: string }[] = [{ value: 'always', label: `Always included` }]
  for (const o of declared) {
    const name = o.label || o.id
    if (o.kind === 'toggle') {
      entries.push({ value: `t:${o.id}:1`, label: `Only when ${name} is on` }, { value: `t:${o.id}:0`, label: `Only when ${name} is off` })
    } else if (o.kind === 'choice') {
      for (const c of o.choices ?? []) entries.push({ value: `c:${o.id}:${c.value}`, label: `Only when ${name} is ${c.label || c.value}` })
    } else {
      entries.push({ value: `n:${o.id}`, label: `Only when ${name} is at least\u2026` })
    }
  }
  entries.push({ value: CUSTOM, label: 'Only when a rule I write is true\u2026' })

  function pick(v: string): void {
    const next = decode(v, options, read.kind === 'atLeast' ? read.n : 0)
    if (next.kind === 'custom') {
      setCustomMode(true)
      return
    }
    setCustomMode(false)
    onChange(writeWhen(next))
  }

  return (
    <div className="dz-field dz-when">
      <span className="dz-label-row"><label htmlFor={selectId} className="dz-label">Only included when{'\u2026'}</label><InfoButton label="About Only included when" text={declared.length === 0
          ? `Leave this as Always included, or write a rule. Add options in Share to choose them here.`
          : `Leave as Always included for a ${noun} every table uses. Choose an option to leave this ${noun} out unless the host picks that setting.`} /></span>
      <select id={selectId} value={encode(choice)} disabled={readOnly} aria-describedby={hintId}
        aria-invalid={diags.some(d => d.severity === 'error') || undefined} onChange={e => pick(e.target.value)}>
        {entries.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}
        {!entries.some(x => x.value === encode(choice)) && <option value={encode(choice)}>{`(an option that no longer exists)`}</option>}
      </select>
      <span id={hintId} hidden>
        {declared.length === 0
          ? `Leave this as Always included, or write a rule. Add options in the Options & variants tab to choose them here.`
          : `Leave as Always included for a ${noun} every table uses. Choose an option to leave this ${noun} out unless the host picks that setting.`}
      </span>
      {choice.kind === 'atLeast' && (
        <div className="dz-field">
          <label htmlFor={`${id}-n`} className="dz-label">{declared.find(o => o.id === choice.option)?.label || choice.option} must be at least</label>
          <input id={`${id}-n`} type="number" inputMode="numeric" value={choice.n} readOnly={readOnly}
            onChange={e => { const n = Math.trunc(Number(e.target.value)); if (Number.isFinite(n)) onChange(writeWhen({ ...choice, n })) }} />
        </div>
      )}
      {isCustom
        ? <ExprSlot path={path} label="Only included when this is true" optional value={when} params={['option', 'playerCount']}
            hint="Worked out once, when the table is created. Only option and playerCount are available. For example: option.harbour and playerCount > 2"
            onChange={v => onChange(v)} />
        : <DiagnosticList items={diags} />}
    </div>
  )
}
