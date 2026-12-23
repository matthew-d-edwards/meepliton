// One block as a card: icon, title, its settings inline, and what to do when it was edited by hand or is broken.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { BuilderBlock, Json } from '../../../../engine/types'
import type { Question } from './types'
import { type Fx, ROLL } from './mech/fx'
import '../problems.css'
import type { BlockKind, BlockStatus, Settings } from './types'
import { Choice } from '../Also'

interface Props {
  block: BuilderBlock
  kind: BlockKind
  status: BlockStatus
  /** Why removing it in one tap would lose something: it was edited by hand, or rules written by hand read what it made. */
  risk?: 'edited' | 'used' | null
  questions: Question[]
  readOnly: boolean
  /** `typing`: a number being typed, so a burst of keystrokes is one undo step. */
  onChange: (set: Settings, typing?: boolean) => void
  onRemove: () => void
  onDetach: () => void
  onReset: () => void
  /** Extra controls under the settings (the movement painter). */
  extra?: ReactNode
}

function NumberField({ q, value, disabled, onCommit }: { q: Extract<Question, { kind: 'number' }>; value: number | null; disabled: boolean; onCommit: (n: number, typing?: boolean) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(String(value ?? ''))
  useEffect(() => setDraft(String(value ?? '')), [value])
  // A number that is valid as typed is saved as typed, so leaving the page can never lose it.
  const typed = (text: string): void => {
    setDraft(text)
    const n = Number(text)
    if (text.trim() !== '' && Number.isInteger(n) && n >= q.min && n <= q.max && n !== value) onCommit(n, true)
  }
  const done = (): void => {
    const n = Math.trunc(Number(draft))
    if (draft.trim() === '' || !Number.isFinite(n)) { setDraft(String(value ?? '')); return }
    const c = Math.min(q.max, Math.max(q.min, n))
    setDraft(String(c))
    if (c !== value) onCommit(c)
  }
  return (
    <span className="dz-bk-field">
      <label htmlFor={id}>{q.label}</label>
      <input id={id} type="number" inputMode="numeric" min={q.min} max={q.max} value={draft} disabled={disabled}
        onChange={e => typed(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done() } }} />
    </span>
  )
}

