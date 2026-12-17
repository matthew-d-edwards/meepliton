// One block as a card: icon, title, its settings inline, and what to do when it was edited by hand or is broken.
import { useEffect, useId, useState } from 'react'
import type { BuilderBlock, Json } from '../../../../engine/types'
import type { Question } from '../recipes'
import type { BlockKind, BlockStatus, Settings } from './types'

interface Props {
  block: BuilderBlock
  kind: BlockKind
  status: BlockStatus
  questions: Question[]
  readOnly: boolean
  onChange: (set: Settings) => void
  onRemove: () => void
  onDetach: () => void
  onReset: () => void
}

function NumberField({ q, value, disabled, onCommit }: { q: Extract<Question, { kind: 'number' }>; value: number; disabled: boolean; onCommit: (n: number) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  const done = (): void => {
    const n = Math.trunc(Number(draft))
    if (draft.trim() === '' || !Number.isFinite(n)) { setDraft(String(value)); return }
    const c = Math.min(q.max, Math.max(q.min, n))
    setDraft(String(c))
    if (c !== value) onCommit(c)
  }
  return (
    <span className="dz-bk-field">
      <label htmlFor={id}>{q.label}</label>
      <input id={id} type="number" inputMode="numeric" min={q.min} max={q.max} value={draft} disabled={disabled}
        onChange={e => setDraft(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done() } }} />
    </span>
  )
}

const STATUS_WORD: Record<Exclude<BlockStatus, 'ok'>, string> = { edited: 'Edited by hand', broken: 'Broken', unknown: 'Unknown block' }

export function BlockCard({ block, kind, status, questions, readOnly, onChange, onRemove, onDetach, onReset }: Props) {
  const stop = readOnly || status !== 'ok'
  const set = (id: string, v: Json): void => onChange({ ...block.set, [id]: v })
  return (
    <li className="dz-bk" data-status={status}>
      <div className="dz-bk-head">
        <span className="dz-bk-icon" aria-hidden="true">{kind.icon}</span>
        <span className="dz-bk-title">{kind.title}</span>
        {status !== 'ok' && <span className="dz-bk-chip" role="status">{STATUS_WORD[status]}</span>}
        {!readOnly && (
          <button type="button" className="dz-icon-btn dz-tap dz-bk-x" aria-label={`Remove ${kind.title}`} title="Remove" onClick={onRemove}><span aria-hidden="true">{'\u00D7'}</span></button>
        )}
      </div>
      <div className="dz-bk-set">
        {questions.map(q => {
          if (q.kind === 'number') return <NumberField key={q.id} q={q} value={Number(block.set[q.id] ?? q.default)} disabled={stop} onCommit={n => set(q.id, n)} />
          if (q.kind !== 'choice') return null
          const cur = String(block.set[q.id] ?? q.default)
          const known = q.options.some(o => o.value === cur)
          return (
            <label key={q.id} className="dz-bk-field">
              <span>{q.label}</span>
              <select value={cur} disabled={stop} onChange={e => set(q.id, e.target.value)}>
                {!known && <option value={cur}>{cur === '' ? 'None' : `${cur} (missing)`}</option>}
                {q.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          )
        })}
      </div>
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
