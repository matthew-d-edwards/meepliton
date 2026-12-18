// Yes/no values on the piece sheet: the chips it has, and one field to add another ("crowned").
import { useId, useState } from 'react'
import type { ComponentSet } from '../../../../engine/types'
import { addFlag, flagsOf, removeFlag } from './pieceFlags'

export function FlagBar({ set, columns, readOnly, onChange }: { set: ComponentSet; columns: string[]; readOnly: boolean; onChange: (next: ComponentSet, said: string) => void }) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const noteId = useId()
  const flags = flagsOf(set)
  const add = (): void => {
    if (text.trim() === '') return
    const r = addFlag(set, text, columns)
    if ('error' in r) { setProblem(r.error); return }
    setProblem(''); setText('')
    onChange(r.set, `Yes/no value ${text.trim()} added`)
  }
  if (readOnly && flags.length === 0) return null
  return (
    <div className="dz-ps-flags" role="group" aria-label="Yes/no values">
      <span className="dz-ps-ctl-name">Yes/no</span>
      {flags.map(f => (
        <span key={f} className="dz-ps-flag">
          {f}
          {!readOnly && <button type="button" className="dz-ps-flagx" aria-label={`Remove ${f}`} onClick={() => onChange(removeFlag(set, f), `${f} removed`)}>{'\u00D7'}</button>}
        </span>
      ))}
      {!readOnly && (
        <>
          <input className="dz-ps-flagin" value={text} placeholder="crowned" aria-label="New yes/no value" aria-invalid={problem !== '' || undefined} aria-describedby={problem !== '' ? noteId : undefined}
            onChange={e => { setText(e.target.value); setProblem('') }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
          <button type="button" className="btn btn-secondary btn-sm dz-tap" disabled={text.trim() === ''} onClick={add}>Add<span className="sr-only"> yes/no value</span></button>
          {problem !== '' && <span className="dz-ps-note" id={noteId} role="status">{problem}</span>}
        </>
      )}
    </div>
  )
}