/** "On Forest: Wood +2": the changes where it arrives, one line each, and for a cost the ticked "only with enough". */
function Effects({ q, fx, disabled, onChange }: { q: Extract<Question, { kind: 'effects' }>; fx: Fx[]; disabled: boolean; onChange: (fx: Fx[], typing?: boolean) => void }) {
  const [open, setOpen] = useState('')
  const word = (f: Fx): string => (f.set ? `= ${f.n}` : f.of ? q.amounts.find(o => o.value === f.of)?.label ?? f.of : `${f.n > 0 ? '+' : ''}${f.n}`)
  const short = (place: string): string => fx.flatMap(f => (f.to === place ? [`${q.values.find(v => v.value === f.value)?.label ?? f.value} ${word(f)}`] : [])).join(', ')
  return (
    <fieldset className="dz-bk-field dz-bk-multi dz-bk-effects" disabled={disabled}>
      <legend>{q.label}</legend>
      {q.places.map(p => (p.label && p.value !== open && short(p.value) ? (
        <button key={p.value} type="button" className="dz-quiet dz-bk-fxs" aria-label={`Change what happens on ${p.label}`} onClick={() => setOpen(p.value)}>{p.label}: {short(p.value)} {'\u270E'}</button>
      ) : (
        <div key={p.value} role="group" aria-label={p.label ? `On ${p.label}` : q.label} className="dz-bk-fxs">
          {p.label && <span>On {p.label}</span>}
          {fx.map((f, i) => {
            if (f.to !== p.value) return null
            const v = q.values.find(x => x.value === f.value)
            const set = (change: Partial<Fx>, typing?: boolean): void => onChange(fx.map((x, j) => (j === i ? { ...x, ...change } : x)), typing)
            return (
              <span key={i} className="dz-bk-fx">
                <select aria-label="Value" value={f.value} onChange={e => set({ value: e.target.value })}>{q.values.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                <select aria-label="How" value={f.set ? 'set' : f.of ?? 'add'} onChange={e => { const h = e.target.value; set({ set: h === 'set' || undefined, of: h === 'set' || h === 'add' ? undefined : h, n: h === 'set' ? 0 : 1 }) }}>
                  <option value="add">add</option><option value="set">set to</option>{q.amounts.filter(o => o.value !== f.value).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                {!f.of && <NumberField q={{ kind: 'number', id: 'n', label: f.set ? 'to' : 'change', min: -999, max: 999, default: null }} value={f.n} disabled={disabled} onCommit={(n, typing) => set({ n }, typing)} />}
                <button type="button" className="dz-quiet" aria-label="Remove" onClick={() => onChange(fx.filter((_, j) => j !== i))}>{'\u00D7'}</button>
                {!f.set && !f.of && f.n < 0 && v && <label className="dz-bk-check"><input type="checkbox" checked={f.need !== false} onChange={e => set({ need: e.target.checked })} /><span>only with at least {v.min - f.n} {v.label}</span></label>}
              </span>
            )
          })}
          <button type="button" className="dz-quiet" aria-label={p.label ? `Add a change on ${p.label}` : 'Add a change'} onClick={() => { setOpen(p.value); onChange([...fx, { to: p.value, value: (q.values.find(x => !fx.some(f => f.to === p.value && f.value === x.value)) ?? q.values[0]).value, n: 1, ...(p.value === '' && q.amounts.some(o => o.value === ROLL) ? { of: ROLL } : {}) }]) }}>+ add</button>
        </div>
      )))}
    </fieldset>
  )
}

const STATUS_WORD: Record<Exclude<BlockStatus, 'ok'>, string> = { edited: 'Edited by hand', broken: 'Broken', unknown: 'Unknown block' }
/** Said under the title, so the reason is on the screen and not only in a tooltip. */
const STATUS_WHY: Record<Exclude<BlockStatus, 'ok'>, string> = {
  edited: 'A rule it made was changed. Keep your changes, or reset to its settings.',
  broken: 'Something it made is gone.',
  unknown: 'Made by a newer Workshop.',
}

/** The small line under a tile: why it is off (with the link that fixes it) or what already does its job (Hand-made). */
export function TileNote({ id, lead, text, action }: { id: string; lead: string; text?: string; action?: { label: string; run: () => void } }) {
  return (
    <p id={id} className="dz-pb-why">
      <span className="dz-pb-lead">{lead}</span>
      {text && <span className="dz-pb-text"> {'\u00B7'} {text}</span>}
      {action && <> <button type="button" className="dz-pb-link" onClick={action.run}>{action.label}</button></>}
    </p>
  )
}

const same = (a: Json | undefined, b: Json): boolean => JSON.stringify(a) === JSON.stringify(b)

/** The settings of a block as controls: on its card, and in the question that makes it. An answer is the settings it changes. */
export function Questions({ questions, values, disabled, onSet }: { questions: Question[]; values: Settings; disabled: boolean; onSet: (change: Settings, typing?: boolean) => void }) {
  return (
    <div className="dz-bk-set">
      {questions.map(q => {
        if (q.kind === 'effects') return <Effects key={`${q.id}${q.places[0]?.value}`} q={q} fx={(values[q.id] as unknown as Fx[] | undefined) ?? q.default} disabled={disabled} onChange={(fx, typing) => onSet({ [q.id]: fx as unknown as Json }, typing)} />
        if (q.kind === 'number') return <NumberField key={q.id} q={q} value={(values[q.id] ?? q.default) === null ? null : Number(values[q.id] ?? q.default)} disabled={disabled} onCommit={(n, typing) => onSet({ [q.id]: n }, typing)} />
        if (q.kind === 'yesno') {
          return (
            <label key={q.id} className="dz-bk-field dz-bk-check">
              <input type="checkbox" checked={values[q.id] === undefined ? q.default : values[q.id] === true} disabled={disabled} onChange={e => onSet({ [q.id]: e.target.checked })} />
              <span>{q.label}</span>
            </label>
          )
        }
        if (q.kind === 'multi') {
          const cur = Array.isArray(values[q.id]) ? (values[q.id] as Json[]).map(String) : q.default
          return (
            <fieldset key={q.id} className="dz-bk-field dz-bk-multi" disabled={disabled}>
              <legend>{q.label}</legend>
              {q.options.map(o => (
                <label key={o.value} className="dz-bk-check">
                  <input type="checkbox" checked={cur.includes(o.value)} onChange={e => onSet({ [q.id]: q.options.map(x => x.value).filter(v => (v === o.value ? e.target.checked : cur.includes(v))) })} />
                  <span>{o.label}</span>
                </label>
              ))}
            </fieldset>
          )
        }
        if (q.kind === 'text') {
          return (
            <label key={q.id} className="dz-bk-field">
              <span>{q.label}</span>
              <input type="text" value={String(values[q.id] ?? q.default)} disabled={disabled} onChange={e => onSet({ [q.id]: e.target.value }, true)} />
            </label>
          )
        }
        const chosen = q.options.find(o => o.set && Object.entries(o.set).every(([k, v]) => same(values[k], v)))
        const cur = chosen?.value ?? String(values[q.id] ?? q.default)
        const pick = (value: string): void => onSet(q.options.find(o => o.value === value)?.set ?? { [q.id]: value })
        if (q.look === 'buttons') return <Choice key={q.id} label={q.label} value={cur} options={q.options.map(o => [o.value, o.label] as [string, string])} onChange={pick} />
        const known = q.options.some(o => o.value === cur)
        return (
          <label key={q.id} className="dz-bk-field">
            <span>{q.label}</span>
            <select value={cur} disabled={disabled} onChange={e => pick(e.target.value)}>
              {!known && <option value={cur}>{cur === '' ? 'None' : `${cur} (missing)`}</option>}
              {q.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        )
      })}
    </div>
  )
}

export function BlockCard({ block, kind, status, risk, questions, readOnly, onChange, onRemove, onDetach, onReset, extra }: Props) {
  const stop = readOnly || status !== 'ok'
  const [sure, setSure] = useState(false)
  const fix = useRef<HTMLDivElement>(null)
  const removeBtn = useRef<HTMLButtonElement>(null)
  // The confirmation takes focus when it appears; Cancel hands it back to the button that asked.
  useEffect(() => { if (sure) fix.current?.querySelector<HTMLElement>('button')?.focus() }, [sure])
  const set = (change: Settings, typing?: boolean): void => onChange({ ...block.set, ...change }, typing)
  return (
    <li className="dz-bk" data-status={status} data-dz-focus={`block:${block.id}`} tabIndex={-1}>
      <div className="dz-bk-head">
        <span className="dz-bk-icon" aria-hidden="true">{kind.icon}</span>
        <span className="dz-bk-title">{kind.title}</span>
        {status !== 'ok' && <span className="dz-bk-chip" role="status">{STATUS_WORD[status]}</span>}
        {!readOnly && (
          <button type="button" ref={removeBtn} className="dz-icon-btn dz-tap dz-bk-x" aria-label={`Remove ${kind.title}`} title="Remove" onClick={risk ? () => setSure(true) : onRemove}><span aria-hidden="true">{'\u00D7'}</span></button>
        )}
      </div>
      {status !== 'ok' && <p className="dz-pb-why dz-pb-status">{STATUS_WHY[status]}</p>}
      <Questions questions={questions} values={block.set} disabled={stop} onSet={set} />
      {extra}
      {!readOnly && sure && risk && (
        <div className="dz-bk-fix" ref={fix} role="group" aria-label={`Remove ${kind.title}`}>
          <span className="dz-pb-why">{risk === 'edited' ? 'Edited by hand.' : 'Your rules use what it made.'}</span>
          <button type="button" className="dz-quiet" onClick={() => { setSure(false); onDetach() }}>Detach</button>
          <button type="button" className="dz-quiet" onClick={() => { setSure(false); onRemove() }}>Remove</button>
          <button type="button" className="dz-quiet" onClick={() => { setSure(false); removeBtn.current?.focus() }}>Cancel</button>
        </div>
      )}
      {!readOnly && status === 'edited' && (
        <div className="dz-bk-fix">
          <button type="button" className="dz-quiet" onClick={onDetach}>Keep my edits</button>
          <button type="button" className="dz-quiet" onClick={onReset}>Reset</button>
        </div>
      )}
      {!readOnly && status === 'broken' && (
        <div className="dz-bk-fix">
          <button type="button" className="dz-quiet" onClick={onReset}>Rebuild</button>
        </div>
      )}
    </li>
  )
}
